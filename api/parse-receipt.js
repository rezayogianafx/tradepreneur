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
    throw new Error('Respons tidak valid');
  }
}

function buildGeminiEndpoint(modelName) {
  const protocol = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47);
  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  return `${protocol}${host}/v1beta/models/${modelName}:generateContent`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Ambil 2 API Key dari Environment Variables Vercel
    const apiKeys = [
      String(process.env.GEMINI_API_KEY || '').trim(),
      String(process.env.GEMINI_API_KEY_2 || '').trim()
    ].filter(Boolean);

    if (apiKeys.length === 0) {
      return res.status(501).json({ error: 'GEMINI_API_KEY belum diatur di Vercel' });
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'Gambar bukti transaksi wajib dikirim.' });
    }

    const dataUrlMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    const cleanMime = (dataUrlMatch?.[1] || mimeType || 'image/jpeg').trim();
    const base64Data = (dataUrlMatch?.[2] || String(imageBase64)).replace(/\s+/g, '');

    const approxBytes = Math.floor((base64Data.length * 3) / 4);
    if (approxBytes > 3.8 * 1024 * 1024) {
      return res.status(413).json({
        error: 'Ukuran gambar terlalu besar. Kompres/perkecil gambar terlebih dahulu.'
      });
    }

    const prompt = [
      'Kamu adalah mesin pembaca dokumen keuangan Indonesia untuk fitur Scan Struk Preneur.',
      'Analisis SEMUA jenis gambar bukti transaksi: struk belanja kasir, screenshot QRIS, bukti transfer bank/m-banking, e-wallet (DANA, GoPay, OVO, ShopeePay, LinkAja), invoice, atau screenshot daftar riwayat transaksi/mutasi.',
      'Kembalikan HANYA JSON valid tanpa markdown backtick dengan format persis:',
      '{',
      '  "type": "expense",',
      '  "store": "nama toko, penerima, pengirim, atau judul transaksi",',
      '  "category": "Belanja",',
      '  "date": "YYYY-MM-DD",',
      '  "paymentMethod": "QRIS / Transfer Bank / DANA / GoPay / OVO / ShopeePay / Cash",',
      '  "note": "ringkasan singkat / nomor ref / keterangan tambahan",',
      '  "items": [',
      '    { "name": "nama barang atau nama transaksi", "qty": 1, "price": 12500, "type": "expense" }',
      '  ],',
      '  "total": 25000',
      '}',
      'Aturan:',
      '- "type" isi "income" jika uang masuk/terima/transfer masuk/top up/penjualan, atau "expense" jika uang keluar/belanja/bayar QRIS/transfer keluar.',
      '- "category" pilih yang paling sesuai: Makan & Minum, Belanja, Transport, Tagihan, Transfer, Trading, Gaji, Usaha, Top Up, atau Lainnya.',
      '- "price" dan "total" WAJIB angka bulat Rupiah (tanpa titik, koma, atau Rp).',
      '- Jika gambar adalah bukti QRIS atau transfer tunggal, isi "store" dengan nama merchant/penerima/pengirim, "total" dengan nominal transaksi (bukan saldo akhir), dan "items" minimal 1 baris sesuai transaksi tersebut (termasuk biaya admin jika ada).',
      '- Jika gambar berisi BANYAK transaksi sekaligus (seperti screenshot mutasi/riwayat e-wallet), masukkan setiap baris transaksi ke dalam array "items" beserta nominal dan "type" masing-masing, lalu isi "total" dengan jumlah total transaksi utama.',
      '- Jangan mengosongkan nominal jika ada angka pembayaran/transfer yang jelas terlihat di gambar.'
    ].join('\n');

    const endpoint = buildGeminiEndpoint('gemini-3.5-flash-lite');
    let data = null;
    let lastStatus = 500;
    let lastError = 'Gagal memproses gambar';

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
              temperature: 0.1
            }
          })
        });

        const resData = await response.json().catch(() => ({}));

        if (response.ok) {
          data = resData;
          break;
        }

        // Jika kena limit (429) atau server error (5xx), lanjut ke API key cadangan
        if (response.status === 429 || response.status >= 500) {
          lastStatus = response.status;
          lastError = resData?.error?.message || `Limit/Server Error (${response.status})`;
          console.warn(`GEMINI_API_KEY #${i + 1} gagal (${response.status}), mencoba cadangan...`);
          continue;
        }

        // Jika error lain (misal 400 Bad Request), langsung kembalikan error
        return res.status(response.status).json({
          error: resData?.error?.message || `Gagal memproses gambar (${response.status})`
        });
      } catch (err) {
        lastError = err?.message || 'Kesalahan jaringan saat memproses gambar';
        console.warn(`GEMINI_API_KEY #${i + 1} error jaringan, mencoba cadangan...`);
      }
    }

    if (!data) {
      return res.status(lastStatus).json({ error: lastError });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map(p => p?.text || '').join('\n').trim() || '{}';
    const parsed = extractJsonObject(rawText);

    const txType = String(parsed.type || 'expense').toLowerCase() === 'income' ? 'income' : 'expense';

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map(it => ({
            name: String(it?.name || '').trim(),
            qty: Math.max(1, Math.round(Number(it?.qty) || 1)),
            price: Math.round(Number(it?.price) || 0),
            type: String(it?.type || txType).toLowerCase() === 'income' ? 'income' : 'expense'
          }))
          .filter(it => it.name && it.price > 0)
      : [];

    const computedSum = items.reduce((sum, it) => sum + it.price, 0);
    const finalTotal = Math.round(Number(parsed.total) || 0) || computedSum;

    return res.status(200).json({
      ok: true,
      type: txType,
      store: String(parsed.store || '').trim() || 'Transaksi Terdeteksi',
      items,
      total: finalTotal,
      category: String(parsed.category || 'Belanja').trim(),
      date: String(parsed.date || '').trim(),
      paymentMethod: String(parsed.paymentMethod || '').trim(),
      note: String(parsed.note || '').trim(),
      totalSource: finalTotal > 0
        ? 'Scan Struk Preneur'
        : (items.length ? `Total dari ${items.length} item` : 'Scan Struk Preneur')
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Kesalahan server Scan Struk Preneur' });
  }
}
