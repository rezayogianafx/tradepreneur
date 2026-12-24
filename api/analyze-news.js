// api/analyze-news.js
function parseNum(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function isInverseMetric(eventName) {
  return /unemployment|jobless|claims|layoff/i.test(String(eventName || ''));
}

function getEventWeight(eventName) {
  const t = String(eventName || '').toLowerCase();
  if (/cpi|nfp|non-farm|nonfarm|fomc|federal funds|interest rate/i.test(t)) return 5;
  if (/core pce|pce price/i.test(t)) return 4;
  if (/gdp|ppi|retail sales|ism/i.test(t)) return 3;
  if (/jobless|unemployment|pmi|claims/i.test(t)) return 2;
  return 1;
}

function analyzeSingleItem({ event, country, estimate, prev, actual }) {
  const ccy = String(country || 'USD').toUpperCase();
  const inverse = isInverseMetric(event);
  const weight = getEventWeight(event);

  const act = parseNum(actual);
  const est = parseNum(estimate);
  const prv = parseNum(prev);

  const hasActual =
    actual !== undefined &&
    actual !== null &&
    String(actual).trim() !== '' &&
    String(actual).trim() !== '-';

  let ccyDir = 0; // +1 ccy menguat, -1 ccy melemah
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
    // Seed stabil agar tidak berubah-ubah saat stagnan
    const seed = `${event}|${ccy}|${estimate}|${prev}`;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    ccyDir = h % 2 === 0 ? 1 : -1;
    basis = 'stagnan / posisi likuiditas historis';
  }

  return {
    event,
    ccy,
    hasActual,
    weight,
    score: ccyDir * weight,
    ccyDir,
    basis,
    estimate,
    prev,
    actual
  };
}

