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
  return '[https://generativelanguage.googleapis.com/v1beta/models/](https://generativelanguage.googleapis.com/v1beta/models/)' + encodeURIComponent(modelName) + ':generateContent';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parsePriceRange(entryStr) {
  const matches = String(entryStr || '').match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return { low: null, high: null, mid: null };
  const nums = matches.map(Number).filter(Number.isFinite);
  if (nums.length === 0) return { low: null, high: null, mid: null };
  const low = Math.min(...nums);
  const high = Math.max(...nums);
  return { low, high, mid: (low + high) / 2 };
}

function getPairSpecs(pair, tradeStyle = 'SCALP') {
  const p = String(pair || '');
  const isGold = /xau|gold/i.test(p);
  const isJpy = /jpy/i.test(p);
  const isBtc = /btc/i.test(p);
  const isSwing = /swing|intraday/i.test(String(tradeStyle || ''));

  if (isGold) {
    return isSwing
      ? {
          isGold: true,
          decimals: 2,
          pipFactor: 10,
          minSl: 3.5,         // 35 pips
          defaultSl: 4.5,     // 45 pips
          maxSl: 5.5,         // max 55 pips
          sweepBuffer: 1.0,   // buffer 10 pips
          maxZone: 1.5        // max lebar zona 15 pips
        }
      : {
          isGold: true,
          decimals: 2,
          pipFactor: 10,
          minSl: 2.5,         // min 25 pips (napas aman dari ekor tipis)
          defaultSl: 3.2,     // ideal 32 pips (sweet spot sedengan)
          maxSl: 3.8,         // max 38 pips (terkontrol, tidak lebar)
          sweepBuffer: 0.8,   // buffer 8 pips di luar struktur
          maxZone: 1.2        // max lebar zona 12 pips
        };
  }
  if (isBtc) {
    return {
      isGold: false,
      decimals: 1,
      pipFactor: 1,
      minSl: isSwing ? 300 : 200,
      defaultSl: isSwing ? 450 : 300,
      maxSl: isSwing ? 700 : 420,
      sweepBuffer: isSwing ? 90 : 50,
      maxZone: isSwing ? 150 : 90
    };
  }
  if (isJpy) {
    return {
      isGold: false,
      decimals: 3,
      pipFactor: 100,
      minSl: isSwing ? 0.22 : 0.16,
      defaultSl: isSwing ? 0.32 : 0.22,
      maxSl: isSwing ? 0.45 : 0.30,
      sweepBuffer: 0.05,
      maxZone: isSwing ? 0.10 : 0.07
    };
  }
  return {
    isGold: false,
    decimals: 5,
    pipFactor: 10000,
    minSl: isSwing ? 0.0018 : 0.0014,
    defaultSl: isSwing ? 0.0026 : 0.0019,
    maxSl: isSwing ? 0.0036 : 0.0025,
    sweepBuffer: 0.0004,
    maxZone: isSwing ? 0.0008 : 0.0006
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

function enforcePrecisionLevels({ pair, tradeStyle, decision, entryStr, slStr, tp1Str, tp2Str, atr, swingHigh, swingLow }) {
  const specs = getPairSpecs(pair, tradeStyle);
  const { decimals, pipFactor, minSl, defaultSl, maxSl, sweepBuffer, maxZone } = specs;
  let { low, high, mid } = parsePriceRange(entryStr);

  if (mid === null || (decision !== 'BUY' && decision !== 'SELL')) {
    return {
      entry: String(entryStr || '-').trim(),
      sl: String(slStr || '-').trim(),
      tp1: String(tp1Str || '-').trim(),
      tp2: String(tp2Str || '-').trim(),
      rr: '-',
      slPips: 0
    };
  }

  // 1. PANGKAS ZONA ENTRY BIAR TETAP TIPIS & PRESISI (max 12 pips XAUUSD SCALP)
  if (high - low > maxZone) {
    if (decision === 'SELL') {
      low = high - maxZone;
    } else {
      high = low + maxZone;
    }
    mid = (low + high) / 2;
  }
  const cleanEntry = `${low.toFixed(decimals)} - ${high.toFixed(decimals)}`;

  // 2. HITUNG SL SWEET-SPOT DARI MID ENTRY
  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  let finalSl = slMatch ? Number(slMatch[0]) : null;

  const dynamicBuffer = Math.min(sweepBuffer, Math.max(sweepBuffer * 0.65, atr * 0.25));
  const adaptiveDefault = atr > 0 ? Math.min(maxSl, Math.max(minSl, atr * 0.95)) : defaultSl;

  const invalidSlDir =
    finalSl === null ||
    (decision === 'SELL' && finalSl <= mid) ||
    (decision === 'BUY' && finalSl >= mid);

  if (invalidSlDir) {
    finalSl = decision === 'SELL' ? mid + adaptiveDefault : mid - adaptiveDefault;
  }

  // Proteksi swing terdekat HANYA jika masih di dalam batas maxSl (anti-melar)
  if (decision === 'SELL' && Number.isFinite(swingHigh) && swingHigh > mid && (swingHigh + dynamicBuffer - mid) <= maxSl) {
    const protectedSl = swingHigh + dynamicBuffer;
    if (finalSl < protectedSl) finalSl = protectedSl;
  }
  if (decision === 'BUY' && Number.isFinite(swingLow) && swingLow < mid && (mid - (swingLow - dynamicBuffer)) <= maxSl) {
    const protectedSl = swingLow - dynamicBuffer;
    if (finalSl > protectedSl) finalSl = protectedSl;
  }

  // 3. HARD CLAMP SL ke [minSl, maxSl] (25–38 pips untuk XAUUSD SCALP)
  const rawRisk = Math.abs(finalSl - mid);
  if (rawRisk < minSl) {
    finalSl = decision === 'SELL' ? mid + minSl : mid - minSl;
  } else if (rawRisk > maxSl) {
    finalSl = decision === 'SELL' ? mid + maxSl : mid - maxSl;
  }

  const riskDist = Math.abs(finalSl - mid);
  const slPips = Math.round(riskDist * pipFactor);

  // 4. TP1 (1.8R–2.2R untuk partial/BEP) & TP2 (3.5R–4.0R)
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
    entry: cleanEntry,
    sl: `${finalSl.toFixed(decimals)} (${slPips} pips)`,
    tp1: `${finalTp1.toFixed(decimals)} (RR 1:${rr1})`,
    tp2: `${finalTp2.toFixed(decimals)} (RR 1:${rr2})`,
    rr: `1:${rr1} / 1:${rr2}`,
    slPips
  };
}

function mapTimeframeToTwelveData(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
  return map[t] || '15min';
}

// 100% MURNI TWELVEDATA
async function fetchLiveCandles(pair, timeframe) {
  const cleanPair = String(pair || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '');
  const twelveKeys = [
    process.env.TWELVE_DATA_API_KEY,
    process.env.TWELVE_DATA_API_KEY_2
  ].map(k => String(k || '').trim()).filter(Boolean);

  if (twelveKeys.length === 0) {
    throw new Error('TWELVE_DATA_API_KEY belum diatur di Environment Variables Vercel.');
  }

  const symbolMap = {
    XAUUSD: 'XAU/USD',
    GOLD: 'XAU/USD',
    BTCUSD: 'BTC/USD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY',
    GBPJPY: 'GBP/JPY',
    AUDUSD: 'AUD/USD',
    USDCAD: 'USD/CAD',
    USDCHF: 'USD/CHF',
    NZDUSD: 'NZD/USD'
  };
  const symbol = symbolMap[cleanPair] || `${cleanPair.slice(0, 3)}/${cleanPair.slice(3)}`;
  const interval = mapTimeframeToTwelveData(timeframe);
  const debugErrors = [];

  for (let idx = 0; idx < twelveKeys.length; idx++) {
    const key = twelveKeys[idx];
    const url = '[https://api.twelvedata.com/time_series?symbol=](https://api.twelvedata.com/time_series?symbol=)' + encodeURIComponent(symbol) + '&interval=' + encodeURIComponent(interval) + '&outputsize=60&apikey=' + encodeURIComponent(key);
    try {
      const r = await fetchWithTimeout(url, {}, 8000);
      if (!r.ok) {
        debugErrors.push(`Key#${idx + 1} HTTP ${r.status}`);
        continue;
      }

      const json = await r.json();
      if (json.status === 'error' || !Array.isArray(json.values) || json.values.length === 0) {
        debugErrors.push(`Key#${idx + 1}: ${json.message || 'values kosong'}`);
        continue;
      }

      const candles = json.values
        .slice()
        .reverse()
        .map(c => ({
          time: c.datetime,
          open: Number(c.open),
          high: Number(c.high),
          low: Number(c.low),
          close: Number(c.close)
        }))
        .filter(c => Number.isFinite(c.open) && Number.isFinite(c.high) && Number.isFinite(c.low) && Number.isFinite(c.close));

      if (candles.length > 0) return candles;
      debugErrors.push(`Key#${idx + 1}: data OHLC tidak valid`);
    } catch (e) {
      debugErrors.push(`Key#${idx + 1}: ${e.name === 'AbortError' ? 'Timeout' : e.message}`);
    }
  }

  throw new Error(`Data murni ${symbol} (TwelveData) gagal: ${debugErrors.join(' | ')}`);
}

function detectSmcStructure(candles, decimals) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { text: 'Struktur belum cukup data', lastSH: null, lastSL: null };
  }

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

  const text = [
    `SMC Swing High (BSL Liquidity): ${lastSH ? lastSH.price.toFixed(decimals) : '-'}`,
    `SMC Swing Low (SSL Liquidity): ${lastSL ? lastSL.price.toFixed(decimals) : '-'}`,
    `Status Struktur (BOS): ${structureEvent}`,
    `Status Likuiditas (Sweep): ${sweepEvent}`,
    `Fresh Bullish FVG: ${bullFvg || 'Tidak ada'}`,
    `Fresh Bearish FVG: ${bearFvg || 'Tidak ada'}`,
    `Fresh Bullish OB: ${bullOb || 'Tidak ada'}`,
    `Fresh Bearish OB: ${bearOb || 'Tidak ada'}`
  ].join('\n');

  return { text, lastSH: lastSH?.price ?? null, lastSL: lastSL?.price ?? null };
}

