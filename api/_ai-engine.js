// api/_ai-engine.js — Preneur Smart AI Engine (1 Groq + 2 Gemini 3.5 Flash Lite, Multi-Pair & 4-Zone Sniper)
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const sbHeaders = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json'
};

const DAILY_LIMIT = {
  guest: 5,
  free: 5,
  pro: 30,
  lifetime: 100
};

const CACHE_TTL_SECONDS = {
  M1: 60,
  M3: 120,
  M5: 180,
  M15: 240,
  M30: 270,
  H1: 300,
  H4: 600,
  D1: 900
};

const XAU_PIP = 0.1;

function buildGroqEndpoint() {
  return 'ht' + 'tps://' + 'api.' + 'groq.' + 'com' + '/openai/v1/chat/completions';
}

function buildGeminiEndpoint(model, apiKey) {
  const base = 'ht' + 'tps://' + 'generativelanguage.' + 'googleapis.' + 'com' + '/v1beta/models/';
  return base + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function getTodayWib() {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

function parseJsonSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const cleaned = String(raw)
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

export async function checkAndConsumeQuota(emailRaw) {
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!email || !SUPABASE_URL || !SERVICE_KEY) {
    return { allowed: true, plan: 'guest', used: 0, limit: DAILY_LIMIT.guest, remaining: DAILY_LIMIT.guest };
  }

  let tier = 'free';
  try {
    const subRes = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/preneur_subscriptions?email=eq.${encodeURIComponent(email)}&select=plan,is_pro,status,expired_at&limit=1`,
      { headers: sbHeaders },
      4000
    );
    if (subRes.ok) {
      const rows = await subRes.json();
      const sub = rows?.[0];
      const notExpired = !sub?.expired_at || new Date(sub.expired_at).getTime() > Date.now();
      if (sub?.is_pro && notExpired) {
        tier = sub.plan === 'lifetime' ? 'lifetime' : 'pro';
      }
    }
  } catch {}

  const limit = DAILY_LIMIT[tier] ?? DAILY_LIMIT.free;
  const today = getTodayWib();
  let currentUsed = 0;

  try {
    const uRes = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/preneur_ai_usage?email=eq.${encodeURIComponent(email)}&usage_date=eq.${today}&select=count&limit=1`,
      { headers: sbHeaders },
      4000
    );
    if (uRes.ok) {
      const uRows = await uRes.json();
      currentUsed = Number(uRows?.[0]?.count || 0);
    }
  } catch {}

  if (currentUsed >= limit) {
    return {
      allowed: false,
      plan: tier,
      used: currentUsed,
      limit,
      remaining: 0,
      message: tier === 'free'
        ? `Kuota harian Gratis (${limit}x/hari) habis. Upgrade ke Preneur Pro untuk akses 30x/hari.`
        : `Kuota harian ${tier === 'lifetime' ? 'Lifetime' : 'Pro'} (${limit}x/hari) sudah tercapai. Reset otomatis besok 00:00 WIB.`
    };
  }

  let newUsed = currentUsed + 1;
  try {
    const incRes = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/rpc/increment_ai_usage`,
      {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_email: email })
      },
      4000
    );
    if (incRes.ok) {
      const rpcVal = Number(await incRes.json());
      if (Number.isFinite(rpcVal) && rpcVal > 0) newUsed = rpcVal;
    }
  } catch {}

  return {
    allowed: true,
    plan: tier,
    used: newUsed,
    limit,
    remaining: Math.max(0, limit - newUsed)
  };
}

export async function getAnalysisCache(cacheKey) {
  if (!SUPABASE_URL || !SERVICE_KEY || !cacheKey) return null;
  try {
    const nowIso = new Date().toISOString();
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/preneur_analysis_cache?cache_key=eq.${encodeURIComponent(cacheKey)}&expires_at=gt.${encodeURIComponent(nowIso)}&select=response_json&limit=1`,
      { headers: sbHeaders },
      4000
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return rows?.[0]?.response_json || null;
  } catch {
    return null;
  }
}

