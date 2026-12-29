import aiEngine from './_ai-engine.js';
const { checkAndConsumeQuota, getAnalysisCache, setAnalysisCache, runSmartAI } = aiEngine;

const CANDLE_CACHE = new Map();
const CACHE_TTL_MS = 25 * 1000;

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

function buildTwelveDataUrl(symbol, interval, outputsize, apiKey) {
  const qs =
    'symbol=' + encodeURIComponent(symbol) +
    '&interval=' + encodeURIComponent(interval) +
    '&outputsize=' + encodeURIComponent(String(outputsize)) +
    '&apikey=' + encodeURIComponent(apiKey);
  return '[https://api.twelvedata.com/time_series](https://api.twelvedata.com/time_series)?' + qs;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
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
      ? { isGold: true, decimals: 2, pipFactor: 10, minSl: 3.2, defaultSl: 4.2, maxSl: 5.5, sweepBuffer: 1.1, maxZone: 1.6 }
      : { isGold: true, decimals: 2, pipFactor: 10, minSl: 2.2, defaultSl: 3.0, maxSl: 3.8, sweepBuffer: 0.8, maxZone: 1.2 };
  }
  if (isBtc) {
    return { isGold: false, decimals: 1, pipFactor: 1, minSl: isSwing ? 300 : 200, defaultSl: isSwing ? 440 : 290, maxSl: isSwing ? 700 : 420, sweepBuffer: isSwing ? 95 : 55, maxZone: isSwing ? 150 : 90 };
  }
  if (isJpy) {
    return { isGold: false, decimals: 3, pipFactor: 100, minSl: isSwing ? 0.22 : 0.15, defaultSl: isSwing ? 0.30 : 0.21, maxSl: isSwing ? 0.45 : 0.30, sweepBuffer: 0.05, maxZone: isSwing ? 0.09 : 0.06 };
  }
  return { isGold: false, decimals: 5, pipFactor: 10000, minSl: isSwing ? 0.0018 : 0.0014, defaultSl: isSwing ? 0.0026 : 0.0020, maxSl: isSwing ? 0.0038 : 0.0028, sweepBuffer: 0.0004, maxZone: isSwing ? 0.0008 : 0.0006 };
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

  return { full: `${dateStr} ${timeStr}`, session };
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

async function fetchLiveCandles(pair, timeframe, outputsize = 100) {
  const symbol = normalizeSymbol(pair);
  const tfUpper = String(timeframe || 'M15').toUpperCase().trim();
  const interval = mapTimeframeToTwelveData(tfUpper);
  const cacheKey = `${symbol}:${tfUpper}:${outputsize}`;
  const cached = CANDLE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.candles;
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
      const r = await fetchWithTimeout(url, {}, 7000);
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
        eqHighs.push(((swingsHigh[i] + swingsHigh[j]) / 2).toFixed(decimals));
      }
    }
  }
  for (let i = 0; i < swingsLow.length; i++) {
    for (let j = i + 1; j < swingsLow.length; j++) {
      if (Math.abs(swingsLow[i] - swingsLow[j]) <= tol) {
        eqLows.push(((swingsLow[i] + swingsLow[j]) / 2).toFixed(decimals));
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

  const text = [
    `Session Pools: ${summarizeBucket(buckets.asia, 'Asia')} | ${summarizeBucket(buckets.london, 'London')} | ${summarizeBucket(buckets.ny, 'NY')}`,
    `Equal Highs (BSL Pool): ${eqHighs.length ? [...new Set(eqHighs)].slice(-3).join(', ') : 'Tidak ada'}`,
    `Equal Lows (SSL Pool): ${eqLows.length ? [...new Set(eqLows)].slice(-3).join(', ') : 'Tidak ada'}`
  ].join('\n');

  return { text, eqHighs, eqLows };
}

function detectSmcStructure(candles, decimals, pipFactor = 10) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      text: 'Struktur belum cukup data',
      lastSH: null, lastSL: null, lowest: null, highest: null,
      swingHighs: [], swingLows: [],
      bullOb: null, bearOb: null, bullFvg: null, bearFvg: null,
      bullObs: [], bearObs: [], bullFvgs: [], bearFvgs: [],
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
    const isStrongDisp = body >= prevBody * 1.6 && (atr === 0 || body >= atr * 0.7);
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
    `Fresh Bullish FVG (${bullFvgs.length}): ${bullFvg ? `${bullFvg.low.toFixed(decimals)} -${bullFvg.high.toFixed(decimals)}` : 'Tidak ada'}`,
    `Sniper Bearish OB (${bearObs.length}): ${bearOb ? `${bearOb.low.toFixed(decimals)} - ${bearOb.high.toFixed(decimals)}${bearOb.hasFvg ? ' [OB+FVG]' : ''}` : 'Tidak ada'}`,
    `Fresh Bearish FVG (${bearFvgs.length}): ${bearFvg ? `${bearFvg.low.toFixed(decimals)} -${bearFvg.high.toFixed(decimals)}` : 'Tidak ada'}`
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
    trend,
    sweepDetected,
    bosDetected,
    structureEvent,
    sweepEvent
  };
}

