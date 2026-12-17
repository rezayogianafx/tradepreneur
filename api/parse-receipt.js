export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(501).json({ error: 'GEMINI_API_KEY belum diatur di Vercel' });
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'Gambar struk wajib dikirim.' });
    }

    const cleanMime = mimeType || 'image/jpeg';
    const base64Data = String(imageBase64).replace(/^data:image\/\w+;base64,/, '');

    const prompt = `Analisis gambar struk belanja ini dengan teliti.
Kembalikan HANYA JSON valid tanpa markdown backtick dengan format persis:
{
  "store": "nama toko atau merchant (kosongkan jika bukan struk toko / tidak terlihat)",
  "items": [
    { "name": "nama barang/item", "price": 12500 }
  ],
  "total": 25000,
  "category": "Belanja"
}
Aturan:
- "price" dan "total" harus angka bulat Rupiah (tanpa titik/Rp).
- Jangan masukkan nomor rekening, kode bank, jumlah transfer, kembalian, atau informasi yang bukan item belanja.
- Jika tidak ada rincian item terpisah, "items" boleh array kosong [] dan "total" diisi total akhir belanja.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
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
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Gagal memproses gambar dengan Vision AI'
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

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
      totalSource: parsed.total ? 'Terbaca oleh Vision AI' : (items.length ? `Total dari ${items.length} item` : '')
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Kesalahan server Vision AI' });
  }
}
