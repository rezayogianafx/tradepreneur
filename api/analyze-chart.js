import aiEngine from './_ai-engine.js';
const { checkAndConsumeQuota, getAnalysisCache, setAnalysisCache, runSmartAI } = aiEngine;

const CANDLE_CACHE = new Map();
const CACHE_TTL_MS = 5 * 1000;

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

// Anti-Markdown URL builder (dijamin bebas "Invalid URL")
function buildTwelveDataUrl(symbol, interval, outputsize, apiKey) {
  const base = 'ht' + 'tps://' + 'api.' + 'twelvedata.' + 'com' + '/time_series';
  const params = new URLSearchParams({
    symbol: String(symbol || '').trim(),
    interval: String(interval || '').trim(),
    outputsize: String(outputsize || 100),
    apikey: String(apiKey || '').trim()
  });
  return base + '?' + params.toString();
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

function normalizeMethodKey(raw) {
  const m = String(raw || 'ALL').trim().toUpperCase();
  if (m.includes('MSNR') || m.includes('SNR') || m.includes('SND')) return 'SNR';
  if (m.includes('ICT')) return 'ICT';
  if (m.includes('SMC')) return 'SMC';
  return 'ALL';
}

// 1. SPECS ADAPTIF (MIN SL 30 PIPS, MIN TP1 60 PIPS, SWING JAUH)
function getPairSpecs(pair, tradeStyle = 'SCALP') {
  const p = String(pair || '');
  const isGold = /xau|gold/i.test(p);
  const isJpy = /jpy/i.test(p);
  const isBtc = /btc/i.test(p);
  const isSwing = /swing|intraday/i.test(String(tradeStyle || ''));

  const minSlPips = 30;
  const minTp1Pips = 60;
  const minSwingTpPips = isSwing ? 180 : 140;

  if (isGold) {
    return isSwing
      ? {
          isGold: true, decimals: 2, pipFactor: 10,
          minSlPips, minTp1Pips, minSwingTpPips,
          minSl: 3.0, defaultSl: 4.5, maxSl: 8.5,
          minTp1Dist: 6.0, minSwingTpDist: 18.0,
          sweepBuffer: 1.2, maxZone: 1.3
        }
      : {
          isGold: true, decimals: 2, pipFactor: 10,
          minSlPips, minTp1Pips, minSwingTpPips,
          minSl: 3.0, defaultSl: 3.8, maxSl: 6.5,
          minTp1Dist: 6.0, minSwingTpDist: 14.0,
          sweepBuffer: 0.9, maxZone: 1.0
        };
  }
  if (isBtc) {
    return {
      isGold: false, decimals: 1, pipFactor: 1,
      minSlPips: isSwing ? 420 : 300, minTp1Pips: isSwing ? 800 : 600, minSwingTpPips: isSwing ? 2200 : 1500,
      minSl: isSwing ? 420 : 300, defaultSl: isSwing ? 600 : 420, maxSl: isSwing ? 1200 : 800,
      minTp1Dist: isSwing ? 800 : 600, minSwingTpDist: isSwing ? 2200 : 1500,
      sweepBuffer: isSwing ? 120 : 80, maxZone: isSwing ? 170 : 110
    };
  }
  if (isJpy) {
    return {
      isGold: false, decimals: 3, pipFactor: 100,
      minSlPips, minTp1Pips, minSwingTpPips,
      minSl: 0.30, defaultSl: isSwing ? 0.45 : 0.35, maxSl: isSwing ? 0.80 : 0.58,
      minTp1Dist: 0.60, minSwingTpDist: isSwing ? 1.80 : 1.40,
      sweepBuffer: 0.08, maxZone: isSwing ? 0.12 : 0.09
    };
  }
  return {
    isGold: false, decimals: 5, pipFactor: 10000,
    minSlPips, minTp1Pips, minSwingTpPips,
    minSl: 0.0030, defaultSl: isSwing ? 0.0042 : 0.0034, maxSl: isSwing ? 0.0072 : 0.0052,
    minTp1Dist: 0.0060, minSwingTpDist: isSwing ? 0.0180 : 0.0140,
    sweepBuffer: 0.0006, maxZone: isSwing ? 0.0010 : 0.0008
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
  let volMult = 0.95;
  if (hour >= 7 && hour < 12) {
    session = 'Asia Killzone (Accumulation / Range)';
    volMult = 0.95;
  } else if (hour >= 14 && hour < 17) {
    session = 'London Killzone (Manipulation / Sweep)';
    volMult = 1.15;
  } else if (hour >= 19 && hour < 23) {
    session = 'New York Killzone (High Volatility / Expansion)';
    volMult = 1.25;
  } else if (hour >= 23 || hour < 2) {
    session = 'NY PM / Late Session';
    volMult = 1.05;
  }

  return { full: `${dateStr} ${timeStr}`, session, volMult };
}

function calcEMA(values, period) {
  if (!values.length) return null;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return ema;
}

function calcATR(candles, period = 14) {
  if (candles.length < 2) return 0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const prevC = candles[i - 1].close;
    trs.push(Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC)));
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

function mapTimeframeToTwelveData(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = { M1: '1min', M3: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
  return map[t] || '15min';
}

function aggregateCandles(candles, groupSize = 3) {
  const result = [];
  for (let i = 0; i < candles.length; i += groupSize) {
    const chunk = candles.slice(i, i + groupSize);
    if (chunk.length === 0) continue;
    result.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map(c => c.high)),
      low: Math.min(...chunk.map(c => c.low)),
      close: chunk[chunk.length - 1].close
    });
  }
  return result;
}

function normalizeSymbol(pair) {
  const cleanPair = String(pair || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '');
  const symbolMap = {
    XAUUSD: 'XAU/USD', GOLD: 'XAU/USD', BTCUSD: 'BTC/USD',
    EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD', USDJPY: 'USD/JPY',
    GBPJPY: 'GBP/JPY', AUDUSD: 'AUD/USD', USDCAD: 'USD/CAD',
    USDCHF: 'USD/CHF', NZDUSD: 'NZD/USD'
  };
  return symbolMap[cleanPair] || `${cleanPair.slice(0, 3)}/${cleanPair.slice(3)}`;
}

async function fetchBinanceCandles(symbolPair = 'BTCUSDT', timeframe = 'M15', limit = 100) {
  const tfMap = { M1: '1m', M3: '3m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
  const interval = tfMap[String(timeframe || 'M15').toUpperCase()] || '15m';
  const base = 'ht' + 'tps://' + '[api.binance.com/api/v3/klines](https://api.binance.com/api/v3/klines)';
  const params = new URLSearchParams({
    symbol: symbolPair,
    interval,
    limit: String(limit)
  });
  const r = await fetchWithTimeout(`${base}?${params.toString()}`, {}, 5000);
  if (!r.ok) throw new Error(`Binance HTTP ${r.status}`);
  const raw = await r.json();
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('Binance data kosong');
  return raw.map(k => ({
    time: new Date(k[0]).toISOString().replace('T', ' ').slice(0, 19),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4])
  })).filter(c => Number.isFinite(c.close));
}

async function fetchLiveCandles(pair, timeframe, outputsize = 100) {
  const symbol = normalizeSymbol(pair);
  const tfUpper = String(timeframe || 'M15').toUpperCase().trim();
  const interval = mapTimeframeToTwelveData(tfUpper);
  const cacheKey = `${symbol}:${tfUpper}:${outputsize}`;
  const cached = CANDLE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.candles;
  }

  // Real-time 24/7 feed khusus BTCUSD via Binance
  if (/BTC/i.test(pair)) {
    try {
      const binanceCandles = await fetchBinanceCandles('BTCUSDT', tfUpper, outputsize);
      if (binanceCandles.length > 0) {
        CANDLE_CACHE.set(cacheKey, { ts: Date.now(), candles: binanceCandles });
        return binanceCandles;
      }
    } catch {}
  }

  const twelveKeys = [
    process.env.TWELVE_DATA_API_KEY,
    process.env.TWELVE_DATA_API_KEY_2
  ].map(k => String(k || '').trim()).filter(Boolean);

  if (twelveKeys.length === 0) {
    throw new Error('TWELVE_DATA_API_KEY belum diatur di Environment Variables Vercel.');
  }

  const debugErrors = [];

  for (let idx = 0; idx < twelveKeys.length; idx++) {
    const key = twelveKeys[idx];
    const url = buildTwelveDataUrl(symbol, interval, outputsize, key);
    try {
      const r = await fetchWithTimeout(url, {}, 7500);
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

      if (candles.length > 0) {
        const finalCandles = tfUpper === 'M3' ? aggregateCandles(candles, 3) : candles;
        CANDLE_CACHE.set(cacheKey, { ts: Date.now(), candles: finalCandles });
        return finalCandles;
      }
      debugErrors.push(`Key#${idx + 1}: data OHLC tidak valid`);
    } catch (e) {
      debugErrors.push(`Key#${idx + 1}: ${e?.name === 'AbortError' ? 'Timeout' : (e?.message || 'Fetch error')}`);
    }
  }

  throw new Error(`Data murni ${symbol} ${tfUpper} (TwelveData) gagal: ${debugErrors.join(' | ')}`);
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const i = cursor++;
      try {
        results[i] = { status: 'fulfilled', value: await worker(items[i], i) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, next);
  await Promise.all(workers);
  return results;
}

