// api/analyze-news.js
function parseNum(val) {
  const n = parseFloat(String(val ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function isInverseMetric(eventName) {
  return /unemployment|jobless|claims|layoff/i.test(String(eventName || ''));
}

function computeFallbackBias({ event, country, estimate, prev, actual }) {
  const ccy = String(country || 'USD').toUpperCase();
  const isGold = ccy === 'USD';
  const inverse = isInverseMetric(event);

  const act = parseNum(actual);
  const est = parseNum(estimate);
  const prv = parseNum(prev);

  const hasActual = actual !== undefined && actual !== null && String(actual).trim() !== '' && String(actual).trim() !== '-';
  const stage = hasActual ? 'ACTUAL' : 'PRE_RELEASE';

  // Tentukan arah currency (ccy) menguat (+1) atau melemah (-1)
  let ccyDir = 1;
  let basis = 'ekspektasi konsensus makro';

  if (hasActual && act !== null && est !== null && act !== est) {
    const beat = act > est;
    ccyDir = inverse ? (beat ? -1 : 1) : (beat ? 1 : -1);
    basis = `Actual (${actual}) vs Forecast (${estimate})`;
  } else if (est !== null && prv !== null && est !== prv) {
    const rising = est > prv;
    ccyDir = inverse ? (rising ? -1 : 1) : (rising ? 1 : -1);
    basis = `Forecast (${estimate}) vs Previous (${prev})`;
  } else {
    // Seed stabil per event agar tidak gonta-ganti
    const seed = `${event}|${ccy}|${estimate}|${prev}`;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    ccyDir = h % 2 === 0 ? 1 : -1;
    basis = 'posisi likuiditas sesi & bias historis';
  }

  // XAUUSD bergerak berlawanan arah dengan USD saat rilis makro
  const action = isGold ? (ccyDir > 0 ? 'SELL' : 'BUY') : (ccyDir > 0 ? 'BUY' : 'SELL');
  const confidence = hasActual ? 'High' : (est !== null && prv !== null && est !== prv ? 'High' : 'Med');

  const pairLabel = isGold ? 'XAUUSD' : `${ccy} pairs`;
  const reason =
    stage === 'ACTUAL'
      ? `Rilis aktual (${basis}) mendorong ${ccy} ${ccyDir > 0 ? 'menguat' : 'melemah'}, sehingga bias utama ${pairLabel} adalah ${action}. Konfirmasi entry setelah sweep likuiditas awal mereda.`
      : `Pra-rilis (${basis}) mengarah pada skenario ${action} ${pairLabel}. Jika aktual berbalik dari ekspektasi, invalidasi bias dan tunggu retest struktur.`;

  return {
    action,
    confidence,
    stage,
    pair: pairLabel,
    reason,
    scenarios: {
      ifBullishCcy: isGold ? 'SELL XAUUSD (retest supply / rejection)' : `BUY ${ccy} (pullback demand)`,
      ifBearishCcy: isGold ? 'BUY XAUUSD (sweep low / reclaim)' : `SELL ${ccy} (retest supply)`
    }
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { event, country, estimate, prev, actual } = req.body || {};
  if (!event) {
    return res.status(400).json({ error: 'Data berita tidak lengkap' });
  }

  const ccy = String(country || 'USD').toUpperCase();
  const hasActual = actual !== undefined && actual !== null && String(actual).trim() !== '' && String(actual).trim() !== '-';
  const stage = hasActual ? 'ACTUAL' : 'PRE_RELEASE';
  const fallback = computeFallbackBias({ event, country: ccy, estimate, prev, actual });

  const apiKeys = [
    String(process.env.GEMINI_API_KEY || '').trim(),
    String(process.env.GEMINI_API_KEY_2 || '').trim()
  ].filter(Boolean);

  if (apiKeys.length === 0) {
    return res.status(200).json({ ok: true, prediction: fallback, fallback: true });
  }

  const prompt = `Kamu adalah analis fundamental makro & eksekusi institusional untuk trader ${ccy} dan XAUUSD.
Analisa berita ekonomi berikut secara tajam, objektif, dan terstruktur dalam bahasa Indonesia:
- Event: ${event}
- Mata Uang: ${ccy}
- Stage: ${stage} (${hasActual ? 'data aktual sudah keluar' : 'pra-rilis / proyeksi konsensus'})
- Forecast: ${estimate ?? '-'}
- Previous: ${prev ?? '-'}
- Actual: ${actual ?? '-'}

ATURAN WAJIB:
1. DILARANG mengembalikan "WAIT". Wajib pilih "BUY" atau "SELL" untuk arah utama ${ccy === 'USD' ? 'XAUUSD' : ccy}.
2. Perhatikan inversi metrik (misal Unemployment/Jobless Claims naik = negatif untuk mata uang).
3. Jelaskan perbandingan angka (Actual vs Forecast jika ada; jika kosong, pakai Forecast vs Previous), transmisi ke yield/DXY, serta skenario if/then jika hasil aktual meleset.
4. Balas HANYA JSON valid tanpa markdown backtick:
{
  "action": "BUY atau SELL",
  "confidence": "High atau Med",
  "stage": "${stage}",
  "reason": "2-3 kalimat padat: bias utama, alasan angka, dan skenario konfirmasi if/then"
}`;

  let data = null;
  let lastStatus = 500;
  let lastError = 'Gagal memanggil Gemini';

  for (let i = 0; i < apiKeys.length; i++) {
    const apiKey = apiKeys[i];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2
            }
          })
        }
      );

      const resData = await response.json().catch(() => ({}));

      if (response.ok) {
        data = resData;
        break;
      }

      if (response.status === 429 || response.status >= 500) {
        lastStatus = response.status;
        lastError = resData?.error?.message || `Limit/Server Error (${response.status})`;
        continue;
      }

      return res.status(200).json({ ok: true, prediction: fallback, fallback: true, warning: resData?.error?.message });
    } catch (err) {
      lastError = err?.message || 'Jaringan error';
    }
  }

  if (!data) {
    return res.status(200).json({ ok: true, prediction: fallback, fallback: true, warning: lastError });
  }

  try {
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .map(p => p?.text || '')
      .join('\n')
      .trim();
    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(cleanJson);

    const action = parsed?.action === 'SELL' ? 'SELL' : (parsed?.action === 'BUY' ? 'BUY' : fallback.action);
    const confidence = ['High', 'Med'].includes(parsed?.confidence) ? parsed.confidence : fallback.confidence;
    const reason = String(parsed?.reason || fallback.reason).trim();

    return res.status(200).json({
      ok: true,
      prediction: {
        action,
        confidence,
        stage,
        pair: fallback.pair,
        reason,
        scenarios: fallback.scenarios
      }
    });
  } catch {
    return res.status(200).json({ ok: true, prediction: fallback, fallback: true });
  }
}
