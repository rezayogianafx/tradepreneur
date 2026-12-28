export default async function handler(req, res) {
  // Anti-cache ketat: selalu tarik berita segar
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');

  try {
    // Tambahkan when:2d supaya Google News hanya kirim berita 48 jam terakhir
    const query = encodeURIComponent(
      '(The Fed OR "suku bunga" OR "inflasi" OR PCE OR CPI OR "tarif" OR "perang dagang" OR XAUUSD OR "gold price" OR emas) when:2d'
    );
    const rssUrl =
      'ht' + 'tps://' + 'news.google.com/rss/search?q=' + query + '&hl=id&gl=ID&ceid=ID:id';

    const r = await fetch(rssUrl, {
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PreneurNewsBot/1.0)',
        'Cache-Control': 'no-cache'
      }
    });
    if (!r.ok) {
      throw new Error('Gagal mengambil feed berita (HTTP ' + r.status + ')');
    }

    const xml = await r.text();
    const rawItems = [];
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    for (const block of itemMatches) {
      const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      const mediaMatch = block.match(/<(?:media:content|enclosure)[^>]+url="([^"]+)"/i);

      const rawTitle = (titleMatch?.[1] || titleMatch?.[2] || '').replace(/&amp;/g, '&').trim
