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
          time: new Date(c[0]).toISOString().slice(0, 16).replace('T
