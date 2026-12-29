// api/webhook-lynk.js
// Webhook Lynk.id -> Auto-Upgrade Preneur PRO (Supabase)

const PLAN_CONFIG = {
  lifetime: {
    label: 'Lifetime',
    addDays: null,
    keywords: ['lifetime', 'founding', 'permanen', 'selamanya'],
    productIds: []
  },
  '3months': {
    label: 'Pro (3 Bulan)',
    addDays: 90,
    keywords: ['3 bulan', '90 hari', 'tiga bulan', 'quarterly'],
    productIds: ['vdxe0kd93ojd']
  },
  '1month': {
    label: 'Pro',
    addDays: 30,
    keywords: ['1 bulan', '30 hari', 'satu bulan', 'monthly'],
    productIds: ['poxy64x0zdv0']
  }
};

function safeParseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function extractEmail(body, data) {
  const candidates = [
    data?.customer?.email,
    data?.buyer?.email,
    data?.customerEmail,
    data?.customer_email,
    data?.buyer_email,
    data?.email,
    body?.customer?.email,
    body?.buyer?.email,
    body?.customerEmail,
    body?.customer_email,
    body?.email
  ];

  for (const c of candidates) {
    const email = String(c || '').trim().toLowerCase();
    if (email && email.includes('@') && email.includes('.')) return email;
  }
  return '';
}

