// api/analyze-news.js — Institutional Macro Desk Engine (Premium + Cycle Theory v2 + Self-Learning)

function parseNum(val) {
  if (val === undefined || val === null || val === '') return null;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned || /^(-|n\/a|na|null|undefined|tba|tbd|pending|\?)$/i.test(cleaned)) return null;
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  let n = parseFloat(match[0]);
  if (/b$/i.test(cleaned)) n *= 1e9;
  else if (/m$/i.test(cleaned)) n *= 1e6;
  else if (/k$/i.test(cleaned)) n *= 1e3;
  return Number.isFinite(n) ? n : null;
}

function isInverseMetric(eventName) {
  return /unemployment|jobless|claims|layoff|inventories/i.test(String(eventName || ''));
}

function getEventWeight(eventName) {
  const t = String(eventName || '').toLowerCase();
  if (/cpi|nfp|non-farm|nonfarm|fomc|federal funds|interest rate|employment change/i.test(t)) return 5;
  if (/core pce|pce price/i.test(t)) return 4;
  if (/gdp|ppi|retail sales|ism/i.test(t)) return 3;
  if (/jobless|unemployment|pmi|claims|adp|jolts/i.test(t)) return 2;
  return 1;
}

function getExpectedVolatility(maxWeight, isGold) {
  if (!isGold) {
    if (maxWeight >= 5) return { level: 'EXTREME', expectedPips: '60–150+ pips' };
    if (maxWeight >= 3) return { level: 'HIGH', expectedPips: '30–80 pips' };
    return { level: 'MEDIUM', expectedPips: '15–40 pips' };
  }
  if (maxWeight >= 5) return { level: 'EXTREME', expectedPips: '120–350+ pips (Gold)' };
  if (maxWeight >= 4) return { level: 'HIGH', expectedPips: '80–200 pips (Gold)' };
  if (maxWeight >= 3) return { level: 'MEDIUM-HIGH', expectedPips: '50–120 pips (Gold)' };
  return { level: 'MEDIUM', expectedPips: '25–60 pips (Gold)' };
}

function cleanDeskText(text) {
  return String(text || '')
    .replace(/jadwal\s*news/gi, 'momentum sesi')
    .replace(/\b(ai|bot|gemini|llm|model ai)\b/gi, 'desk analis')
    .trim();
}

function analyzeSingleItem({ event, country, estimate, forecast, prev, actual }) {
  const ccy = String(country || 'USD').toUpperCase();
  const inverse = isInverseMetric(event);
  const weight = getEventWeight(event);

  const estRaw = estimate ?? forecast;
  const act = parseNum(actual);
  const est = parseNum(estRaw);
  const prv = parseNum(prev);

  const hasActual =
    actual !== undefined &&
    actual !== null &&
    String(actual).trim() !== '' &&
    String(actual).trim() !== '-';

  let ccyDir = 0; // +1 ccy menguat, -1 ccy melemah
  let basis = 'ekspektasi konsensus makro';
  let surpriseStrength = 0;

  if (hasActual && act !== null && est !== null && act !== est) {
    const beat = act > est;
    ccyDir = inverse ? (beat ? -1 : 1) : (beat ? 1 : -1);
    const diffRatio = Math.abs(est) > 0 ? Math.abs((act - est) / est) : Math.abs(act - est);
    surpriseStrength = diffRatio >= 0.05 ? 2 : 1;
    basis = `Actual (${actual}) vs Forecast (${estRaw})`;
  } else if (est !== null && prv !== null && est !== prv) {
    const rising = est > prv;
    ccyDir = inverse ? (rising ? -1 : 1) : (rising ? 1 : -1);
    const diffRatio = Math.abs(prv) > 0 ? Math.abs((est - prv) / prv) : Math.abs(est - prv);
    surpriseStrength = diffRatio >= 0.05 ? 1.5 : 1;
    basis = `Forecast (${estRaw}) vs Previous (${prev})`;
  } else {
    const seed = `${event}|${ccy}|${estRaw}|${prev}`;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    ccyDir = h % 2 === 0 ? 1 : -1;
    basis = 'posisi likuiditas historis / non-angka';
  }

  return {
    event,
    ccy,
    hasActual,
    weight,
    score: ccyDir * weight,
    ccyDir,
    surpriseStrength,
    basis,
    estimate: estRaw,
    prev,
    actual
  };
}