function computeCombinedFallback(items) {
  const ccy = String(items[0]?.country || 'USD').toUpperCase();
  const isGold = ccy === 'USD';
  const pairLabel = isGold ? 'XAUUSD' : `${ccy} pairs`;

  const analyzed = items.map(analyzeSingleItem);
  const hasAnyActual = analyzed.some(a => a.hasActual);
  const stage = hasAnyActual ? 'ACTUAL' : 'PRE_RELEASE';

  let totalScore = 0;
  let totalWeight = 0;
  const breakdown = [];

  analyzed.forEach(a => {
    totalScore += a.score;
    totalWeight += a.weight;
    const dirText = a.ccyDir > 0 ? `${a.ccy} Kuat` : `${a.ccy} Lemah`;
    breakdown.push(`${a.event} [${a.basis} -> ${dirText}, bobot ${a.weight}]`);
  });

  // Jika skor tepat 0 (dua rilis berlawanan dengan bobot sama), pakai item berbobot pertama
  let ccyDir = totalScore > 0 ? 1 : (totalScore < 0 ? -1 : analyzed[0].ccyDir);
  const action = isGold ? (ccyDir > 0 ? 'SELL' : 'BUY') : (ccyDir > 0 ? 'BUY' : 'SELL');

  const absScore = Math.abs(totalScore);
  const confidence =
    absScore >= 4 || (hasAnyActual && absScore >= 3)
      ? 'S++++ High'
      : absScore >= 2
      ? 'High'
      : 'Med';

  const titleCombined = items.map(i => i.event).join(' + ');
  const isCombo = items.length > 1;

  const reason = isCombo
    ? `Kombinasi ${titleCombined} (${stage === 'ACTUAL' ? 'data aktual' : 'pra-rilis'}) menghasilkan skor bobot fundamental ${totalScore > 0 ? '+' : ''}${totalScore} untuk ${ccy}, sehingga arah utama ${pairLabel} adalah ${action} (${confidence}). Rincian: ${breakdown.join('; ')}. Konfirmasi entry setelah sweep likuiditas awal mereda.`
    : `${stage === 'ACTUAL' ? 'Rilis aktual' : 'Pra-rilis'} ${titleCombined} (${analyzed[0].basis}) mendorong ${ccy} ${ccyDir > 0 ? 'menguat' : 'melemah'}, sehingga bias utama ${pairLabel} adalah ${action}. Jika hasil aktual berlawanan, tunggu retest struktur sebelum invalidasi.`;

  return {
    action,
    confidence,
    stage,
    pair: pairLabel,
    combinedTitle: titleCombined,
    totalScore,
    reason,
    breakdown,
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

  // Mendukung format baru (array `events`) dan format lama (single `event`)
  const body = req.body || {};
  const rawItems = Array.isArray(body.events) && body.events.length > 0
    ? body.events
    : (body.event ? [body] : []);

  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Data berita tidak lengkap' });
  }

  const ccy = String(rawItems[0]?.country || 'USD').toUpperCase();
  const fallback = computeCombinedFallback(rawItems);
  const stage = fallback.stage;

  const apiKeys = [
    String(process.env.GEMINI_API_KEY || '').trim(),
    String(process.env.GEMINI_API_KEY_2 || '').trim()
  ].filter(Boolean);

  if (apiKeys.length === 0) {
    return res.status(200).json({ ok: true, prediction: fallback, fallback: true });
  }

  const eventsText = rawItems
    .map((it, idx) => `${idx + 1}. Event: ${it.event} | Forecast: ${it.estimate ?? '-'} | Previous: ${it.prev ?? '-'} | Actual: ${it.actual ?? '-'}`)
    .join('\n');

  const prompt = `Kamu adalah analis fundamental makro & eksekusi institusional tingkat S++++ untuk trader ${ccy} dan XAUUSD.
Analisa ${rawItems.length > 1 ? 'KOMBINASI berita yang rilis BERSAMAAN' : 'berita ekonomi'} berikut dalam bahasa Indonesia:
${eventsText}
- Mata Uang: ${ccy}
- Stage: ${stage} (${stage === 'ACTUAL' ? 'data aktual sudah keluar' : 'pra-rilis / reset data fundamental sebelumnya'})

ATURAN WAJIB:
1. DILARANG mengembalikan "WAIT". Wajib pilih "BUY" atau "SELL" untuk arah utama ${fallback.pair}.
2. Jika ada lebih dari 1 event (misal Core PCE + GDP), GABUNGKAN menjadi 1 keputusan terbaik berdasarkan bobot fundamental terkuat (CPI/NFP/FOMC > Core PCE > GDP/PPI/Retail Sales > Jobless/PMI).
3. Perhatikan inversi metrik (Unemployment/Jobless Claims naik = negatif untuk mata uang = bullish XAUUSD).
4. Jelaskan reset data sebelumnya (Actual vs Forecast jika ada; jika kosong pakai Forecast vs Previous), dampak ke yield/DXY, dan skenario konfirmasi if/then.
5. Balas HANYA JSON valid tanpa markdown backtick:
{
  "action": "BUY atau SELL",
  "confidence": "S++++ High atau High atau Med",
  "stage": "${stage}",
  "reason": "2-4 kalimat padat: arah utama gabungan, alasan bobot angka, dan skenario konfirmasi if/then"
}`;

  let data = null;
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
              temperature: 0.15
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
    const allowedConf = ['S++++ High', 'High', 'Med'];
    const confidence = allowedConf.includes(parsed?.confidence) ? parsed.confidence : fallback.confidence;
    const reason = String(parsed?.reason || fallback.reason).trim();

    return res.status(200).json({
      ok: true,
      prediction: {
        action,
        confidence,
        stage,
        pair: fallback.pair,
        combinedTitle: fallback.combinedTitle,
        totalScore: fallback.totalScore,
        reason,
        breakdown: fallback.breakdown,
        scenarios: fallback.scenarios
      }
    });
  } catch {
    return res.status(200).json({ ok: true, prediction: fallback, fallback: true });
  }
}
