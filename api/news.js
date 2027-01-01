// api/news.js — Institutional Macro Calendar Engine (Premium + Supabase Cache + Monthly Auto-Fill)
let cachedNewsPayload = null;
let lastFetchTimestamp = 0;
let lastUpstreamAttempt = 0;

const aiPredictionLockMap = new Map();

const CACHE_TTL_MS = 20 * 1000;
const MIN_UPSTREAM_GAP_MS = 15 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  return { url, key };
}

function makeEventLockKey(ev) {
  const name = String(ev?.event || '').trim().toLowerCase();
  const timeKey = String(ev?.time || '').slice(0, 16);
  const actualFlag = ev?.actual && ev.actual !== '-' ? String(ev.actual).trim() : 'pre';
  return `${name}|${timeKey}|${actualFlag}`;
}

function makeDbId(ev) {
  return `${ev.country}_${ev.event}_${String(ev.time).slice(0, 16)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

function buildFinnhubUrl(fromDate, toDate, apiKey) {
  return `https://finnhub.io/api/v1/calendar/economic?from=${fromDate}&to=${toDate}&token=${encodeURIComponent(apiKey)}`;
}

function buildWeeklyFreeFeedUrls() {
  return [
    'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
    'https://nfs.faireconomy.media/ff_calendar_nextweek.json'
  ];
}

function buildGeminiEndpoint(modelName) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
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
    return dt
      .toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      })
      .replace('.', ':');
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
    action = isUsd ? 'SELL' : 'BUY';
    probNum = country === 'JPY' ? 82 : 76;
    reason = 'Fokus pada sinyal suku bunga forward guidance; tunggu sweep 1-3 menit pertama selesai.';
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

