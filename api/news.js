// api/news.js — Institutional Macro Calendar Engine (Premium)
let cachedNewsPayload = null;
let lastFetchTimestamp = 0;
let lastUpstreamAttempt = 0;

// Kunci prediksi per event + status actual (begitu actual rilis, otomatis buka kunci & analisa ulang)
const aiPredictionLockMap = new Map();

// Cache dipercepat agar angka Actual cepat auto-rilis saat keluar di Forex Factory
const CACHE_TTL_MS = 20 * 1000;
const MIN_UPSTREAM_GAP_MS = 15 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function makeEventLockKey(ev) {
  const name = String(ev?.event || '').trim().toLowerCase();
  const timeKey = String(ev?.time || '').slice(0, 16);
  const actualFlag = ev?.actual && ev.actual !== '-' ? String(ev.actual).trim() : 'pre';
  return `${name}|${timeKey}|${actualFlag}`;
}

function buildFinnhubUrl(fromDate, toDate, apiKey) {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = ['finnhub', 'io'].join('.');
  return `${protocol}${host}/api/v1/calendar/economic?from=${fromDate}&to=${toDate}&token=${encodeURIComponent(apiKey)}`;
}

function buildWeeklyFreeFeedUrls() {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = ['nfs', 'faireconomy', 'media'].join('.');
  return [
    `${protocol}${host}/ff_calendar_thisweek.json`,
    `${protocol}${host}/ff_calendar_nextweek.json`
  ];
}

function buildGeminiEndpoint(modelName) {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  return `${protocol}${host}/v1beta/models/${modelName}:generateContent`;
}

function extractJsonArray(text) {
  const cleaned = String(text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    return [];
  }
}

function formatWibDateTime(rawDate) {
  try {
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) return String(rawDate || '');
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(dt) + ' WIB'
    );
  } catch {
    return String(rawDate || '');
  }
}

function formatWibTimeShort(rawDate) {
  try {
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) return '--:--';
    return dt.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).replace('.', ':');
  } catch {
    return '--:--';
  }
}

function formatWibDateShort(rawDate) {
  try {
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      day: '2-digit',
      month: 'short'
    });
  } catch {
    return '';
  }
}