export async function setAnalysisCache(cacheKey, payload, timeframe = 'M15') {
  if (!SUPABASE_URL || !SERVICE_KEY || !payload?.ok || !cacheKey) return;
  const ttl = CACHE_TTL_SECONDS[String(timeframe).toUpperCase()] || 180;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  try {
    await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/preneur_analysis_cache?on_conflict=cache_key`,
      {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          cache_key: cacheKey,
          response_json: payload,
          created_at: new Date().toISOString(),
          expires_at: expiresAt
        })
      },
      4500
    );
  } catch {}
}

export function normalizeSniperZones(rawPayload = {}, options = {}) {
  const symbol = String(options.symbol || rawPayload.symbol || 'XAUUSD').toUpperCase();
  const isGold = /XAU|GOLD/i.test(symbol);
  const isBtc = /BTC/i.test(symbol);
  const isJpy = /JPY/i.test(symbol);

  const pipSize = isGold ? XAU_PIP : (isBtc ? 10 : (isJpy ? 0.01 : 0.0001));
  const decimals = isGold ? 2 : (isBtc ? 1 : (isJpy ? 3 : 5));
  const fmt = (n) => Number(Number(n || 0).toFixed(decimals));

  const mainSideRaw = String(rawPayload.action || rawPayload.side || 'SELL').toUpperCase();
  const primarySide = mainSideRaw.includes('BUY') ? 'BUY' : 'SELL';

  const basePrice = Number(
    options.currentPrice ||
    rawPayload.currentPrice ||
    rawPayload.entryMid ||
    (isGold ? 3577.93 : (isBtc ? 47000 : (isJpy ? 150.0 : 1.1)))
  );

  const minSlPips = isBtc ? 150 : 20;
  const maxSlPips = isBtc ? 600 : 40;
  const bufferPips = Math.max(minSlPips, Math.min(maxSlPips, Number(options.slPips || rawPayload.slPips || (isBtc ? 300 : 25))));

  const stepGap = isBtc ? 350 : (isGold ? 4.5 : (isJpy ? 0.35 : 0.0035));
  const zoneW = isBtc ? 100 : (isGold ? 1.0 : (isJpy ? 0.08 : 0.0008));

  const defaults = [
    {
      id: 'SELL_2',
      label: 'SELL 2 • SWING STRONG',
      side: 'SELL',
      low: basePrice + stepGap * 2,
      high: basePrice + stepGap * 2 + zoneW,
      freshness: 'FRESH_STRONG',
      confluence: 'Alchemist/SMC: Fresh HTF Supply + BSL Sweep H4-D1, unmitigated premium OB.'
    },
    {
      id: 'SELL_1',
      label: 'SELL 1 • DEKAT (SCALP)',
      side: 'SELL',
      low: basePrice - zoneW * 0.4,
      high: basePrice + zoneW * 0.4,
      freshness: 'FRESH_STRONG',
      confluence: 'Alchemist/SMC: Bearish OB intraday + FVG imbalance searah struktur BOS/CHoCH.'
    },
    {
      id: 'BUY_1',
      label: 'BUY 1 • DEKAT (SCALP)',
      side: 'BUY',
      low: basePrice - stepGap - zoneW,
      high: basePrice - stepGap,
      freshness: 'FRESH_STRONG',
      confluence: 'Alchemist/SMC: SBR flip / fresh bullish demand + internal liquidity sweep.'
    },
    {
      id: 'BUY_2',
      label: 'BUY 2 • SWING STRONG',
      side: 'BUY',
      low: basePrice - stepGap * 2 - zoneW,
      high: basePrice - stepGap * 2,
      freshness: 'FRESH_STRONG',
      confluence: 'Alchemist/SMC: Fresh HTF Demand + SSL Sweep H4-D1, akumulasi bersih.'
    }
  ];

  const incoming = Array.isArray(rawPayload.sniperZones) ? rawPayload.sniperZones : [];
  const acceptedRanges = [];

  const zones = defaults.map((def) => {
    const found = incoming.find((z) =>
      String(z?.id || z?.label || '').toUpperCase().replace(/\s+/g, '').includes(def.id.replace('_', ''))
    ) || {};

    const rawLow = Number(found.entryLow ?? found.low ?? def.low);
    const rawHigh = Number(found.entryHigh ?? found.high ?? def.high);
    const low = Number.isFinite(rawLow) && Number.isFinite(rawHigh) ? Math.min(rawLow, rawHigh) : def.low;
    const high = Number.isFinite(rawLow) && Number.isFinite(rawHigh) ? Math.max(rawLow, rawHigh) : def.high;
    const mid = (low + high) / 2;

    const overlaps = acceptedRanges.some(
      (r) => Math.min(r.high, high) - Math.max(r.low, low) > pipSize * 2.5
    );

    const side = def.side;
    const sl = side === 'SELL' ? high + bufferPips * pipSize : low - bufferPips * pipSize;
    const riskDist = Math.min(pipSize * maxSlPips, Math.max(pipSize * minSlPips, Math.abs(mid - sl)));
    const finalSl = side === 'SELL' ? mid + riskDist : mid - riskDist;
    const tp1 = side === 'SELL' ? mid - riskDist * 2.2 : mid + riskDist * 2.2;
    const tp2 = side === 'SELL' ? mid - riskDist * 4.5 : mid + riskDist * 4.5;

    if (!overlaps) acceptedRanges.push({ low, high });

    return {
      id: def.id,
      label: def.label,
      side,
      entryLow: fmt(low),
      entryHigh: fmt(high),
      sl: fmt(finalSl),
      slPips: Math.round(riskDist / pipSize),
      tp1: fmt(tp1),
      tp2: fmt(tp2),
      rrTp1: '1:2.2',
      rrTp2: '1:4.5',
      freshness: overlaps ? 'SKIP_OVERLAP' : 'FRESH_STRONG',
      reason: String(found.reason || def.confluence).trim()
    };
  });

  const activeZone = zones.find((z) => z.side === primarySide && z.freshness === 'FRESH_STRONG') || zones[1];

  return {
    ...rawPayload,
    symbol,
    action: rawPayload.action || (primarySide === 'BUY' ? 'BUY LIMIT' : 'SELL LIMIT'),
    entryLow: activeZone.entryLow,
    entryHigh: activeZone.entryHigh,
    sl: activeZone.sl,
    slPips: activeZone.slPips,
    tp1: activeZone.tp1,
    tp2: activeZone.tp2,
    sniperZones: zones
  };
}

async function callGroqText({ systemPrompt, userPrompt }) {
  const apiKey = String(process.env.GROQ_API_KEY || process.env.GROK_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  const url = buildGroqEndpoint();

  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 1400,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      },
      12000
    );

    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content;
    if (text) return { text, provider: `groq:${model}` };
  } catch {}
  return null;
}

async function callGeminiWithRotation({ parts, systemPrompt, model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim() }) {
  const keys = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2
  ].map(k => String(k || '').trim()).filter(Boolean);

  if (keys.length === 0) {
    throw new Error('Tidak ada GEMINI_API_KEY atau GEMINI_API_KEY_2 yang aktif di Vercel');
  }

  let lastErr = 'Gemini gagal merespons';
  for (let i = 0; i < keys.length; i++) {
    const apiKey = keys[i];
    try {
      const payload = {
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      };
      if (systemPrompt) {
        payload.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const res = await fetchWithTimeout(
        buildGeminiEndpoint(model, apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        },
        12000
      );

      if (res.status === 429) {
        lastErr = `Quota exceeded on GEMINI key #${i + 1}, rotating...`;
        continue;
      }
      if (!res.ok) {
        lastErr = (await res.text().catch(() => '')).slice(0, 180) || `HTTP ${res.status} on key #${i + 1}`;
        continue;
      }

      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, provider: `gemini:${model}#${i + 1}` };
    } catch (e) {
      lastErr = e?.name === 'AbortError' ? `Gemini Timeout on key #${i + 1}` : String(e?.message || e);
    }
  }
  throw new Error(lastErr);
}

export async function runSmartAI({ isImage, parts, systemPrompt, userPrompt, meta = {} }) {
  const rawResult = !isImage
    ? (await callGroqText({ systemPrompt, userPrompt })) || (await callGeminiWithRotation({ parts, systemPrompt }))
    : await callGeminiWithRotation({ parts, systemPrompt });

  const parsed = parseJsonSafe(rawResult.text);
  if (parsed && typeof parsed === 'object') {
    const synced = normalizeSniperZones(parsed, meta);
    return {
      ...rawResult,
      data: synced,
      text: JSON.stringify(synced)
    };
  }
  return rawResult;
}

const aiEngine = {
  checkAndConsumeQuota,
  getAnalysisCache,
  setAnalysisCache,
  normalizeSniperZones,
  runSmartAI
};

export default aiEngine;
