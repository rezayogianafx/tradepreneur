import crypto from 'crypto';

// --- Konfigurasi Rate Limiter (Gratis, In-Memory) ---
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const MAX_ATTEMPTS = 10;
const attemptStore = new Map();

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(key) {
  const now = Date.now();
  const entry = attemptStore.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, count: entry.count, resetAt: entry.resetAt };
  }
  return { allowed: true, count: entry.count, resetAt: entry.resetAt };
}

function recordFailedAttempt(key) {
  const now = Date.now();
  const entry = attemptStore.get(key);
  if (!entry || now > entry.resetAt) {
    attemptStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
    attemptStore.set(key, entry);
  }
}

function clearRateLimit(key) {
  attemptStore.delete(key);
}

// --- Konfigurasi Signed HttpOnly Session Cookie ---
const COOKIE_NAME = 'preneur_session';
const RESET_COOKIE_NAME = 'preneur_reset';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 hari
const RESET_MAX_AGE_SEC = 15 * 60; // 15 menit

function getSessionSecret() {
  return process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'fallback_dev_secret_change_me';
}

function signSessionToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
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

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(v.join('='));
  });
  return cookies;
}

function appendCookie(res, cookieStr) {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieStr]);
  }
}

function setSessionCookie(res, user) {
  const payload = {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    exp: Date.now() + SESSION_MAX_AGE_SEC * 1000
  };
  const token = signSessionToken(payload);
  appendCookie(
    res,
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}`
  );
}

function clearSessionCookie(res) {
  appendCookie(
    res,
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`
  );
}

function setResetCookie(res, { email, codeHash }) {
  const payload = {
    email,
    codeHash,
    exp: Date.now() + RESET_MAX_AGE_SEC * 1000
  };
  const token = signSessionToken(payload);
  appendCookie(
    res,
    `${RESET_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${RESET_MAX_AGE_SEC}`
  );
}

function clearResetCookie(res) {
  appendCookie(
    res,
    `${RESET_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`
  );
}

// --- Hashing Password (scrypt + Kompatibel Mundur SHA-256) ---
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
  const legacyBuf = Buffer.from(legacyHashPassword(password), 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (legacyBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(legacyBuf, storedBuf);
}

function hashOtpCode(email, code) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${String(email).toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

// --- Helper Kirim Email Kode Verifikasi via Gmail SMTP (SSL Port 465) ---
async function sendResetOtpEmail(toEmail, code, userName = 'Trader') {
  const { default: nodemailer } = await import('nodemailer');
  const gmailUser = String(process.env.GMAIL_USER || '').trim();
  const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');

  if (!gmailUser || !gmailPass) {
    throw new Error('GMAIL_USER atau GMAIL_APP_PASSWORD belum diatur di Environment Variables Vercel.');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailPass
    }
  });

  await transporter.sendMail({
    from: `"Preneur Security" <${gmailUser}>`,
    to: toEmail,
    subject: `${code} adalah kode reset kata sandi Preneur kamu`,
    text: `Halo ${userName},\n\nKode verifikasi reset kata sandi akun Preneur kamu adalah: ${code}\nKode ini berlaku selama 15 menit.\n\nJika kamu tidak meminta reset kata sandi, abaikan email ini.`,
    html: `
      <div style="font-family:Arial,sans-serif;background:#0b120e;color:#f8fafc;padding:24px;border-radius:12px;max-width:460px;margin:auto;border:1px solid #163322;">
        <h2 style="color:#00FF88;margin:0 0 8px;">PRENEUR</h2>
        <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px;">Halo <b>${userName}</b>, berikut kode verifikasi untuk reset kata sandi akun kamu:</p>
        <div style="font-size:28px;font-weight:bold;letter-spacing:8px;text-align:center;background:#111d16;color:#00FF88;padding:16px;border-radius:8px;border:1px solid #00FF88;">
          ${code}
        </div>
        <p style="margin:16px 0 0;color:#94a3b8;font-size:12px;">Kode berlaku selama <b>15 menit</b>. Jangan bagikan kode ini kepada siapa pun.</p>
      </div>
    `
  });
}

