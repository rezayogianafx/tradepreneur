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

function buildFourSniperZones({ pair, tradeStyle, decision, smc, lastClose, atr, specs }) {
  const { decimals, pipFactor, minSl, defaultSl, maxSl, sweepBuffer, maxZone } = specs;
  const isNear = !/swing|intraday/i.test(String(tradeStyle || ''));
  const zoneW = Math.min(maxZone, isNear ? 0.8 : 1.2);
  const stepGap = specs.isGold ? 1.0 : (zoneW * 1.25);
  const slDist = Math.min(maxSl, Math.max(minSl, atr > 0 ? atr * 0.95 : defaultSl));
  const buf = Math.min(sweepBuffer, slDist * 0.35);

  const pickZones = (side, count = 2) => {
    const isBuy = side === 'BUY';
    const rawObs = (isBuy ? smc.bullObs : smc.bearObs) || [];
    const rawFvgs = (isBuy ? smc.bullFvgs : smc.bearFvgs) || [];
    const swings = (isBuy ? smc.swingLows : smc.swingHighs) || [];

    const candidates = [
      ...rawObs.map(z => ({ low: z.low, high: z.high, tag: z.hasFvg ? 'OB + FVG Super Strong' : 'Strong OB', prio: z.hasFvg ? 3 : 2 })),
      ...rawFvgs.map(z => ({ low: z.low, high: z.high, tag: 'Fresh FVG', prio: 1 }))
    ].filter(z => (isBuy ? z.high <= lastClose : z.low >= lastClose));

    candidates.sort((a, b) => {
      if (b.prio !== a.prio) return b.prio - a.prio;
      return isBuy ? b.high - a.high : a.low - b.low;
    });

    const picked = [];
    for (const c of candidates) {
      if (picked.length >= count) break;
      const mid = (c.low + c.high) / 2;
      if (picked.some(p => Math.abs(p.mid - mid) < stepGap)) continue;
      let lo = c.low;
      let hi = c.high;
      if (hi - lo > zoneW) {
        if (isBuy) hi = lo + zoneW;
        else lo = hi - zoneW;
      }
      picked.push({ low: lo, high: hi, mid: (lo + hi) / 2, tag: c.tag, side });
    }

    while (picked.length < count) {
      const idx = picked.length;
      const refSwing = isBuy
        ? (swings.filter(s => s.price < lastClose).sort((a, b) => b.price - a.price)[idx]?.price ?? (smc.lowest ?? lastClose - stepGap * (idx + 2)))
        : (swings.filter(s => s.price > lastClose).sort((a, b) => a.price - b.price)[idx]?.price ?? (smc.highest ?? lastClose + stepGap * (idx + 2)));

      const lo = isBuy ? refSwing : refSwing - zoneW;
      const hi = isBuy ? refSwing + zoneW : refSwing;
      picked.push({
        low: lo,
        high: hi,
        mid: (lo + hi) / 2,
        tag: idx === 0 ? 'Swing / Liquidity Pool' : 'Extreme Super Strong',
        side
      });
    }

    return picked.map((z, i) => {
      const sl = isBuy ? (z.low - buf - slDist * 0.6) : (z.high + buf + slDist * 0.6);
      const risk = Math.max(minSl, Math.abs(z.mid - sl));
      const finalSl = isBuy ? z.mid - Math.min(maxSl, risk) : z.mid + Math.min(maxSl, risk);
      const slPips = Math.round(Math.abs(finalSl - z.mid) * pipFactor);
      const r = Math.abs(finalSl - z.mid);
      const tp1 = isBuy ? z.mid + r * 1.5 : z.mid - r * 1.5;
      const tp2 = isBuy ? z.mid + r * 2.5 : z.mid - r * 2.5;
      const tp3 = isBuy ? z.mid + r * 4.0 : z.mid - r * 4.0;

      return {
        label: `${side} ZONE ${i + 1}`,
        side,
        type: z.tag,
        probability: i === 0 ? 'High Prob (Near)' : 'Super Strong (Extreme)',
        entry: `${z.low.toFixed(decimals)} - ${z.high.toFixed(decimals)}`,
        sl: `${finalSl.toFixed(decimals)} (${slPips} pips)`,
        tp1: tp1.toFixed(decimals),
        tp2: tp2.toFixed(decimals),
        tp3: tp3.toFixed(decimals),
        reason: `${z.tag} tervalidasi dari struktur candle TwelveData (${i === 0 ? 'reaksi intraday dekat' : 'swing/likuiditas ekstrem'}).`
      };
    });
  };

  const buyZones = pickZones('BUY', 2);
  const sellZones = pickZones('SELL', 2);
  return decision === 'SELL' ? [...sellZones, ...buyZones] : [...buyZones, ...sellZones];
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
  let finalSl = slMatch ? Number(slMatch[0]) : null;
  const dynamicBuffer = Math.min(sweepBuffer, Math.max(sweepBuffer * 0.7, atr * 0.35));
  const adaptiveDefault = atr > 0 ? Math.min(maxSl, Math.max(minSl, atr * 1.05)) : defaultSl;

  const invalidSlDir = finalSl === null || (decision === 'SELL' && finalSl <= mid) || (decision === 'BUY' && finalSl >= mid);
  if (invalidSlDir) finalSl = decision === 'SELL' ? mid + adaptiveDefault : mid - adaptiveDefault;

  if (decision === 'SELL' && Number.isFinite(swingHigh) && swingHigh > mid && (swingHigh + dynamicBuffer - mid) <= maxSl) {
    finalSl = Math.max(finalSl, swingHigh + dynamicBuffer);
  }
  if (decision === 'BUY' && Number.isFinite(swingLow) && swingLow < mid && (mid - (swingLow - dynamicBuffer)) <= maxSl) {
    finalSl = Math.min(finalSl, swingLow - dynamicBuffer);
  }

  const rawRisk = Math.abs(finalSl - mid);
  if (rawRisk < minSl) finalSl = decision === 'SELL' ? mid + minSl : mid - minSl;
  else if (rawRisk > maxSl) finalSl = decision === 'SELL' ? mid + maxSl : mid - maxSl;

  const riskDist = Math.abs(finalSl - mid);
  const slPips = Math.round(riskDist * pipFactor);

  const tp1Match = String(tp1Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp1 = tp1Match ? Number(tp1Match[0]) : null;
  if (finalTp1 === null || (decision === 'SELL' && finalTp1 >= mid) || (decision === 'BUY' && finalTp1 <= mid) || Math.abs(finalTp1 - mid) < riskDist * 1.8 || Math.abs(finalTp1 - mid) > riskDist * 3.0) {
    finalTp1 = decision === 'SELL' ? mid - riskDist * 2.2 : mid + riskDist * 2.2;
  }

  const tp2Match = String(tp2Str || '').match(/\d+(?:\.\d+)?/);
  let finalTp2 = tp2Match ? Number(tp2Match[0]) : null;
  const tp1Dist = Math.abs(finalTp1 - mid);
  if (finalTp2 === null || (decision === 'SELL' && finalTp2 >= finalTp1) || (decision === 'BUY' && finalTp2 <= finalTp1) || Math.abs(finalTp2 - mid) < tp1Dist + riskDist * 1.2 || Math.abs(finalTp2 - mid) > riskDist * 6.0) {
    finalTp2 = decision === 'SELL' ? mid - riskDist * 4.5 : mid + riskDist * 4.5;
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

function buildDynamicReasons({ method, execMode, tradeStyle, decision, selectedTf, anchorLabel, mtfBias, primarySummary, levels, session }) {
  const zoneMode = /swing|intraday/i.test(tradeStyle) ? 'Zone Swing Super Strong' : 'Zone Dekat Strong';
  const eqStatus = primarySummary && primarySummary.eq > 0
    ? (primarySummary.lastClose <= primarySummary.eq ? 'Discount' : 'Premium')
    : 'Neutral';
  const bosText = primarySummary?.smc?.structureEvent || 'Struktur dalam konsolidasi';
  const sweepText = primarySummary?.smc?.sweepEvent || 'Belum ada sweep terbaru';

  return [
    `Metode ${method} (${execMode} | ${zoneMode}): Entry ${decision} diarahkan ke ${levels.entry} berbasis ${anchorLabel} agar tidak kejar harga di area ekstrem.`,
    `Alignment Multi-TF: D1=${mtfBias.D1}, H4=${mtfBias.H4}, H1=${mtfBias.H1}, M15=${mtfBias.M15}. Posisi harga ${selectedTf} saat ini di area ${eqStatus}.`,
    `Struktur & Likuiditas (${session}): ${bosText} | Sweep: ${sweepText}.`,
    `Eksekusi Anti-Gocek: SL ${levels.sl} dilengkapi buffer anti-sweep. Ambil partial 50% di TP1 (${levels.tp1}) lalu geser SL ke BEP menuju TP2 (${levels.tp2}).`
  ];
}

function formatResponseForTier(payload, isPremium) {
  if (isPremium) return { ...payload, lockedPremium: false, provider: 'preneur-engine' };
  return {
    ...payload,
    mtf: undefined,
    sniperZones: [],
    actionPlan: null,
    reasons: (payload.reasons || []).slice(0, 1),
    lockedPremium: true,
    upgradeMessage: 'Upgrade ke Preneur Premium untuk membuka 4 Sniper Zones, Alignment Multi-TF (D1/H4/H1/M15), & Action Plan Anti-Gocek.',
    provider: 'preneur-engine'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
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
      mimeType
    } = req.body || {};

    const isPremium =
      rawIsPro === true ||
      ['pro', 'premium', 'lifetime', 'owner', 'admin'].includes(String(rawTier || '').toLowerCase());

    const selectedPair = String(rawPair || 'XAUUSD').trim().toUpperCase();
    const selectedTf = String(rawTf || 'M15').trim().toUpperCase();
    const execMode = String(rawExecMode || 'LIVE').trim().toUpperCase();
    const tradeStyle = String(rawTradeStyle || 'SCALP').trim().toUpperCase();
    const method = String(rawMethod || 'ALL').trim().toUpperCase();
    const setupType = String(rawSetupType || 'STRONG_HIGH_PROB').trim().toUpperCase();
    const specs = getPairSpecs(selectedPair, tradeStyle);
    const kz = getKillzoneWib();

    // 1. Cek kuota harian user
    const userEmail = req.body?.email || req.headers['x-user-email'] || '';
    const quota = await checkAndConsumeQuota(userEmail);
    if (!quota.allowed) {
      return res.status(429).json({ ok: false, error: quota.message, quota });
    }

    // 2. Cek cache Supabase (mode Live / non-gambar)
    const cacheKey = `${selectedPair}_${selectedTf}_${tradeStyle}_${execMode}_${method}_${setupType}`;
    if (!imageBase64) {
      const cached = await getAnalysisCache(cacheKey);
      if (cached) {
        return res.status(200).json({
          ...formatResponseForTier(cached, isPremium),
          cached: true,
          quota
        });
      }
    }

    let marketContext = '';
    let mtfBias = { D1: 'BUY', H4: 'BUY', H1: 'BUY', M15: 'BUY' };
    let primarySummary = null;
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
      const candlesByTf = {};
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
          smc: primarySummary.smc,
          eq: primarySummary.eq,
          lastClose: primarySummary.lastClose,
          specs
        })
      : { entryStr: null, anchorLabel: 'Analisa Chart' };

    const systemPrompt = 'Kamu adalah Senior Institutional Trader (PRENEUR ANALIS SNIPER S+++). Kembalikan HANYA JSON valid tanpa markdown.';
    const promptLines = [
      `PAIR: ${selectedPair} | TF: ${selectedTf} | MTF: D1=${mtfBias.D1}, H4=${mtfBias.H4}, H1=${mtfBias.H1}, M15=${mtfBias.M15}`,
      `GRADE: ${gradeInfo.grade} (${gradeInfo.score}% | Alignment ${gradeInfo.alignedCount}/4 TF)`,
      `MODE: ${execMode} | ARAH WAJIB: ${targetDecision} | STYLE: ${tradeStyle} | METODE: ${method}`,
      `WAKTU: ${kz.full} | SESI: ${kz.session}`,
      anchored.entryStr ? `ZONA ENTRY WAJIB (${anchored.anchorLabel}): ${anchored.entryStr}` : '',
      marketContext ? `\nDATA MTF, LIKUIDITAS SESI & OHLC (TWELVEDATA):\n${marketContext}\n` : '',
      `Tugasmu: WAJIB jelaskan 4 alasan entry yang SPESIFIK sesuai metode ${method}, mode ${execMode}, dan style ${tradeStyle}. Selain itu, petakan 4 zona sniper (2 BUY + 2 SELL) dari data OB/FVG/Swing di atas. Kembalikan HANYA JSON valid:`,
      '{',
      `  "pair": "${selectedPair}",`,
      `  "timeframe": "${selectedTf}",`,
      `  "decision": "${targetDecision}",`,
      `  "entry": "${anchored.entryStr || 'rentang zona tipis'}",`,
      '  "sl": "harga SL ideal dengan buffer anti-sweep",',
      '  "tp1": "harga TP1 (2.2R)",',
      '  "tp2": "harga TP2 (4.5R)",',
      '  "rr": "1:2.2 / 1:4.5",',
      `  "confidence": "${gradeInfo.score}% (${gradeInfo.grade})",`,
      '  "reasons": [',
      `    "Alasan ${method} (${anchored.anchorLabel}): ...",`,
      '    "Alignment Multi-TF (D1/H4/H1/M15) & Premium/Discount: ...",',
      '    "Likuiditas Sesi & Sweep: ...",',
      '    "Eksekusi Anti-Gocek (Partial TP1, BEP & Invalidation): ..."',
      '  ],',
      '  "sniperZones": [',
      '    { "label": "SELL ZONE 2", "side": "SELL", "type": "Swing / BSL Sweep", "entry": "low - high", "sl": "harga SL (pips)", "tp1": "harga TP1", "tp2": "harga TP2", "reason": "alasan teknikal spesifik" },',
      '    { "label": "SELL ZONE 1", "side": "SELL", "type": "OB + FVG Near", "entry": "low - high", "sl": "harga SL (pips)", "tp1": "harga TP1", "tp2": "harga TP2", "reason": "alasan teknikal spesifik" },',
      '    { "label": "BUY ZONE 1", "side": "BUY", "type": "OB + FVG Near", "entry": "low - high", "sl": "harga SL (pips)", "tp1": "harga TP1", "tp2": "harga TP2", "reason": "alasan teknikal spesifik" },',
      '    { "label": "BUY ZONE 2", "side": "BUY", "type": "Swing / SSL Sweep", "entry": "low - high", "sl": "harga SL (pips)", "tp1": "harga TP1", "tp2": "harga TP2", "reason": "alasan teknikal spesifik" }',
      '  ]',
      '}'
    ];

    const userPrompt = promptLines.join('\n');
    const userParts = [{ text: userPrompt }];
    if (inlineImagePart) userParts.push(inlineImagePart);

    // 3. Smart Router (Internal)
    let parsed = {};
    try {
      const aiRes = await runSmartAI({
        isImage: Boolean(imageBase64),
        parts: userParts,
        systemPrompt,
        userPrompt
      });
      parsed = extractJsonObject(aiRes.text || '{}');
    } catch {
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
      swingHigh: primarySummary?.smc?.lastSH ?? null,
      swingLow: primarySummary?.smc?.lastSL ?? null
    });

    const aiReasons = Array.isArray(parsed.reasons)
      ? parsed.reasons.map(r => String(r).trim()).filter(r => r.length > 10)
      : [];

    const reasonsList = aiReasons.length >= 2
      ? aiReasons
      : buildDynamicReasons({
          method,
          execMode,
          tradeStyle,
          decision,
          selectedTf,
          anchorLabel: anchored.anchorLabel,
          mtfBias,
          primarySummary,
          levels,
          session: kz.session
        });

    const reasonsBlob = reasonsList.join(' ');

    const aiSniperZones = Array.isArray(parsed.sniperZones) && parsed.sniperZones.length >= 4
      ? parsed.sniperZones.slice(0, 4).map(z => ({
          label: String(z.label || ''),
          side: String(z.side || '').toUpperCase() === 'BUY' ? 'BUY' : 'SELL',
          type: String(z.type || 'Sniper Zone'),
          probability: /2|SWING/i.test(String(z.label || '')) ? 'Super Strong (Extreme)' : 'High Prob (Near)',
          entry: String(z.entry || '-'),
          sl: String(z.sl || '-'),
          tp1: String(z.tp1 || '-'),
          tp2: String(z.tp2 || '-'),
          tp3: String(z.tp3 || z.tp2 || '-'),
          reason: String(z.reason || '')
        }))
      : [];

    const sniperZones = aiSniperZones.length === 4
      ? aiSniperZones
      : ((!imageBase64 && primarySummary?.smc)
          ? buildFourSniperZones({
              pair: selectedPair,
              tradeStyle,
              decision,
              smc: primarySummary.smc,
              lastClose: primarySummary.lastClose,
              atr: primarySummary.atr ?? 0,
              specs
            })
          : []);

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
      provider: 'preneur-engine',
      quota
    };

    if (!imageBase64) {
      await setAnalysisCache(cacheKey, responsePayload, selectedTf);
    }

    return res.status(200).json(formatResponseForTier(responsePayload, isPremium));
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
