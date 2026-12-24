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
      pipFactor: 10,
      minSl: 3.8,
      defaultSl: 4.8,
      maxSl: 6.5
    };
  }
  if (isBtc) {
    return {
      isGold: false,
      decimals: 1,
      pipFactor: 1,
      minSl: 250,
      defaultSl: 420,
      maxSl: 750
    };
  }
  if (isJpy) {
    return {
      isGold: false,
      decimals: 3,
      pipFactor: 100,
      minSl: 0.25,
      defaultSl: 0.35,
      maxSl: 0.50
    };
  }
  return {
    isGold: false,
    decimals: 5,
    pipFactor: 10000,
    minSl: 0.0020,
    defaultSl: 0.0030,
    maxSl: 0.0045
  };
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
      rr: '1:1.8 / 1:3.2'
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

  const tp1Match = String(tp1Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp1 = tp1Match ? Number(tp1Match[0]) : null;
  const tp1Invalid =
    finalTp1 === null ||
    (decision === 'SELL' && finalTp1 >= mid) ||
    (decision === 'BUY' && finalTp1 <= mid) ||
    Math.abs(finalTp1 - mid) < riskDist * 1.25;

  if (tp1Invalid) {
    finalTp1 = decision === 'SELL' ? mid - riskDist * 1.8 : mid + riskDist * 1.8;
  }

  const tp2Match = String(tp2Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp2 = tp2Match ? Number(tp2Match[0]) : null;
  const tp1Dist = Math.abs(finalTp1 - mid);
  const tp2Invalid =
    finalTp2 === null ||
    (decision === 'SELL' && finalTp2 >= finalTp1) ||
    (decision === 'BUY' && finalTp2 <= finalTp1) ||
    Math.abs(finalTp2 - mid) < tp1Dist + riskDist * 0.8;

  if (tp2Invalid) {
    finalTp2 = decision === 'SELL' ? mid - riskDist * 3.2 : mid + riskDist * 3.2;
  }

  const rr1 = (Math.abs(finalTp1 - mid) / riskDist).toFixed(1);
  const rr2 = (Math.abs(finalTp2 - mid) / riskDist).toFixed(1);

  return {
    sl: `${finalSl.toFixed(decimals)} (${slPips} pips / anti-sweep buffer)`,
    tp1: `${finalTp1.toFixed(decimals)} (TP1 Aman / RR 1:${rr1})`,
    tp2: `${finalTp2.toFixed(decimals)} (TP2 Ekspansi / RR 1:${rr2})`,
    rr: `1:${rr1} / 1:${rr2}`
  };
}

// Normalisasi pair ke simbol Binance (Crypto & Spot Gold PAXG) atau Twelve Data (Forex/Gold)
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

// Tarik candle OHLC otomatis (Gratis tanpa API key untuk BTCUSD & XAUUSD via Binance PAXG, atau pakai TWELVE_DATA_API_KEY jika diset)
async function fetchLiveCandles(pair, timeframe) {
  const cleanPair = String(pair || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '');
  const twelveKey = String(process.env.TWELVE_DATA_API_KEY || '').trim();

  // 1. Jika user punya TWELVE_DATA_API_KEY di Vercel (paling akurat untuk Forex & XAUUSD)
  if (twelveKey) {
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
    const url = `[https://api.twelvedata.com/time_series?symbol=$](https://api.twelvedata.com/time_series?symbol=$){encodeURIComponent(symbol)}&interval=${interval}&outputsize=60&apikey=${encodeURIComponent(twelveKey)}`;

    const r = await fetch(url);
    if (r.ok) {
      const json = await r.json();
      if (Array.isArray(json.values) && json.values.length > 0) {
        return json.values.reverse().map(c => ({
          time: c.datetime,
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close)
        }));
      }
    }
  }

  // 2. Fallback GRATIS tanpa API Key via Binance public API (BTCUSDT & PAXGUSDT proxy XAUUSD)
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
  if (!candles || candles.length === 0) return '';
  const recent = candles.slice(-25);
  const last = candles[candles.length - 1];
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const highest = Math.max(...highs);
  const lowest = Math.min(...lows);
  const eq = (highest + lowest) / 2;

  const zone = last.close >= eq ? 'PREMIUM (Zona Cari SELL)' : 'DISCOUNT (Zona Cari BUY)';
  const firstClose = recent[0].close;
  const trendBias = last.close > firstClose ? 'BULLISH' : 'BEARISH';

  const candleLines = recent
    .map(c => `${c.time} | O:${c.open.toFixed(decimals)} H:${c.high.toFixed(decimals)} L:${c.low.toFixed(decimals)} C:${c.close.toFixed(decimals)}`)
    .join('\n');

  return [
    `Harga Saat Ini (Live Close): ${last.close.toFixed(decimals)}`,
    `Range 60 Candle Terakhir: Low ${lowest.toFixed(decimals)} - High ${highest.toFixed(decimals)}`,
    `Equilibrium (50%): ${eq.toFixed(decimals)}`,
    `Posisi Harga: ${zone}`,
    `Bias Momentum 25 Candle: ${trendBias}`,
    `25 Candle OHLC Terakhir:`,
    candleLines
  ].join('\n');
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

    let marketContext = '';
    let inlineImagePart = null;

    if (imageBase64) {
      // Tetap support upload gambar jika user masih ingin upload manual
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
      // MODE BARU: Tanpa upload chart, tarik data live OHLC otomatis sesuai Pair & Timeframe
      const candles = await fetchLiveCandles(selectedPair, selectedTf);
      marketContext = summarizeMarketStructure(candles, specs.decimals);
    }

    const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' WIB';

    const promptLines = [
      'Kamu adalah Chief Institutional Strategist dari PRENEUR ANALIS [ By : AxFx Community ] spesialis model SMC/ICT & Alchemist Time & Price Action (Grade S+++++).',
      'Misi tunggalmu: Mencari SETUP SUPER HIGH PROBABILITY (Win Rate maksimal) berdasarkan data harga LIVE / chart.',
      'Berbicaralah tajam, dingin, padat, dan natural seperti trader institusional berpengalaman.',
      '',
      `PAIR PILIHAN: ${selectedPair}`,
      `TIMEFRAME: ${selectedTf}`,
      `WAKTU ANALISA: ${nowWib}`,
      marketContext ? `\nDATA MARKET LIVE (OHLC REAL-TIME):\n${marketContext}\n` : '',
      'PROTOKOL EKSEKUSI S+++++ (WAJIB URUT):',
      '1. TIME WINDOW & STRUKTUR DOMINAN: Identifikasi sesi aktif (Asia/London/NY Killzone) berdasarkan waktu WIB di atas dan arah struktur utama.',
      '2. LIQUIDITY SWEEP & IDM: Pastikan titik masuk berada di area sapuan likuiditas (Equal Highs/Lows, swing high/low).',
      '3. ZONA ENTRY (POI S+++++): Pilih area harga presisi di sekitar harga live saat ini (Discount untuk BUY, Premium untuk SELL).',
      '4. KEPUTUSAN TEGAS: Wajib pilih BUY atau SELL.',
      '5. SL & TP PRESISI (ANTI-SWEEP):',
      '   - SL WAJIB di luar swing high/low invalidasi + buffer aman (untuk XAUUSD: 40–65 pips).',
      '   - TP1: Target likuiditas terdekat (~1.8R).',
      '   - TP2: Target External Range Liquidity (~3.2R).',
      '',
      'Kembalikan HANYA JSON valid tanpa markdown backtick dengan format persis:',
      '{',
      `  "pair": "${selectedPair}",`,
      `  "timeframe": "${selectedTf}",`,
      '  "decision": "BUY atau SELL",',
      '  "entry": "rentang harga POI presisi sesuai harga live",',
      '  "sl": "harga SL aman di luar struktur",',
      '  "tp1": "harga TP1 realistis",',
      '  "tp2": "harga TP2 ekspansi",',
      '  "rr": "1:1.8 / 1:3.2",',
      '  "confidence": "92% (Grade S+++++)",',
      '  "reasons": [',
      '    "Time Window / Killzone: ...",',
      '    "Liquidity Sweep & IDM: ...",',
      '    "Structure (BMS/MSS Body Close): ...",',
      '    "POI & SL Buffer Anti-Sweep: ...",',
      '    "Target TP1 (BEP) & TP2 (ERL): ..."',
      '  ]',
      '}',
      '',
      'Aturan ketat:',
      '- Semua angka harga HARUS sesuai skala angka asli di data live.',
      '- JANGAN pernah menyebut kata AI, bot, model, atau Gemini di dalam output.'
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
    const decision = String(parsed.decision || 'SELL').toUpperCase().includes('BUY') ? 'BUY' : 'SELL';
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
      confidence: String(parsed.confidence || '91% (Grade S+++++)').trim(),
      reasons: Array.isArray(parsed.reasons) && parsed.reasons.length
        ? parsed.reasons.map(r => String(r).trim()).filter(Boolean)
        : [
            'Time Window / Killzone: Momentum aktif berada di jendela likuiditas sesi utama.',
            'Liquidity Sweep & IDM: Sapuan likuiditas jangka pendek terkonfirmasi sebelum dorongan harga.',
            'Structure (BMS/MSS Body Close): Setup searah struktur dominan dengan konfirmasi candle close.',
            'POI & SL Buffer Anti-Sweep: SL ditempatkan aman di luar invalidasi dengan buffer anti-sweep.',
            'Target TP1 (BEP) & TP2 (ERL): TP1 dikunci realistis (~1.8R) untuk amankan profit dan BEP.'
          ]
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
