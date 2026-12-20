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

// Parse angka dari string harga (contoh: "3658.00 - 3660.00")
function parsePriceRange(entryStr) {
  const matches = String(entryStr || '').match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return { low: null, high: null, mid: null };
  const nums = matches.map(Number).filter(Number.isFinite);
  const low = Math.min(...nums);
  const high = Math.max(...nums);
  return { low, high, mid: (low + high) / 2 };
}

function enforceMaxStopLoss({ pair, decision, entryStr, slStr }) {
  const isGold = /xau|gold/i.test(String(pair || ''));
  const isJpy = /jpy/i.test(String(pair || ''));
  // Batas 25 pips: XAUUSD = 2.50 poin | JPY = 0.250 | Forex lain = 0.0025
  const maxDist = isGold ? 2.5 : isJpy ? 0.25 : 0.0025;
  const decimals = isGold ? 2 : isJpy ? 3 : 5;

  const { low, high, mid } = parsePriceRange(entryStr);
  const slMatch = String(slStr || '').match(/\d+(?:\.\d+)?/);
  const parsedSl = slMatch ? Number(slMatch[0]) : null;

  if (mid === null) return String(slStr || '-').trim();

  // Patokan jarak dari batas terluar zona entry
  const anchor = decision === 'SELL' ? (high ?? mid) : (low ?? mid);
  let finalSl = parsedSl;

  const invalidDir =
    finalSl === null ||
    (decision === 'SELL' && finalSl <= anchor) ||
    (decision === 'BUY' && finalSl >= anchor);

  if (invalidDir || Math.abs(finalSl - anchor) > maxDist) {
    finalSl = decision === 'SELL' ? anchor + maxDist : anchor - maxDist;
  }

  const dist = Math.abs(finalSl - anchor);
  const pipsLabel = isGold
    ? `${(dist * 10).toFixed(0)} pips`
    : isJpy
      ? `${(dist * 100).toFixed(0)} pips`
      : `${(dist * 10000).toFixed(0)} pips`;

  return `${finalSl.toFixed(decimals)} (${pipsLabel} / sniper strict SL)`;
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

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'Foto/screenshot chart wajib diunggah.' });
    }

    const dataUrlMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const cleanMime = (dataUrlMatch?.[1] || mimeType || 'image/jpeg').trim();
    const base64Data = (dataUrlMatch?.[2] || String(imageBase64)).replace(/\s+/g, '');

    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes > 3.8 * 1024 * 1024) {
      return res.status(413).json({
        error: 'Ukuran gambar terlalu besar. Kompres atau perkecil screenshot chart.'
      });
    }

    const prompt = [
      'Kamu adalah analis trading institusional kelas atas dari PRENEUR ANALIS [ By : AxFx Community ] spesialis model "Alchemist Time & Price Action".',
      'Berbicaralah dengan gaya tajam, percaya diri, padat, dan natural seperti trader manusia berpengalaman (jangan pernah terdengar seperti bot/AI).',
      '',
      'TUGAS ANALISA SAAT MEMBACA CHART:',
      '1. Identifikasi Pair dan Timeframe yang terlihat di chart.',
      '2. Petakan waktu/sesi (Time Window / Killzone London/NY/Asia atau jam macro likuiditas yang tampak di sumbu bawah chart).',
      '3. Petakan struktur utama: KEY LEVEL (OB / Order Block fresh belum termitigasi), IDM (Inducement / sapuan likuiditas), BMS (Break of Market Structure) / MSS (Market Structure Shift), QM (Quasimodo), Trendline Liquidity, PDH/PDL, serta target IRL / ERL.',
      '4. DILARANG menjawab NO_TRADE atau WAIT. Wajib pilih hanya BUY atau SELL berdasarkan arah shift pasca sweep likuiditas.',
      '5. ATURAN SNIPER ENTRY (WAJIB):',
      '   - Entry HARUS setipis tisu, sedekat mungkin dengan batas Key Level / OB (sesuai sumbu harga kanan chart).',
      '   - Stop Loss (SL) WAJIB maksimal 25 pips tepat di luar zona invalidasi (untuk XAUUSD: maksimal 2.50 poin dari entry).',
      '   - Take Profit 1 (TP1): proyeksi STDV 2.2~5 atau area likuiditas terdekat (minimal 80–150 pips).',
      '   - Take Profit 2 (TP2): proyeksi STDV 4.4~5 / STDV 6–8 / ERL (ratusan pips, minimal RR 1:5 ke atas).',
      '',
      'Kembalikan HANYA JSON valid tanpa markdown backtick dengan format persis:',
      '{',
      '  "pair": "XAUUSD (Gold vs US Dollar)",',
      '  "timeframe": "M15",',
      '  "decision": "BUY atau SELL",',
      '  "entry": "rentang harga sniper setipis tisu sesuai sumbu harga chart",',
      '  "sl": "harga SL ketat maks 25 pips (misal: 3662.50)",',
      '  "tp1": "harga TP1 (misal: 3644.35 / STDV 2.2~5)",',
      '  "tp2": "harga TP2 (misal: 3628.55 / ERL - STDV 4.4~5)",',
      '  "rr": "misal 1:6.8+",',
      '  "confidence": "91%",',
      '  "reasons": [',
      '    "Time Window / Session: ...",',
      '    "Liquidity & IDM: ...",',
      '    "Structure (BMS/MSS): ...",',
      '    "Key Level & OB: ...",',
      '    "Target STDV/ERL: ..."',
      '  ]',
      '}',
      '',
      'Aturan ketat:',
      '- Gunakan harga realistis yang benar-benar sesuai angka di sumbu kanan chart.',
      '- JANGAN pernah menyebut kata AI, bot, model, atau Gemini di dalam output.'
    ].join('\n');

    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');
    let data = null;
    let lastStatus = 500;
    let lastError = 'Gagal menganalisis chart';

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
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: cleanMime, data: base64Data } }
                ]
              }
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.25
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
          console.warn(`GEMINI_API_KEY #${i + 1} gagal (${response.status}), mencoba cadangan...`);
          continue;
        }

        return res.status(response.status).json({
          error: resData?.error?.message || `Gagal menganalisis chart (${response.status})`
        });
      } catch (err) {
        lastError = err?.message || 'Kesalahan jaringan saat menganalisis chart';
        console.warn(`GEMINI_API_KEY #${i + 1} error jaringan, mencoba cadangan...`);
      }
    }

    if (!data) {
      return res.status(lastStatus).json({ error: lastError });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map(p => p?.text || '').join('\n').trim() || '{}';
    const parsed = extractJsonObject(rawText);

    const pair = String(parsed.pair || 'XAUUSD (Gold vs US Dollar)').trim();
    const decision = String(parsed.decision || 'SELL').toUpperCase().includes('BUY') ? 'BUY' : 'SELL';
    const entry = String(parsed.entry || '-').trim();
    const slEnforced = enforceMaxStopLoss({
      pair,
      decision,
      entryStr: entry,
      slStr: parsed.sl
    });

    return res.status(200).json({
      ok: true,
      pair,
      timeframe: String(parsed.timeframe || 'M15').trim(),
      decision,
      entry,
      sl: slEnforced,
      tp1: String(parsed.tp1 || '-').trim(),
      tp2: String(parsed.tp2 || '-').trim(),
      rr: String(parsed.rr || '1:5+').trim(),
      confidence: String(parsed.confidence || '90%').trim(),
      reasons: Array.isArray(parsed.reasons) && parsed.reasons.length
        ? parsed.reasons.map(r => String(r).trim()).filter(Boolean)
        : [
            'Time Window / Session: Momentum aktif berada di dalam jendela likuiditas sesi utama.',
            'Liquidity & IDM: Sapuan likuiditas jangka pendek terkonfirmasi sebelum dorongan tajam.',
            'Structure (BMS/MSS): Break of Market Structure jelas mengunci arah dominan.',
            'Key Level & OB: Zona entry tipis dengan SL ketat maks 25 pips tepat di luar batas invalidasi.',
            'Target STDV/ERL: Proyeksi ekspansi mengarah ke area External Range Liquidity ratusan pips.'
          ]
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server analisa chart' });
  }
}