function detectSessionAndPoolLiquidity(candles, decimals, pipFactor) {
  if (!Array.isArray(candles) || candles.length < 10) {
    return { text: 'Likuiditas sesi belum cukup data', eqHighs: [], eqLows: [] };
  }

  const tol = Math.max(2 / pipFactor, calcATR(candles, 14) * 0.12);
  const swingsHigh = [];
  const swingsLow = [];

  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    if (c.high > candles[i - 1].high && c.high > candles[i - 2].high && c.high > candles[i + 1].high && c.high > candles[i + 2].high) {
      swingsHigh.push(c.high);
    }
    if (c.low < candles[i - 1].low && c.low < candles[i - 2].low && c.low < candles[i + 1].low && c.low < candles[i + 2].low) {
      swingsLow.push(c.low);
    }
  }

  const eqHighs = [];
  const eqLows = [];
  for (let i = 0; i < swingsHigh.length; i++) {
    for (let j = i + 1; j < swingsHigh.length; j++) {
      if (Math.abs(swingsHigh[i] - swingsHigh[j]) <= tol) {
        eqHighs.push((swingsHigh[i] + swingsHigh[j]) / 2);
      }
    }
  }
  for (let i = 0; i < swingsLow.length; i++) {
    for (let j = i + 1; j < swingsLow.length; j++) {
      if (Math.abs(swingsLow[i] - swingsLow[j]) <= tol) {
        eqLows.push((swingsLow[i] + swingsLow[j]) / 2);
      }
    }
  }

  const buckets = { asia: [], london: [], ny: [] };
  for (const c of candles) {
    const dt = new Date(String(c.time).replace(' ', 'T') + 'Z');
    if (Number.isNaN(dt.getTime())) continue;
    const wibHour = (dt.getUTCHours() + 7) % 24;
    if (wibHour >= 7 && wibHour < 14) buckets.asia.push(c);
    else if (wibHour >= 14 && wibHour < 19) buckets.london.push(c);
    else if (wibHour >= 19 || wibHour < 2) buckets.ny.push(c);
  }

  const summarizeBucket = (arr, label) => {
    if (!arr.length) return `${label}: -`;
    const hi = Math.max(...arr.map(x => x.high)).toFixed(decimals);
    const lo = Math.min(...arr.map(x => x.low)).toFixed(decimals);
    return `${label} (${lo}-${hi})`;
  };

  const uniqueHighs = [...new Set(eqHighs.map(n => n.toFixed(decimals)))];
  const uniqueLows = [...new Set(eqLows.map(n => n.toFixed(decimals)))];

  const text = [
    `Session Pools: ${summarizeBucket(buckets.asia, 'Asia')} | ${summarizeBucket(buckets.london, 'London')} | ${summarizeBucket(buckets.ny, 'NY')}`,
    `Equal Highs (BSL Pool): ${uniqueHighs.length ? uniqueHighs.slice(-3).join(', ') : 'Tidak ada'}`,
    `Equal Lows (SSL Pool): ${uniqueLows.length ? uniqueLows.slice(-3).join(', ') : 'Tidak ada'}`
  ].join('\n');

  return {
    text,
    eqHighs: uniqueHighs.map(Number).filter(Number.isFinite),
    eqLows: uniqueLows.map(Number).filter(Number.isFinite)
  };
}

function detectSmcStructure(candles, decimals, pipFactor = 10) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      text: 'Struktur belum cukup data',
      lastSH: null, lastSL: null, lowest: null, highest: null,
      swingHighs: [], swingLows: [],
      bullOb: null, bearOb: null, bullFvg: null, bearFvg: null,
      bullObs: [], bearObs: [], bullFvgs: [], bearFvgs: [],
      eqHighs: [], eqLows: [],
      trend: 'BUY', sweepDetected: false, bosDetected: false,
      structureEvent: 'Belum cukup data', sweepEvent: 'Belum ada sweep'
    };
  }

  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const atr = calcATR(candles, 14) || 0;
  const lowest = Math.min(...candles.map(c => c.low));
  const highest = Math.max(...candles.map(c => c.high));

  const swingHighs = [];
  const swingLows = [];
  for (let i = 2; i < candles.length - 2; i++) {
    const c = candles[i];
    if (c.high > candles[i - 1].high && c.high > candles[i - 2].high && c.high > candles[i + 1].high && c.high > candles[i + 2].high) {
      swingHighs.push({ index: i, price: c.high, time: c.time });
    }
    if (c.low < candles[i - 1].low && c.low < candles[i - 2].low && c.low < candles[i + 1].low && c.low < candles[i + 2].low) {
      swingLows.push({ index: i, price: c.low, time: c.time });
    }
  }

  const lastSH = swingHighs[swingHighs.length - 1] || null;
  const lastSL = swingLows[swingLows.length - 1] || null;
  const prevSH = swingHighs[swingHighs.length - 2] || null;
  const prevSL = swingLows[swingLows.length - 2] || null;

  let structureEvent = 'Konsolidasi / Dalam Range';
  let sweepEvent = 'Belum ada sweep terbaru';
  let bosDetected = false;
  let sweepDetected = false;

  if (lastSH && last.close > lastSH.price) {
    structureEvent = `BULLISH BOS (Close > SH ${lastSH.price.toFixed(decimals)})`;
    bosDetected = true;
  } else if (lastSL && last.close < lastSL.price) {
    structureEvent = `BEARISH BOS (Close < SL ${lastSL.price.toFixed(decimals)})`;
    bosDetected = true;
  }

  if (lastSH && last.high > lastSH.price && last.close < lastSH.price) {
    sweepEvent = `BSL SWEEP (${lastSH.price.toFixed(decimals)})`;
    sweepDetected = true;
  } else if (lastSL && last.low < lastSL.price && last.close > lastSL.price) {
    sweepEvent = `SSL SWEEP (${lastSL.price.toFixed(decimals)})`;
    sweepDetected = true;
  } else if (lastSH && prev.high > lastSH.price && prev.close < lastSH.price) {
    sweepEvent = `BSL SWEEP prev (${lastSH.price.toFixed(decimals)})`;
    sweepDetected = true;
  } else if (lastSL && prev.low < lastSL.price && prev.close > lastSL.price) {
    sweepEvent = `SSL SWEEP prev (${lastSL.price.toFixed(decimals)})`;
    sweepDetected = true;
  }

  const closes = candles.map(c => c.close);
  const ema20 = calcEMA(closes, 20) ?? last.close;
  const ema50 = calcEMA(closes, 50) ?? last.close;
  let trend = ema20 >= ema50 ? 'BUY' : 'SELL';
  if (lastSH && prevSH && lastSL && prevSL) {
    if (lastSH.price > prevSH.price && lastSL.price > prevSL.price) trend = 'BUY';
    else if (lastSH.price < prevSH.price && lastSL.price < prevSL.price) trend = 'SELL';
  }

  const bullFvgs = [];
  const bearFvgs = [];
  for (let i = candles.length - 1; i >= 2; i--) {
    const c1 = candles[i - 2];
    const c3 = candles[i];
    if (c3.low > c1.high && !candles.slice(i + 1).some(c => c.close < c1.high)) {
      bullFvgs.push({ index: i, low: c1.high, high: c3.low, size: c3.low - c1.high });
    }
    if (c3.high < c1.low && !candles.slice(i + 1).some(c => c.close > c1.low)) {
      bearFvgs.push({ index: i, low: c3.high, high: c1.low, size: c1.low - c3.high });
    }
  }

  const bullObs = [];
  const bearObs = [];
  for (let i = candles.length - 2; i >= 2; i--) {
    const prevC = candles[i - 1];
    const impC = candles[i];
    const body = Math.abs(impC.close - impC.open);
    const prevBody = Math.abs(prevC.close - prevC.open) || 0.00001;
    const isStrongDisp = body >= prevBody * 1.4 && (atr === 0 || body >= atr * 0.45);
    const after = candles.slice(i + 1);

    if (prevC.close < prevC.open && impC.close > impC.open && isStrongDisp && !after.some(c => c.close < prevC.low)) {
      const hasFvg = bullFvgs.some(f => f.index === i + 1 || f.index === i + 2);
      bullObs.push({ low: prevC.low, high: prevC.high, hasFvg, score: (hasFvg ? 2 : 0) + (body / prevBody) });
    }
    if (prevC.close > prevC.open && impC.close < impC.open && isStrongDisp && !after.some(c => c.close > prevC.high)) {
      const hasFvg = bearFvgs.some(f => f.index === i + 1 || f.index === i + 2);
      bearObs.push({ low: prevC.low, high: prevC.high, hasFvg, score: (hasFvg ? 2 : 0) + (body / prevBody) });
    }
  }

  const sortStrong = (arr) => [...arr].sort((a, b) => (b.score || 0) - (a.score || 0));
  const bullOb = sortStrong(bullObs)[0] || null;
  const bearOb = sortStrong(bearObs)[0] || null;
  const bullFvg = [...bullFvgs].sort((a, b) => b.size - a.size)[0] || null;
  const bearFvg = [...bearFvgs].sort((a, b) => b.size - a.size)[0] || null;

  const liq = detectSessionAndPoolLiquidity(candles, decimals, pipFactor);

  const text = [
    `Swing High (BSL): ${lastSH ? lastSH.price.toFixed(decimals) : '-'} | High Window: ${highest.toFixed(decimals)}`,
    `Swing Low (SSL): ${lastSL ? lastSL.price.toFixed(decimals) : '-'} | Low Window: ${lowest.toFixed(decimals)}`,
    `BOS/Structure: ${structureEvent} | Trend: ${trend}`,
    `Sweep/IDM: ${sweepEvent}`,
    liq.text,
    `Sniper Bullish OB (${bullObs.length}): ${bullOb ? `${bullOb.low.toFixed(decimals)} - ${bullOb.high.toFixed(decimals)}${bullOb.hasFvg ? ' [OB+FVG]' : ''}` : 'Tidak ada'}`,
    `Fresh Bullish FVG (${bullFvgs.length}): ${bullFvg ? `${bullFvg.low.toFixed(decimals)} - ${bullFvg.high.toFixed(decimals)}` : 'Tidak ada'}`,
    `Sniper Bearish OB (${bearObs.length}): ${bearOb ? `${bearOb.low.toFixed(decimals)} - ${bearOb.high.toFixed(decimals)}${bearOb.hasFvg ? ' [OB+FVG]' : ''}` : 'Tidak ada'}`,
    `Fresh Bearish FVG (${bearFvgs.length}): ${bearFvg ? `${bearFvg.low.toFixed(decimals)} - ${bearFvg.high.toFixed(decimals)}` : 'Tidak ada'}`
  ].join('\n');

  return {
    text,
    lastSH: lastSH?.price ?? null,
    lastSL: lastSL?.price ?? null,
    lowest,
    highest,
    swingHighs,
    swingLows,
    bullOb,
    bearOb,
    bullFvg,
    bearFvg,
    bullObs,
    bearObs,
    bullFvgs,
    bearFvgs,
    eqHighs: liq.eqHighs,
    eqLows: liq.eqLows,
    trend,
    sweepDetected,
    bosDetected,
    structureEvent,
    sweepEvent
  };
}

