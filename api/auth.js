import crypto from 'crypto';

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password) + '_preneur_salt_2026').digest('hex');
}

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
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { action, name, username, email, identifier, password } = req.body || {};

    if (action === 'register') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanUser = String(username || '').trim().toLowerCase().replace(/\s+/g, '');
      const cleanName = String(name || '').trim();

      if (!cleanName || !cleanUser || !cleanEmail || !password) {
        return res.status(400).json({ error: 'Semua kolom wajib diisi.' });
      }

      const existEmail = await kvRequest(`/get/user:email:${encodeURIComponent(cleanEmail)}`);
      if (existEmail?.result) {
        return res.status(409).json({ error: 'Email sudah terdaftar.' });
      }

      const existUser = await kvRequest(`/get/user:name:${encodeURIComponent(cleanUser)}`);
      if (existUser?.result) {
        return res.status(409).json({ error: 'Username sudah dipakai.' });
      }

      const userObj = {
        id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: cleanName,
        username: cleanUser,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString()
      };

      const serialized = JSON.stringify(userObj);
      await kvRequest(`/set/user:email:${encodeURIComponent(cleanEmail)}`, 'POST', serialized);
      await kvRequest(`/set/user:name:${encodeURIComponent(cleanUser)}`, 'POST', cleanEmail);

      return res.status(200).json({
        ok: true,
        user: { id: userObj.id, name: userObj.name, username: userObj.username, email: userObj.email }
      });
    }

    if (action === 'login') {
      const id = String(identifier || '').trim().toLowerCase();
      if (!id || !password) {
        return res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      }

      let emailKey = id;
      if (!id.includes('@')) {
        const lookup = await kvRequest(`/get/user:name:${encodeURIComponent(id)}`);
        if (!lookup?.result) {
          return res.status(401).json({ error: 'Username tidak ditemukan.' });
        }
        emailKey = typeof lookup.result === 'string' ? lookup.result.replace(/^"|"$/g, '') : lookup.result;
      }

      const uRes = await kvRequest(`/get/user:email:${encodeURIComponent(emailKey)}`);
      if (!uRes?.result) {
        return res.status(401).json({ error: 'Akun tidak ditemukan.' });
      }

      const userObj = typeof uRes.result === 'string' ? JSON.parse(uRes.result) : uRes.result;
      if (userObj.passwordHash !== hashPassword(password)) {
        return res.status(401).json({ error: 'Kata sandi salah.' });
      }

      return res.status(200).json({
        ok: true,
        user: { id: userObj.id, name: userObj.name, username: userObj.username, email: userObj.email }
      });
    }

    return res.status(400).json({ error: 'Action tidak valid.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