// --- Helper Supabase ---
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

  const ip = getClientIp(req);

  try {
    const { action, id, name, username, email, oldEmail, identifier, password, code, newPassword } = req.body || {};

    // Cek sesi dari HttpOnly Cookie
    if (action === 'me') {
      const cookies = parseCookies(req);
      const session = verifySessionToken(cookies[COOKIE_NAME]);
      if (!session) {
        return res.status(401).json({ error: 'Sesi tidak valid atau sudah berakhir.' });
      }
      return res.status(200).json({
        ok: true,
        user: {
          id: session.id,
          name: session.name,
          username: session.username,
          email: session.email
        }
      });
    }

    // Logout & hapus HttpOnly Cookie
    if (action === 'logout') {
      clearSessionCookie(res);
      return res.status(200).json({ ok: true });
    }

    // --- LUPA SANDI: Kirim kode 6 digit ke Gmail ---
    if (action === 'forgot-password') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const rlKey = `forgot:${ip}:${cleanEmail}`;
      const rl = checkRateLimit(rlKey);
      if (!rl.allowed) {
        return res.status(429).json({ error: 'Terlalu banyak permintaan kode reset. Coba lagi 15 menit.' });
      }

      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      }

      const rows = await sbRequest(
        `/preneur_users?select=id,name,email&email=eq.${encodeURIComponent(cleanEmail)}&limit=1`
      );
      const userRow = Array.isArray(rows) ? rows[0] : null;
      if (!userRow) {
        recordFailedAttempt(rlKey);
        return res.status(404).json({ error: 'Email tidak ditemukan di sistem.' });
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const codeHash = hashOtpCode(cleanEmail, otpCode);

      await sendResetOtpEmail(cleanEmail, otpCode, userRow.name || 'Trader');
      setResetCookie(res, { email: cleanEmail, codeHash });
      recordFailedAttempt(rlKey);

      return res.status(200).json({
        ok: true,
        message: 'Kode verifikasi 6 digit sudah dikirim ke email kamu. Cek Inbox atau Spam.'
      });
    }

    // --- RESET SANDI: Verifikasi kode 6 digit & ganti password ---
    if (action === 'reset-password') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();
      const finalNewPass = String(newPassword || password || '');
      const rlKey = `reset:${ip}:${cleanEmail}`;
      const rl = checkRateLimit(rlKey);
      if (!rl.allowed) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan reset. Coba lagi 15 menit.' });
      }

      if (!cleanEmail || !cleanCode || !finalNewPass) {
        return res.status(400).json({ error: 'Email, kode verifikasi, dan kata sandi baru wajib diisi.' });
      }
      if (finalNewPass.length < 6) {
        return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      }

      const cookies = parseCookies(req);
      const resetSession = verifySessionToken(cookies[RESET_COOKIE_NAME]);
      if (!resetSession || resetSession.email !== cleanEmail) {
        recordFailedAttempt(rlKey);
        return res.status(400).json({ error: 'Sesi kode reset tidak valid atau sudah kedaluwarsa. Minta kode baru.' });
      }

      const expectedHashBuf = Buffer.from(resetSession.codeHash, 'hex');
      const inputHashBuf = Buffer.from(hashOtpCode(cleanEmail, cleanCode), 'hex');
      if (expectedHashBuf.length !== inputHashBuf.length || !crypto.timingSafeEqual(expectedHashBuf, inputHashBuf)) {
        recordFailedAttempt(rlKey);
        return res.status(401).json({ error: 'Kode verifikasi salah.' });
      }

      const rows = await sbRequest(
        `/preneur_users?select=id&email=eq.${encodeURIComponent(cleanEmail)}&limit=1`
      );
      const targetUser = Array.isArray(rows) ? rows[0] : null;
      if (!targetUser) {
        return res.status(404).json({ error: 'Akun tidak ditemukan.' });
      }

      await sbRequest(`/preneur_users?id=eq.${encodeURIComponent(targetUser.id)}`, {
        method: 'PATCH',
        body: { password_hash: hashPassword(finalNewPass) }
      });

      clearResetCookie(res);
      clearRateLimit(rlKey);

      return res.status(200).json({
        ok: true,
        message: 'Kata sandi berhasil direset! Silakan login dengan kata sandi baru.'
      });
    }

    if (action === 'register') {
      const rlKey = `reg:${ip}`;
      const rl = checkRateLimit(rlKey);
      if (!rl.allowed) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
      }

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
        recordFailedAttempt(rlKey);
        return res.status(409).json({ error: 'Email sudah terdaftar.' });
      }

      const existUser = await sbRequest(
        `/preneur_users?select=id&username=eq.${encodeURIComponent(cleanUser)}&limit=1`
      );
      if (Array.isArray(existUser) && existUser.length > 0) {
        recordFailedAttempt(rlKey);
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
      const userObj = {
        id: created.id,
        name: created.name,
        username: created.username,
        email: created.email
      };

      clearRateLimit(rlKey);
      setSessionCookie(res, userObj);

      return res.status(200).json({ ok: true, user: userObj });
    }

    if (action === 'login') {
      const loginId = String(identifier || '').trim().toLowerCase();
      const rlKey = `login:${ip}:${loginId}`;
      const rl = checkRateLimit(rlKey);
      if (!rl.allowed) {
        return res.status(429).json({ error: 'Terlalu banyak percobaan login gagal. Coba lagi 15 menit.' });
      }

      if (!loginId || !password) {
        return res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' });
      }

      const filterCol = loginId.includes('@') ? 'email' : 'username';
      const rows = await sbRequest(
        `/preneur_users?select=id,name,username,email,password_hash&${filterCol}=eq.${encodeURIComponent(loginId)}&limit=1`
      );

      const userRow = Array.isArray(rows) ? rows[0] : null;
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        recordFailedAttempt(rlKey);
        return res.status(401).json({ error: 'Username/email atau kata sandi salah.' });
      }

      const userObj = {
        id: userRow.id,
        name: userRow.name,
        username: userRow.username,
        email: userRow.email
      };

      clearRateLimit(rlKey);
      setSessionCookie(res, userObj);

      return res.status(200).json({ ok: true, user: userObj });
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
      const userObj = {
        id: userRow.id,
        name: userRow.name,
        username: userRow.username,
        email: userRow.email
      };

      setSessionCookie(res, userObj);
      return res.status(200).json({ ok: true, user: userObj });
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

      clearSessionCookie(res);
      return res.status(200).json({
        ok: true,
        message: 'Akun dan data berhasil dihapus permanen.'
      });
    }

    return res.status(400).json({ error: 'Action tidak valid.' });
  } catch (err) {
    console.error('Auth API Error:', err);
    return res.status(500).json({ error: err?.message || 'Terjadi kesalahan pada server.' });
  }
}
