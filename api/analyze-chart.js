function extractJsonObject(text) {
  const cleaned = String(text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Respons analisa bukan JSON valid');
  }
}

function buildGeminiEndpoint(modelName) {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  return `${protocol}${host}/v1beta/models/${modelName}:generateContent`;
}

function parsePriceRange(entryStr) {
  const matches = String(entryStr || '').match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return { low: null, high: null, mid: null };
  const nums = matches.map(Number).filter(Number.isFinite);
  const low = Math.min(...nums);
  const high = Math.max(...nums);
  return { low, high, mid: (low + high) / 2 };
}

function getPairSpecs(pair) {
  const p = String(pair || '');
  const isGold = /xau|gold/i.test(p);
  const isJpy = /jpy/i.test(p);
  const isBtc = /btc/i.test(p);

  if (isGold) {
    return {
      isGold: true,
      decimals: 2,
      pipFactor: 10,     // 1.00 poin = 10 pips
      minSl: 1.5,        // min 15 pips
      defaultSl: 2.2,    // default 22 pips (sniper)
      maxSl: 3.0         // max 30 pips (ketat)
    };
  }
  if (isBtc) {
    return {
      isGold: false,
      decimals: 1,
      pipFactor: 1,
      minSl: 200,
      defaultSl: 320,
      maxSl: 500
    };
  }
  if (isJpy) {
    return {
      isGold: false,
      decimals: 3,
      pipFactor: 100,    // 0.01 = 1 pip
      minSl: 0.15,       // min 15 pips
      defaultSl: 0.22,   // default 22 pips
      maxSl: 0.30        // max 30 pips
    };
  }
  return {
    isGold: false,
    decimals: 5,
    pipFactor: 10000,    // 0.0001 = 1 pip
    minSl: 0.0012,       // min 12 pips
    defaultSl: 0.0018,   // default 18 pips
    maxSl: 0.0025        // max 25 pips
  };
}

