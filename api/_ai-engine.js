// api/_ai-engine.js
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const sbHeaders = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json'
};

// Limit harian per user (bebas kamu ubah)
const DAILY_LIMIT = {
  free: 5,
  pro: 30,
  lifetime: 100
};

// Durasi cache per timeframe (dalam detik)
const CACHE_TTL_SECONDS = {
  M1: 60,
  M3: 120,
  M5: 180,
  M15: 240,
  H1: 300,
  H4: 600,
  D1: 900
};

// 1. Cek status Pro + kuota harian user
async function checkAndConsumeQuota(emailRaw) {
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!email || !SUPABASE_URL || !SERVICE_KEY) {
    return { allowed: true, plan: 'guest', used: 0, limit: 5, remaining: 5 };
  }

  // Cek status langganan dari preneur_subscriptions
  let tier = 'free';
  try {
    const subRes = await fetch(
      `${SUPABASE_URL}/rest/v1/preneur_subscriptions?email=eq.${encodeURIComponent(email)}&select=plan,is_pro,status,expired_at&limit=1`,
      { headers: sbHeaders }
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

  const limit = DAILY_LIMIT[tier];

  // Cek pemakaian hari ini
  const today = new Date().toISOString().slice(0, 10);
  let currentUsed = 0;
  try {
    const uRes = await fetch(
      `${SUPABASE_URL}/rest/v1/preneur_ai_usage?email=eq.${encodeURIComponent(email)}&usage_date=eq.${today}&select=count&limit=1`,
      { headers: sbHeaders }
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
        : `Kuota harian Pro (${limit}x/hari) sudah tercapai. Reset otomatis besok 00:00 WIB.`
    };
  }

  // Tambah hitungan pemakaian
  let newUsed = currentUsed + 1;
  try {
    const incRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/increment_ai_usage`, {
      method: 'POST',
      headers: sbHeaders,
      body: JSON.stringify({ p_email: email })
    });
    if (incRes.ok) newUsed = Number(await incRes.json()) || newUsed;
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
async function getAnalysisCache(cacheKey) {
  if (!SUPABASE_URL || !SERVICE_KEY) return null;
  try {
    const nowIso = new Date().toISOString();
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/preneur_analysis_cache?cache_key=eq.${encodeURIComponent(cacheKey)}&expires_at=gt.${encodeURIComponent(nowIso)}&select=response_json&limit=1`,
      { headers: sbHeaders }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return rows?.[0]?.response_json || null;
  } catch {
    return null;
  }
}

// 3. Simpan cache analisa ke Supabase
async function setAnalysisCache(cacheKey, payload, timeframe = 'M15') {
  if (!SUPABASE_URL || !SERVICE_KEY || !payload?.ok) return;
  const ttl = CACHE_TTL_SECONDS[String(timeframe).toUpperCase()] || 180;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/preneur_analysis_cache?on_conflict=cache_key`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        cache_key: cacheKey,
        response_json: payload,
        created_at: new Date().toISOString(),
        expires_at: expiresAt
      })
    });
  } catch {}
}

// 4. Panggil Groq API (super cepat, untuk Live Chart non-gambar)
async function callGroqText({ systemPrompt, userPrompt }) {
  const keys = [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_2
  ].filter(Boolean);

  for (const apiKey of keys) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          temperature: 0.25,
          max_tokens: 700,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (text) return { text, provider: 'groq' };
    } catch {}
  }
  return null;
}

// 5. Panggil Gemini API dengan Multi-Key Rotation (untuk Screenshot / Fallback)
async function callGeminiWithRotation({ parts, model = 'gemini-2.5-flash' }) {
  const keys = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3
  ].filter(Boolean);

  let lastErr = 'No GEMINI_API_KEY configured';
  for (const apiKey of keys) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { temperature: 0.25 }
          })
        }
      );
      if (res.status === 429) {
        lastErr = 'Quota exceeded on key, rotating...';
        continue;
      }
      if (!res.ok) {
        lastErr = await res.text();
        continue;
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, provider: `gemini:${model}` };
    } catch (e) {
      lastErr = String(e?.message || e);
    }
  }
  throw new Error(lastErr);
}

// 6. Smart Router: Live Chart -> Groq dulu, Screenshot -> Gemini dulu
async function runSmartAI({ isImage, parts, systemPrompt, userPrompt }) {
  if (!isImage) {
    const groq = await callGroqText({ systemPrompt, userPrompt });
    if (groq) return groq;
  }
  return await callGeminiWithRotation({ parts });
}

module.exports = {
  checkAndConsumeQuota,
  getAnalysisCache,
  setAnalysisCache,
  runSmartAI
};
