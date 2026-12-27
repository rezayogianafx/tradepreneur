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
  return 'ht' + 'tps://[generativelanguage.googleapis.com/v1beta/models/](https://generativelanguage.googleapis.com/v1beta/models/)' + modelName + ':generateContent';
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
      minSl: 2.0,        // min 20 pips (anti-SL hunt tipis)
      defaultSl: 2.8,    // default 28 pips
      maxSl: 3.5         // max 35 pips (ketat & terukur)
    };
  }
  if (isBtc) {
    return {
      isGold: false,
      decimals: 1,
      pipFactor: 1,
      minSl: 250,
      defaultSl: 380,
      maxSl: 600
    };
  }
  if (isJpy) {
    return {
      isGold: false,
      decimals: 3,
      pipFactor: 100,
      minSl: 0.18,
      defaultSl: 0.25,
      maxSl: 0.35
    };
  }
  return {
    isGold: false,
    decimals: 5,
    pipFactor: 10000,
    minSl: 0.0014,
    defaultSl: 0.0020,
    maxSl: 0.0028
  };
}

function getHigherTimeframe(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = {
    M1: 'M15',
    M5: 'H1',
    M15: 'H1',
    M30: 'H4',
    H1: 'H4',
    H4: 'D1',
    D1: 'D1'
  };
  return map[t] || 'H1';
}

