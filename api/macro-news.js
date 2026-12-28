export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');

  try {
    const query = encodeURIComponent(
      '(The Fed OR "suku bunga" OR "inflasi" OR PCE OR CPI OR "tarif" OR "perang dagang" OR XAUUSD OR "gold price" OR emas) when:2d'
    );
    const rssUrl =
      'https://news.google.com/rss/search?q=' + query + '&hl=id&gl=ID&ceid=ID:id';

    const r = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PreneurNewsBot/1.0)',
        'Cache-Control': 'no-cache'
      }
    });

    if (!r.ok) {
      return res.status(200).json({
        ok: false,
        error: 'Gagal mengambil feed berita (HTTP ' + r.status + ')',
        items: []
      });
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

      const rawTitle = (titleMatch?.[1] || titleMatch?.[2] || '').replace(/&amp;/g, '&').trim();
      const link = (linkMatch?.[1] || '').trim();
      const pubDate = (dateMatch?.[1] || '').trim();
      const source = (sourceMatch?.[1] || 'Macro News').trim();
      const rssImage = (mediaMatch?.[1] || '').trim();

      if (!rawTitle || !link) continue;

      const timestamp = pubDate ? new Date(pubDate).getTime() : 0;
      const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, '').trim();
      const lower = cleanTitle.toLowerCase();

      let category = 'MAKRO';
      if (/suku bunga|fed|inflasi|pce|cpi|powell/.test(lower)) {
        category = 'SUKU BUNGA & INFLASI';
      } else if (/tarif|perang dagang|pajak|trump|bea masuk/.test(lower)) {
        category = 'TARIF & PERANG DAGANG';
      } else if (/emas|gold|xau/.test(lower)) {
        category = 'GOLD / XAUUSD';
      }

      rawItems.push({
        title: cleanTitle,
        link,
        source,
        pubDate,
        timestamp: Number.isFinite(timestamp) ? timestamp : 0,
        category,
        image: rssImage
      });
    }

    rawItems.sort((a, b) => b.timestamp - a.timestamp);
    const items = rawItems.slice(0, 10).map(({ timestamp, ...rest }) => rest);

    return res.status(200).json({ ok: true, updatedAt: new Date().toISOString(), items });
  } catch (err) {
    return res.status(200).json({ ok: false, error: err?.message || 'Gagal memuat berita', items: [] });
  }
}
