'use strict';
/* Vercel serverless function: GET /api/browse?url=...
 * Live readable-page snapshot, Guard-filtered, SSRF-guarded. Stateless.
 */
const guard = require('../shared/guard');
const { fetchText, cleanHtml } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const rawUrl = (req.query.url || '').trim();
  const safeUrl = guard.enforceSafeSearch(rawUrl);
  const hit = guard.classify(safeUrl, guard.DEFAULT_SETTINGS);
  if (hit) { res.end(JSON.stringify({ blocked: true, hit })); return; }
  try {
    const html = await fetchText(safeUrl, 6500);
    let trackersFound = 0;
    const seenHosts = new Set();
    for (const m of (html.match(/(?:src|href)=["'](https?:\/\/[^"']+)["']/gi) || [])) {
      const u = m.replace(/^(?:src|href)=["']|["']$/gi, '');
      const h = guard.hostnameOf(u);
      if (h && !seenHosts.has(h) && guard.isTracker(u)) { seenHosts.add(h); trackersFound++; }
    }
    const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descM = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const semantic = [...html.matchAll(/<(main|article)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m => m[0]).sort((a, b) => b.length - a.length)[0] || html;
    const stripped = semantic
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<(?:header|nav|footer|aside|form|dialog)\b[\s\S]*?<\/(?:header|nav|footer|aside|form|dialog)>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');
    const blocks = [];
    const blockRe = /<(h1|h2|h3|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let bm;
    while ((bm = blockRe.exec(stripped)) !== null && blocks.length < 28) {
      const tag = bm[1].toLowerCase();
      const text = cleanHtml(bm[2]);
      if (tag === 'p' && text.length < 36) continue;
      if (tag === 'li' && text.length < 28) continue;
      if ((tag === 'h1' || tag === 'h2' || tag === 'h3') && (text.length < 3 || text.length > 140)) continue;
      if (blocks.some(b => b.text === text)) continue;
      blocks.push({ tag, text: text.slice(0, 900) });
    }
    const links = [];
    const seen = new Set();
    const linkRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRe.exec(stripped)) !== null && links.length < 14) {
      const label = cleanHtml(lm[2]);
      if (label.length < 4 || label.length > 72) continue;
      let abs; try { abs = new URL(lm[1], safeUrl).toString(); } catch (e) { continue; }
      if (!/^https?:\/\//i.test(abs) || seen.has(abs)) continue;
      if (guard.classify(abs, guard.DEFAULT_SETTINGS)) continue;
      seen.add(abs);
      links.push({ label, url: abs, host: guard.hostnameOf(abs) });
    }
    res.end(JSON.stringify({
      blocked: false, url: safeUrl, host: guard.hostnameOf(safeUrl),
      title: cleanHtml(titleM && titleM[1]) || guard.hostnameOf(safeUrl),
      description: cleanHtml(descM && descM[1]),
      trackersFound, blocks, links
    }));
  } catch (err) {
    res.end(JSON.stringify({ blocked: false, error: err.message, url: safeUrl, host: guard.hostnameOf(safeUrl), blocks: [], links: [] }));
  }
};
