// api/webhook-lynk.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = req.body || {};

    const email = String(
      payload?.data?.message_data?.customer?.email ||
      payload?.data?.customer?.email ||
      payload?.customer?.email ||
      payload?.email ||
      ''
    ).trim().toLowerCase();

    if (!email) {
      return res.status(200).json({ ok: true, skipped: true, reason: 'Email tidak ditemukan di payload' });
    }

    const eventName = String(payload?.event || '').toLowerCase();
    const status = String(
      payload?.data?.message_action ||
      payload?.data?.status ||
      payload?.status ||
      ''
    ).toLowerCase();

    const isSuccess =
      !status ||
      status === 'success' ||
      status === 'paid' ||
      status === 'completed' ||
      eventName.includes('paid') ||
      eventName.includes('success');

    if (!isSuccess) {
      return res.status(200).json({ ok: true, skipped: true, reason: `Status bukan paid: ${status}` });
    }

    const rawText = JSON.stringify(payload).toLowerCase();
    const amount = Number(
      payload?.data?.message_data?.amount ||
      payload?.data?.amount ||
      payload?.amount ||
      0
    );

    let days = 30;
    let plan = '1_month';

    if (rawText.includes('vdxe0kd93ojd') || rawText.includes('3 bulan') || amount >= 25000) {
      days = 90;
      plan = '3_months';
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return res.status(500).json({ error: 'SUPABASE_URL / SUPABASE_KEY belum dipasang di Vercel' });
    }

    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    const sbRes = await fetch(`${supabaseUrl}/rest/v1/pro_users?on_conflict=email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify({
        email,
        is_pro: true,
        plan,
        pro_until: expiresAt,
        source: 'lynk.id',
        updated_at: new Date().toISOString()
      })
    });

    const sbData = await sbRes.json().catch(() => ({}));
    if (!sbRes.ok) {
      return res.status(500).json({ error: 'Gagal update Supabase', detail: sbData });
    }

    return res.status(200).json({
      ok: true,
      activated: true,
      email,
      plan,
      days,
      pro_until: expiresAt
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Error webhook Lynk.id' });
  }
}
