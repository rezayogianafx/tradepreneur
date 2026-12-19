// api/analyze-news.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { event, country, estimate, prev, actual } = req.body || {};
  if (!event) {
    return res.status(400).json({ error: 'Data berita tidak lengkap' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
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

    const data = await response.json();
    if (!response.ok) {
      return res.status(500).json({ error: data?.error?.message || 'Gagal memanggil Gemini' });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleanJson);

    return res.status(200).json({ ok: true, prediction: parsed });
  } catch (err) {
    return res.status(500).json({ error: 'Gagal memproses analisa AI news' });
  }
}
