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
          minSl: 2.5,         // min 25 pips (cukup buat napas dari ekor tipis)
          defaultSl: 3.2,     // ideal 32 pips (sedengan, anti-sweep ringan)
          maxSl: 3.8,         // max 38 pips (tetap terkontrol, nggak lebar)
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