function summarizeMarketStructure(candles, decimals, htfCandles = []) {
  if (!candles || candles.length === 0) {
    return { text: '', dominantTrend: 'BUY', ltfTrend: 'BUY', htfBias: 'BUY', atr: 0, swingHigh: null, swingLow: null };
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
  const smc = detectSmcStructure(candles, decimals);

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
    smc.text,
    `\n25 Candle OHLC:`,
    candleLines
  ].join('\n');

  return { text, dominantTrend, ltfTrend, htfBias, atr, swingHigh: smc.lastSH, swingLow: smc.lastSL };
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
      setupType: rawSetupType,
      imageBase64,
      mimeType
    } = req.body || {};

    const selectedPair = String(rawPair || 'XAUUSD').trim().toUpperCase();
    const selectedTf = String(rawTf || 'M15').trim().toUpperCase();
    const execMode = String(rawExecMode || 'LIVE').trim().toUpperCase();
    const tradeStyle = String(rawTradeStyle || 'SCALP').trim().toUpperCase();
    const method = String(rawMethod || 'ALL').trim().toUpperCase();
    const setupType = String(rawSetupType || 'STRONG_HIGH_PROB').trim().toUpperCase();
    const htf = getHigherTimeframe(selectedTf);
    const specs = getPairSpecs(selectedPair, tradeStyle);
    const kz = getKillzoneWib();

    let marketContext = '';
    let dominantTrend = 'BUY';
    let ltfTrend = 'BUY';
    let htfBias = 'BUY';
    let currentAtr = 0;
    let swingHigh = null;
    let swingLow = null;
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
      swingHigh = summary.swingHigh;
      swingLow = summary.swingLow;
    }

    let targetDecision = dominantTrend;
    if (execMode === 'BUY_LIMIT') {
      targetDecision = 'BUY';
    } else if (execMode === 'SELL_LIMIT') {
      targetDecision = 'SELL';
    } else if (setupType === 'COUNTER_HIGH_PROB') {
      targetDecision = dominantTrend === 'BUY' ? 'SELL' : 'BUY';
    }

    const setupLabel = setupType === 'COUNTER_HIGH_PROB'
      ? 'COUNTER TREND HIGH PROBABILITY (Wajib tunggu Liquidity Sweep / Rejection / CHoCH melawan HTF Bias)'
      : 'STRONG + HIGH PROBABILITY (Searah HTF Bias + Fresh OB/FVG + BOS/MSS Valid)';

    const execLabel = execMode === 'BUY_LIMIT'
      ? 'BUY LIMIT (Pending Order di zona Discount / Fresh Bullish OB/FVG)'
      : execMode === 'SELL_LIMIT'
      ? 'SELL LIMIT (Pending Order di zona Premium / Fresh Bearish OB/FVG)'
      : execMode === 'AUTO_LIMIT'
      ? 'PENDING LIMIT (Pilih Buy Limit / Sell Limit terbaik di zona ekstrem)'
      : 'LIVE MARKET (Instant Execution)';

    const methodGuide = {
      ALL: 'Gabungkan SMC + ICT + MSNR + SNR + Price Action (All-Confluence)',
      SMC: 'Fokus SMC: BOS/MSS, IDM Sweep, Liquidity & Fresh Order Block',
      ICT: 'Fokus ICT: FVG Unmitigated, Liquidity Grab, Judas Swing & Killzone',
      MSNR: 'Fokus MSNR: Fresh Key Level, Storyline, Engulfing & Swap Zone',
      SNR: 'Fokus SNR Klasik: Support/Resistance, Break & Retest',
      PA: 'Fokus Price Action: Pin Bar, Engulfing, Rejection & Structure Break'
    }[method] || 'Gabungkan semua metode konfluensi institusional';

    const minSlPips = Math.round(specs.minSl * specs.pipFactor);
    const defaultSlPips = Math.round(specs.defaultSl * specs.pipFactor);
    const maxSlPips = Math.round(specs.maxSl * specs.pipFactor);
    const maxZonePips = Math.round(specs.maxZone * specs.pipFactor);

    const promptLines = [
      'Kamu adalah Senior Institutional Trader (PRENEUR ANALIS [By: AxFx Community]).',
      'Fokusmu: SATU setup PREMIUM GRADE A+ (High Probability, Anti-Jebol) dengan zona tipis & SL ideal (tidak terlalu tipis, tidak lebar).',
      '',
      `PAIR: ${selectedPair} | TF EKSEKUSI: ${selectedTf} | HTF BIAS: ${htf} (${htfBias})`,
      `METODE ANALISA: ${method} (${methodGuide})`,
      `MODE EKSEKUSI: ${execLabel}`,
      `TIPE SETUP: ${setupLabel}`,
      `ARAH WAJIB: ${targetDecision} | STYLE: ${tradeStyle}`,
      `WAKTU: ${kz.full} | SESI: ${kz.session}`,
      marketContext ? `\nDATA LIVE OHLC & HITUNGAN SMC OTOMATIS (MURNI TWELVEDATA):\n${marketContext}\n` : '',
      'ATURAN MUTLAK PREMIUM SETUP (ANTI-JEBOL):',
      `1. ARAH WAJIB: Keputusan harus ${targetDecision}.`,
      `2. ZONA ENTRY TIPIS: Rentang harga entry MAKSIMAL ${maxZonePips} pips di area Fresh OB/FVG atau OTE ekstrem (bukan tengah range).`,
      `3. SL SWEET-SPOT (ANTI-SWEEP RINGAN): SL wajib di rentang ${minSlPips}–${maxSlPips} pips (ideal ${defaultSlPips} pips) di luar batas struktur OB/FVG/Swing terdekat.`,
      '4. VALIDASI KONFIRMASI: Wajib jelaskan status sweep/liquidity dan konfirmasi BOS/MSS atau alasan mengapa harus menunggu rejection sebelum entry.',
      '5. TP REALISTIS: TP1 minimal RR 1:2.0 (partial/BEP). TP2 RR 1:3.8.',
      '',
      'Kembalikan HANYA JSON valid tanpa markdown backtick:',
      '{',
      `  "pair": "${selectedPair}",`,
      `  "timeframe": "${selectedTf}",`,
      `  "decision": "${targetDecision}",`,
      `  "entry": "rentang tipis max ${maxZonePips} pips",`,
      `  "sl": "harga SL ideal ${minSlPips}-${maxSlPips} pips",`,
      '  "tp1": "harga TP1 (2R)",',
      '  "tp2": "harga TP2 (3.8R)",',
      '  "rr": "1:2.0 / 1:3.8",',
      '  "confidence": "96% (Premium A+)",',
      '  "reasons": [',
      `    "Metode ${method}: ...",`,
      '    "HTF Bias & Validasi BOS/MSS: ...",',
      '    "Proteksi SL Sweet-Spot: ...",',
      '    "Target & RR: ..."',
      '  ]',
      '}',
      '',
      'Jangan pernah menyebut kata AI, bot, model, atau Gemini.'
    ];

    const prompt = promptLines.join('\n');
    const modelPriority = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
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
          const response = await fetchWithTimeout(endpoint, {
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
          }, 12000);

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
          lastError = err.name === 'AbortError'
            ? 'Timeout saat menghubungi server analisa'
            : (err?.message || 'Kesalahan jaringan saat menganalisis chart');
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
      ? (rawDec.includes('BUY') ? 'BUY' : rawDec.includes('SELL') ? 'SELL' : targetDecision)
      : targetDecision;

    const levels = enforcePrecisionLevels({
      pair,
      tradeStyle,
      decision,
      entryStr: String(parsed.entry || '-').trim(),
      slStr: parsed.sl,
      tp1Str: parsed.tp1,
      tp2Str: parsed.tp2,
      atr: currentAtr,
      swingHigh,
      swingLow
    });

    const reasonsList = Array.isArray(parsed.reasons) && parsed.reasons.length
      ? parsed.reasons.map(r => String(r).trim()).filter(Boolean)
      : [
          `Metode ${method} (${tradeStyle}): Fokus arah ${decision}.`,
          `HTF Bias (${htf}): ${htfBias} | Setup: ${setupType}.`,
          `SL Sweet-Spot: Zona max ${maxZonePips} pips, SL terkontrol ${levels.slPips} pips.`,
          'Target & RR: TP1 realistis 2R (BEP), TP2 swing 3.8R.'
        ];

    const reasonsBlob = reasonsList.join(' ');
    const hasMSS = /bos|mss|choch|break/i.test(reasonsBlob);
    const hasIDMSweep = /sweep|idm|liquidity/i.test(reasonsBlob);
    const signalLabel = execMode === 'BUY_LIMIT'
      ? 'BUY LIMIT'
      : execMode === 'SELL_LIMIT'
      ? 'SELL LIMIT'
      : decision;

    return res.status(200).json({
      ok: true,
      pair,
      timeframe: String(parsed.timeframe || selectedTf).trim(),
      decision,
      signal: signalLabel,
      execMode,
      setupType,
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
      entry: levels.entry,
      sl: levels.sl,
      slPips: levels.slPips,
      tp1: levels.tp1,
      tp2: levels.tp2,
      rr: levels.rr,
      confidence: String(parsed.confidence || '96% (Premium A+)').trim(),
      reasons: reasonsList
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
