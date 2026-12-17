async function kvRequest(path, method = 'GET', body = null) {
  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!kvUrl || !kvToken) throw new Error('Database KV/Redis belum terhubung di Vercel');

  const opts = {
    method,
    headers: { Authorization: `Bearer ${kvToken}` }
  };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(`${kvUrl}${path}`, opts);
  return r.json();
}

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const email = String(req.query.email || '').trim().toLowerCase();
      if (!email) return res.status(400).json({ error: 'Email wajib diisi.' });

      const r = await kvRequest(`/get/data:${encodeURIComponent(email)}`);
      if (r?.result) {
        const data = typeof r.result === 'string' ? JSON.parse(r.result) : r.result;
        return res.status(200).json({ ok: true, data });
      }
      return res.status(200).json({ ok: true, data: null });
    }

    if (req.method === 'POST') {
      const { email, data } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !data) {
        return res.status(400).json({ error: 'Email dan data wajib diisi.' });
      }

      await kvRequest(`/set/data:${encodeURIComponent(cleanEmail)}`, 'POST', JSON.stringify(data));
      return res.status(200).json({ ok: true, savedAt: new Date().toISOString() });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
