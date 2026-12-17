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
    throw new Error('Respons AI bukan format JSON yang valid');
  }
}

function buildGeminiEndpoint(modelName) {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = [
    'generativelanguage',
    'googleapis',
    'com'
  ].join('.');
  return `${protocol}${host}/v1beta/models/${modelName}:generateContent`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(501).json({ error: 'GEMINI_API_KEY belum diatur di Vercel' });
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'Gambar struk wajib dikirim.' });
    }

    const dataUrlMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const cleanMime = (dataUrlMatch?.[1] || mimeType || 'image/jpeg').trim();
    const base64Data = (dataUrlMatch?.[2] || String(imageBase64)).replace(/\s+/g, '');

    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes > 3.8 * 1024 * 1024) {
      return res.status(413).json({
        error: 'Ukuran gambar terlalu besar untuk diproses langsung. Kompres/perkecil gambar terlebih dahulu.'
      });
    }

    const prompt = [
      'Analisis gambar struk belanja ini dengan teliti.',
      'Kembalikan HANYA JSON valid tanpa markdown backtick dengan format persis:',
      '{',
      '  "store": "nama toko atau merchant (kosongkan jika bukan struk toko / tidak terlihat)",',
      '  "items": [',
      '    { "name": "nama barang/item", "price": 12500 }',
      '  ],',
      '  "total": 25000,',
      '  "category": "Belanja"',
      '}',
      'Aturan:',
      '- "price" dan "total" harus angka bulat Rupiah (tanpa titik/Rp).',
      '- Jangan masukkan nomor rekening, kode bank, jumlah transfer, kembalian, atau informasi yang bukan item belanja.',
      '- Jika tidak ada rincian item terpisah, "items" boleh array kosong [] dan "total" diisi total akhir belanja.'
    ].join('\n');

    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');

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
          temperature: 0.1
        }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Gagal memproses gambar dengan Vision AI (${response.status})`
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map(p => p?.text || '').join('\n').trim() || '{}';
    const parsed = extractJsonObject(rawText);

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map(it => ({
            name: String(it?.name || '').trim(),
            price: Math.round(Number(it?.price) || 0)
          }))
          .filter(it => it.name && it.price > 0)
      : [];

    const computedSum = items.reduce((sum, it) => sum + it.price, 0);
    const finalTotal = Math.round(Number(parsed.total) || 0) || computedSum;

    return res.status(200).json({
      ok: true,
      store: String(parsed.store || '').trim() || 'Belum terdeteksi otomatis',
      items,
      total: finalTotal,
      category: String(parsed.category || 'Belanja').trim(),
      totalSource: parsed.total
        ? 'Terbaca oleh Vision AI'
        : (items.length ? `Total dari ${items.length} item` : '')
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server Vision AI' });
  }
}
