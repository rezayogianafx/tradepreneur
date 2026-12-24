export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');

  try {
    const query = encodeURIComponent(
      '(The Fed OR "suku bunga" OR "inflasi" OR PCE OR CPI OR "tarif" OR "perang dagang" OR XAUUSD OR "gold price")'
    );
    const rssUrl =
      'ht' + 'tps://news.google.com/rss/search?q=' + query + '&hl=id&gl=ID&ceid=ID:id';

    const r = await fetch(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!r.ok) {
      throw new Error('Gagal mengambil feed berita (HTTP ' + r.status + ')');
    }

    const xml = await r.text();
    const items = [];
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    for (const block of itemMatches.slice(0, 10)) {
      const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);

      const rawTitle = (titleMatch?.[1] || titleMatch?.[2] || '').replace(/&amp;/g, '&').trim();
      const link = (linkMatch?.[1] || '').trim();
      const pubDate = (dateMatch?.[1] || '').trim();
      const source = (sourceMatch?.[1] || 'Macro News').trim();

      if (!rawTitle || !link) continue;

      const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, '').trim();
      const lower = cleanTitle.toLowerCase();

      let category = 'MAKRO';
      let visualTheme = 'stock market chart, dollar bills, dark moody lighting';
      if (/suku bunga|fed|inflasi|pce|cpi|powell/.test(lower)) {
        category = 'SUKU BUNGA & INFLASI';
        visualTheme = 'US Federal Reserve building, rising red arrow, cracked ground, US dollar banknotes, oil barrels, dark storm sky';
      } else if (/tarif|perang dagang|pajak|trump|bea masuk/.test(lower)) {
        category = 'TARIF & PERANG DAGANG';
        visualTheme = 'shipping containers port, global trade war, red downward arrow, dark dramatic lighting';
      } else if (/emas|gold|xau/.test(lower)) {
        category = 'GOLD / XAUUSD';
        visualTheme = 'shiny gold bars stacked, glowing trading chart behind, dark luxury background';
      }

      const promptText =
        'dramatic economic news poster background about ' +
        cleanTitle +
        ', ' +
        visualTheme +
        ', cinematic lighting, ultra detailed, no text, no watermark';

      const seed = cleanTitle.length * 137 + new Date().getDate();
      const image =
        'ht' + 'tps://image.pollinations.ai/prompt/' +
        encodeURIComponent(promptText) +
        '?width=800&height=600&nologo=true&seed=' + seed;

      items.push({
        title: cleanTitle,
        link,
        source,
        pubDate,
        category,
        image
      });
    }

    return res.status(200).json({ ok: true, items });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Gagal memuat berita' });
  }
}
