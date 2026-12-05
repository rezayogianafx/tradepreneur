export default async function handler(req, res) {
  const apiKey = process.env.FINNHUB_KEY || 'dc9rkv9r01qrej0s5ajgdc9rkv9r01qrej0s5ak0';

  const now = new Date();
  const fromDate = new Date(now.getTime() - 2 * 86400000).toISOString().split('T')[0];
  const toDate = new Date(now.getTime() + 7 * 86400000).toISOString().split('T')[0];

  const url = `https://finnhub.io/api/v1/calendar/economic?from=${fromDate}&to=${toDate}&token=${apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Finnhub HTTP ${response.status}`);
    }
    const data = await response.json();

    // Cache di CDN server selama 60 detik agar hemat kuota untuk ribuan pengunjung publik
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=30');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json(data);
  } catch (error) {
    return res.status(502).json({
      error: 'Gagal mengambil data kalender ekonomi',
      detail: error.message,
    });
  }
}