// 2. SNIPER REFINEMENT KE 50% (CE / MEAN THRESHOLD) + SIMPAN INVALIDATION OB/FVG
function computeAnchoredZone({ execMode, decision, tradeStyle, method = 'ALL', smc, eq, lastClose, specs }) {
  const { decimals, maxZone } = specs;
  const methodKey = normalizeMethodKey(method);
  const isNearZone = !/swing|intraday/i.test(String(tradeStyle || ''));
  const sniperWidth = maxZone * (isNearZone ? 0.75 : 1.0);
  const nearRadius = maxZone * 8;
  const isGoodLiveZone =
    (decision === 'BUY' && lastClose <= eq) ||
    (decision === 'SELL' && lastClose >= eq);

  if (execMode === 'LIVE' && Number.isFinite(lastClose) && lastClose > 0 && isGoodLiveZone) {
    const half = sniperWidth * 0.4;
    return {
      entryStr: `${(lastClose - half).toFixed(decimals)} - ${(lastClose + half).toFixed(decimals)}`,
      anchorLabel: `Sniper Live (${decision === 'BUY' ? 'Discount' : 'Premium'} ${lastClose.toFixed(decimals)})`,
      anchorLow: lastClose - half,
      anchorHigh: lastClose + half
    };
  }

  let anchor = null;
  let anchorLabel = isNearZone ? 'Sniper Zone Dekat Strong' : 'Sniper Zone Swing Super Strong';

  if (decision === 'BUY') {
    const bullObList = (smc.bullObs || []).filter(z => z.high <= lastClose);
    const bullFvgList = (smc.bullFvgs || []).filter(z => z.high <= lastClose);
    const nearObList = isNearZone ? bullObList.filter(z => lastClose - z.high <= nearRadius) : bullObList;
    const nearFvgList = isNearZone ? bullFvgList.filter(z => lastClose - z.high <= nearRadius) : bullFvgList;
    const nearSwings = (smc.swingLows || []).filter(s => s.price <= lastClose && (!isNearZone || lastClose - s.price <= nearRadius));

    if (methodKey === 'ICT' && nearFvgList.length) {
      anchor = isNearZone ? [...nearFvgList].sort((a, b) => b.high - a.high)[0] : [...nearFvgList].sort((a, b) => a.low - b.low)[0];
      anchorLabel = `ICT Bullish FVG (${isNearZone ? 'Dekat' : 'Swing'})`;
    } else if (nearObList.length) {
      anchor = [...nearObList].sort((a, b) => {
        if (Boolean(b.hasFvg) !== Boolean(a.hasFvg)) return (b.hasFvg ? 1 : 0) - (a.hasFvg ? 1 : 0);
        return isNearZone ? b.high - a.high : a.low - b.low;
      })[0];
      anchorLabel = methodKey === 'SNR'
        ? `SNR Bullish Base/Flip (${isNearZone ? 'Dekat' : 'Swing'})`
        : `Sniper Bullish OB${anchor.hasFvg ? ' + FVG' : ''} (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (methodKey !== 'SNR' && nearFvgList.length) {
      anchor = isNearZone ? [...nearFvgList].sort((a, b) => b.high - a.high)[0] : [...nearFvgList].sort((a, b) => a.low - b.low)[0];
      anchorLabel = `Sniper Bullish FVG (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (nearSwings.length) {
      const closestSL = [...nearSwings].sort((a, b) => b.price - a.price)[0].price;
      anchor = { low: closestSL, high: closestSL + sniperWidth };
      anchorLabel = methodKey === 'SNR' ? 'SNR Swing Low Flip' : 'Sniper Swing Low Terdekat';
    } else {
      const refLow = Number.isFinite(smc.lowest) ? smc.lowest : (lastClose - sniperWidth * 2);
      anchor = { low: refLow, high: refLow + sniperWidth };
      anchorLabel = 'Sniper SSL / Swing Low Window';
    }
  } else {
    const bearObList = (smc.bearObs || []).filter(z => z.low >= lastClose);
    const bearFvgList = (smc.bearFvgs || []).filter(z => z.low >= lastClose);
    const nearObList = isNearZone ? bearObList.filter(z => z.low - lastClose <= nearRadius) : bearObList;
    const nearFvgList = isNearZone ? bearFvgList.filter(z => z.low - lastClose <= nearRadius) : bearFvgList;
    const nearSwings = (smc.swingHighs || []).filter(s => s.price >= lastClose && (!isNearZone || s.price - lastClose <= nearRadius));

    if (methodKey === 'ICT' && nearFvgList.length) {
      anchor = isNearZone ? [...nearFvgList].sort((a, b) => a.low - b.low)[0] : [...nearFvgList].sort((a, b) => b.high - a.high)[0];
      anchorLabel = `ICT Bearish FVG (${isNearZone ? 'Dekat' : 'Swing'})`;
    } else if (nearObList.length) {
      anchor = [...nearObList].sort((a, b) => {
        if (Boolean(b.hasFvg) !== Boolean(a.hasFvg)) return (b.hasFvg ? 1 : 0) - (a.hasFvg ? 1 : 0);
        return isNearZone ? a.low - b.low : b.high - a.high;
      })[0];
      anchorLabel = methodKey === 'SNR'
        ? `SNR Bearish Base/Flip (${isNearZone ? 'Dekat' : 'Swing'})`
        : `Sniper Bearish OB${anchor.hasFvg ? ' + FVG' : ''} (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (methodKey !== 'SNR' && nearFvgList.length) {
      anchor = isNearZone ? [...nearFvgList].sort((a, b) => a.low - b.low)[0] : [...nearFvgList].sort((a, b) => b.high - a.high)[0];
      anchorLabel = `Sniper Bearish FVG (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (nearSwings.length) {
      const closestSH = [...nearSwings].sort((a, b) => a.price - b.price)[0].price;
      anchor = { low: closestSH - sniperWidth, high: closestSH };
      anchorLabel = methodKey === 'SNR' ? 'SNR Swing High Flip' : 'Sniper Swing High Terdekat';
    } else {
      const refHigh = Number.isFinite(smc.highest) ? smc.highest : (lastClose + sniperWidth * 2);
      anchor = { low: refHigh - sniperWidth, high: refHigh };
      anchorLabel = 'Sniper BSL / Swing High Window';
    }
  }

  let low = anchor.low;
  let high = anchor.high;
  const fullRange = high - low;

  if (fullRange > sniperWidth) {
    const midCE = (low + high) / 2;
    const halfW = sniperWidth / 2;
    low = decision === 'SELL' ? Math.max(midCE - halfW, high - sniperWidth) : Math.max(low, midCE - halfW);
    high = low + sniperWidth;
  }

  return {
    entryStr: `${low.toFixed(decimals)} - ${high.toFixed(decimals)}`,
    anchorLabel,
    anchorLow: anchor.low,
    anchorHigh: anchor.high
  };
}

// 3. SL MIN 30 PIPS ADAPTIF & TP1 MIN 60 PIPS + TP2 SWING JAUH
function enforcePrecisionLevels({
  pair, tradeStyle, decision, entryStr, slStr, tp1Str, tp2Str,
  atr, volMult = 1, swingHigh, swingLow, highest, lowest,
  eqHighs = [], eqLows = [], anchorLow, anchorHigh, bosDetected = false
}) {
  const specs = getPairSpecs(pair, tradeStyle);
  const { decimals, pipFactor, minSl, defaultSl, maxSl, minTp1Dist, minSwingTpDist, sweepBuffer, maxZone } = specs;
  let { low, high, mid } = parsePriceRange(entryStr);

  if (mid === null || (decision !== 'BUY' && decision !== 'SELL')) {
    return { entry: String(entryStr || '-').trim(), sl: String(slStr || '-').trim(), tp1: String(tp1Str || '-').trim(), tp2: String(tp2Str || '-').trim(), rr: '-', slPips: 0, slNum: null, tp1Num: null, tp2Num: null };
  }

  if (high - low > maxZone) {
    const center = (low + high) / 2;
    low = center - maxZone / 2;
    high = center + maxZone / 2;
    mid = center;
  }
  const cleanEntry = `${low.toFixed(decimals)} - ${high.toFixed(decimals)}`;

  const effectiveVol = Math.max(0.9, Math.min(1.45, volMult));
  const atrRisk = atr > 0 ? atr * 1.2 * effectiveVol : defaultSl * effectiveVol;
  const dynamicMinSl = Math.max(minSl, minSl * effectiveVol * 0.92);
  const dynamicMaxSl = Math.max(dynamicMinSl + minSl * 0.5, maxSl * Math.max(1, effectiveVol * 0.95));
  const dynamicBuffer = Math.max(sweepBuffer * 0.85, Math.min(sweepBuffer * 1.6, atr * 0.35 * effectiveVol));

  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  let finalSl = slMatch ? Number(slMatch[0]) : null;

  if (decision === 'SELL' && Number.isFinite(anchorHigh) && anchorHigh >= mid) {
    finalSl = anchorHigh + dynamicBuffer;
  } else if (decision === 'BUY' && Number.isFinite(anchorLow) && anchorLow <= mid) {
    finalSl = anchorLow - dynamicBuffer;
  } else if (finalSl === null || (decision === 'SELL' && finalSl <= mid) || (decision === 'BUY' && finalSl >= mid)) {
    finalSl = decision === 'SELL' ? mid + atrRisk : mid - atrRisk;
  }

  let riskDist = Math.abs(finalSl - mid);
  if (decision === 'SELL' && Number.isFinite(swingHigh) && swingHigh > mid) {
    const candidate = swingHigh + dynamicBuffer * 0.6;
    if (candidate - mid > riskDist && candidate - mid <= dynamicMaxSl) {
      finalSl = candidate;
      riskDist = candidate - mid;
    }
  } else if (decision === 'BUY' && Number.isFinite(swingLow) && swingLow < mid) {
    const candidate = swingLow - dynamicBuffer * 0.6;
    if (mid - candidate > riskDist && mid - candidate <= dynamicMaxSl) {
      finalSl = candidate;
      riskDist = mid - candidate;
    }
  }

  if (riskDist < dynamicMinSl) finalSl = decision === 'SELL' ? mid + dynamicMinSl : mid - dynamicMinSl;
  else if (riskDist > dynamicMaxSl) finalSl = decision === 'SELL' ? mid + dynamicMaxSl : mid - dynamicMaxSl;

  riskDist = Math.abs(finalSl - mid);
  const slPips = Math.max(specs.minSlPips, Math.round(riskDist * pipFactor));

  const minTp1 = Math.max(minTp1Dist, riskDist * 1.6);
  const maxTp1 = Math.max(minTp1 * 1.8, riskDist * 3.4);
  let finalTp1 = decision === 'SELL' ? mid - Math.max(minTp1, riskDist * 2.1) : mid + Math.max(minTp1, riskDist * 2.1);

  const tp1Targets = decision === 'SELL'
    ? [...eqLows.filter(p => p < mid), ...(Number.isFinite(swingLow) && swingLow < mid ? [swingLow] : [])]
        .filter(p => (mid - p) >= minTp1 && (mid - p) <= maxTp1)
        .sort((a, b) => b - a)
    : [...eqHighs.filter(p => p > mid), ...(Number.isFinite(swingHigh) && swingHigh > mid ? [swingHigh] : [])]
        .filter(p => (p - mid) >= minTp1 && (p - mid) <= maxTp1)
        .sort((a, b) => a - b);

  if (tp1Targets.length) finalTp1 = tp1Targets[0];

  const tp1Dist = Math.abs(finalTp1 - mid);
  const multSwing = bosDetected && effectiveVol >= 1.1 ? 4.6 : 3.8;
  const minTp2 = Math.max(minSwingTpDist, tp1Dist + Math.max(minTp1Dist * 0.8, riskDist * 1.5), riskDist * multSwing);
  let finalTp2 = decision === 'SELL' ? mid - minTp2 : mid + minTp2;

  const tp2Targets = decision === 'SELL'
    ? [...eqLows.filter(p => p <= mid - minTp2), ...(Number.isFinite(lowest) && lowest <= mid - minTp2 ? [lowest] : [])]
        .sort((a, b) => b - a)
    : [...eqHighs.filter(p => p >= mid + minTp2), ...(Number.isFinite(highest) && highest >= mid + minTp2 ? [highest] : [])]
        .sort((a, b) => a - b);

  if (tp2Targets.length && Math.abs(tp2Targets[0] - mid) <= riskDist * 9.0) {
    finalTp2 = tp2Targets[0];
  }

  const rr1 = (Math.abs(finalTp1 - mid) / riskDist).toFixed(1);
  const rr2 = (Math.abs(finalTp2 - mid) / riskDist).toFixed(1);

  return {
    entry: cleanEntry,
    sl: `${finalSl.toFixed(decimals)} (${slPips} pips)`,
    tp1: `${finalTp1.toFixed(decimals)} (RR 1:${rr1})`,
    tp2: `${finalTp2.toFixed(decimals)} (RR 1:${rr2})`,
    rr: `1:${rr1} / 1:${rr2}`,
    slPips,
    slNum: finalSl,
    tp1Num: finalTp1,
    tp2Num: finalTp2
  };
}

function getPairStepGap(specs, atr = 0) {
  if (specs.isGold) return Math.max(3.5, atr * 0.8);
  if (specs.decimals === 1) return Math.max(specs.maxZone * 2.5, atr * 0.8, 300);
  if (specs.decimals === 3) return Math.max(specs.maxZone * 2.5, atr * 0.8, 0.30);
  return Math.max(specs.maxZone * 2.5, atr * 0.8, 0.0030);
}

// 4A. AI GENERATOR OTOMATIS UNTUK 4 ZONA SNIPER (Groq/Gemini) + Guardrail Anti-Overlap
async function generateAiFourSniperZones({ pair, timeframe, price, atr, candles, mtf, method, specs }) {
  const recentCandles = (Array.isArray(candles) ? candles : []).slice(-40).map(c => ({
    t: c.time,
    o: Number(c.open),
    h: Number(c.high),
    l: Number(c.low),
    c: Number(c.close)
  }));

  const systemPrompt = 'Kamu adalah analis trading institusional. Kembalikan HANYA JSON valid tanpa markdown atau teks lain.';
  const userPrompt = `
Analisa data OHLC live berikut untuk ${pair} (${timeframe}) menggunakan metode ${method || 'ALL/SMC/ICT'}.
Harga sekarang: ${price}
ATR: ${atr}
Bias MTF: D1=${mtf?.D1}, H4=${mtf?.H4}, H1=${mtf?.H1}, M15=${mtf?.M15}

Candle terakhir:
${JSON.stringify(recentCandles)}

Tentukan TEPAT 4 Zona Sniper dalam format JSON MURNI:
{
  "sniperZones": [
    { "id": "SELL_2", "side": "SELL", "label": "SELL 2 • SWING STRONG", "type": "HTF Supply / BSL Sweep", "low": 0, "high": 0, "sl": 0, "tp1": 0, "tp2": 0, "reason": "alasan singkat berdasarkan struktur candle" },
    { "id": "SELL_1", "side": "SELL", "label": "SELL 1 • DEKAT (SCALP)", "type": "Bearish OB / FVG", "low": 0, "high": 0, "sl": 0, "tp1": 0, "tp2": 0, "reason": "alasan singkat" },
    { "id": "BUY_1", "side": "BUY", "label": "BUY 1 • DEKAT (SCALP)", "type": "Bullish OB / FVG", "low": 0, "high": 0, "sl": 0, "tp1": 0, "tp2": 0, "reason": "alasan singkat" },
    { "id": "BUY_2", "side": "BUY", "label": "BUY 2 • SWING STRONG", "type": "HTF Demand / SSL Sweep", "low": 0, "high": 0, "sl": 0, "tp1": 0, "tp2": 0, "reason": "alasan singkat" }
  ]
}

ATURAN WAJIB:
1. SELL_2.low > SELL_1.high > ${price} > BUY_1.high > BUY_2.high (TIDAK BOLEH tumpang tindih).
2. Untuk SELL: sl > high, dan tp2 < tp1 < low.
3. Untuk BUY: sl < low, dan tp2 > tp1 > high.
4. Semua angka wajib realistis sesuai harga & ATR ${pair}.
`.trim();

  try {
    const aiRes = await runSmartAI({
      isImage: false,
      parts: [{ text: userPrompt }],
      systemPrompt,
      userPrompt,
      meta: { symbol: pair, currentPrice: price, slPips: specs.defaultSl * specs.pipFactor }
    });
    const parsed = extractJsonObject(aiRes?.text || '{}');
    const zones = Array.isArray(parsed?.sniperZones) ? parsed.sniperZones : [];
    if (zones.length !== 4) return null;

    const s2 = zones.find(z => z.id === 'SELL_2');
    const s1 = zones.find(z => z.id === 'SELL_1');
    const b1 = zones.find(z => z.id === 'BUY_1');
    const b2 = zones.find(z => z.id === 'BUY_2');
    if (!s2 || !s1 || !b1 || !b2) return null;

    const numsOk = [s2, s1, b1, b2].every(z =>
      Number.isFinite(Number(z.low)) &&
      Number.isFinite(Number(z.high)) &&
      Number.isFinite(Number(z.sl)) &&
      Number.isFinite(Number(z.tp1)) &&
      Number.isFinite(Number(z.tp2)) &&
      Number(z.high) >= Number(z.low)
    );
    if (!numsOk) return null;

    const orderOk =
      Number(s2.low) > Number(s1.high) &&
      Number(s1.low) > Number(price) &&
      Number(b1.high) < Number(price) &&
      Number(b1.low) > Number(b2.high);
    if (!orderOk) return null;

    const { decimals, pipFactor, minSlPips } = specs;
    return [s2, s1, b1, b2].map(z => {
      const lo = Number(z.low);
      const hi = Number(z.high);
      const mid = (lo + hi) / 2;
      const slNum = Number(z.sl);
      const slPips = Math.max(minSlPips, Math.round(Math.abs(slNum - mid) * pipFactor));
      return {
        id: z.id,
        label: z.label,
        side: z.side,
        type: z.type,
        probability: 'AI LIVE • FRESH',
        freshness: 'AI_LIVE',
        entry: `${lo.toFixed(decimals)} - ${hi.toFixed(decimals)}`,
        sl: `${slNum.toFixed(decimals)} (${slPips} pips)`,
        tp1: Number(z.tp1).toFixed(decimals),
        tp2: Number(z.tp2).toFixed(decimals),
        tp3: Number(z.tp2).toFixed(decimals),
        reason: String(z.reason || '').trim()
      };
    });
  } catch {
    return null;
  }
}

// 4B. FALLBACK DETERMINISTIK JIKA AI LIMIT/TIMEOUT (Urutan dikunci: SELL 2 > SELL 1 > BUY 1 > BUY 2)
function buildSyncedFourSniperZones({ tradeStyle, method = 'ALL', decision, primaryLevels, smc, lastClose, atr, volMult = 1, specs }) {
  const safeClose = Number.isFinite(lastClose) && lastClose > 0 ? lastClose : 1;
  const { decimals, pipFactor, minSl, defaultSl, maxSl, minTp1Dist, minSwingTpDist, sweepBuffer, maxZone } = specs;
  const methodKey = normalizeMethodKey(method);
  const isNear = !/swing|intraday/i.test(String(tradeStyle || ''));
  const zoneW = maxZone * (isNear ? 0.75 : 1.0);
  const stepGap = getPairStepGap(specs, atr);
  const effVol = Math.max(0.9, Math.min(1.4, volMult));
  const slDist = primaryLevels.slPips
    ? Math.max(minSl, primaryLevels.slPips / pipFactor)
    : Math.max(minSl, Math.min(maxSl * effVol, atr > 0 ? atr * 1.2 * effVol : defaultSl * effVol));
  const buf = Math.min(sweepBuffer * 1.2, slDist * 0.35);

  const ZONE_META = {
    SELL_2: { label: 'SELL 2 • SWING STRONG', type: 'Fresh HTF Supply + BSL Sweep', reason: 'Target swing jauh HTF supply + sweep likuiditas sesi.' },
    SELL_1: { label: 'SELL 1 • DEKAT (SCALP)', type: 'Bearish OB + FVG Intraday', reason: 'Zona supply searah struktur turun, TP1 minimal 60 pips.' },
    BUY_1: { label: 'BUY 1 • DEKAT (SCALP)', type: 'SBR Flip + Bullish Demand', reason: 'Zona demand flip searah struktur naik, TP1 minimal 60 pips.' },
    BUY_2: { label: 'BUY 2 • SWING STRONG', type: 'Fresh HTF Demand + SSL Sweep', reason: 'Target swing jauh HTF demand + sweep likuiditas sesi.' }
  };

  const accepted = [];

  const pickSideZones = (side, keys) => {
    const isBuy = side === 'BUY';
    const rawObs = (isBuy ? smc?.bullObs : smc?.bearObs) || [];
    const rawFvgs = (isBuy ? smc?.bullFvgs : smc?.bearFvgs) || [];
    const swings = (isBuy ? smc?.swingLows : smc?.swingHighs) || [];
    const pools = (isBuy ? smc?.eqHighs : smc?.eqLows) || [];

    const allCandidates = [
      ...rawObs.map(z => ({ low: z.low, high: z.high, prio: z.hasFvg ? 3 : 2 })),
      ...(methodKey === 'SNR' ? [] : rawFvgs.map(z => ({ low: z.low, high: z.high, prio: 1 })))
    ].filter(z => Number.isFinite(z.low) && Number.isFinite(z.high));

    const sideCandidates = allCandidates.filter(z => (isBuy ? z.high < safeClose : z.low > safeClose));
    sideCandidates.sort((a, b) => (b.prio !== a.prio ? b.prio - a.prio : (isBuy ? b.high - a.high : a.low - b.low)));

    return keys.map((key, idx) => {
      const meta = ZONE_META[key];
      const isSwingZone = key.endsWith('_2');
      const typeLabel = methodKey === 'SNR'
        ? meta.type.replace(/\s*\+\s*FVG/gi, '').replace(/\bFVG\b/gi, 'Base/Flip')
        : meta.type;
      const reasonLabel = methodKey === 'SNR'
        ? meta.reason.replace(/\bFVG\b/gi, 'base/flip')
        : meta.reason;

      let chosen = sideCandidates.find(c => {
        const mid = (c.low + c.high) / 2;
        return !accepted.some(a => Math.abs(((a.low + a.high) / 2) - mid) < stepGap);
      });

      if (!chosen) {
        const validSwings = swings
          .map(s => s.price)
          .filter(p => Number.isFinite(p) && (isBuy ? p < safeClose : p > safeClose));
        const fallbackAnchor = isBuy
          ? safeClose - stepGap * (idx + 1)
          : safeClose + stepGap * (idx + 1);
        const refSwing = validSwings[idx] ?? fallbackAnchor;
        chosen = isBuy ? { low: refSwing - zoneW, high: refSwing } : { low: refSwing, high: refSwing + zoneW };
      }

      let lo = chosen.low;
      let hi = chosen.high;
      if (hi - lo > zoneW) {
        const midCE = (lo + hi) / 2;
        lo = midCE - zoneW / 2;
        hi = midCE + zoneW / 2;
      }

      const overlaps = accepted.some(a => Math.min(a.high, hi) - Math.max(a.low, lo) > stepGap * 0.4);
      accepted.push({ low: lo, high: hi });

      const mid = (lo + hi) / 2;
      const effRisk = Math.max(minSl, Math.min(maxSl * effVol, slDist));
      const slNum = isBuy ? (mid - effRisk - buf * 0.15) : (mid + effRisk + buf * 0.15);

      const tp1Dist = Math.max(minTp1Dist, effRisk * 2.1);
      const tp2Dist = isSwingZone
        ? Math.max(minSwingTpDist, tp1Dist + Math.max(minTp1Dist * 0.9, effRisk * 2.4))
        : Math.max(minTp1Dist * 1.6, tp1Dist + effRisk * 1.5);

      let tp1Num = isBuy ? mid + tp1Dist : mid - tp1Dist;
      let tp2Num = isBuy ? mid + tp2Dist : mid - tp2Dist;

      if (isSwingZone && pools.length) {
        const farPools = isBuy
          ? pools.filter(p => p >= mid + minSwingTpDist).sort((a, b) => b - a)
          : pools.filter(p => p <= mid - minSwingTpDist).sort((a, b) => a - b);
        if (farPools.length) tp2Num = farPools[0];
      }

      return {
        id: key,
        label: meta.label,
        side,
        type: typeLabel,
        probability: overlaps ? 'SKIP_OVERLAP' : 'FRESH STRONG',
        freshness: overlaps ? 'SKIP_OVERLAP' : 'FRESH_STRONG',
        entry: `${lo.toFixed(decimals)} - ${hi.toFixed(decimals)}`,
        sl: `${slNum.toFixed(decimals)} (${Math.max(specs.minSlPips, Math.round(effRisk * pipFactor))} pips)`,
        tp1: tp1Num.toFixed(decimals),
        tp2: tp2Num.toFixed(decimals),
        tp3: tp2Num.toFixed(decimals),
        reason: overlaps ? `${reasonLabel} (Catatan: overlap zona, tunggu konfirmasi candle.)` : reasonLabel,
        _high: hi
      };
    });
  };

  const sellZones = pickSideZones('SELL', ['SELL_2', 'SELL_1']).sort((a, b) => b._high - a._high);
  const buyZones = pickSideZones('BUY', ['BUY_1', 'BUY_2']).sort((a, b) => b._high - a._high);

  return [...sellZones, ...buyZones].map(({ _high, ...rest }) => rest);
}

function summarizeTf(label, candles, decimals, pipFactor) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { label, trend: null, text: `${label}: data tidak tersedia`, smc: null, atr: 0, eq: 0, lastClose: 0 };
  }
  const last = candles[candles.length - 1];
  const highest = Math.max(...candles.map(c => c.high));
  const lowest = Math.min(...candles.map(c => c.low));
  const eq = (highest + lowest) / 2;
  const atr = calcATR(candles, 14);
  const smc = detectSmcStructure(candles, decimals, pipFactor);
  const zone = last.close >= eq ? 'PREMIUM' : 'DISCOUNT';

  const text = [
    `[${label}] Close ${last.close.toFixed(decimals)} | ATR ${atr.toFixed(decimals)} | EQ ${eq.toFixed(decimals)} (${zone}) | Trend ${smc.trend}`,
    `  ${smc.text.replace(/\n/g, ' | ')}`
  ].join('\n');

  return { label, trend: smc.trend, text, smc, atr, eq, lastClose: last.close };
}

function computeSPlusGrade({ mtfBias, decision, primarySummary, isCounterPending }) {
  const trends = [mtfBias.D1, mtfBias.H4, mtfBias.H1, mtfBias.M15];
  const alignedCount = trends.filter(t => t === decision).length;
  let score = 50 + alignedCount * 8;
  if (primarySummary?.smc?.bosDetected) score += 6;
  if (primarySummary?.smc?.sweepDetected) score += 6;
  if (primarySummary?.smc && ((decision === 'BUY' && (primarySummary.smc.bullObs?.length || primarySummary.smc.bullFvgs?.length)) || (decision === 'SELL' && (primarySummary.smc.bearObs?.length || primarySummary.smc.bearFvgs?.length)))) {
    score += 5;
  }
  if (primarySummary && primarySummary.eq > 0) {
    const inDiscount = primarySummary.lastClose <= primarySummary.eq;
    if ((decision === 'BUY' && inDiscount) || (decision === 'SELL' && !inDiscount)) {
      score += 5;
    }
  }
  if (isCounterPending) score -= 8;
  score = Math.max(60, Math.min(99, score));

  let grade = 'A';
  if (score >= 92 && !isCounterPending) grade = 'SNIPER S+++';
  else if (score >= 84) grade = 'S+ STRONG';
  else if (isCounterPending) grade = 'COUNTER S+';

  return { score, grade, alignedCount };
}

function pickMethodFocus(method, smc, decision, decimals) {
  const key = normalizeMethodKey(method);
  const isBuy = decision === 'BUY';
  const obs = (isBuy ? smc?.bullObs : smc?.bearObs) || [];
  const fvgs = (isBuy ? smc?.bullFvgs : smc?.bearFvgs) || [];
  const bestOb = obs[0] || null;
  const bestFvg = fvgs[0] || null;
  const swingRef = isBuy ? smc?.lastSL : smc?.lastSH;

  const obStr = bestOb ? `${bestOb.low.toFixed(decimals)}-${bestOb.high.toFixed(decimals)}` : null;
  const fvgStr = bestFvg ? `${bestFvg.low.toFixed(decimals)}-${bestFvg.high.toFixed(decimals)}` : null;
  const swStr = Number.isFinite(swingRef) ? swingRef.toFixed(decimals) : null;

  if (key === 'ICT') {
    return {
      tag: 'ICT',
      detail: fvgStr
        ? `FVG aktif ${fvgStr} & ${smc?.sweepEvent || 'non-sweep'}`
        : `PD-array/swing ${swStr || '-'} & ${smc?.sweepEvent || 'tanpa sweep'}`
    };
  }
  if (key === 'SNR') {
    return {
      tag: method || 'SNR',
      detail: obStr
        ? `Base/flip ${obStr} tervalidasi ${smc?.structureEvent || '-'}`
        : `Level swing/SR ${swStr || '-'} (tunggu konfirmasi wick)`
    };
  }
  if (key === 'SMC') {
    return {
      tag: 'SMC',
      detail: `${smc?.structureEvent || 'Range'} | ${obStr ? `OB ${obStr}` : `Swing ${swStr || '-'}`}`
    };
  }
  return {
    tag: 'ALL',
    detail: [obStr && `OB ${obStr}`, fvgStr && `FVG ${fvgStr}`, smc?.sweepEvent].filter(Boolean).join(' • ') || (smc?.structureEvent || '-')
  };
}

function buildChartGroundedReasons({ method, execMode, tradeStyle, decision, selectedTf, anchored, mtfBias, primarySummary, specs, levels, session, isImageMode }) {
  if (isImageMode) {
    return [
      `Metode ${method} (${execMode}): Entry ${decision} di ${levels.entry} mengacu pada pembacaan visual screenshot chart (bukan OHLC TwelveData server).`,
      `Manajemen risiko: SL ${levels.sl}, TP1 ${levels.tp1}, TP2 ${levels.tp2} — validasi ulang dengan candle close ${selectedTf}.`
    ];
  }

  const smc = primarySummary?.smc || {};
  const dec = specs?.decimals ?? 2;
  const focus = pickMethodFocus(method, smc, decision, dec);
  const eq = primarySummary?.eq || 0;
  const close = primarySummary?.lastClose || 0;
  const zonePos = eq > 0 ? (close <= eq ? `DISCOUNT (<= EQ ${eq.toFixed(dec)})` : `PREMIUM (>= EQ ${eq.toFixed(dec)})`) : 'N/A';
  const ce = (Number.isFinite(anchored?.anchorLow) && Number.isFinite(anchored?.anchorHigh))
    ? ((anchored.anchorLow + anchored.anchorHigh) / 2).toFixed(dec)
    : null;

  return [
    `[${focus.tag}] ${decision} ${levels.entry}: ${anchored.anchorLabel}${ce ? ` (50% CE ${ce})` : ''} — ${focus.detail}.`,
    `[MTF ${selectedTf}] D1=${mtfBias.D1}, H4=${mtfBias.H4}, H1=${mtfBias.H1}, M15=${mtfBias.M15}; close ${close ? close.toFixed(dec) : '-'} di ${zonePos}, ATR ${primarySummary?.atr ? primarySummary.atr.toFixed(dec) : '-'}.`,
    `[Struktur & Sesi] ${session}: ${smc.structureEvent || '-'} | ${smc.sweepEvent || '-'}.`,
    `[Eksekusi] SL ${levels.sl} (min ${specs?.minSlPips ?? 30} pips), TP1 ${levels.tp1} (min ${specs?.minTp1Pips ?? 60} pips), TP2 swing ${levels.tp2}.`
  ];
}

function isGroundedReasonList(reasons, levels) {
  if (!Array.isArray(reasons) || reasons.length < 2) return false;
  const blob = reasons.join(' ');
  const entryNums = String(levels?.entry || '').match(/\d+(?:\.\d+)?/g) || [];
  const hasEntryRef = entryNums.some(n => blob.includes(n));
  const hasSlRef = levels?.slNum != null && blob.includes(String(levels.slNum));
  return hasEntryRef && hasSlRef;
}

function formatResponseForTier(payload, isPremium, isOwner = false) {
  if (isPremium) {
    return {
      ...payload,
      lockedPremium: false,
      provider: isOwner ? (payload.provider || 'preneur-engine') : 'preneur-engine',
      debugProvider: isOwner ? (payload.provider || 'unknown') : undefined
    };
  }
  return {
    ...payload,
    mtf: payload.mtf,
    sniperZones: [],
    actionPlan: null,
    reasons: (payload.reasons || []).slice(0, 1),
    lockedPremium: true,
    upgradeMessage: 'Upgrade ke Preneur Premium untuk membuka 4 Sniper Zones, Alignment Multi-TF (D1/H4/H1/M15), & Action Plan Anti-Gocek.',
    provider: 'preneur-engine'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const {
      pair: rawPair,
      timeframe: rawTf,
      execMode: rawExecMode,
      tradeStyle: rawTradeStyle,
      method: rawMethod,
      setupType: rawSetupType,
      isPro: rawIsPro,
      tier: rawTier,
      imageBase64,
      mimeType,
      force: rawForce
    } = req.body || {};

    const normalizedTier = String(rawTier || '').toLowerCase();
    const isOwner = ['owner', 'admin'].includes(normalizedTier);
    const isPremium = rawIsPro === true || ['pro', 'premium', 'lifetime', 'owner', 'admin'].includes(normalizedTier);

    const selectedPair = String(rawPair || 'XAUUSD').trim().toUpperCase();
    const selectedTf = String(rawTf || 'M15').trim().toUpperCase();
    const execMode = String(rawExecMode || 'LIVE').trim().toUpperCase();
    const tradeStyle = String(rawTradeStyle || 'SCALP').trim().toUpperCase();
    const method = String(rawMethod || 'ALL').trim().toUpperCase();
    const setupType = String(rawSetupType || 'STRONG_HIGH_PROB').trim().toUpperCase();
    const specs = getPairSpecs(selectedPair, tradeStyle);
    const kz = getKillzoneWib();

    const userEmail = req.body?.email || req.headers['x-user-email'] || '';
    const quota = await checkAndConsumeQuota(userEmail);
    if (!quota.allowed) {
      return res.status(429).json({ ok: false, error: quota.message, quota });
    }

    const forceLiveFresh = execMode === 'LIVE' || rawForce === true;
    const cacheKey = `${selectedPair}_${selectedTf}_${tradeStyle}_${execMode}_${method}_${setupType}_v13`;
    if (!imageBase64 && !forceLiveFresh) {
      const cached = await getAnalysisCache(cacheKey);
      if (cached) {
        return res.status(200).json({
          ...formatResponseForTier(cached, isPremium, isOwner),
          cached: true,
          debugProvider: isOwner ? 'supabase-cache' : undefined,
          quota
        });
      }
    }

    let marketContext = '';
    let mtfBias = { D1: 'BUY', H4: 'BUY', H1: 'BUY', M15: 'BUY' };
    let primarySummary = null;
    let candlesByTf = {};
    let inlineImagePart = null;

    if (imageBase64) {
      const dataUrlMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      const cleanMime = (dataUrlMatch?.[1] || mimeType || 'image/jpeg').trim();
      const base64Data = (dataUrlMatch?.[2] || String(imageBase64)).replace(/\s+/g, '');
      inlineImagePart = { inline_data: { mime_type: cleanMime, data: base64Data } };
    } else {
      const tfList = [...new Set(['D1', 'H4', 'H1', 'M15', selectedTf])];
      const settled = await runWithConcurrency(tfList, 2, tf =>
        fetchLiveCandles(selectedPair, tf, tf === 'D1' ? 70 : (tf === 'M3' ? 300 : 100))
      );

      const tfMap = {};
      const summaries = [];
      let firstError = null;

      settled.forEach((resItem, i) => {
        const tf = tfList[i];
        if (resItem.status === 'fulfilled') {
          candlesByTf[tf] = resItem.value;
          const sum = summarizeTf(tf, resItem.value, specs.decimals, specs.pipFactor);
          tfMap[tf] = sum;
          summaries.push(sum);
        } else if (!firstError) {
          firstError = resItem.reason?.message || `Gagal ambil TF ${tf}`;
        }
      });

      if (summaries.length === 0) {
        return res.status(502).json({ error: firstError || 'Gagal mengambil data OHLC multi-timeframe' });
      }

      const fallbackTrend = summaries[0].trend || 'BUY';
      mtfBias = {
        D1: tfMap.D1?.trend || fallbackTrend,
        H4: tfMap.H4?.trend || tfMap.D1?.trend || fallbackTrend,
        H1: tfMap.H1?.trend || tfMap.H4?.trend || fallbackTrend,
        M15: tfMap.M15?.trend || tfMap.H1?.trend || fallbackTrend
      };

      primarySummary = tfMap[selectedTf] || tfMap.M15 || tfMap.H1 || summaries[0];
      const recentActive = (candlesByTf[primarySummary.label] || []).slice(-18);
      const candleLines = recentActive
        .map(c => `${c.time} | O:${c.open.toFixed(specs.decimals)} H:${c.high.toFixed(specs.decimals)} L:${c.low.toFixed(specs.decimals)} C:${c.close.toFixed(specs.decimals)}`)
        .join('\n');

      marketContext = [
        summaries.map(s => s.text).join('\n'),
        `\n18 Candle Terakhir (${primarySummary.label}):`,
        candleLines
      ].join('\n');
    }

    const htfVotes = [mtfBias.D1, mtfBias.H4, mtfBias.H1];
    const buyVotes = htfVotes.filter(t => t === 'BUY').length;
    const htfBias = buyVotes >= 2 ? 'BUY' : 'SELL';

    let targetDecision = htfBias;
    if (execMode === 'BUY_LIMIT') targetDecision = 'BUY';
    else if (execMode === 'SELL_LIMIT') targetDecision = 'SELL';
    else if (setupType === 'COUNTER_HIGH_PROB') targetDecision = htfBias === 'BUY' ? 'SELL' : 'BUY';

    const effectiveSignal = execMode === 'AUTO_LIMIT'
      ? (targetDecision === 'BUY' ? 'BUY LIMIT' : 'SELL LIMIT')
      : (execMode === 'BUY_LIMIT' ? 'BUY LIMIT' : execMode === 'SELL_LIMIT' ? 'SELL LIMIT' : targetDecision);

    const isCounterPending = (execMode === 'BUY_LIMIT' && htfBias === 'SELL') || (execMode === 'SELL_LIMIT' && htfBias === 'BUY');
    const gradeInfo = computeSPlusGrade({ mtfBias, decision: targetDecision, primarySummary, isCounterPending });
    const anchored = (!imageBase64 && primarySummary?.smc)
      ? computeAnchoredZone({
          execMode,
          decision: targetDecision,
          tradeStyle,
          method,
          smc: primarySummary.smc,
          eq: primarySummary.eq,
          lastClose: primarySummary.lastClose,
          specs
        })
      : { entryStr: null, anchorLabel: 'Analisa Chart', anchorLow: null, anchorHigh: null };

    const systemPrompt = 'Kamu adalah Senior Institutional Trader (PRENEUR ANALIS SNIPER S+++). Kembalikan HANYA JSON valid tanpa markdown.';
    const promptLines = [
      `PAIR: ${selectedPair} | TF: ${selectedTf} | MTF: D1=${mtfBias.D1}, H4=${mtfBias.H4}, H1=${mtfBias.H1}, M15=${mtfBias.M15}`,
      `GRADE: ${gradeInfo.grade} (${gradeInfo.score}% | Alignment ${gradeInfo.alignedCount}/4 TF)`,
      `MODE: ${execMode} | ARAH WAJIB: ${targetDecision} | STYLE: ${tradeStyle} | METODE: ${method}`,
      `WAKTU: ${kz.full} | SESI: ${kz.session}`,
      anchored.entryStr ? `ZONA ENTRY WAJIB (${anchored.anchorLabel}): ${anchored.entryStr}` : '',
      marketContext ? `\nDATA MTF, LIKUIDITAS SESI & OHLC:\n${marketContext}\n` : '',
      'Kembalikan HANYA JSON valid dengan keys: pair, timeframe, decision, entry, sl, tp1, tp2, rr, confidence, reasons.'
    ];

    const userPrompt = promptLines.join('\n');
    const userParts = [{ text: userPrompt }];
    if (inlineImagePart) userParts.push(inlineImagePart);

    let parsed = {};
    let usedProvider = 'fallback';
    try {
      const aiRes = await runSmartAI({
        isImage: Boolean(imageBase64),
        parts: userParts,
        systemPrompt,
        userPrompt,
        meta: { symbol: selectedPair, currentPrice: primarySummary?.lastClose, slPips: specs.defaultSl * specs.pipFactor }
      });
      usedProvider = aiRes?.provider || 'preneur-engine';
      parsed = extractJsonObject(aiRes.text || '{}');
    } catch {
      usedProvider = 'fallback-engine';
      parsed = { decision: targetDecision, entry: anchored.entryStr || '-' };
    }

    const decision = imageBase64
      ? (String(parsed.decision || '').toUpperCase().includes('BUY') ? 'BUY' : 'SELL')
      : targetDecision;

    const finalEntryInput = anchored.entryStr || String(parsed.entry || '-').trim();
    const levels = enforcePrecisionLevels({
      pair: selectedPair,
      tradeStyle,
      decision,
      entryStr: finalEntryInput,
      slStr: parsed.sl,
      tp1Str: parsed.tp1,
      tp2Str: parsed.tp2,
      atr: primarySummary?.atr ?? 0,
      volMult: kz.volMult,
      swingHigh: primarySummary?.smc?.lastSH ?? null,
      swingLow: primarySummary?.smc?.lastSL ?? null,
      highest: primarySummary?.smc?.highest ?? null,
      lowest: primarySummary?.smc?.lowest ?? null,
      eqHighs: primarySummary?.smc?.eqHighs ?? [],
      eqLows: primarySummary?.smc?.eqLows ?? [],
      anchorLow: anchored.anchorLow ?? null,
      anchorHigh: anchored.anchorHigh ?? null,
      bosDetected: Boolean(primarySummary?.smc?.bosDetected)
    });

    const aiReasons = Array.isArray(parsed.reasons)
      ? parsed.reasons.map(r => String(r).trim()).filter(r => r.length > 12)
      : [];

    const reasonsList = isGroundedReasonList(aiReasons, levels)
      ? aiReasons
      : buildChartGroundedReasons({
          method,
          execMode,
          tradeStyle,
          decision,
          selectedTf,
          anchored,
          mtfBias,
          primarySummary,
          specs,
          levels,
          session: kz.session,
          isImageMode: Boolean(imageBase64)
        });

    const reasonsBlob = reasonsList.join(' ');
    let sniperZones = [];
    if (!imageBase64 && primarySummary?.smc) {
      const aiZones = await generateAiFourSniperZones({
        pair: selectedPair,
        timeframe: selectedTf,
        price: primarySummary.lastClose,
        atr: primarySummary.atr ?? 0,
        candles: candlesByTf[primarySummary.label] || [],
        mtf: mtfBias,
        method,
        specs
      });

      sniperZones = aiZones || buildSyncedFourSniperZones({
        tradeStyle,
        method,
        decision,
        primaryLevels: levels,
        smc: primarySummary.smc,
        lastClose: primarySummary.lastClose,
        atr: primarySummary.atr ?? 0,
        volMult: kz.volMult,
        specs
      });
    }

    const responsePayload = {
      ok: true,
      pair: selectedPair,
      timeframe: selectedTf,
      decision,
      signal: effectiveSignal,
      execMode,
      setupType,
      tradeStyle,
      method,
      grade: gradeInfo.grade,
      score: gradeInfo.score,
      session: kz.session,
      anchorSource: anchored.anchorLabel,
      mtf: mtfBias,
      hasMSS: Boolean(primarySummary?.smc?.bosDetected) || /bos|mss|choch|break/i.test(reasonsBlob),
      hasIDMSweep: Boolean(primarySummary?.smc?.sweepDetected) || /sweep|idm|liquidity|ssl|bsl|equal/i.test(reasonsBlob),
      entry: levels.entry,
      sl: levels.sl,
      slPips: levels.slPips,
      tp1: levels.tp1,
      tp2: levels.tp2,
      rr: levels.rr,
      confidence: `${gradeInfo.score}% (${gradeInfo.grade})`,
      actionPlan: {
        tp1Rule: 'Ambil partial 50% di TP1 lalu geser SL ke Break-Even',
        invalidation: `Batal jika candle ${selectedTf} close menembus SL ${levels.sl}`
      },
      reasons: reasonsList,
      sniperZones,
      provider: usedProvider,
      quota
    };

    if (!imageBase64 && !forceLiveFresh) {
      await setAnalysisCache(cacheKey, responsePayload, selectedTf);
    }

    return res.status(200).json(formatResponseForTier(responsePayload, isPremium, isOwner));
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