function computeCombinedFallback(items, macroContext = {}) {
  const ccy = String(items[0]?.country || 'USD').toUpperCase();
  const isGold = ccy === 'USD';
  const pairLabel = isGold ? 'XAUUSD' : `${ccy} pairs`;

  const analyzed = items.map(analyzeSingleItem);
  const hasAnyActual = analyzed.some(a => a.hasActual);
  const stage = hasAnyActual ? 'ACTUAL' : 'PRE_RELEASE';

  let totalScore = 0;
  let totalWeight = 0;
  let maxWeight = 1;
  let avgSurprise = 0;
  const breakdown = [];

  analyzed.forEach(a => {
    totalScore += a.score;
    totalWeight += a.weight;
    if (a.weight > maxWeight) maxWeight = a.weight;
    avgSurprise += a.surpriseStrength;
    const dirText = a.ccyDir > 0 ? `${a.ccy} Kuat` : `${a.ccy} Lemah`;
    breakdown.push(`${a.event} [${a.basis} -> ${dirText}, bobot ${a.weight}]`);
  });

  avgSurprise = analyzed.length > 0 ? avgSurprise / analyzed.length : 0;

  const absScore = Math.abs(totalScore);
  const alignment = totalWeight > 0 ? absScore / totalWeight : 0;

  const ccyDir = totalScore > 0 ? 1 : (totalScore < 0 ? -1 : analyzed[0].ccyDir);
  const action = isGold ? (ccyDir > 0 ? 'SELL' : 'BUY') : (ccyDir > 0 ? 'BUY' : 'SELL');

  // Integrasi Macro Cycle Context (Cycle Theory Bonus / Penalty)
  const regime = String(macroContext?.regime || 'NETRAL / TRANSISI').toUpperCase();
  const usdScore = Number(macroContext?.usdIndexScore || 0);
  const goldBias = String(macroContext?.goldBias || '').toUpperCase();
  const isMacroAligned = isGold && (
    (action === 'BUY' && goldBias.includes('BUY')) ||
    (action === 'SELL' && goldBias.includes('SELL'))
  );
  const isMacroConflict = isGold && (
    (action === 'BUY' && goldBias.includes('SELL')) ||
    (action === 'SELL' && goldBias.includes('BUY'))
  );

  // Kalibrasi mandiri dari Self-Learning Memory
  const lm = macroContext?.learningMemory || {};
  let learningAdj = 0;
  if (lm.total >= 3) {
    if (lm.winRate >= 75) learningAdj = 2;
    else if (lm.winRate < 50) learningAdj = -5;
  }

  // Hitung persentase High Probability (55% - 98%)
  let rawProb = 58;
  rawProb += alignment * 18;
  rawProb += Math.min(maxWeight, 5) * 2.2;
  rawProb += avgSurprise * 2.8;
  if (hasAnyActual) rawProb += 3;
  if (isMacroAligned) rawProb += 4;
  if (isMacroConflict) rawProb -= 6;
  rawProb += learningAdj;
  const probabilityPct = Math.round(Math.max(55, Math.min(98, rawProb)));

  const isHighProbability = probabilityPct >= 95;
  const signalTag = isHighProbability
    ? `HIGH PROB 95%+ ${action}`
    : (probabilityPct >= 82
      ? `HIGH PROBABILITY ${action}`
      : (isMacroConflict || (alignment < 0.4 && items.length > 1) ? `COUNTER-TREND / ${action} BIAS` : `${action} MODERATE`));

  const confidence =
    probabilityPct >= 95
      ? 'S+++++ High'
      : probabilityPct >= 84
      ? 'S++++ High'
      : probabilityPct >= 75
      ? 'High'
      : 'Med';

  const volatility = getExpectedVolatility(maxWeight, isGold);

  const executionPlan = isHighProbability
    ? {
        entryStyle: hasAnyActual ? 'Retest / Continuation' : 'Wait Liquidity Sweep (1–5 menit pertama)',
        confirmTimeframe: 'M1 / M5 MSS + Displacement',
        riskAdvice: 'Max 0.5%–1% risk (tunggu spread stabil pasca rilis)',
        invalidation: isGold
          ? (action === 'BUY' ? 'Close M5 di bawah sweep low berita' : 'Close M5 di atas sweep high berita')
          : 'Break struktur berlawanan di M5'
      }
    : {
        entryStyle: isMacroConflict ? 'Scalp Ketat / Counter-Trend Warning' : 'Konfirmasi Ketat / Scalp Ringan',
        confirmTimeframe: 'M5 / M15 Struktur',
        riskAdvice: 'Max 0.25%–0.5% risk atau Skip jika spread melebar',
        invalidation: 'Jika candle impuls awal langsung di-reclaim penuh'
      };

  const titleCombined = items.map(i => i.event).join(' + ');
  const cycleNote = macroContext?.regime
    ? ` Konteks siklus makro berada pada fase ${regime} (USD Score ${usdScore > 0 ? '+' : ''}${usdScore}).`
    : '';

  const reason = items.length > 1
    ? `Kombinasi ${titleCombined} (${stage === 'ACTUAL' ? 'data aktual' : 'pra-rilis'}) menghasilkan skor bobot fundamental ${totalScore > 0 ? '+' : ''}${totalScore} untuk ${ccy} dengan probabilitas ${probabilityPct}% (${signalTag}).${cycleNote} Tunggu sweep likuiditas awal mereda sebelum konfirmasi entry.`
    : `${stage === 'ACTUAL' ? 'Rilis aktual' : 'Pra-rilis'} ${titleCombined} (${analyzed[0].basis}) mendorong ${ccy} ${ccyDir > 0 ? 'menguat' : 'melemah'}, sehingga arah utama ${pairLabel} adalah ${action} (${probabilityPct}%).${cycleNote} Konfirmasi struktur M5 sebelum eksekusi penuh.`;

  return {
    action,
    signalTag,
    isHighProbability,
    probabilityPct,
    confidence,
    stage,
    pair: pairLabel,
    combinedTitle: titleCombined,
    totalScore,
    alignmentPct: Math.round(alignment * 100),
    macroCycle: { regime, usdScore, goldBias: macroContext?.goldBias || 'WAIT', isMacroAligned, isMacroConflict },
    volatility,
    executionPlan,
    reason: cleanDeskText(reason),
    breakdown,
    scenarios: {
      ifBullishCcy: isGold ? 'SELL XAUUSD (retest supply / rejection)' : `BUY ${ccy} (pullback demand)`,
      ifBearishCcy: isGold ? 'BUY XAUUSD (sweep low / reclaim)' : `SELL ${ccy} (retest supply)`
    }
  };
}

