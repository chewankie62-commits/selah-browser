'use strict';
/* Shared fetch + RSS helpers for Vercel serverless functions.
 * Stateless, dependency-free. Guard-filtered: nothing harmful is ever
 * fetched or returned.
 */
const https = require('https');
const http = require('http');
const guard = require('../shared/guard');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SelahBrowser/2.0';

function isPrivateHost(host) {
  const h = String(host || '').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (net.isIPv4(h)) {
    const [a, b] = h.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19));
  }
  return false;
}

const net = require('net');
const dns = require('dns').promises;

function fetchText(url, timeoutMs, depth) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => { if (!settled) { settled = true; clearTimeout(hardTimer); fn(val); } };
    const hardTimer = setTimeout(() => { try { req && req.destroy(); } catch (e) {} finish(reject, new Error('timeout')); }, (timeoutMs || 6500) + 1000);
    if ((depth || 0) > 4) return finish(reject, new Error('Too many redirects'));
    let parsed;
    try { parsed = new URL(url); } catch (e) { return finish(reject, new Error('Invalid URL')); }
    if (!/^https?:$/.test(parsed.protocol) || isPrivateHost(parsed.hostname)) {
      return finish(reject, new Error('Blocked address'));
    }
    dns.lookup(parsed.hostname, { all: true }).then(addresses => {
      if (!addresses || !addresses.length || addresses.some(a => isPrivateHost(a.address))) {
        return finish(reject, new Error('Blocked private-network address'));
      }
      const req = (parsed.protocol === 'https:' ? https : http).get(url, {
        headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xml,application/rss+xml,application/json;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).toString();
          return fetchText(next, timeoutMs, (depth || 0) + 1).then(v => finish(resolve, v), e => finish(reject, e));
        }
        if (res.statusCode !== 200) { res.resume(); return finish(reject, new Error('HTTP ' + res.statusCode)); }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', c => { body += c; if (body.length > 450000) finish(resolve, body); });
        res.on('end', () => finish(resolve, body));
        res.on('close', () => finish(resolve, body));
      });
      req.setTimeout(timeoutMs || 6500, () => { try { req.destroy(); } catch (e) {} finish(reject, new Error('timeout')); });
      req.on('error', (err) => finish(reject, err));
    }, () => finish(reject, new Error('Could not resolve host')));
  });
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&#8217;/g, '’').replace(/&#8216;/g, '‘')
    .replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ').trim();
}

function cleanHtml(s) { return decodeEntities(String(s || '').replace(/<[^>]+>/g, ' ')); }

function relativeDate(raw) {
  if (!raw) return 'Recent';
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return 'Recent';
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  const days = Math.round(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return days + 'd ago';
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const crypto = require('crypto');

function parseRssItems(xml, feed) {
  const items = [];
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of blocks.slice(0, 4)) {
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link[^>]*href=["']([^"']+)["']/i) || block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<(?:description|summary)[^>]*>([\s\S]*?)<\/(?:description|summary)>/i);
    const dateM = block.match(/<(?:pubDate|published|updated)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i);
    const title = cleanHtml((titleM && titleM[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
    const url = cleanHtml((linkM && linkM[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
    const summary = cleanHtml((descM && descM[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).slice(0, 240);
    const pubDate = cleanHtml(dateM && dateM[1]);
    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    if (guard.classify(url, guard.DEFAULT_SETTINGS)) continue;
    items.push({
      id: 'rss-' + crypto.createHash('sha1').update(url).digest('hex').slice(0, 10),
      category: feed.category, source: feed.source,
      time: relativeDate(pubDate), readTime: 'Live RSS',
      title, summary: summary || ('Read the full article from ' + feed.source + '.'),
      url, accent: feed.accent || '#3d6b57', live: true
    });
  }
  return items;
}

module.exports = { fetchText, cleanHtml, decodeEntities, parseRssItems, relativeDate };
