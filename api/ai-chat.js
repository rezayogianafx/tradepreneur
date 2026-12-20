// api/ai-chat.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { message, user } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
  }

  // Ambil 2 API Key dari Environment Variables Vercel
  const apiKeys = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2
  ].filter(Boolean);

  if (apiKeys.length === 0) {
    return res.status(200).json({
      reply: `Halo ${user || 'Trader'}! Preneur AI sudah aktif, tapi GEMINI_API_KEY belum dipasang di Environment Variables Vercel.`
    });
  }

  const systemPrompt = `Kamu adalah Preneur AI, asisten keuangan dan trading personal di aplikasi Preneur untuk pengguna bernama ${user || 'Trader'}.
Jawab dalam bahasa Indonesia yang ramah, ringkas, dan praktis.
Bantu pengguna seputar:
- Manajemen keuangan pribadi (budget, tabungan, arus kas, dompet)
- Trading (manajemen risiko, lot, leverage, jurnal trading, psikologi trading)
- Penggunaan fitur aplikasi Preneur (Multi-Dompet, Scan Struk, Target, Budget, Jurnal Trading Profesional, Kalkulator Lot/R:R, SOP Trading).
Selalu ingatkan risiko trading secara bijak dan jangan berikan saran investasi pasti.`;

  let lastError = 'Gagal memanggil API Gemini';

  for (let i = 0; i < apiKeys.length; i++) {
    const apiKey = apiKeys[i];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\nPertanyaan: ${message}` }]
              }
            ]
          })
        }
      );

      const data = await response.json();

      if (response.ok) {
        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          'Maaf, Preneur AI belum bisa memberikan jawaban saat ini.';
        return res.status(200).json({ reply });
      }

      // Jika kena limit (429) atau server error (5xx), lanjut ke API key cadangan
      if (response.status === 429 || response.status >= 500) {
        lastError = data?.error?.message || `Limit/Server Error (${response.status})`;
        console.warn(`GEMINI_API_KEY #${i + 1} gagal (${response.status}), mencoba cadangan...`);
        continue;
      }

      // Jika error lain (misal 400 Bad Request), langsung kembalikan error
      return res.status(response.status).json({
        error: data?.error?.message || 'Gagal memanggil API Gemini'
      });
    } catch (err) {
      lastError = err?.message || 'Terjadi kesalahan jaringan pada server AI';
      console.warn(`GEMINI_API_KEY #${i + 1} error jaringan, mencoba cadangan...`);
    }
  }

  return res.status(500).json({ error: lastError });
}