function computeAnchoredZone({ execMode, decision, tradeStyle, smc, eq, lastClose, specs }) {
  const { decimals, maxZone } = specs;
  const isNearZone = !/swing|intraday/i.test(String(tradeStyle || ''));
  const sniperWidth = Math.min(maxZone, isNearZone ? 0.8 : 1.2);
  const nearRadius = maxZone * 6;
  const isGoodLiveZone =
    (decision === 'BUY' && lastClose <= eq) ||
    (decision === 'SELL' && lastClose >= eq);

  if (execMode === 'LIVE' && Number.isFinite(lastClose) && lastClose > 0 && isGoodLiveZone) {
    const half = sniperWidth * 0.4;
    return {
      entryStr: `${(lastClose - half).toFixed(decimals)} - ${(lastClose + half).toFixed(decimals)}`,
      anchorLabel: `Sniper Live (${decision === 'BUY' ? 'Discount' : 'Premium'} ${lastClose.toFixed(decimals)})`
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

    if (nearObList.length) {
      anchor = [...nearObList].sort((a, b) => {
        if (Boolean(b.hasFvg) !== Boolean(a.hasFvg)) return (b.hasFvg ? 1 : 0) - (a.hasFvg ? 1 : 0);
        return isNearZone ? b.high - a.high : a.low - b.low;
      })[0];
      anchorLabel = `Sniper Bullish OB${anchor.hasFvg ? ' + FVG' : ''} (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (nearFvgList.length) {
      anchor = isNearZone
        ? [...nearFvgList].sort((a, b) => b.high - a.high)[0]
        : [...nearFvgList].sort((a, b) => a.low - b.low)[0];
      anchorLabel = `Sniper Bullish FVG (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (isNearZone && nearSwings.length) {
      const closestSL = [...nearSwings].sort((a, b) => b.price - a.price)[0].price;
      anchor = { low: closestSL, high: closestSL + sniperWidth };
      anchorLabel = 'Sniper Swing Low Terdekat (Dekat Strong)';
    } else {
      const refLow = Number.isFinite(smc.lowest) ? smc.lowest : (smc.lastSL ?? lastClose - sniperWidth * 2);
      anchor = { low: refLow, high: refLow + sniperWidth };
      anchorLabel = 'Sniper SSL / Swing Low Window (Super Strong)';
    }
  } else {
    const bearObList = (smc.bearObs || []).filter(z => z.low >= lastClose);
    const bearFvgList = (smc.bearFvgs || []).filter(z => z.low >= lastClose);
    const nearObList = isNearZone ? bearObList.filter(z => z.low - lastClose <= nearRadius) : bearObList;
    const nearFvgList = isNearZone ? bearFvgList.filter(z => z.low - lastClose <= nearRadius) : bearFvgList;
    const nearSwings = (smc.swingHighs || []).filter(s => s.price >= lastClose && (!isNearZone || s.price - lastClose <= nearRadius));

    if (nearObList.length) {
      anchor = [...nearObList].sort((a, b) => {
        if (Boolean(b.hasFvg) !== Boolean(a.hasFvg)) return (b.hasFvg ? 1 : 0) - (a.hasFvg ? 1 : 0);
        return isNearZone ? a.low - b.low : b.high - a.high;
      })[0];
      anchorLabel = `Sniper Bearish OB${anchor.hasFvg ? ' + FVG' : ''} (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (nearFvgList.length) {
      anchor = isNearZone
        ? [...nearFvgList].sort((a, b) => a.low - b.low)[0]
        : [...nearFvgList].sort((a, b) => b.high - a.high)[0];
      anchorLabel = `Sniper Bearish FVG (${isNearZone ? 'Dekat Strong' : 'Swing Super Strong'})`;
    } else if (isNearZone && nearSwings.length) {
      const closestSH = [...nearSwings].sort((a, b) => a.price - b.price)[0].price;
      anchor = { low: closestSH - sniperWidth, high: closestSH };
      anchorLabel = 'Sniper Swing High Terdekat (Dekat Strong)';
    } else {
      const refHigh = Number.isFinite(smc.highest) ? smc.highest : (smc.lastSH ?? lastClose + sniperWidth * 2);
      anchor = { low: refHigh - sniperWidth, high: refHigh };
      anchorLabel = 'Sniper BSL / Swing High Window (Super Strong)';
    }
  }

  let low = anchor.low;
  let high = anchor.high;
  if (high - low > sniperWidth) {
    if (decision === 'SELL') low = high - sniperWidth;
    else high = low + sniperWidth;
  }
  return { entryStr: `${low.toFixed(decimals)} - ${high.toFixed(decimals)}`, anchorLabel };
}

function enforcePrecisionLevels({ pair, tradeStyle, decision, entryStr, slStr, tp1Str, tp2Str, atr, swingHigh, swingLow }) {
  const specs = getPairSpecs(pair, tradeStyle);
  const { decimals, pipFactor, minSl, defaultSl, maxSl, sweepBuffer, maxZone } = specs;
  let { low, high, mid } = parsePriceRange(entryStr);

  if (mid === null || (decision !== 'BUY' && decision !== 'SELL')) {
    return { entry: String(entryStr || '-').trim(), sl: String(slStr || '-').trim(), tp1: String(tp1Str || '-').trim(), tp2: String(tp2Str || '-').trim(), rr: '-', slPips: 0 };
  }

  if (high - low > maxZone) {
    if (decision === 'SELL') low = high - maxZone;
    else high = low + maxZone;
    mid = (low + high) / 2;
  }
  const cleanEntry = `${low.toFixed(decimals)} - ${high.toFixed(decimals)}`;

  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  let final