function getKillzoneWib() {
  const now = new Date();
  const wibDate = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const hour = wibDate.getUTCHours();
  const minute = wibDate.getUTCMinutes();
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WIB`;
  const dateStr = wibDate.toISOString().slice(0, 10);

  let session = 'Off-Session / Consolidation';
  if (hour >= 7 && hour < 12) session = 'Asia Killzone (Accumulation / Sweep)';
  else if (hour >= 14 && hour < 17) session = 'London Killzone (Manipulation / Expansion)';
  else if (hour >= 19 && hour < 23) session = 'New York Killzone (High Volatility)';
  else if (hour >= 23 || hour < 2) session = 'NY PM / Late Session';

  return {
    full: `${dateStr} ${timeStr}`,
    session
  };
}

function calcEMA(values, period) {
  if (!values.length) return null;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function enforcePrecisionLevels({ pair, decision, entryStr, slStr, tp1Str, tp2Str }) {
  const specs = getPairSpecs(pair);
  const { decimals, pipFactor, minSl, defaultSl, maxSl } = specs;
  const { low, high, mid } = parsePriceRange(entryStr);

  if (mid === null) {
    return {
      sl: String(slStr || '-').trim(),
      tp1: String(tp1Str || '-').trim(),
      tp2: String(tp2Str || '-').trim(),
      rr: '1:2.0 / 1:4.0'
    };
  }

  const slAnchor = decision === 'SELL' ? (high ?? mid) : (low ?? mid);
  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  let finalSl = slMatch ? Number(slMatch[0]) : null;

  const invalidSlDir =
    finalSl === null ||
    (decision === 'SELL' && finalSl <= slAnchor) ||
    (decision === 'BUY' && finalSl >= slAnchor);

  if (invalidSlDir) {
    finalSl = decision === 'SELL' ? slAnchor + defaultSl : slAnchor - defaultSl;
  } else {
    const dist = Math.abs(finalSl - slAnchor);
    if (dist < minSl) {
      finalSl = decision === 'SELL' ? slAnchor + minSl : slAnchor - minSl;
    } else if (dist > maxSl) {
      finalSl = decision === 'SELL' ? slAnchor + maxSl : slAnchor - maxSl;
    }
  }

  const riskDist = Math.abs(finalSl - mid);
  const slPips = Math.round(riskDist * pipFactor);

  // TP1 ~2.0R (cepat aman / BEP)
  const tp1Match = String(tp1Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp1 = tp1Match ? Number(tp1Match[0]) : null;
  const tp1Invalid =
    finalTp1 === null ||
    (decision === 'SELL' && finalTp1 >= mid) ||
    (decision === 'BUY' && finalTp1 <= mid) ||
    Math.abs(finalTp1 - mid) < riskDist * 1.5;

  if (tp1Invalid) {
    finalTp1 = decision === 'SELL' ? mid - riskDist * 2.0 : mid + riskDist * 2.0;
  }

  // TP2 ~4.0R (ERL / ekspansi searah trend)
  const tp2Match = String(tp2Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp2 = tp2Match ? Number(tp2Match[0]) : null;
  const tp1Dist = Math.abs(finalTp1 - mid);
  const tp2Invalid =
    finalTp2 === null ||
    (decision === 'SELL' && finalTp2 >= finalTp1) ||
    (decision === 'BUY' && finalTp2 <= finalTp1) ||
    Math.abs(finalTp2 - mid) < tp1Dist + riskDist * 1.0;

  if (tp2Invalid) {
    finalTp2 = decision === 'SELL' ? mid - riskDist * 4.0 : mid + riskDist * 4.0;
  }

  const rr1 = (Math.abs(finalTp1 - mid) / riskDist).toFixed(1);
  const rr2 = (Math.abs(finalTp2 - mid) / riskDist).toFixed(1);

  return {
    sl: `${finalSl.toFixed(decimals)} (${slPips} pips)`,
    tp1: `${finalTp1.toFixed(decimals)} (RR 1:${rr1})`,
    tp2: `${finalTp2.toFixed(decimals)} (RR 1:${rr2})`,
    rr: `1:${rr1} / 1:${rr2}`
  };
}

function mapTimeframeToBinance(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = {
    M1: '1m',
    M5: '5m',
    M15: '15m',
    M30: '30m',
    H1: '1h',
    H4: '4h',
    D1: '1d'
  };
  return map[t] || '15m';
}

function mapTimeframeToTwelveData(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = {
    M1: '1min',
    M5: '5min',
    M15: '15min',
    M30: '30min',
    H1: '1h',
    H4: '4h',
    D1: '1day'
  };
  return map[t] || '15min';
}

async function fetchLiveCandles(pair, timeframe) {
  const cleanPair = String(pair || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '');
const twelveKeys = [
  process.env.TWELVE_DATA_API_KEY,
  process.env.TWELVE_DATA_API_KEY_2
].map(k => String(k || '').trim()).filter(Boolean);

if (twelveKeys.length > 0) {
  const symbolMap = {
    XAUUSD: 'XAU/USD',
    BTCUSD: 'BTC/USD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY',
    GBPJPY: 'GBP/JPY',
    AUDUSD: 'AUD/USD',
    USDCAD: 'USD/CAD'
  };
  const symbol = symbolMap[cleanPair] || `${cleanPair.slice(0, 3)}/${cleanPair.slice(3)}`;
  const interval = mapTimeframeToTwelveData(timeframe);

  for (const key of twelveKeys) {
    try {
      const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=60&apikey=${encodeURIComponent(key)}`;
      const r = await fetch(url);
      if (!r.ok) continue;

      const json = await r.json();
      // Kalau kena limit, TwelveData balikin status: 'error' atau code: 429
      if (json.status === 'error' || !Array.isArray(json.values) || json.values.length === 0) {
        continue; // otomatis lanjut ke key berikutnya
      }

      return json.values.reverse().map(c => ({
        time: c.datetime,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close)
      }));
    } catch (e) {
      continue; // error jaringan, coba key berikutnya
    }
  }
}

  let binanceSymbol = null;
  if (cleanPair.includes('BTC')) binanceSymbol = 'BTCUSDT';
  else if (cleanPair.includes('XAU') || cleanPair.includes('GOLD')) binanceSymbol = 'PAXGUSDT';
  else if (cleanPair.includes('ETH')) binanceSymbol = 'ETHUSDT';
  else if (cleanPair.includes('SOL')) binanceSymbol = 'SOLUSDT';

  if (binanceSymbol) {
    const interval = mapTimeframeToBinance(timeframe);
    const url = `[https://api.binance.com/api/v3/klines?symbol=$](https://api.binance.com/api/v3/klines?symbol=$){binanceSymbol}&interval=${interval}&limit=60`;
    const r = await fetch(url);
    if (r.ok) {
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length > 0) {
        return rows.map(c => ({
          time: new Date(c[0]).toISOString().slice(0, 16).replace('T', ' '),
          open: Number(c[1]),
          high: Number(c[2]),
          low: Number(c[3]),
          close: Number(c[4])
        }));
      }
    }
  }

  throw new Error(
    `Data market real-time untuk ${cleanPair} belum tersedia. Untuk pair Forex, tambahkan TWELVE_DATA_API_KEY di Vercel Environment Variables.`
  );
}

