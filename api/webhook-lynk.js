// api/webhook-lynk.js
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string'
      ? JSON.parse(req.body || '{}')
      : (req.body || {});

    // Verifikasi token rahasia jika LYNK_WEBHOOK_TOKEN diisi di Vercel
    const expectedToken = process.env.LYNK_WEBHOOK_TOKEN;
    if (expectedToken) {
      const authHeader = String(req.headers['authorization'] || '');
      const providedToken =
        req.query?.token ||
        req.headers['x-callback-token'] ||
        req.headers['x-webhook-token'] ||
        req.headers['x-lynk-token'] ||
        authHeader.replace(/^Bearer\s+/i, '') ||
        body?.token;

      if (providedToken !== expectedToken) {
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

    // Abaikan event non-sukses
    const isNegative =
      event.includes('fail') ||
      event.includes('expire') ||
      event.includes('cancel') ||
      event.includes('remind') ||
      event.includes('refund');
    if (isNegative) {
      return res.status(200).json({ ignored: true, event });
    }

    const eventLooksPaid =
      !event ||
      event.includes('received') ||
      event.includes('paid') ||
      event.includes('success') ||
      event.includes('settled') ||
      event.includes('complete') ||
      event.includes('order');
    const statusLooksPaid = [
      '', 'PAID', 'SUCCESS', 'SETTLED', 'COMPLETED', 'BERHASIL', 'LUNAS'
    ].includes(status);

    if (!eventLooksPaid || !statusLooksPaid) {
      return res.status(200).json({ ignored: true, event, status });
    }

    const email = String(
      data?.customer?.email ||
      data?.customerEmail ||
      data?.email ||
      body?.customer?.email ||
      body?.customerEmail ||
      body?.email ||
      ''
    ).trim().toLowerCase();

    if (!email || !email.includes('@')) {
      return res.status(200).json({ ignored: true, reason: 'Email tidak ditemukan di payload' });
    }

    const amount = Number(
      data?.totals?.grandTotal ??
      data?.totals?.totalPrice ??
      data?.totals?.customerPay ??
      data?.amount ??
      data?.totalAmount ??
      data?.grossAmount ??
      data?.paymentAmount ??
      body?.amount ??
      0
    );

    const rawText = JSON.stringify(body).toLowerCase();
    const firstItem = Array.isArray(data?.items) ? data.items[0] : null;
    const productName = String(
      firstItem?.title ||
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

    // Deteksi paket: produk 3 bulan (vdxe0kd93ojd) vs 1 bulan (poxy64x0zdv0)
    let plan = null;
    let addDays = 0;

    if (
      productName.includes('lifetime') ||
      productName.includes('founding') ||
      productName.includes('permanen')
    ) {
      plan = 'lifetime';
    } else if (
      rawText.includes('vdxe0kd93ojd') ||
      productName.includes('3 bulan') ||
      productName.includes('90 hari')
    ) {
      plan = '3months';
      addDays = 90;
    } else if (
      rawText.includes('poxy64x0zdv0') ||
      productName.includes('1 bulan') ||
      productName.includes('30 hari')
    ) {
      plan = '1month';
      addDays = 30;
    } else if (amount >= 35000) {
      plan = 'lifetime';
    } else if (amount >= 22000) {
      plan = '3months';
      addDays = 90;
    } else if (amount >= 8500) {
      plan = '1month';
      addDays = 30;
    }

    if (!plan) {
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
      return res.status(500).json({ error: 'SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diset' });
    }

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json'
    };

    // Cegah proses ganda jika webhook terkirim ulang
    const orderCheckRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_orders?reference=eq.${encodeURIComponent(reference)}&select=reference`,
      { headers }
    );
    if (orderCheckRes.ok) {
      const existingOrders = await orderCheckRes.json();
      if (Array.isArray(existingOrders) && existingOrders.length > 0) {
        return res.status(200).json({ ok: true, duplicate: true, reference });
      }
    }

    // Baca langganan lama untuk stacking & proteksi lifetime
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
      const baseTime =
        currentSub?.expired_at && new Date(currentSub.expired_at).getTime() > Date.now()
          ? new Date(currentSub.expired_at).getTime()
          : Date.now();
      expiredAtIso = new Date(baseTime + addDays * 86400000).toISOString();
    }

    const nowIso = new Date().toISOString();

    // 1. Upsert ke preneur_subscriptions (termasuk kolom status: 'active')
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
      return res.status(500).json({ error: 'Gagal update preneur_subscriptions', detail: errTxt });
    }

    // 2. Sinkronkan juga ke preneur_user_data.payload.subscription
    const userDataRes = await fetch(
      `${supabaseUrl}/rest/v1/preneur_user_data?email=eq.${encodeURIComponent(email)}&select=payload`,
      { headers }
    );
    if (userDataRes.ok) {
      const rows = await userDataRes.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const currentPayload = (rows[0]?.payload && typeof rows[0].payload === 'object') ? rows[0].payload : {};
        const expiresDateOnly = expiredAtIso ? expiredAtIso.slice(0, 10) : null;
        const planLabel = finalPlan === 'lifetime' ? 'Lifetime' : (finalPlan === '3months' ? 'Pro (3 Bulan)' : 'Pro');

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

    // 3. Catat ke preneur_orders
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

    return res.status(200).json({
      ok: true,
      email,
      plan: finalPlan,
      expired_at: expiredAtIso
    });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error', detail: String(err?.message || err) });
  }
};
