import crypto from 'crypto';

const COOKIE_NAME = 'preneur_session';

function getSessionSecret() {
  return process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'fallback_dev_secret_change_me';
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(v.join('='));
  });
  return cookies;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) {
    throw new Error('SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diatur di Vercel');
  }
  return { url, key };
}

async function sbRequest(path, { method = 'GET', body = null, prefer = null } = {}) {
  const { url, key } = getSupabaseConfig();
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  };
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${url}/rest/v1${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : null
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg = typeof data === 'object' && data?.message ? data.message : `Supabase error (${res.status})`;
    throw new Error(msg);
  }

  return data;
}

export default async function handler(req, res) {
  try {
    // Wajib punya HttpOnly Session Cookie yang valid dari /api/auth
    const cookies = parseCookies(req);
    const session = verifySessionToken(cookies[COOKIE_NAME]);
    if (!session || !session.email) {
      return res.status(401).json({ error: 'Sesi login tidak valid. Silakan login ulang.' });
    }

    const sessionEmail = String(session.email).trim().toLowerCase();

    if (req.method === 'GET') {
      const rows = await sbRequest(
        `/preneur_user_data?select=payload&email=eq.${encodeURIComponent(sessionEmail)}&limit=1`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || row.payload === undefined || row.payload === null) {
        return res.status(200).json({ ok: true, data: null });
      }

      const data = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      return res.status(200).json({ ok: true, data });
    }

    if (req.method === 'POST') {
      const { data } = req.body || {};
      if (!data) {
        return res.status(400).json({ error: 'Data wajib diisi.' });
      }

      const nowIso = new Date().toISOString();
      await sbRequest('/preneur_user_data?on_conflict=email', {
        method: 'POST',
        body: {
          email: sessionEmail,
          payload: data,
          updated_at: nowIso
        },
        prefer: 'resolution=merge-duplicates,return=minimal'
      });

      return res.status(200).json({ ok: true, savedAt: nowIso });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Sync API Error:', err);
    return res.status(500).json({ error: 'Gagal sinkronisasi data.' });
  }
}