function summarizeMarketStructure(candles, decimals) {
  if (!candles || candles.length === 0) return { text: '', dominantTrend: 'BUY' };
  const recent = candles.slice(-25);
  const last = candles[candles.length - 1];
  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const highest = Math.max(...highs);
  const lowest = Math.min(...lows);
  const eq = (highest + lowest) / 2;

  const ema20 = calcEMA(closes, 20) ?? last.close;
  const ema50 = calcEMA(closes, 50) ?? last.close;
  const dominantTrend = ema20 >= ema50 ? 'BUY' : 'SELL';
  const trendLabel = dominantTrend === 'BUY' ? 'BULLISH (Follow BUY)' : 'BEARISH (Follow SELL)';

  const zone = last.close >= eq ? 'PREMIUM (Cari SELL)' : 'DISCOUNT (Cari BUY)';
  const firstClose = recent[0].close;
  const momBias = last.close >= firstClose ? 'BULLISH' : 'BEARISH';

  const candleLines = recent
    .map(c => `${c.time} | O:${c.open.toFixed(decimals)} H:${c.high.toFixed(decimals)} L:${c.low.toFixed(decimals)} C:${c.close.toFixed(decimals)}`)
    .join('\n');

  const text = [
    `Live Close: ${last.close.toFixed(decimals)}`,
    `EMA 20: ${ema20.toFixed(decimals)} | EMA 50: ${ema50.toFixed(decimals)}`,
    `TREND DOMINAN (EMA Cross): ${trendLabel}`,
    `Range 60 Candle: ${lowest.toFixed(decimals)} - ${highest.toFixed(decimals)}`,
    `EQ (50%): ${eq.toFixed(decimals)}`,
    `Posisi Harga: ${zone}`,
    `Momentum 25 Candle: ${momBias}`,
    `25 Candle OHLC:`,
    candleLines
  ].join('\n');

  return { text, dominantTrend };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const apiKeys = [
      String(process.env.GEMINI_API_KEY || '').trim(),
      String(process.env.GEMINI_API_KEY_2 || '').trim()
    ].filter(Boolean);

    if (apiKeys.length === 0) {
      return res.status(501).json({ error: 'GEMINI_API_KEY belum diatur di Vercel' });
    }

    const { pair: rawPair, timeframe: rawTf, imageBase64, mimeType } = req.body || {};
    const selectedPair = String(rawPair || 'XAUUSD').trim().toUpperCase();
    const selectedTf = String(rawTf || 'M15').trim().toUpperCase();
    const specs = getPairSpecs(selectedPair);
    const kz = getKillzoneWib();

    let marketContext = '';
    let dominantTrend = 'BUY';
    let inlineImagePart = null;

    if (imageBase64) {
      const dataUrlMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      const cleanMime = (dataUrlMatch?.[1] || mimeType || 'image/jpeg').trim();
      const base64Data = (dataUrlMatch?.[2] || String(imageBase64)).replace(/\s+/g, '');
      const approxBytes = Math.floor((base64Data.length * 3) / 4);
      if (approxBytes > 3.8 * 1024 * 1024) {
        return res.status(413).json({
          error: 'Ukuran gambar terlalu besar. Kompres atau perkecil screenshot chart.'
        });
      }
      inlineImagePart = { inline_data: { mime_type: cleanMime, data: base64Data } };
    } else {
      const candles = await fetchLiveCandles(selectedPair, selectedTf);
      const summary = summarizeMarketStructure(candles, specs.decimals);
      marketContext = summary.text;
      dominantTrend = summary.dominantTrend;
    }

    const promptLines = [
      'Kamu adalah Chief Institutional Strategist PRENEUR ANALIS [By: AxFx Community], spesialis SMC/ICT High Probability & Sniper Entry Follow Trend.',
      'Misi: WAJIB memberikan sinyal BUY atau SELL (TANPA OPSI WAIT) dengan zona OB/FVG FRESH paling KUAT dan paling DEKAT dari harga live (siap kejemput pullback tipis), searah trend dominan, SL maksimal 30 pips.',
      '',
      `PAIR: ${selectedPair} | TF: ${selectedTf}`,
      `WAKTU: ${kz.full}`,
      `TIMEZONE / SESI: ${kz.session}`,
      marketContext ? `\nDATA LIVE OHLC & TREND:\n${marketContext}\n` : '',
      'ATURAN WAJIB HIGH PROBABILITY (TANPA WAIT):',
      '1. FOLLOW TREND MUTLAK: Wajib ikuti arah struktur dominan (EMA 20 vs EMA 50 & HH/HL atau LH/LL). Dilarang melawan trend impulsif.',
      '2. KEPUTUSAN TEGAS: WAJIB pilih "BUY" atau "SELL" saja. DILARANG KERAS menjawab WAIT / HOLD / SKIP.',
      '3. ZONA ENTRY SUPER STRONG TERDEKAT (SNIPER POI FRESH): Wajib pilih Order Block (OB) atau Fair Value Gap (FVG) FRESH yang paling KUAT dan paling DEKAT dari Live Close (jarak ke harga live siap kejemput pullback tipis, jangan pilih zona jauh). Lebar rentang entry maksimal 10 pips (1.00 poin XAUUSD).',
      '4. SL & TP PRESISI: SL maksimal 30 pips (3.00 poin XAUUSD) di luar struktur invalidasi. TP1 = 2R (BEP), TP2 = 4R (ERL).',
      '5. REASON SMC SINGKAT: Setiap poin di "reasons" maksimal 1 kalimat pendek, padat, istilah SMC murni.',
      '',
      'Kembalikan HANYA JSON valid tanpa markdown backtick:',
      '{',
      `  "pair": "${selectedPair}",`,
      `  "timeframe": "${selectedTf}",`,
      '  "decision": "BUY atau SELL",',
      '  "entry": "rentang harga tipis OB/FVG fresh terdekat searah trend",',
      '  "sl": "harga SL maks 30 pips",',
      '  "tp1": "harga TP1 (2R)",',
      '  "tp2": "harga TP2 (4R)",',
      '  "rr": "1:2.0 / 1:4.0",',
      '  "confidence": "94% (Sniper Fresh S+++++)",',
      '  "reasons": [',
      '    "Timezone: ...",',
      '    "Trend & BOS: ...",',
      '    "Sweep & IDM: ...",',
      '    "POI Fresh Terdekat: ...",',
      '    "Target: ..."',
      '  ]',
      '}',
      '',
      'Jangan pernah menyebut kata AI, bot, model, atau Gemini.'
    ];

    const prompt = promptLines.join('\n');
    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');
    let data = null;
    let lastStatus = 500;
    let lastError = 'Gagal menganalisis chart';

    const userParts = [{ text: prompt }];
    if (inlineImagePart) userParts.push(inlineImagePart);

    for (let i = 0; i < apiKeys.length; i++) {
      const apiKey = apiKeys[i];
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: userParts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.08
            }
          })
        });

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

        return res.status(response.status).json({
          error: resData?.error?.message || `Gagal menganalisis chart (${response.status})`
        });
      } catch (err) {
        lastError = err?.message || 'Kesalahan jaringan saat menganalisis chart';
      }
    }

    if (!data) {
      return res.status(lastStatus).json({ error: lastError });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map(p => p?.text || '').join('\n').trim() || '{}';
    const parsed = extractJsonObject(rawText);

    const pair = String(parsed.pair || selectedPair).trim();
    const rawDec = String(parsed.decision || '').toUpperCase();
    // Paksa tanpa opsi WAIT: jika bukan BUY/SELL, otomatis follow trend dominan (EMA 20 vs EMA 50)
    const decision = rawDec.includes('BUY') ? 'BUY' : rawDec.includes('SELL') ? 'SELL' : dominantTrend;
    const entry = String(parsed.entry || '-').trim();

    const levels = enforcePrecisionLevels({
      pair,
      decision,
      entryStr: entry,
      slStr: parsed.sl,
      tp1Str: parsed.tp1,
      tp2Str: parsed.tp2
    });

    return res.status(200).json({
      ok: true,
      pair,
      timeframe: String(parsed.timeframe || selectedTf).trim(),
      decision,
      entry,
      sl: levels.sl,
      tp1: levels.tp1,
      tp2: levels.tp2,
      rr: levels.rr,
      confidence: String(parsed.confidence || '94% (Sniper Fresh S+++++)').trim(),
      reasons: Array.isArray(parsed.reasons) && parsed.reasons.length
        ? parsed.reasons.map(r => String(r).trim()).filter(Boolean)
        : [
            `Timezone: ${kz.session}.`,
            `Trend & BOS: Follow trend dominan ${decision} (EMA 20/50 searah).`,
            'Sweep & IDM: Pullback selesai menyapu likuiditas jangka pendek.',
            'POI Fresh Terdekat: Zona OB/FVG fresh maksimal 10 pips dekat harga live.',
            'Target: BEP di TP1 (2R), hold sisa ke TP2 (4R).'
          ]
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