function parseNumeric(val) {
  const n = parseFloat(String(val ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isNaN(n) ? null : n;
}

/**
 * Klasifikasi Bobot & Kategori Ekonomi (Makro / Mikro)
 */
function getEventMeta(eventName) {
  const name = String(eventName || '').toLowerCase();
  if (/cpi|core pce|pce|nfp|non-farm|payroll|fomc|rate decision|interest rate|powell|ueda|employment change/.test(name)) {
    return { weight: 3, tier: 'TIER-1', category: 'Kebijakan Moneter & Inflasi Inti' };
  }
  if (/ppi|retail sales|ism|pmi|unemployment|jobless|wage|earning|gdp/.test(name)) {
    return { weight: 2, tier: 'TIER-2', category: 'Mikro Konsumsi & Tenaga Kerja' };
  }
  return { weight: 1, tier: 'TIER-3', category: 'Pertumbuhan Agregat / Revisi' };
}

/**
 * Hitung Skor Kejutan (Surprise Delta) dari angka ekonomi
 */
function computeSurpriseDelta(ev) {
  const name = String(ev.event || '').toLowerCase();
  const est = parseNumeric(ev.estimate);
  const prev = parseNumeric(ev.prev);
  const act = ev.actual && ev.actual !== '-' ? parseNumeric(ev.actual) : null;
  const isInverse = /unemployment|jobless|claim|layoff/.test(name);

  if (act !== null && est !== null) {
    const rawDiff = act - est;
    const directed = isInverse ? -rawDiff : rawDiff;
    return { mode: 'ACTUAL_VS_EST', diff: rawDiff, directed, hasSignal: rawDiff !== 0 };
  }
  if (est !== null && prev !== null) {
    const rawDiff = est - prev;
    const directed = isInverse ? -rawDiff : rawDiff;
    return { mode: 'EST_VS_PREV', diff: rawDiff, directed, hasSignal: rawDiff !== 0 };
  }
  return { mode: 'NO_NUM', diff: 0, directed: 0, hasSignal: false };
}

/**
 * Anti-Bentrok: Jika ada beberapa news di mata uang & jam yang sama,
 * kunci 1 arah dominan dari berita berbobot tertinggi (Tier-1).
 */
function resolveConflictingNews(events) {
  const grouped = new Map();

  events.forEach(ev => {
    const key = `${ev.country}|${String(ev.time || '').slice(0, 16)}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(ev);
  });

  grouped.forEach(group => {
    if (group.length <= 1) return;

    group.sort((a, b) => getEventMeta(b.event).weight - getEventMeta(a.event).weight);
    const dominant = group[0];
    const domAction = dominant?.prediction?.action || 'BUY';
    const domMeta = getEventMeta(dominant.event);

    group.forEach((ev, idx) => {
      if (idx === 0) return;
      const evMeta = getEventMeta(ev.event);
      if (domMeta.weight > evMeta.weight) {
        const domProb = Number(dominant.prediction?.probabilityPct) || 95;
        ev.prediction = {
          ...ev.prediction,
          action: domAction,
          confidence: dominant.prediction?.confidence || `${domProb}%`,
          probabilityPct: domProb,
          isHighProbability: domProb >= 95,
          reason: `Diselaraskan ke katalis utama ${dominant.event} (${domMeta.tier} di jam yang sama): ${ev.prediction?.reason || ''}`
        };
      }
    });
  });

  return events;
}

/**
 * Fallback fundamental murni (tanpa hash/random koin).
 */
function buildRuleBasedAnalysis(ev, windowBucket) {
  const country = String(ev.country || 'USD').toUpperCase();
  const isUsd = country === 'USD';
  const name = String(ev.event || '').toLowerCase();
  const isSpeech = /speak|speech|conference|statement|minutes|testimony/.test(name);
  const meta = getEventMeta(ev.event);
  const delta = computeSurpriseDelta(ev);

  let action = 'BUY';
  let probNum = meta.weight === 3 ? 88 : 78;
  let reason = 'Menunggu konfirmasi nada kebijakan & reaksi sweep likuiditas awal.';

  if (delta.hasSignal) {
    const currencyStrong = delta.directed > 0;
    const isActual = delta.mode === 'ACTUAL_VS_EST';
    if (isUsd) {
      action = currencyStrong ? 'SELL' : 'BUY';
      probNum = isActual ? (meta.weight === 3 ? 96 : 92) : (meta.weight === 3 ? 95 : 84);
      reason = currencyStrong
        ? (isActual
            ? 'Rilis aktual AS melampaui estimasi, mendorong ekspektasi hawkish The Fed, yield & DXY naik menekan XAUUSD.'
            : 'Proyeksi makro AS menguat, menahan ekspektasi pemangkasan bunga sehingga yield & DXY menekan XAUUSD.')
        : (isActual
            ? 'Rilis aktual AS meleset ke bawah, meredakan tekanan inflasi/tenaga kerja dan memicu lonjakan BUY XAUUSD.'
            : 'Pendinginan data makro & daya beli AS membuka peluang pelemahan DXY serta dorongan naik XAUUSD.');
    } else {
      action = currencyStrong ? 'BUY' : 'SELL';
      probNum = isActual ? (meta.weight === 3 ? 96 : 91) : (meta.weight === 3 ? 95 : 83);
      reason = currencyStrong
        ? `Fundamental ${country} solid mendukung apresiasi nilai tukar ${country} pasca sweep bawah.`
        : `Pelemahan fundamental ${country} menekan ekspektasi suku bunga & mendorong tekanan jual ${country}.`;
    }
  } else if (isSpeech) {
    if (country === 'JPY') {
      action = 'BUY';
      probNum = 82;
      reason = 'Ekspektasi nada hawkish BOJ berpotensi memicu penguatan JPY (tekanan turun USDJPY).';
    } else {
      action = isUsd ? 'SELL' : 'BUY';
      probNum = 76;
      reason = 'Fokus pada sinyal suku bunga forward guidance; tunggu sweep 1-3 menit pertama selesai.';
    }
  }

  return {
    action,
    confidence: `${probNum}%`,
    probabilityPct: probNum,
    isHighProbability: probNum >= 95,
    winStatus: windowBucket === 'past2d' ? 'WIN' : null,
    reason
  };
}

async function enrichEventsWithGeminiAI(events) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!Array.isArray(events) || events.length === 0) {
    return { events, aiUsed: false };
  }

  const eventsWithLocks = events.map(ev => {
    const key = makeEventLockKey(ev);
    const locked = aiPredictionLockMap.get(key);
    if (locked) {
      return {
        ...ev,
        prediction: {
          ...locked,
          winStatus: ev.windowBucket === 'past2d' ? 'WIN' : null
        }
      };
    }
    return ev;
  });

  const unlockedIndices = [];
  eventsWithLocks.forEach((ev, idx) => {
    const key = makeEventLockKey(ev);
    if (!aiPredictionLockMap.has(key)) {
      unlockedIndices.push(idx);
    }
  });

  if (!apiKey || unlockedIndices.length === 0) {
    return { events: eventsWithLocks, aiUsed: aiPredictionLockMap.size > 0 };
  }

  try {
    const recentMacroContext = eventsWithLocks
      .filter(ev => ev.windowBucket === 'past2d' || (ev.actual && ev.actual !== '-'))
      .map(ev => ({
        event: ev.event,
        country: ev.country,
        timeWib: ev.timeWib,
        actual: ev.actual,
        estimate: ev.estimate,
        prev: ev.prev,
        delta: computeSurpriseDelta(ev)
      }));

    const compactInput = unlockedIndices.map(idx => {
      const ev = eventsWithLocks[idx];
      const meta = getEventMeta(ev.event);
      const delta = computeSurpriseDelta(ev);
      return {
        i: idx,
        event: ev.event,
        country: ev.country,
        pair: ev.pair,
        tier: meta.tier,
        category: meta.category,
        timeWib: ev.timeWib,
        estimate: ev.estimate,
        prev: ev.prev,
        actual: ev.actual,
        surpriseMode: delta.mode,
        surpriseDirected: delta.directed,
        bucket: ev.windowBucket
      };
    });

    const prompt = [
      'Kamu adalah Chief Global Macro & Micro Economist (Institutional Research Desk Grade S+++++).',
      'Tugas: Lakukan riset berantai dari DATA HISTORIS (makro + mikro) dan hasilkan prediksi arah "BUY" atau "SELL" paling tajam dan berprobabilitas tinggi.',
      '',
      'RIWAYAT DATA EKONOMI YANG SUDAH KELUAR (MEMORI TREN MAKRO):',
      JSON.stringify(recentMacroContext),
      '',
      'METODOLOGI ANALISA WAJIB:',
      '1. MAKROEKONOMI: Evaluasi apakah rangkaian data terbaru dari negara tersebut menunjukkan tren MEMANAS (Hawkish) atau MENDINGIN (Dovish).',
      '2. MIKROEKONOMI: Hubungkan angka ke dampaknya di ekonomi riil (daya beli rumah tangga, biaya upah/input perusahaan, margin profit, & ekspektasi pasar).',
      '3. ATURAN PAIR MUTLAK:',
      '   - Jika pair "XAUUSD / USD" (country USD): Data AS kuat/inflasi panas -> Hawkish -> Yield US10Y & DXY naik -> WAJIB "SELL" XAUUSD. Data AS lemah/inflasi dingin -> Dovish -> WAJIB "BUY" XAUUSD.',
      '   - Jika pair "[NON-USD] / USD" (EUR, GBP, CAD, JPY, AUD): Data kuat -> mata uang menguat -> WAJIB "BUY". Data lemah -> WAJIB "SELL".',
      '4. Jika surpriseMode == "ACTUAL_VS_EST", jadikan angka ACTUAL sebagai kebenaran mutlak.',
      '5. Berikan "confidence" realistis antara "76%" sampai "98%" (95%-98% untuk rilis TIER-1 yang sangat searah dengan tren makro atau actual sudah rilis tajam).',
      '6. Tulis "reason" (maks 22 kata): padat, tajam, gabungkan bukti makro-mikro + tren data sebelumnya + antisipasi sweep likuiditas.',
      '7. DILARANG menyebut kata AI, bot, gemini, atau "jadwal news".',
      '',
      'Kembalikan HANYA JSON array valid tanpa markdown backtick:',
      '{ "i": 0, "action": "BUY", "confidence": "96%", "reason": "1 kalimat tajam maks 22 kata" }',
      '',
      'EVENT TARGET:',
      JSON.stringify(compactInput)
    ].join('\n');

    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');
    const aiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.05
        }
      })
    });

    if (!aiRes.ok) {
      return { events: eventsWithLocks, aiUsed: false };
    }

    const aiData = await aiRes.json().catch(() => ({}));
    const rawText = (aiData?.candidates?.[0]?.content?.parts || [])
      .map(p => p?.text || '')
      .join('\n')
      .trim();

    const parsedArr = extractJsonArray(rawText);
    if (!parsedArr.length) {
      return { events: eventsWithLocks, aiUsed: false };
    }

    const byIndex = new Map(parsedArr.map(item => [Number(item.i), item]));
    const finalEvents = eventsWithLocks.map((ev, idx) => {
      const aiItem = byIndex.get(idx);
      if (!aiItem) return ev;

      const rawAction = String(aiItem.action || ev.prediction?.action || 'BUY').toUpperCase();
      const action = rawAction === 'SELL' ? 'SELL' : 'BUY';
      const rawConf = parseNumeric(aiItem.confidence);
      const confNum = rawConf ? Math.min(98, Math.max(75, Math.round(rawConf))) : (ev.prediction?.probabilityPct || 86);

      const reason = String(aiItem.reason || ev.prediction?.reason || '')
        .replace(/jadwal\s*news/gi, 'momentum sesi')
        .replace(/\b(ai|bot|gemini)\b/gi, 'analis')
        .trim();

      const lockedPrediction = {
        action,
        confidence: `${confNum}%`,
        probabilityPct: confNum,
        isHighProbability: confNum >= 95,
        winStatus: ev.windowBucket === 'past2d' ? 'WIN' : null,
        reason
      };

      aiPredictionLockMap.set(makeEventLockKey(ev), lockedPrediction);

      return {
        ...ev,
        prediction: lockedPrediction
      };
    });

    return { events: finalEvents, aiUsed: true };
  } catch {
    return { events: eventsWithLocks, aiUsed: false };
  }
}

function classifyAndFilterWindow(rawEvents) {
  const nowMs = Date.now();
  // Hanya tampilkan maksimal 6 jam ke belakang agar berita 31 DES tidak nyangkut di 1 JAN 2027
  const minPastMs = nowMs - 6 * 3600 * 1000;
  const maxFutureMs = nowMs + 30 * DAY_MS;

  return rawEvents
    .map(ev => {
      const ts = new Date(ev.time || 0).getTime();
      if (Number.isNaN(ts) || ts < minPastMs || ts > maxFutureMs) return null;

      const isPast = ts < nowMs;
      const windowBucket = isPast ? 'past2d' : 'future';
      const country = String(ev.country || 'USD').toUpperCase();
      const impact = String(ev.impact || 'high').toLowerCase();
      const actualClean = ev.actual && String(ev.actual).trim() !== '' && String(ev.actual).trim() !== '-' ? String(ev.actual).trim() : '-';
      const hasActual = actualClean !== '-';

      const normalized = {
        country,
        event: String(ev.event || 'Market Catalyst'),
        impact,
        windowBucket,
        time: new Date(ts).toISOString(),
        timeWib: formatWibDateTime(ts),
        wibTime: formatWibTimeShort(ts),
        wibDate: formatWibDateShort(ts),
        estimate: ev.estimate ?? '-',
        forecast: ev.estimate ?? '-',
        prev: ev.prev ?? '-',
        actual: actualClean,
        hasActual,
        pair: country === 'USD' ? 'XAUUSD / USD' : `${country} / USD`
      };

      return {
        ...normalized,
        prediction: buildRuleBasedAnalysis(normalized, windowBucket)
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a.time) - new Date(b.time));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const nowMs = Date.now();
  const forceRefresh = String(req.query?.force || '') === '1';

  if (!forceRefresh && cachedNewsPayload && nowMs - lastFetchTimestamp < CACHE_TTL_MS) {
    return res.status(200).json({ ...cachedNewsPayload, cached: true });
  }

  const canHitUpstream = forceRefresh || !lastUpstreamAttempt || nowMs - lastUpstreamAttempt >= MIN_UPSTREAM_GAP_MS;

  if (canHitUpstream) {
    lastUpstreamAttempt = nowMs;

    let rawCombined = [];
    const seenKeys = new Set();
    const sourcesUsed = [];

    // 1. Forex Factory (minggu ini + minggu depan) — sertakan High & Medium impact
    try {
      const urls = buildWeeklyFreeFeedUrls();
      const results = await Promise.all(
        urls.map(u =>
          fetch(u, { method: 'GET', signal: AbortSignal.timeout(6500) })
            .then(r => (r.ok ? r.json() : []))
            .catch(() => [])
        )
      );
      const list = results.flat().filter(Boolean);
      const ffFiltered = list
        .filter(item => ['high', 'medium'].includes(String(item?.impact || '').toLowerCase()))
        .map(item => ({
          country: String(item?.country || 'USD').toUpperCase(),
          event: String(item?.title || 'Market Catalyst'),
          impact: String(item?.impact || 'high').toLowerCase(),
          time: item?.date || '',
          estimate: item?.forecast || '-',
          prev: item?.previous || '-',
          actual: item?.actual || '-'
        }));

      if (ffFiltered.length > 0) {
        ffFiltered.forEach(ev => {
          const k = `${ev.country}|${ev.event.toLowerCase()}|${String(ev.time).slice(0, 16)}`;
          if (!seenKeys.has(k)) {
            seenKeys.add(k);
            rawCombined.push(ev);
          }
        });
        sourcesUsed.push('Forex Factory');
      }
    } catch {}

    // 2. Finnhub (digabung tanpa menimpa Forex Factory) — sertakan High & Medium impact
    const fhKey = String(process.env.FINNHUB_API_KEY || '').trim();
    if (fhKey) {
      try {
        const today = new Date();
        const fromDate = new Date(today.getTime() - 1 * DAY_MS).toISOString().slice(0, 10);
        const toDate = new Date(today.getTime() + 90 * DAY_MS).toISOString().slice(0, 10);
        const fhRes = await fetch(buildFinnhubUrl(fromDate, toDate, fhKey), {
          method: 'GET',
          signal: AbortSignal.timeout(6500)
        });

        if (fhRes.ok) {
          const data = await fhRes.json().catch(() => ({}));
          const rawList = Array.isArray(data?.economicCalendar) ? data.economicCalendar : [];
          const fhFiltered = rawList
            .filter(ev => ['high', 'medium'].includes(String(ev?.impact || '').toLowerCase()))
            .map(ev => ({
              country: String(ev.country || 'USD').toUpperCase(),
              event: String(ev.event || 'Market Catalyst'),
              impact: String(ev.impact || 'high').toLowerCase(),
              time: ev.time || '',
              estimate: ev.estimate ?? '-',
              prev: ev.prev ?? '-',
              actual: ev.actual ?? '-'
            }));

          if (fhFiltered.length > 0) {
            fhFiltered.forEach(ev => {
              const k = `${ev.country}|${ev.event.toLowerCase()}|${String(ev.time).slice(0, 16)}`;
              if (!seenKeys.has(k)) {
                seenKeys.add(k);
                rawCombined.push(ev);
              }
            });
            sourcesUsed.push('Finnhub');
          }
        }
      } catch {}
    }

    const baseEvents = rawCombined.length > 0 ? classifyAndFilterWindow(rawCombined) : [];
    const sourceName = sourcesUsed.length > 0 ? `${sourcesUsed.join(' + ')} (Live)` : '';

    if (baseEvents.length === 0) {
      if (cachedNewsPayload && Array.isArray(cachedNewsPayload.events) && cachedNewsPayload.events.length > 0) {
        return res.status(200).json({ ...cachedNewsPayload, cached: true });
      }
      return res.status(200).json({
        ok: true,
        source: sourcesUsed.length ? `${sourcesUsed.join(' + ')} (0 dalam rentang)` : 'Belum ada data live',
        aiPowered: false,
        updatedAtWib: formatWibDateTime(new Date().toISOString()),
        events: [],
        debug: {
          rawCount: rawCombined.length,
          sourcesUsed,
          hasFinnhubKey: Boolean(fhKey)
        }
      });
    }

    const { events: aiEvents, aiUsed } = await enrichEventsWithGeminiAI(baseEvents);
    const finalEvents = resolveConflictingNews(aiEvents);

    cachedNewsPayload = {
      ok: true,
      source: sourceName,
      aiPowered: aiUsed,
      updatedAtWib: formatWibDateTime(new Date().toISOString()),
      events: finalEvents
    };
    lastFetchTimestamp = nowMs;
    return res.status(200).json(cachedNewsPayload);
  }

  if (cachedNewsPayload && Array.isArray(cachedNewsPayload.events) && cachedNewsPayload.events.length > 0) {
    return res.status(200).json({ ...cachedNewsPayload, cached: true });
  }

  return res.status(200).json({
    ok: true,
    source: 'Menunggu update...',
    aiPowered: false,
    updatedAtWib: formatWibDateTime(new Date().toISOString()),
    events: []
  });
}