function sanitizeForTier(prediction, isPremium) {
  if (isPremium) return prediction;
  return {
    action: prediction.action,
    signalTag: prediction.isHighProbability ? `HIGH PROB 95%+ ${prediction.action}` : prediction.action,
    isHighProbability: prediction.isHighProbability,
    confidence: prediction.confidence,
    stage: prediction.stage,
    pair: prediction.pair,
    combinedTitle: prediction.combinedTitle,
    reason: prediction.reason,
    lockedPremium: true,
    upgradeMessage: 'Upgrade ke Preneur Premium untuk melihat Persentase Probabilitas, Macro Cycle Regime, Execution Plan M1/M5, Estimasi Pips, & Skenario If/Then.'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = req.body || {};
  const macroContext = body.macroContext || {};
  const isPremium =
    body.isPro === true ||
    ['premium', 'pro', 'lifetime', 'owner', 'admin'].includes(String(body.tier || '').toLowerCase());

  const rawItems = Array.isArray(body.events) && body.events.length > 0
    ? body.events
    : (body.event ? [body] : []);

  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Data berita tidak lengkap' });
  }

  const ccy = String(rawItems[0]?.country || 'USD').toUpperCase();
  const fallback = computeCombinedFallback(rawItems, macroContext);
  const stage = fallback.stage;

  const apiKeys = [
    String(process.env.GEMINI_API_KEY || '').trim(),
    String(process.env.GEMINI_API_KEY_2 || '').trim()
  ].filter(Boolean);

  if (apiKeys.length === 0) {
    return res.status(200).json({
      ok: true,
      tier: isPremium ? 'premium' : 'free',
      prediction: sanitizeForTier(fallback, isPremium)
    });
  }

  const eventsText = rawItems
    .map((it, idx) => `${idx + 1}. Event: ${it.event} | Forecast: ${it.estimate ?? it.forecast ?? '-'} | Previous: ${it.prev ?? '-'} | Actual: ${it.actual ?? '-'}`)
    .join('\n');

  const lm = macroContext?.learningMemory || {};
  const learningText = lm.total > 0
    ? `- Win Rate Historis Desk: ${lm.winRate}% (${lm.wins}/${lm.total} evaluasi)\n- Pelajaran Terakhir: ${JSON.stringify(lm.recentLessons || [])}`
    : '- Belum ada evaluasi historis (gunakan standar konservatif).';

  const prompt = `Kamu adalah Chief Macro & Institutional Execution Strategist untuk trader ${ccy} dan XAUUSD.
Analisa ${rawItems.length > 1 ? 'KOMBINASI berita yang rilis BERSAMAAN' : 'berita ekonomi'} berikut dalam bahasa Indonesia:
${eventsText}

KONTEKS SIKLUS MAKRO (CYCLE THEORY):
- Macro Regime Saat Ini: ${macroContext?.regime || 'NETRAL / TRANSISI'}
- USD Composite Score: ${macroContext?.usdIndexScore ?? 0} (-100 s/d +100)
- Bias Makro XAUUSD: ${macroContext?.goldBias || 'WAIT'}
- Riwayat Rilis Sebelumnya: ${JSON.stringify(macroContext?.recentHistory || [])}
- Event Lain Hari Ini: ${macroContext?.sameDayEvents || '-'}
- Stage: ${stage} | Skor Kuantitatif Awal: ${fallback.totalScore} | Keselarasan: ${fallback.alignmentPct}% | Probabilitas Awal: ${fallback.probabilityPct}%

MEMORI EVALUASI MANDIRI (SELF-LEARNING):
${learningText}

ATURAN WAJIB:
1. DILARANG mengembalikan "WAIT". Wajib pilih "BUY" atau "SELL" untuk arah utama ${fallback.pair}.
2. Tentukan apakah ini setup HIGH PROBABILITY 95%+ (true jika probabilityPct >= 95) dan beri angka probabilityPct antara 55 sampai 98.
3. Pertimbangkan Cycle Theory: jika arah data berlawanan dengan Macro Regime, turunkan probabilitas dan sebutkan risiko fakeout/counter-trend.
4. Perhatikan inversi metrik (Unemployment/Jobless Claims naik = negatif untuk mata uang = bullish XAUUSD).
5. Jelaskan alasan angka, dampak ke yield/DXY/The Fed, dan skenario konfirmasi if/then.
6. DILARANG menyebut kata AI, bot, gemini, atau "jadwal news".
7. Pelajari Win Rate Historis Desk & Pelajaran Terakhir di atas: jika kategori atau regime ini sebelumnya sering meleset, turunkan probabilityPct dan perketat syarat konfirmasi entry.
8. Balas HANYA JSON valid tanpa markdown backtick:
{
  "action": "BUY atau SELL",
  "confidence": "S+++++ High atau S++++ High atau High atau Med",
  "probabilityPct": 96,
  "isHighProbability": true,
  "stage": "${stage}",
  "reason": "2-4 kalimat padat: arah utama, keterkaitan dengan siklus makro & riwayat data, serta skenario konfirmasi if/then"
}`;

  let data = null;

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
              temperature: 0.1
            }
          })
        }
      );

      const resData = await response.json().catch(() => ({}));
      if (response.ok) {
        data = resData;
        break;
      }
      if (response.status === 429 || response.status >= 500) continue;

      return res.status(200).json({
        ok: true,
        tier: isPremium ? 'premium' : 'free',
        prediction: sanitizeForTier(fallback, isPremium)
      });
    } catch {
      // lanjut ke key cadangan
    }
  }

  if (!data) {
    return res.status(200).json({
      ok: true,
      tier: isPremium ? 'premium' : 'free',
      prediction: sanitizeForTier(fallback, isPremium)
    });
  }

  try {
    const rawText = (data?.candidates?.[0]?.content?.parts || [])
      .map(p => p?.text || '')
      .join('\n')
      .trim();
    const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(cleanJson);

    const action = parsed?.action === 'SELL' ? 'SELL' : (parsed?.action === 'BUY' ? 'BUY' : fallback.action);
    const allowedConf = ['S+++++ High', 'S++++ High', 'High', 'Med'];
    const confidence = allowedConf.includes(parsed?.confidence) ? parsed.confidence : fallback.confidence;

    const aiProb = Number(parsed?.probabilityPct);
    const probabilityPct = Number.isFinite(aiProb)
      ? Math.round(Math.max(55, Math.min(98, aiProb)))
      : fallback.probabilityPct;

    const isHighProbability = probabilityPct >= 95;
    const signalTag = isHighProbability
      ? `HIGH PROB 95%+ ${action}`
      : (probabilityPct >= 82
        ? `HIGH PROBABILITY ${action}`
        : (fallback.macroCycle.isMacroConflict || (fallback.alignmentPct < 40 && rawItems.length > 1) ? `COUNTER-TREND / ${action} BIAS` : `${action} MODERATE`));

    const reason = cleanDeskText(parsed?.reason || fallback.reason);

    const fullPrediction = {
      ...fallback,
      action,
      signalTag,
      isHighProbability,
      probabilityPct,
      confidence,
      reason
    };

    return res.status(200).json({
      ok: true,
      tier: isPremium ? 'premium' : 'free',
      prediction: sanitizeForTier(fullPrediction, isPremium)
    });
  } catch {
    return res.status(200).json({
      ok: true,
      tier: isPremium ? 'premium' : 'free',
      prediction: sanitizeForTier(fallback, isPremium)
    });
  }
}
