// api/_ai-engine.js — Preneur Smart AI Engine (Anti-Invalid URL, Timeout Safe & 4-Zone Sniper Ready)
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

// 1. Cek status Pro + kuota harian user (reset tepat 00:00 WIB)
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

// 2. Baca cache analisa dari Supabase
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

// 3. Simpan cache analisa ke Supabase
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

// 4. Panggil Groq API (super cepat, JSON mode aktif, multi-key rotation, max_tokens 1200)
async function callGroqText({ systemPrompt, userPrompt }) {
  const keys = [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_2,
    process.env.GROK_API_KEY
  ].map(k => String(k || '').trim()).filter(Boolean);

  if (keys.length === 0) return null;

  const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  const url = buildGroqEndpoint();

  for (const apiKey of keys) {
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
            max_tokens: 1200,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ]
          })
        },
        12000
      );

      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (text) return { text, provider: `groq:${model}` };
    } catch {}
  }
  return null;
}

// 5. Panggil Gemini API dengan Multi-Key Rotation (untuk Screenshot / Fallback)
async function callGeminiWithRotation({ parts, systemPrompt, model = 'gemini-2.5-flash' }) {
  const keys = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3
  ].map(k => String(k || '').trim()).filter(Boolean);

  if (keys.length === 0) {
    throw new Error('Tidak ada GEMINI_API_KEY yang aktif di Vercel');
  }

  let lastErr = 'Gemini gagal merespons';
  for (const apiKey of keys) {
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
        lastErr = 'Quota exceeded on key, rotating...';
        continue;
      }
      if (!res.ok) {
        lastErr = (await res.text().catch(() => '')).slice(0, 180) || `HTTP ${res.status}`;
        continue;
      }

      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, provider: `gemini:${model}` };
    } catch (e) {
      lastErr = e?.name === 'AbortError' ? 'Gemini Timeout' : String(e?.message || e);
    }
  }
  throw new Error(lastErr);
}

// 6. Smart AI Router: Live Chart -> Groq dulu, Screenshot / Fallback -> Gemini Multi-Key
export async function runSmartAI({ isImage, parts, systemPrompt, userPrompt }) {
  if (!isImage) {
    const groq = await callGroqText({ systemPrompt, userPrompt });
    if (groq) return groq;
  }
  return await callGeminiWithRotation({ parts, systemPrompt });
}

const aiEngine = {
  checkAndConsumeQuota,
  getAnalysisCache,
  setAnalysisCache,
  runSmartAI
};

export default aiEngine;
