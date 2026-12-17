function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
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
    if (req.method === 'GET') {
      const email = String(req.query.email || '').trim().toLowerCase();
      if (!email) return res.status(400).json({ error: 'Email wajib diisi.' });

      const rows = await sbRequest(
        `/preneur_user_data?select=payload&email=eq.${encodeURIComponent(email)}&limit=1`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || row.payload === undefined || row.payload === null) {
        return res.status(200).json({ ok: true, data: null });
      }

      const data = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      return res.status(200).json({ ok: true, data });
    }

    if (req.method === 'POST') {
      const { email, data } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !data) {
        return res.status(400).json({ error: 'Email dan data wajib diisi.' });
      }

      const nowIso = new Date().toISOString();
      await sbRequest('/preneur_user_data?on_conflict=email', {
        method: 'POST',
        body: {
          email: cleanEmail,
          payload: data,
          updated_at: nowIso
        },
        prefer: 'resolution=merge-duplicates,return=minimal'
      });

      return res.status(200).json({ ok: true, savedAt: nowIso });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
