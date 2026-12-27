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
  return `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(modelName)}:generateContent`;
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
      rr: '-',
      slPips: 0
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

function mapTimeframeToTwelveData(tf) {
  const t = String(tf || 'M15').toUpperCase().trim();
  const map = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
  return map[t] || '15min';
}

// 100% MURNI TWELVEDATA (TANPA BINANCE PAXGUSDT)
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
    const url = `[https://api.twelvedata.com/time_series?symbol=$](https://api.twelvedata.com/time_series?symbol=$){encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&outputsize=60&apikey=${encodeURIComponent(key)}`;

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
    if (bullOb && bearOb)
