// api/analyze-news.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { event, country, estimate, prev, actual } = req.body || {};
  if (!event) {
    return res.status(400).json({ error: 'Data berita tidak lengkap' });
  }

  // Ambil 2 API Key dari Environment Variables Vercel
  const apiKeys = [
    String(process.env.GEMINI_API_KEY || '').trim(),
    String(process.env.GEMINI_API_KEY_2 || '').trim()
  ].filter(Boolean);

  if (apiKeys.length === 0) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum dipasang di Vercel' });
  }

  const prompt = `Kamu adalah analis fundamental forex profesional. Analisa berita ekonomi berikut secara ringkas dalam bahasa Indonesia:
- Event: ${event}
- Mata Uang: ${country || 'USD'}
- Forecast: ${estimate ?? '-'}
- Previous: ${prev ?? '-'}
- Actual: ${actual ?? '-'}

Balas HANYA dalam format JSON valid tanpa markdown (tanpa \`\`\`):
{
  "action": "BUY atau SELL atau WAIT",
  "confidence": "High atau Med atau Low",
  "reason": "1-2 kalimat penjelasan dampak fundamental ke ${country || 'USD'} dan pair utama/XAUUSD secara objektif"
}`;

  let data = null;
  let lastStatus = 500;
  let lastError = 'Gagal memanggil Gemini';

  for (let i = 0; i < apiKeys.length; i++) {
    const apiKey = apiKeys[i];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
          })
        }
      );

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
        error: resData?.error?.message || 'Gagal memanggil Gemini'
      });
    } catch (err) {
      lastError = err?.message || 'Terjadi kesalahan jaringan saat memanggil Gemini';
      console.warn(`GEMINI_API_KEY #${i + 1} error jaringan, mencoba cadangan...`);
    }
  }

  if (!data) {
    return res.status(lastStatus).json({ error: lastError });
  }

  try {
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleanJson);

    return res.status(200).json({ ok: true, prediction: parsed });
  } catch (err) {
    return res.status(500).json({ error: 'Gagal memproses analisa AI news' });
  }
}
