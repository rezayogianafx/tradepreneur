module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const email = String(req.query?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return res.status(200).json({ isPro: false, plan: 'trial', expiredAt: null });
  }

  const envVip = String(process.env.OWNER_VIP_EMAIL || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const LIFETIME_VIP_EMAILS = ['rezayogiana@gmail.com', ...envVip];

  if (LIFETIME_VIP_EMAILS.includes(email)) {
    return res.status(200).json({
      isPro: true,
      plan: 'Founding Member Lifetime',
      expires: 'Selamanya',
      expiredAt: null
    });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Env Supabase belum diset di Vercel' });
  }

  try {
    const r = await fetch(
      `${supabaseUrl}/rest/v1/preneur_subscriptions?email=eq.${encodeURIComponent(email)}&select=plan,is_pro,expired_at`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );

    if (!r.ok) {
      return res.status(500).json({ error: 'Gagal membaca status langganan' });
    }
    const rows = await r.json();
    const sub = Array.isArray(rows) ? rows[0] : null;
    if (!sub || !sub.is_pro) {
      return res.status(200).json({ isPro: false, plan: 'trial', expiredAt: null });
    }

    const isLifetime = sub.plan === 'lifetime';
    const isNotExpired = !sub.expired_at || new Date(sub.expired_at).getTime() > Date.now();
    const isPro = isLifetime || isNotExpired;

    return res.status(200).json({
      isPro,
      plan: isPro ? sub.plan : 'expired',
      expiredAt: sub.expired_at || null
    });
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
};