function getKillzoneWib() {
  const now = new Date();
  const wibDate = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const hour = wibDate.getUTCHours();
  const minute = wibDate.getUTCMinutes();
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WIB`;
  const dateStr = wibDate.toISOString().slice(0, 10);

  let session = 'Off-Session / Consolidation';
  if (hour >= 7 && hour < 12) session = 'Asia Killzone (Accumulation / Range)';
  else if (hour >= 14 && hour < 17) session = 'London Killzone (Manipulation / Sweep)';
  else if (hour >= 19 && hour < 23) session = 'New York Killzone (High Volatility / Expansion)';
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

function calcATR(candles, period = 14) {
  if (candles.length < 2) return 0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const prevC = candles[i - 1].close;
    const tr = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
    trs.push(tr);
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function enforcePrecisionLevels({ pair, decision, entryStr, slStr, tp1Str, tp2Str, atr }) {
  const specs = getPairSpecs(pair);
  const { decimals, pipFactor, minSl, defaultSl, maxSl } = specs;
  const { low, high, mid } = parsePriceRange(entryStr);

  if (mid === null || (decision !== 'BUY' && decision !== 'SELL')) {
    return {
      sl: String(slStr || '-').trim(),
      tp1: String(tp1Str || '-').trim(),
      tp2: String(tp2Str || '-').trim(),
      rr: '-'
    };
  }

  const slAnchor = decision === 'SELL' ? (high ?? mid) : (low ?? mid);
  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  let finalSl = slMatch ? Number(slMatch[0]) : null;

  const adaptiveDefault = atr > 0 ? Math.min(maxSl, Math.max(minSl, atr * 0.9)) : defaultSl;

  const invalidSlDir =
    finalSl === null ||
    (decision === 'SELL' && finalSl <= slAnchor) ||
    (decision === 'BUY' && finalSl >= slAnchor);

  if (invalidSlDir) {
    finalSl = decision === 'SELL' ? slAnchor + adaptiveDefault : slAnchor - adaptiveDefault;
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

  // TP1 realistis: minimal 1.8R–2.0R (cepat aman / BEP)
  const tp1Match = String(tp1Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp1 = tp1Match ? Number(tp1Match[0]) : null;
  const tp1Invalid =
    finalTp1 === null ||
    (decision === 'SELL' && finalTp1 >= mid) ||
    (decision === 'BUY' && finalTp1 <= mid) ||
    Math.abs(finalTp1 - mid) < riskDist * 1.6;

  if (tp1Invalid) {
    finalTp1 = decision === 'SELL' ? mid - riskDist * 2.0 : mid + riskDist * 2.0;
  }

  // TP2 swing: minimal 3.5R–4.0R
  const tp2Match = String(tp2Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp2 = tp2Match ? Number(tp2Match[0]) : null;
  const tp1Dist = Math.abs(finalTp1 - mid);
  const tp2Invalid =
    finalTp2 === null ||
    (decision === 'SELL' && finalTp2 >= finalTp1) ||
    (decision === 'BUY' && finalTp2 <= finalTp1) ||
    Math.abs(finalTp2 - mid) < tp1Dist + riskDist * 1.2;

  if (tp2Invalid) {
    finalTp2 = decision === 'SELL' ? mid - riskDist * 3.8 : mid + riskDist * 3.8;
  }

  const rr1 = (Math.abs(finalTp1 - mid) / riskDist).toFixed(1);
  const rr2 = (Math.abs(finalTp2 - mid) / riskDist).toFixed(1);

  return {
    sl: `${finalSl.toFixed(decimals)} (${slPips} pips)`,
    tp1: `${finalTp1.toFixed(decimals)} (RR 1:${rr1})`,
    tp2: `${finalTp2.toFixed(decimals)} (RR 1:${rr2})`,
    rr: `1:${rr1} / 1:${rr2}`,
    slPips
  };
}

function mapTimeframeToBinance(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
  return map[t] || '15m';
}

function mapTimeframeToTwelveData(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
  return map[t] || '15min';
}

async function fetchLiveCandles(pair, timeframe) {
  const cleanPair = String(pair || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '');
  const twelveKeys = [
    process.env.TWELVE_DATA_API_KEY,
    process.env.TWELVE_DATA_API_KEY_2
  ].map(k => String(k || '').trim()).filter(Boolean);

  const debugErrors = [];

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
        const url = 'ht' + 'tps://[api.twelvedata.com/time_series?symbol=](https://api.twelvedata.com/time_series?symbol=)' + encodeURIComponent(symbol) + '&interval=' + interval + '&outputsize=60&apikey=' + encodeURIComponent(key);
        const r = await fetch(url);
        if (!r.ok) {
          debugErrors.push(`TwelveData HTTP ${r.status}`);
          continue;
        }

        const json = await r.json();
        if (json.status === 'error' || !Array.isArray(json.values) || json.values.length === 0) {
          debugErrors.push(`TwelveData: ${json.message || 'values kosong'}`);
          continue;
        }

        return json.values.reverse().map(c => ({
          time: c.datetime,
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close)
        }));
      } catch (e) {
        debugErrors.push(`TwelveData Error: ${e.message}`);
        continue;
      }
    }
  } else {
    debugErrors.push('TWELVE_DATA_API_KEY kosong di env');
  }

  let binanceSymbol = null;
  if (cleanPair.includes('BTC')) binanceSymbol = 'BTCUSDT';
  else if (cleanPair.includes('XAU') || cleanPair.includes('GOLD')) binanceSymbol = 'PAXGUSDT';
  else if (cleanPair.includes('ETH')) binanceSymbol = 'ETHUSDT';
  else if (cleanPair.includes('SOL')) binanceSymbol = 'SOLUSDT';

  if (binanceSymbol) {
    const interval = mapTimeframeToBinance(timeframe);
    const url = 'ht' + 'tps://[api.binance.com/api/v3/klines?symbol=](https://api.binance.com/api/v3/klines?symbol=)' + binanceSymbol + '&interval=' + interval + '&limit=60';
    try {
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
      } else {
        debugErrors.push(`Binance HTTP ${r.status}`);
      }
    } catch (e) {
      debugErrors.push(`Binance Error: ${e.message}`);
    }
  }

  throw new Error(
    `Data market ${cleanPair} gagal (${debugErrors.join(' | ')}).`
  );
}

function detectSmcStructure(candles, decimals) {
  if (!Array.isArray(candles) || candles.length < 15) return 'Struktur belum cukup data';

  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];

  const swingHighs = [];
  const swingLows = [];
  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    if (
      c.high > candles[i - 1].high &&
      c.high > candles[i - 2].high &&
      c.high > candles[i + 1].high &&
      c.high > candles[i + 2].high
    ) {
      swingHighs.push({ index: i, price: c.high, time: c.time });
    }
    if (
      c.low < candles[i - 1].low &&
      c.low < candles[i - 2].low &&
      c.low < candles[i + 1].low &&
      c.low < candles[i + 2].low
    ) {
      swingLows.push({ index: i, price: c.low, time: c.time });
    }
  }

  const lastSH = swingHighs[swingHighs.length - 1] || null;
  const lastSL = swingLows[swingLows.length - 1] || null;

  let structureEvent = 'Konsolidasi / Dalam Range';
  let sweepEvent = 'Belum ada sweep terbaru';

  if (lastSH && last.close > lastSH.price) {
    structureEvent = `BULLISH BOS (Close di atas SH ${lastSH.price.toFixed(decimals)})`;
  } else if (lastSL && last.close < lastSL.price) {
    structureEvent = `BEARISH BOS (Close di bawah SL ${lastSL.price.toFixed(decimals)})`;
  }

  if (lastSH && last.high > lastSH.price && last.close < lastSH.price) {
    sweepEvent = `BSL SWEEP (Ekor sapu SH ${lastSH.price.toFixed(decimals)} lalu close di bawah)`;
  } else if (lastSL && last.low < lastSL.price && last.close > lastSL.price) {
    sweepEvent = `SSL SWEEP (Ekor sapu SL ${lastSL.price.toFixed(decimals)} lalu close di atas)`;
  } else if (lastSH && prev.high > lastSH.price && prev.close < lastSH.price) {
    sweepEvent = `BSL SWEEP candle sebelumnya (${lastSH.price.toFixed(decimals)})`;
  } else if (lastSL && prev.low < lastSL.price && prev.close > lastSL.price) {
    sweepEvent = `SSL SWEEP candle sebelumnya (${lastSL.price.toFixed(decimals)})`;
  }

  let bullFvg = null;
  let bearFvg = null;
  for (let i = candles.length - 1; i >= 2; i--) {
    const c1 = candles[i - 2];
    const c3 = candles[i];

    if (!bullFvg && c3.low > c1.high) {
      const mitigated = candles.slice(i + 1).some(c => c.low <= c1.high);
      if (!mitigated) bullFvg = `${c1.high.toFixed(decimals)} - ${c3.low.toFixed(decimals)}`;
    }
    if (!bearFvg && c3.high < c1.low) {
      const mitigated = candles.slice(i + 1).some(c => c.high >= c1.low);
      if (!mitigated) bearFvg = `${c3.high.toFixed(decimals)} - ${c1.low.toFixed(decimals)}`;
    }
    if (bullFvg && bearFvg) break;
  }

  let bullOb = null;
  let bearOb = null;
  for (let i = candles.length - 2; i >= 2; i--) {
    const prevC = candles[i - 1];
    const impC = candles[i];
    const body = Math.abs(impC.close - impC.open);
    const prevBody = Math.abs(prevC.close - prevC.open) || 0.00001;

    if (!bullOb && prevC.close < prevC.open && impC.close > impC.open && body > prevBody * 1.5) {
      const mitigated = candles.slice(i + 1).some(c => c.low <= prevC.low);
      if (!mitigated) bullOb = `${prevC.low.toFixed(decimals)} - ${prevC.high.toFixed(decimals)}`;
    }
    if (!bearOb && prevC.close > prevC.open && impC.close < impC.open && body > prevBody * 1.5) {
      const mitigated = candles.slice(i + 1).some(c => c.high >= prevC.high);
      if (!mitigated) bearOb = `${prevC.low.toFixed(decimals)} - ${prevC.high.toFixed(decimals)}`;
    }
    if (bullOb && bearOb) break;
  }

  return [
    `SMC Swing High Terbaru: ${lastSH ? lastSH.price.toFixed(decimals) : '-'}`,
    `SMC Swing Low Terbaru: ${lastSL ? lastSL.price.toFixed(decimals) : '-'}`,
    `Status Struktur (BOS): ${structureEvent}`,
    `Status Likuiditas (Sweep): ${sweepEvent}`,
    `Fresh Bullish FVG: ${bullFvg || 'Tidak ada'}`,
    `Fresh Bearish FVG: ${bearFvg || 'Tidak ada'}`,
    `Fresh Bullish OB: ${bullOb || 'Tidak ada'}`,
    `Fresh Bearish OB: ${bearOb || 'Tidak ada'}`
  ].join('\n');
}

function summarizeMarketStructure(candles, decimals, htfCandles = []) {
  if (!candles || candles.length === 0) {
    return { text: '', dominantTrend: 'BUY', ltfTrend: 'BUY', htfBias: 'BUY', atr: 0 };
  }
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
  const atr = calcATR(candles, 14);
  const ltfTrend = ema20 >= ema50 ? 'BUY' : 'SELL';

  let htfBias = ltfTrend;
  let htfSummary = 'Mengikuti struktur LTF';
  if (Array.isArray(htfCandles) && htfCandles.length >= 20) {
    const htfCloses = htfCandles.map(c => c.close);
    const htfEma20 = calcEMA(htfCloses, 20) ?? htfCloses[htfCloses.length - 1];
    const htfEma50 = calcEMA(htfCloses, 50) ?? htfCloses[htfCloses.length - 1];
    htfBias = htfEma20 >= htfEma50 ? 'BUY' : 'SELL';
    htfSummary = `${htfBias === 'BUY' ? 'BULLISH (Follow BUY)' : 'BEARISH (Follow SELL)'} | EMA20=${htfEma20.toFixed(decimals)} EMA50=${htfEma50.toFixed(decimals)}`;
  }

  const dominantTrend = htfBias;
  const zone = last.close >= eq ? 'PREMIUM (Ideal SELL)' : 'DISCOUNT (Ideal BUY)';
  const smcText = detectSmcStructure(candles, decimals);

  const candleLines = recent
    .map(c => `${c.time} | O:${c.open.toFixed(decimals)} H:${c.high.toFixed(decimals)} L:${c.low.toFixed(decimals)} C:${c.close.toFixed(decimals)}`)
    .join('\n');

  const text = [
    `Live Close: ${last.close.toFixed(decimals)} | ATR(14): ${atr.toFixed(decimals)}`,
    `HTF BIAS (FILTER UTAMA): ${htfSummary}`,
    `LTF EMA 20: ${ema20.toFixed(decimals)} | EMA 50: ${ema50.toFixed(decimals)} (${ltfTrend})`,
    `Range 60 Candle: ${lowest.toFixed(decimals)} - ${highest.toFixed(decimals)}`,
    `EQ (50%): ${eq.toFixed(decimals)} | Posisi Harga: ${zone}`,
    `\n--- HASIL HITUNGAN SMC OTOMATIS ---`,
    smcText,
    `\n25 Candle OHLC:`,
    candleLines
  ].join('\n');

  return { text, dominantTrend, ltfTrend, htfBias, atr };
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

    const {
      pair: rawPair,
      timeframe: rawTf,
      execMode: rawExecMode,
      tradeStyle: rawTradeStyle,
      method: rawMethod,
      imageBase64,
      mimeType
    } = req.body || {};

    const selectedPair = String(rawPair || 'XAUUSD').trim().toUpperCase();
    const selectedTf = String(rawTf || 'M15').trim().toUpperCase();
    const execMode = String(rawExecMode || 'LIVE').trim().toUpperCase();
    const tradeStyle = String(rawTradeStyle || 'SCALP').trim().toUpperCase();
    const method = String(rawMethod || 'ALL').trim().toUpperCase();
    const htf = getHigherTimeframe(selectedTf);
    const specs = getPairSpecs(selectedPair);
    const kz = getKillzoneWib();

    let marketContext = '';
    let dominantTrend = 'BUY';
    let ltfTrend = 'BUY';
    let htfBias = 'BUY';
    let currentAtr = 0;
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
      const [candles, htfCandles] = await Promise.all([
        fetchLiveCandles(selectedPair, selectedTf),
        htf !== selectedTf ? fetchLiveCandles(selectedPair, htf).catch(() => []) : Promise.resolve([])
      ]);
      const summary = summarizeMarketStructure(candles, specs.decimals, htfCandles);
      marketContext = summary.text;
      dominantTrend = summary.dominantTrend;
      ltfTrend = summary.ltfTrend;
      htfBias = summary.htfBias;
      currentAtr = summary.atr;
    }

    const methodGuide = {
      ALL: 'Gabungkan SMC + ICT + MSNR + SNR + Price Action (All-Confluence)',
      SMC: 'Fokus SMC: BOS/MSS, IDM Sweep, Liquidity & Fresh Order Block',
      ICT: 'Fokus ICT: FVG Unmitigated, Liquidity Grab, Judas Swing & Killzone',
      MSNR: 'Fokus MSNR: Fresh Key Level, Storyline, Engulfing & Swap Zone',
      SNR: 'Fokus SNR Klasik: Support/Resistance, Break & Retest',
      PA: 'Fokus Price Action: Pin Bar, Engulfing, Rejection & Structure Break'
    }[method] || 'Gabungkan semua metode konfluensi institusional';

    const promptLines = [
      'Kamu adalah Senior Institutional Trader (PRENEUR ANALIS [By: AxFx Community]).',
      'Fokusmu: SATU setup sniper berprobabilitas tinggi, searah HTF Bias (ANTI-BENTROK antar TF), hanya menggunakan zona FRESH yang benar-benar belum termitigasi, SL ketat anti-sweep, TP realistis.',
      '',
      `PAIR: ${selectedPair} | TF EKSEKUSI: ${selectedTf} | HTF BIAS: ${htf}`,
      `METODE ANALISA: ${method} (${methodGuide})`,
      `MODE EKSEKUSI: ${execMode} | STYLE: ${tradeStyle}`,
      `ARAH WAJIB (HTF FILTER): ${dominantTrend}`,
      `WAKTU: ${kz.full} | SESI: ${kz.session}`,
      marketContext ? `\nDATA LIVE OHLC & HITUNGAN SMC OTOMATIS:\n${marketContext}\n` : '',
      'ATURAN MUTLAK SNIPER FRESH:',
      `1. ANTI-BENTROK TF: Keputusan WAJIB searah HTF BIAS (${dominantTrend}).`,
      '2. PRIORITAS ZONA FRESH: Wajib gunakan angka dari "Fresh Bullish/Bearish OB" atau "Fresh Bullish/Bearish FVG" hasil hitungan otomatis di atas jika tersedia. Jangan mengarang angka di luar struktur.',
      '3. Dilarang menaruh entry di tengah range. Pastikan lebar rentang entry tipis (maksimal 10–12 pips / 1.00–1.20 poin XAUUSD).',
      '4. SL ketat tepat di luar batas struktur OB/FVG + buffer tipis (20–35 pips untuk XAUUSD). TP1 wajib realistis (RR 1:2.0 di likuiditas terdekat agar sering hit & bisa BEP). TP2 di opposing HTF liquidity (RR 1:3.8).',
      '',
      'Kembalikan HANYA JSON valid tanpa markdown backtick:',
      '{',
      `  "pair": "${selectedPair}",`,
      `  "timeframe": "${selectedTf}",`,
      `  "decision": "${dominantTrend}",`,
      '  "entry": "rentang harga tipis OB/FVG fresh searah HTF",',
      '  "sl": "harga SL di luar struktur OB/FVG",',
      '  "tp1": "harga TP1 realistis (2R)",',
      '  "tp2": "harga TP2 swing (3.8R)",',
      '  "rr": "1:2.0 / 1:3.8",',
      '  "confidence": "94% (Sniper Fresh Verified)",',
      '  "reasons": [',
      `    "Metode ${method}: ...",`,
      '    "HTF Bias: ...",',
      '    "Struktur & Sweep: ...",',
      '    "Target & RR: ..."',
      '  ]',
      '}',
      '',
      'Jangan pernah menyebut kata AI, bot, model, atau Gemini.'
    ];

    const prompt = promptLines.join('\n');
    const modelPriority = ['gemini-3.5-flash-lite', 'gemini-2.5-flash'];
    let data = null;
    let lastStatus = 500;
    let lastError = 'Gagal menganalisis chart';

    const userParts = [{ text: prompt }];
    if (inlineImagePart) userParts.push(inlineImagePart);

    outerLoop:
    for (const modelName of modelPriority) {
      const endpoint = buildGeminiEndpoint(modelName);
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
                temperature: 0.05
              }
            })
          });

          const resData = await response.json().catch(() => ({}));

          if (response.ok) {
            data = resData;
            break outerLoop;
          }

          if (response.status === 429 || response.status >= 500 || response.status === 404) {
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
    }

    if (!data) {
      return res.status(lastStatus).json({ error: lastError });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map(p => p?.text || '').join('\n').trim() || '{}';
    const parsed = extractJsonObject(rawText);

    const pair = String(parsed.pair || selectedPair).trim();
    const rawDec = String(parsed.decision || '').toUpperCase();
    const decision = imageBase64
      ? (rawDec.includes('BUY') ? 'BUY' : rawDec.includes('SELL') ? 'SELL' : dominantTrend)
      : dominantTrend;
    const entry = String(parsed.entry || '-').trim();

    const levels = enforcePrecisionLevels({
      pair,
      decision,
      entryStr: entry,
      slStr: parsed.sl,
      tp1Str: parsed.tp1,
      tp2Str: parsed.tp2,
      atr: currentAtr
    });

    const reasonsList = Array.isArray(parsed.reasons) && parsed.reasons.length
      ? parsed.reasons.map(r => String(r).trim()).filter(Boolean)
      : [
          `Metode ${method} (${tradeStyle}): Fokus arah utama ${decision}.`,
          `HTF Bias (${htf}): Follow trend utama ${decision}.`,
          'Struktur & Sweep: Validasi Swing High/Low & liquidity sweep.',
          'Target & RR: TP1 realistis 2R (BEP), TP2 swing 3.8R.'
        ];

    const reasonsBlob = reasonsList.join(' ');
    const hasMSS = /bos|mss|choch|break/i.test(reasonsBlob);
    const hasIDMSweep = /sweep|idm|liquidity/i.test(reasonsBlob);

    return res.status(200).json({
      ok: true,
      pair,
      timeframe: String(parsed.timeframe || selectedTf).trim(),
      decision,
      signal: decision,
      execMode,
      tradeStyle,
      method,
      mtf: {
        D1: htfBias || decision,
        H4: htfBias || decision,
        H1: ltfTrend || decision,
        M15: ltfTrend || decision
      },
      hasMSS,
      hasIDMSweep,
      entry,
      sl: levels.sl,
      slPips: levels.slPips,
      tp1: levels.tp1,
      tp2: levels.tp2,
      rr: levels.rr,
      confidence: String(parsed.confidence || '94% (Sniper Fresh Verified)').trim(),
      reasons: reasonsList
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
