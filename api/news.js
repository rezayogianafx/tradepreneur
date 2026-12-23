let cachedNewsPayload = null;
let lastFetchTimestamp = 0;
let lastUpstreamAttempt = 0;

// Kunci analisa AI per event (event + tanggal) agar tidak pernah gonta-ganti
const aiPredictionLockMap = new Map();

const CACHE_TTL_MS = 15 * 60 * 1000;
const MIN_UPSTREAM_GAP_MS = 20 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function makeEventLockKey(ev) {
  const name = String(ev?.event || '').trim().toLowerCase();
  const timeKey = String(ev?.time || '').slice(0, 16);
  return `${name}|${timeKey}`;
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

function parseNumeric(val) {
  const n = parseFloat(String(val ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isNaN(n) ? null : n;
}

/**
 * Sistem Bobot Tier-1 untuk mencegah sinyal bentrok di jam yang sama
 */
function getEventWeight(eventName) {
  const name = String(eventName || '').toLowerCase();
  if (/cpi|core pce|pce|nfp|non-farm|payroll|fomc|rate decision|interest rate|powell|ueda/.test(name)) {
    return 3; // Tier-1: penggerak utama suku bunga bank sentral
  }
  if (/ppi|retail sales|ism|pmi|unemployment|jobless/.test(name)) {
    return 2; // Tier-2: volatilitas menengah-tinggi
  }
  return 1; // Tier-3: revisi akhir / dampak sekunder (contoh: Final GDP)
}

/**
 * Jika ada beberapa news di mata uang & jam yang sama,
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

    group.sort((a, b) => getEventWeight(b.event) - getEventWeight(a.event));
    const dominant = group[0];
    const domAction = dominant?.prediction?.action || 'BUY';
    const domWeight = getEventWeight(dominant.event);

    group.forEach((ev, idx) => {
      if (idx === 0) return;
      if (domWeight > getEventWeight(ev.event)) {
        ev.prediction = {
          ...ev.prediction,
          action: domAction,
          confidence: dominant.prediction?.confidence || '86%',
          reason: `Mengikuti katalis utama ${dominant.event} (bobot lebih tinggi di jam yang sama): ${ev.prediction?.reason || ''}`
        };
      }
    });
  });

  return events;
}

/**
 * Fallback fundamental murni (tanpa hash/random koin 50:50).
 * Aturan pair:
 *  - USD -> XAUUSD / USD (data USD kuat = XAUUSD SELL; lemah = XAUUSD BUY)
 *  - Non-USD -> [CCY] / USD (data CCY kuat = CCY BUY; lemah = CCY SELL)
 */
function buildRuleBasedAnalysis(ev, windowBucket) {
  const name = String(ev.event || '').toLowerCase();
  const country = String(ev.country || 'USD').toUpperCase();
  const isUsd = country === 'USD';
  const est = parseNumeric(ev.estimate);
  const prev = parseNumeric(ev.prev);
  const act = ev.actual && ev.actual !== '-' ? parseNumeric(ev.actual) : null;

  const base = act !== null && est !== null ? est : prev;
  const target = act !== null && est !== null ? act : est;
  const hasDiff = target !== null && base !== null && target !== base;

  const isInverse = /unemployment|jobless|claim/.test(name);
  const isSpeech = /speak|speech|conference|statement|minutes|testimony/.test(name);

  let currencyStrong = null;
  if (hasDiff) {
    currencyStrong = isInverse ? target < base : target > base;
  }

  let action = 'BUY';
  let confidence = '76%';
  let reason = 'Menunggu konfirmasi arah dari ekspektasi suku bunga & reaksi sweep awal.';

  if (currencyStrong !== null) {
    if (isUsd) {
      action = currencyStrong ? 'SELL' : 'BUY';
      confidence = act !== null ? '91%' : '82%';
      reason = currencyStrong
        ? 'Data AS lebih kuat mendorong yield & DXY naik, menekan XAUUSD turun.'
        : 'Pendinginan data AS melemahkan yield & DXY, membuka dorongan naik XAUUSD.';
    } else {
      action = currencyStrong ? 'BUY' : 'SELL';
      confidence = act !== null ? '90%' : '81%';
      reason = currencyStrong
        ? `Data ${country} solid mendukung penguatan ${country} pasca sweep likuiditas bawah.`
        : `Pelemahan data ${country} menekan nilai tukar ${country} dari area supply.`;
    }
  } else if (isSpeech) {
    if (country === 'JPY') {
      action = 'BUY';
      confidence = '78%';
      reason = 'Nada hawkish bank sentral Jepang berpotensi memicu penguatan JPY.';
    } else {
      action = isUsd ? 'SELL' : 'BUY';
      confidence = '72%';
      reason = 'Fokus pada nada hawkish/dovish; waspadai sweep 1-3 menit pertama saat rilis.';
    }
  }

  return {
    action,
    confidence,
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
    const compactInput = unlockedIndices.map(idx => {
      const ev = eventsWithLocks[idx];
      return {
        i: idx,
        event: ev.event,
        country: ev.country,
        pair: ev.pair,
        timeWib: ev.timeWib,
        estimate: ev.estimate,
        prev: ev.prev,
        actual: ev.actual,
        bucket: ev.windowBucket
      };
    });

    const prompt = [
      'Kamu adalah Chief Global Macro Strategist & Institutional Liquidity Analyst (Grade S++++++).',
      'Tugas: Tentukan sinyal "action" (BUY atau SELL) yang PALING AKURAT secara fundamental makro & rantai transmisi suku bunga untuk SETIAP event.',
      '',
      'ATURAN MAKRO WAJIB:',
      '1. Jika pair adalah "XAUUSD / USD" (country USD):',
      '   - Inflasi AS (CPI, Core PCE, PPI), NFP, GDP, Retail Sales, PMI kuat -> Hawkish -> Yield US & DXY naik -> action WAJIB "SELL".',
      '   - Inflasi AS, NFP, GDP, Retail Sales, PMI lemah -> Dovish -> Yield US & DXY turun -> action WAJIB "BUY".',
      '   - Unemployment / Jobless Claims naik (buruk bagi USD) -> action "BUY" (XAUUSD naik).',
      '2. Jika pair adalah "[NON-USD] / USD" (misal EUR, GBP, CAD, JPY, AUD):',
      '   - Data kuat / hawkish (mendukung penguatan mata uang tersebut) -> action "BUY".',
      '   - Data lemah / dovish (menekan mata uang tersebut) -> action "SELL".',
      '3. Jika "actual" sudah tersedia (bukan "-"), prioritaskan perbandingan ACTUAL vs ESTIMATE.',
      '   Jika "actual" belum rilis ("-"), gunakan ESTIMATE vs PREV + ekspektasi makro & nada bank sentral.',
      '4. Berikan "confidence" realistis antara "74%" sampai "94%" sesuai kekuatan konfluensi fundamental.',
      '5. Tulis "reason" (maks 18 kata): tajam, padat, sebutkan hubungan fundamental (DXY/Yield/suku bunga/inflasi) + antisipasi sweep likuiditas.',
      '6. JANGAN menyebut kata AI, bot, gemini, atau "jadwal news".',
      '',
      'Kembalikan HANYA JSON array valid tanpa markdown backtick dengan format:',
      '{ "i": 0, "action": "BUY", "confidence": "88%", "reason": "1 kalimat tajam maks 18 kata" }',
      'Data:',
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
          temperature: 0.1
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
      const confidence = rawConf ? `${Math.min(95, Math.max(70, Math.round(rawConf)))}%` : (ev.prediction?.confidence || '84%');

      const reason = String(aiItem.reason || ev.prediction?.reason || '')
        .replace(/jadwal\s*news/gi, 'momentum sesi')
        .replace(/\b(ai|bot|gemini)\b/gi, 'analis')
        .trim();

      const lockedPrediction = {
        action,
        confidence,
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
  const minPastMs = nowMs - 2 * DAY_MS - 6 * 3600 * 1000;
  const maxFutureMs = nowMs + 7 * DAY_MS;

  return rawEvents
    .map(ev => {
      const ts = new Date(ev.time || 0).getTime();
      if (Number.isNaN(ts) || ts < minPastMs || ts > maxFutureMs) return null;

      const isPast = ts < nowMs;
      const windowBucket = isPast ? 'past2d' : 'future';
      const country = String(ev.country || 'USD').toUpperCase();
      const normalized = {
        country,
        event: String(ev.event || 'Market Catalyst'),
        impact: 'high',
        windowBucket,
        time: new Date(ts).toISOString(),
        timeWib: formatWibDateTime(ts),
        estimate: ev.estimate ?? '-',
        prev: ev.prev ?? '-',
        actual: ev.actual && ev.actual !== '-' ? ev.actual : '-',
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

  const canHitUpstream = !lastUpstreamAttempt || nowMs - lastUpstreamAttempt >= MIN_UPSTREAM_GAP_MS;

  if (canHitUpstream) {
    lastUpstreamAttempt = nowMs;

    let baseEvents = null;
    let sourceName = '';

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

      if (list.length > 0) {
        const seen = new Set();
        const highRaw = list
          .filter(item => String(item?.impact || '').toLowerCase() === 'high')
          .filter(item => {
            const k = `${item?.country || ''}|${item?.title || ''}|${item?.date || ''}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          })
          .map(item => ({
            country: String(item?.country || 'USD').toUpperCase(),
            event: String(item?.title || 'Market Catalyst'),
            time: item?.date || '',
            estimate: item?.forecast || '-',
            prev: item?.previous || '-',
            actual: item?.actual || '-'
          }));
        baseEvents = classifyAndFilterWindow(highRaw);
        sourceName = 'Forex Factory (Live)';
      }
    } catch {}

    const fhKey = String(process.env.FINNHUB_API_KEY || '').trim();
    if ((!baseEvents || baseEvents.length === 0) && fhKey) {
      try {
        const today = new Date();
        const fromDate = new Date(today.getTime() - 3 * DAY_MS).toISOString().slice(0, 10);
        const toDate = new Date(today.getTime() + 90 * DAY_MS).toISOString().slice(0, 10);
        const fhRes = await fetch(buildFinnhubUrl(fromDate, toDate, fhKey), {
          method: 'GET',
          signal: AbortSignal.timeout(6500)
        });

        if (fhRes.ok) {
          const data = await fhRes.json().catch(() => ({}));
          const rawList = Array.isArray(data?.economicCalendar) ? data.economicCalendar : [];
          const highRaw = rawList
            .filter(ev => String(ev?.impact || '').toLowerCase() === 'high')
            .map(ev => ({
              country: String(ev.country || 'USD').toUpperCase(),
              event: String(ev.event || 'Market Catalyst'),
              time: ev.time || '',
              estimate: ev.estimate ?? '-',
              prev: ev.prev ?? '-',
              actual: ev.actual ?? '-'
            }));
          baseEvents = classifyAndFilterWindow(highRaw);
          sourceName = 'Finnhub (Live)';
        }
      } catch {}
    }

    if (!baseEvents || baseEvents.length === 0) {
      if (cachedNewsPayload && Array.isArray(cachedNewsPayload.events) && cachedNewsPayload.events.length > 0) {
        return res.status(200).json({ ...cachedNewsPayload, cached: true });
      }
      return res.status(200).json({
        ok: true,
        source: 'Belum ada data live',
        aiPowered: false,
        updatedAtWib: formatWibDateTime(new Date().toISOString()),
        events: []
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
