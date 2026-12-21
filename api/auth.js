import crypto from 'crypto';

function legacyHashPassword(password) {
  return crypto
    .createHash('sha256')
    .update(String(password) + '_preneur_salt_2026')
    .digest('hex');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return false;
  if (storedHash.startsWith('scrypt$')) {
    const [, salt, keyHex] = storedHash.split('$');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }
  // Kompatibel dengan akun lama (SHA-256)
  const legacyBuf = Buffer.from(legacyHashPassword(password), 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (legacyBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(legacyBuf, storedBuf);
}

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
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { action, id, name, username, email, oldEmail, identifier, password } = req.body || {};

    if (action === 'register') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanUser = String(username || '').trim().toLowerCase().replace(/\s+/g, '');
      const cleanName = String(name || '').trim();

      if (!cleanName || !cleanUser || !cleanEmail || !password) {
        return res.status(400).json({ error: 'Semua kolom wajib diisi.' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      }

      const existEmail = await sbRequest(
        `/preneur_users?select=id&email=eq.${encodeURIComponent(cleanEmail)}&limit=1`
      );
      if (Array.isArray(existEmail) && existEmail.length > 0) {
        return res.status(409).json({ error: 'Email sudah terdaftar.' });
      }

      const existUser = await sbRequest(
        `/preneur_users?select=id&username=eq.${encodeURIComponent(cleanUser)}&limit=1`
      );
      if (Array.isArray(existUser) && existUser.length > 0) {
        return res.status(409).json({ error: 'Username sudah dipakai.' });
      }

      const userRecord = {
        id: 'u_' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
        email: cleanEmail,
        username: cleanUser,
        name: cleanName,
        password_hash: hashPassword(password),
        created_at: new Date().toISOString()
      };

      const inserted = await sbRequest('/preneur_users', {
        method: 'POST',
        body: userRecord,
        prefer: 'return=representation'
      });

      const created = Array.isArray(inserted) ? inserted[0] : userRecord;

      return res.status(200).json({
        ok: true,
        user: {
          id: created.id,
          name: created.name,
          username: created.username,
          email: created.email
        }
      });
    }

    if (action === 'login') {
      const loginId = String(identifier || '').trim().toLowerCase();
      if (!loginId || !password) {
        return res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      }

      const filterCol = loginId.includes('@') ? 'email' : 'username';
      const rows = await sbRequest(
        `/preneur_users?select=id,name,username,email,password_hash&${filterCol}=eq.${encodeURIComponent(loginId)}&limit=1`
      );

      const userRow = Array.isArray(rows) ? rows[0] : null;
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        return res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
      }

      return res.status(200).json({
        ok: true,
        user: {
          id: userRow.id,
          name: userRow.name,
          username: userRow.username,
          email: userRow.email
        }
      });
    }

    if (action === 'update-profile') {
      const cleanName = String(name || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanOldEmail = String(oldEmail || '').trim().toLowerCase();
      const cleanId = String(id || '').trim();

      if (!cleanName || !cleanEmail) {
        return res.status(400).json({ error: 'Nama dan email wajib diisi.' });
      }
      if (!cleanId && !cleanOldEmail) {
        return res.status(400).json({ error: 'Identitas akun tidak ditemukan.' });
      }
      if (!password) {
        return res.status(401).json({ error: 'Masukkan kata sandi untuk mengubah profil.' });
      }

      const matchQuery = cleanId
        ? `id=eq.${encodeURIComponent(cleanId)}`
        : `email=eq.${encodeURIComponent(cleanOldEmail)}`;

      const existingRows = await sbRequest(
        `/preneur_users?select=id,password_hash&${matchQuery}&limit=1`
      );
      const targetUser = Array.isArray(existingRows) ? existingRows[0] : null;
      if (!targetUser || !verifyPassword(password, targetUser.password_hash)) {
        return res.status(401).json({ error: 'Verifikasi kata sandi gagal.' });
      }

      if (cleanEmail !== cleanOldEmail) {
        const existEmail = await sbRequest(
          `/preneur_users?select=id&email=eq.${encodeURIComponent(cleanEmail)}&limit=1`
        );
        if (Array.isArray(existEmail) && existEmail.length > 0 && existEmail[0].id !== targetUser.id) {
          return res.status(409).json({ error: 'Email sudah dipakai akun lain.' });
        }
      }

      const updated = await sbRequest(`/preneur_users?id=eq.${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        body: { name: cleanName, email: cleanEmail },
        prefer: 'return=representation'
      });

      const userRow = Array.isArray(updated) && updated.length > 0 ? updated[0] : null;
      return res.status(200).json({
        ok: true,
        user: {
          id: userRow.id,
          name: userRow.name,
          username: userRow.username,
          email: userRow.email
        }
      });
    }

    if (action === 'delete') {
      const cleanId = String(id || req.body?.userId || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();

      if (!cleanId && !cleanEmail) {
        return res.status(400).json({ error: 'Identitas akun tidak ditemukan.' });
      }
      if (!password) {
        return res.status(401).json({ error: 'Konfirmasi kata sandi wajib untuk menghapus akun.' });
      }

      const matchQuery = cleanId
        ? `id=eq.${encodeURIComponent(cleanId)}`
        : `email=eq.${encodeURIComponent(cleanEmail)}`;

      const existingRows = await sbRequest(
        `/preneur_users?select=id,email,password_hash&${matchQuery}&limit=1`
      );
      const targetUser = Array.isArray(existingRows) ? existingRows[0] : null;
      if (!targetUser || !verifyPassword(password, targetUser.password_hash)) {
        return res.status(401).json({ error: 'Kata sandi salah. Akun tidak dihapus.' });
      }

      try {
        await sbRequest(`/preneur_user_data?user_id=eq.${encodeURIComponent(targetUser.id)}`, {
          method: 'DELETE'
        });
      } catch {}

      try {
        if (targetUser.email) {
          await sbRequest(`/preneur_user_data?email=eq.${encodeURIComponent(targetUser.email)}`, {
            method: 'DELETE'
          });
        }
      } catch {}

      await sbRequest(`/preneur_users?id=eq.${encodeURIComponent(targetUser.id)}`, {
        method: 'DELETE'
      });

      return res.status(200).json({
        ok: true,
        message: 'Akun dan data berhasil dihapus permanen.'
      });
    }

    return res.status(400).json({ error: 'Action tidak valid.' });
  } catch (err) {
    console.error('Auth API Error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  }
}
