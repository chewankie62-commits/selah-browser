'use strict';
/* Vercel serverless function: GET /api/search?q=...&engine=...
 * Live safe web search, Guard-filtered. No logging, no persistence.
 */
const guard = require('../shared/guard');
const { fetchText, cleanHtml } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const q = (req.query.q || '').trim();
  const engine = req.query.engine || 'duckduckgo';
  const norm = guard.normalizeInput(q, engine);
  const targetUrl = norm.url;
  const hit = guard.classify(targetUrl, guard.DEFAULT_SETTINGS);
  if (hit) { res.end(JSON.stringify({ blocked: true, hit, results: [] })); return; }
  if (!q) { res.end(JSON.stringify({ blocked: false, query: '', engine, externalUrl: '', results: [] })); return; }

  const results = [];
  try {
    const ddgHtml = await fetchText('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q) + '&kp=1', 5500);
    const matches = [...ddgHtml.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/div>)/gi)];
    for (const m of matches.slice(0, 10)) {
      let href = cleanHtml(m[1]);
      const uddg = href.match(/uddg=([^&]+)/);
      if (uddg) { try { href = decodeURIComponent(uddg[1]); } catch (e) {} }
      if (!/^https?:\/\//i.test(href)) continue;
      if (guard.classify(href, guard.DEFAULT_SETTINGS)) continue;
      results.push({ title: cleanHtml(m[2]), url: href, host: guard.hostnameOf(href), snippet: cleanHtml(m[3] || m[4] || '') });
    }
  } catch (e) {}
  if (results.length < 4) {
    try {
      const raw = await fetchText('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&utf8=&format=json&srlimit=6', 4500);
      const parsed = JSON.parse(raw);
      for (const it of ((parsed.query && parsed.query.search) || [])) {
        const url = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(it.title.replace(/ /g, '_'));
        if (results.some(r => r.url === url)) continue;
        results.push({ title: it.title + ' — Wikipedia', url, host: 'en.wikipedia.org', snippet: cleanHtml(it.snippet) });
      }
    } catch (e) {}
  }
  res.end(JSON.stringify({ blocked: false, query: q, engine, externalUrl: targetUrl, results: results.slice(0, 10) }));
};