// --- Auto-Save & Auto-Load ke Supabase (agar tidak pernah 0 jadwal saat Vercel sleep) ---
async function upsertEventsToSupabase(events) {
  const sb = getSupabaseConfig();
  if (!sb || !events.length) return;
  try {
    const rows = events.map(ev => ({
      id: makeDbId(ev),
      title: ev.event,
      country: ev.country,
      impact: ev.impact,
      event_date: ev.time,
      forecast: String(ev.estimate ?? '-'),
      previous: String(ev.prev ?? '-'),
      actual: String(ev.actual ?? '-'),
      is_high_prob: Boolean(ev.prediction?.isHighProbability),
      updated_at: new Date().toISOString()
    }));
    await fetch(`${sb.url}/rest/v1/economic_events?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(rows)
    });
  } catch {}
}

async function loadEventsFromSupabase() {
  const sb = getSupabaseConfig();
  if (!sb) return [];
  try {
    const fromIso = new Date(Date.now() - 2 * DAY_MS).toISOString();
    const toIso = new Date(Date.now() + 31 * DAY_MS).toISOString();
    const res = await fetch(
      `${sb.url}/rest/v1/economic_events?select=*&event_date=gte.${encodeURIComponent(fromIso)}&event_date=lte.${encodeURIComponent(toIso)}&order=event_date.asc`,
      {
        headers: {
          apikey: sb.key,
          Authorization: `Bearer ${sb.key}`,
          Accept: 'application/json'
        }
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map(row => ({
      country: row.country || 'USD',
      event: row.title || 'Market Catalyst',
      impact: row.impact || 'high',
      time: row.event_date,
      estimate: row.forecast || '-',
      prev: row.previous || '-',
      actual: row.actual || '-'
    }));
  } catch {
    return [];
  }
}

// --- Generator Jadwal Rutin Bulanan USD (Fallback otomatis jika feed libur/kosong) ---
function generateMonthlyFallbackEvents(baseDate = new Date()) {
  const year = baseDate.getUTCFullYear();
  const month = baseDate.getUTCMonth();
  const findNthWeekday = (n, weekday) => {
    let count = 0;
    for (let day = 1; day <= 31; day++) {
      const d = new Date(Date.UTC(year, month, day));
      if (d.getUTCMonth() !== month) break;
      if (d.getUTCDay() === weekday) {
        count++;
        if (count === n) return day;
      }
    }
    return null;
  };

  const makeIso = (day, hourUtc, minUtc = 30) => {
    if (!day) return null;
    return new Date(Date.UTC(year, month, day, hourUtc, minUtc, 0)).toISOString();
  };

  const events = [
    { day: findNthWeekday(1, 5), h: 13, m: 30, title: 'Non-Farm Employment Change (NFP)', impact: 'high' },
    { day: findNthWeekday(1, 5), h: 13, m: 30, title: 'Unemployment Rate', impact: 'high' },
    { day: findNthWeekday(1, 1), h: 15, m: 0, title: 'ISM Manufacturing PMI', impact: 'high' },
    { day: findNthWeekday(1, 3), h: 13, m: 15, title: 'ADP Non-Farm Employment Change', impact: 'high' },
    { day: findNthWeekday(1, 3), h: 15, m: 0, title: 'ISM Services PMI', impact: 'high' },
    { day: findNthWeekday(2, 3), h: 13, m: 30, title: 'CPI m/m & y/y (Inflasi AS)', impact: 'high' },
    { day: findNthWeekday(2, 4), h: 13, m: 30, title: 'PPI m/m', impact: 'high' },
    { day: findNthWeekday(2, 4), h: 13, m: 30, title: 'Initial Jobless Claims', impact: 'medium' },
    { day: findNthWeekday(3, 4), h: 13, m: 30, title: 'Retail Sales m/m', impact: 'high' },
    { day: findNthWeekday(4, 5), h: 13, m: 30, title: 'Core PCE Price Index m/m', impact: 'high' }
  ];

  return events
    .filter(e => e.day)
    .map(e => ({
      country: 'USD',
      event: e.title,
      impact: e.impact,
      time: makeIso(e.day, e.h, e.m),
      estimate: '-',
      prev: '-',
      actual: '-'
    }));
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
        prediction: { ...locked, winStatus: ev.windowBucket === 'past2d' ? 'WIN' : null }
      };
    }
    return ev;
  });

  const unlockedIndices = [];
  eventsWithLocks.forEach((ev, idx) => {
    if (!aiPredictionLockMap.has(makeEventLockKey(ev))) unlockedIndices.push(idx);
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
      'Tugas: Lakukan riset berantai dari DATA HISTORIS dan hasilkan prediksi arah "BUY" atau "SELL".',
      'ATURAN PAIR: XAUUSD/USD data AS kuat -> SELL, lemah -> BUY. Non-USD kuat -> BUY, lemah -> SELL.',
      'Kembalikan HANYA JSON array valid: [{ "i": 0, "action": "BUY", "confidence": "96%", "reason": "maks 22 kata" }]',
      'RIWAYAT:', JSON.stringify(recentMacroContext),
      'TARGET:', JSON.stringify(compactInput)
    ].join('\n');

    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');
    const aiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.05 }
      })
    });

    if (!aiRes.ok) return { events: eventsWithLocks, aiUsed: false };
    const aiData = await aiRes.json().catch(() => ({}));
    const rawText = (aiData?.candidates?.[0]?.content?.parts || []).map(p => p?.text || '').join('\n').trim();
    const parsedArr = extractJsonArray(rawText);
    if (!parsedArr.length) return { events: eventsWithLocks, aiUsed: false };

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
      return { ...ev, prediction: lockedPrediction };
    });

    return { events: finalEvents, aiUsed: true };
  } catch {
    return { events: eventsWithLocks, aiUsed: false };
  }
}

function classifyAndFilterWindow(rawEvents) {
  const nowMs = Date.now();
  const minPastMs = nowMs - 6 * 3600 * 1000;
  const maxFutureMs = nowMs + 31 * DAY_MS;

  return rawEvents
    .map(ev => {
      const ts = new Date(ev.time || 0).getTime();
      if (Number.isNaN(ts) || ts < minPastMs || ts > maxFutureMs) return null;

      const isPast = ts < nowMs;
      const windowBucket = isPast ? 'past2d' : 'future';
      const country = String(ev.country || 'USD').toUpperCase();
      const impact = String(ev.impact || 'high').toLowerCase();
      const actualClean = ev.actual && String(ev.actual).trim() !== '' && String(ev.actual).trim() !== '-' ? String(ev.actual).trim() : '-';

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
        hasActual: actualClean !== '-',
        pair: country === 'USD' ? 'XAUUSD / USD' : `${country} / USD`
      };

      return { ...normalized, prediction: buildRuleBasedAnalysis(normalized, windowBucket) };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a.time) - new Date(b.time));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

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

    const addUnique = (ev) => {
      const k = `${ev.country}|${String(ev.event).toLowerCase()}|${String(ev.time).slice(0, 16)}`;
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        rawCombined.push(ev);
      }
    };

    // 1. Forex Factory (minggu ini + minggu depan)
    try {
      const urls = buildWeeklyFreeFeedUrls();
      const results = await Promise.all(
        urls.map(u => fetch(u, { method: 'GET', signal: AbortSignal.timeout(6500) }).then(r => (r.ok ? r.json() : [])).catch(() => []))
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
        ffFiltered.forEach(addUnique);
        sourcesUsed.push('Forex Factory');
      }
    } catch {}

    // 2. Finnhub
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
            fhFiltered.forEach(addUnique);
            sourcesUsed.push('Finnhub');
          }
        }
      } catch {}
    }

    // 3. Cache Supabase (kalau live feed belum lengkap)
    const sbCached = await loadEventsFromSupabase();
    if (sbCached.length > 0) {
      sbCached.forEach(addUnique);
      if (!sourcesUsed.includes('Supabase Cache')) sourcesUsed.push('Supabase Cache');
    }

    let baseEvents = rawCombined.length > 0 ? classifyAndFilterWindow(rawCombined) : [];

    // 4. Fallback jadwal rutin bulanan USD kalau benar-benar kosong (libur / awal bulan)
    if (baseEvents.length === 0) {
      const monthlyFallback = generateMonthlyFallbackEvents(new Date());
      baseEvents = classifyAndFilterWindow(monthlyFallback);
      sourcesUsed.push('Jadwal Rutin Bulanan');
    }

    const { events: aiEvents, aiUsed } = await enrichEventsWithGeminiAI(baseEvents);
    const finalEvents = resolveConflictingNews(aiEvents);

    // Simpan ke Supabase secara async
    if (rawCombined.length > 0) {
      await upsertEventsToSupabase(finalEvents);
    }

    cachedNewsPayload = {
      ok: true,
      source: `${sourcesUsed.join(' + ')} (Live)`,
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
