'use strict';
/* Vercel serverless function: GET /api/news
 * Live headlines from the publisher feeds in SOURCES.md, Guard-filtered.
 * Falls back to source-directory cards when feeds are unreachable.
 */
const guard = require('../shared/guard');
const browserData = require('../shared/browser-data');
const { fetchText, parseRssItems } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  const results = await Promise.allSettled(
    browserData.RSS_FEEDS.map(async (feed) => {
      const xml = await fetchText(feed.url, 5500);
      return parseRssItems(xml, feed);
    })
  );
  const buckets = results.filter(r => r.status === 'fulfilled' && r.value.length).map(r => r.value);
  const interleaved = [];
  for (let i = 0; i < 4; i++) {
    for (const b of buckets) { if (b[i]) interleaved.push(b[i]); }
  }
  const items = interleaved.length ? interleaved : browserData.CURATED_NEWS;
  if (items.length) items[0].featured = true;
  res.end(JSON.stringify({ live: interleaved.length > 0, count: items.length, items }));
};