function extractAmount(body, data) {
  const candidates = [
    data?.totals?.grandTotal,
    data?.totals?.totalPrice,
    data?.totals?.customerPay,
    data?.totals?.subtotal,
    data?.amount,
    data?.totalAmount,
    data?.total_amount,
    data?.grossAmount,
    data?.gross_amount,
    data?.paymentAmount,
    data?.price,
    body?.amount
  ];

  for (const val of candidates) {
    const num = Number(val);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  return 0;
}

function detectPlan({ rawText, productName, amount }) {
  // 1. Cek kecocokan nama produk / kata kunci
  for (const [planKey, cfg] of Object.entries(PLAN_CONFIG)) {
    if (cfg.keywords.some((kw) => productName.includes(kw))) return planKey;
  }

  // 2. Cek kecocokan ID produk Lynk.id di seluruh payload
  for (const [planKey, cfg] of Object.entries(PLAN_CONFIG)) {
    if (cfg.productIds.some((id) => rawText.includes(id))) return planKey;
  }

  // 3. Fallback berdasarkan nominal (toleransi diskon/fee kecil)
  if (amount >= 35000) return 'lifetime';
  if (amount >= 20000) return '3months';
  if (amount >= 7000) return '1month';

  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = safeParseBody(req);
    console.log('[LYNK WEBHOOK RAW]', JSON.stringify(body));

    // Verifikasi token rahasia jika LYNK_WEBHOOK_TOKEN diisi di Vercel
    const expectedToken = String(process.env.LYNK_WEBHOOK_TOKEN || '').trim();
    if (expectedToken) {
      const authHeader = String(req.headers['authorization'] || '');
      const providedToken = String(
        req.query?.token ||
        req.headers['x-callback-token'] ||
        req.headers['x-webhook-token'] ||
        req.headers['x-lynk-token'] ||
        authHeader.replace(/^Bearer\s+/i, '') ||
        body?.token ||
        ''
      ).trim();

      if (providedToken !== expectedToken) {
        console.log('[LYNK WEBHOOK] 401 Token mismatch');
        return res.status(401).json({ error: 'Unauthorized webhook token' });
      }
    }

    const event = String(body?.event || body?.type || '').toLowerCase();
    const data = body?.data?.message_data || body?.data || body || {};
    const status = String(
      data?.status ||
      body?.data?.message_action ||
      body?.status ||
      ''
    ).toUpperCase();

    // Abaikan hanya event yang jelas negatif
    const negativeEvents = ['fail', 'expire', 'cancel', 'remind', 'refund'];
    const negativeStatuses = ['FAILED', 'EXPIRED', 'CANCELLED', 'CANCELED', 'REFUNDED'];

    if (
      negativeEvents.some((neg) => event.includes(neg)) ||
      negativeStatuses.includes(status)
    ) {
      console.log('[LYNK WEBHOOK] Ignored negative:', { event, status });
      return res.status(200).json({ ignored: true, event, status });
    }

    const email = extractEmail(body, data);
    if (!email) {
      console.log('[LYNK WEBHOOK] Ignored: email not found');
      return res.status(200).json({ ignored: true, reason: 'Email tidak ditemukan di payload' });
    }

    const amount = extractAmount(body, data);
    const rawText = JSON.stringify(body).toLowerCase();
    const firstItem = Array.isArray(data?.items) ? data.items[0] : null;
    const productName = String(
      firstItem?.title ||
      firstItem?.name ||
      data?.productName ||
      data?.product?.name ||
      data?.title ||
      data?.linkName ||
      data?.description ||
      ''
    ).toLowerCase();

    const reference = String(
      data?.refId ||
      data?.transactionId ||
      data?.orderId ||
      data?.id ||
      data?.reference ||
      `lynk_${email}_${Date.now()}`
    );

    const plan = detectPlan({ rawText, productName, amount });
    if (!plan) {
      console.log('[LYNK WEBHOOK] Ignored: plan mismatch', { email, amount, productName });
      return res.status(200).json({
        ignored: true,
        reason: 'Nominal/produk tidak cocok dengan paket Preneur PRO',
        amount,
        productName
      });
    }

    const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      console.error('[LYNK WEBHOOK] Missing Supabase env vars');
      return res.status(500).json({ error: 'SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diset' });
    }

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json'
    };

    // 0. Cegah proses ganda jika webhook terkirim ulang
    const orderCheckRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_orders?reference=eq.${encodeURIComponent(reference)}&select=reference`,
      { headers }
    );
    if (orderCheckRes.ok) {
      const existingOrders = await orderCheckRes.json();
      if (Array.isArray(existingOrders) && existingOrders.length > 0) {
        console.log('[LYNK WEBHOOK] Duplicate ignored:', reference);
        return res.status(200).json({ ok: true, duplicate: true, reference });
      }
    }

    // 1. Baca langganan lama untuk stacking & proteksi lifetime
    const subRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_subscriptions?email=eq.${encodeURIComponent(email)}&select=plan,expired_at`,
      { headers }
    );
    const existingSubs = subRes.ok ? await subRes.json() : [];
    const currentSub = Array.isArray(existingSubs) ? existingSubs[0] : null;

    let finalPlan = plan;
    let expiredAtIso = null;

    if (currentSub?.plan === 'lifetime' || plan === 'lifetime') {
      finalPlan = 'lifetime';
      expiredAtIso = null;
    } else {
      const addDays = PLAN_CONFIG[plan].addDays;
      const baseTime =
        currentSub?.expired_at && new Date(currentSub.expired_at).getTime() > Date.now()
          ? new Date(currentSub.expired_at).getTime()
          : Date.now();
      expiredAtIso = new Date(baseTime + addDays * 86400000).toISOString();
    }

    const nowIso = new Date().toISOString();

    // 2. Upsert ke preneur_subscriptions
    const upsertSubRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_subscriptions?on_conflict=email`,
      {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          email,
          plan: finalPlan,
          status: 'active',
          is_pro: true,
          expired_at: expiredAtIso,
          last_reference: reference,
          updated_at: nowIso
        })
      }
    );

    if (!upsertSubRes.ok) {
      const errTxt = await upsertSubRes.text();
      console.error('[LYNK WEBHOOK] Upsert preneur_subscriptions failed:', errTxt);
      return res.status(500).json({ error: 'Gagal update preneur_subscriptions', detail: errTxt });
    }

    // 3. Sinkronkan ke preneur_user_data.payload.subscription
    const userDataRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_user_data?email=eq.${encodeURIComponent(email)}&select=payload`,
      { headers }
    );
    if (userDataRes.ok) {
      const rows = await userDataRes.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const currentPayload =
          rows[0]?.payload && typeof rows[0].payload === 'object'
            ? rows[0].payload
            : {};
        const expiresDateOnly = expiredAtIso ? expiredAtIso.slice(0, 10) : null;
        const planLabel = PLAN_CONFIG[finalPlan].label;

        const updatedPayload = {
          ...currentPayload,
          subscription: {
            ...(currentPayload.subscription || {}),
            plan: planLabel,
            isPro: true,
            expires: expiresDateOnly
          }
        };

        await fetch(
          `${supabaseUrl}/rest/v1/preneur_user_data?email=eq.${encodeURIComponent(email)}`,
          {
            method: 'PATCH',
            headers: { ...headers, Prefer: 'return=minimal' },
            body: JSON.stringify({
              payload: updatedPayload,
              updated_at: nowIso
            })
          }
        );
      }
    }

    // 4. Catat ke preneur_orders
    await fetch(`${supabaseUrl}/rest/v1/preneur_orders?on_conflict=reference`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=ignore-duplicates' },
      body: JSON.stringify({
        reference,
        email,
        plan: finalPlan,
        amount: Math.round(amount),
        status: 'PAID',
        raw_event: event || status || 'paid'
      })
    });

    console.log('[LYNK WEBHOOK] SUCCESS:', { email, plan: finalPlan, expired_at: expiredAtIso, reference });
    return res.status(200).json({
      ok: true,
      email,
      plan: finalPlan,
      expired_at: expiredAtIso
    });
  } catch (err) {
    console.error('[LYNK WEBHOOK] CRASH:', err);
    return res.status(500).json({
      error: 'Internal server error',
      detail: String(err?.message || err)
    });
  }
};
