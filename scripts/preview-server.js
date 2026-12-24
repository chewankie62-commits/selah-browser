'use strict';
/* Zero-dependency local preview server for Selah Browser Preview (port 8080).
 * Serves static workspace assets AND provides:
 *   - /api/search?q=...  -> live safe web search (filtered by Selah Guard)
 *   - /api/browse?url=... -> live safe webpage reader (filtered by Selah Guard,
 *     counts & strips trackers, extracts readable headings/paragraphs/links)
 */
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const fs = require('fs');
const path = require('path');
const guard = require('../shared/guard');
const browserData = require('../shared/browser-data');
const pkg = require('../package.json');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT) || 8080;
let newsCache = { at: 0, items: null };
let checksumCache = null;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md':   'text/markdown; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico':  'image/x-icon',
  '.cer':  'application/pkix-cert',
  '.apk':  'application/vnd.android.package-archive',
  '.appimage': 'application/x-executable',
  '.zip':  'application/zip',
  '.exe':  'application/octet-stream'
};

function isPublicFile(rel) {
  if (['index.html', 'site.css', 'README.md', 'PRIVACY.md', 'SECURITY.md', 'SOURCES.md', 'QA-PERSONAS.md', 'PUBLISH-FREE.md', 'releases.json', 'site-images.js'].includes(rel)) return true;
  if (['renderer/index.html', 'renderer/styles.css', 'renderer/app.js', 'renderer/demo.js', 'renderer/soundscapes.js', 'renderer/pdf-editor.js', 'renderer/pdf-editor.css'].includes(rel)) return true;
  if (['shared/content.js', 'shared/guard.js', 'shared/browser-data.js', 'shared/bookmarks.js', 'shared/counsel.js', 'shared/ai.js'].includes(rel)) return true;
  if (rel.startsWith('renderer/pdf/') && /^renderer\/pdf\/[\w.-]+\.(?:mjs|js)$/.test(rel)) return true;
  if (rel === 'build/icon.png' || rel === 'build/certs/selah-project-selfsigned.cer') return true;
  if (rel.startsWith('renderer/assets/')) return /^renderer\/assets\/[\w.-]+\.(?:png|jpe?g|webp)$/.test(rel);
  if (rel.startsWith('build/site/')) return /^build\/site\/[\w.-]+\.png$/.test(rel);
  if (rel.startsWith('dist/')) {
    const basename = path.basename(rel);
    const allowed = [
      `Selah-Setup-${pkg.version}.exe`,
      `Selah-Portable-${pkg.version}.exe`,
      `Selah-${pkg.version}.apk`,
      `Selah-${pkg.version}-Linux-x86_64.AppImage`,
      `Selah-${pkg.version}-macOS-arm64.zip`,
      `Selah-${pkg.version}-macOS-x64.zip`
    ];
    return allowed.includes(basename) && path.dirname(rel) === 'dist';
  }
  return false;
}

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
  if (net.isIPv6(h)) {
    const v = h.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateHost(mapped[1]);
    return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') ||
      v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') ||
      /^::ffff:(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(v);
  }
  return false;
}

function fetchText(url, timeoutMs, depth, opts) {
  /* opts.allowPrivate: test-only escape hatch for the feed pipeline when the
   * feed list itself is redirected to a local capture sink. The browse proxy
   * (/api/browse) never sets it. */
  const allowPrivate = Boolean(opts && opts.allowPrivate);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      fn(val);
    };
    const hardTimer = setTimeout(() => {
      try { req && req.destroy(); } catch (e) {}
      finish(reject, new Error('timeout'));
    }, (timeoutMs || 6500) + 1000);

    if ((depth || 0) > 4) return finish(reject, new Error('Too many redirects'));
    let parsed;
    try { parsed = new URL(url); } catch (e) { return finish(reject, new Error('Invalid URL')); }
    if (!/^https?:$/.test(parsed.protocol) || (isPrivateHost(parsed.hostname) && !allowPrivate)) {
      return finish(reject, new Error('Blocked address'));
    }
    let req;
    const request = () => {
      const mod = parsed.protocol === 'https:' ? https : http;
      req = mod.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SelahBrowser/2.0',
        'Accept': 'text/html,application/xml,application/rss+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
      }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const next = res.headers.location.startsWith('http')
          ? res.headers.location : new URL(res.headers.location, url).toString();
        return fetchText(next, timeoutMs, (depth || 0) + 1, { allowPrivate: Boolean(opts && opts.allowPrivate) }).then(v => finish(resolve, v), e => finish(reject, e));
      }
      if (res.statusCode !== 200) { res.resume(); return finish(reject, new Error('HTTP ' + res.statusCode)); }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', c => {
        body += c;
        if (body.length > 450000) {
          finish(resolve, { finalUrl: url, html: body });
          try { req.destroy(); } catch (e) {}
        }
      });
      res.on('end', () => finish(resolve, { finalUrl: url, html: body }));
      res.on('close', () => finish(resolve, { finalUrl: url, html: body }));
      });
      req.setTimeout(timeoutMs || 6500, () => { try { req.destroy(); } catch (e) {} finish(reject, new Error('timeout')); });
      req.on('error', (err) => finish(reject, err));
    };
    dns.lookup(parsed.hostname, { all: true, verbatim: true }).then((addresses) => {
      if (!addresses.length) {
        finish(reject, new Error('Could not resolve host'));
        return;
      }
      /* Test-only: when the feed list itself is redirected to a local capture
       * sink (SELAH_TEST_FEEDS), loopback feed hosts are allowed so the news
       * pipeline's exact requests can be counted. Never set in production. */
      const privateHit = addresses.some(item => isPrivateHost(item.address));
      if (privateHit && !allowPrivate) {
        finish(reject, new Error('Blocked private-network address'));
        return;
      }
      request();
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

function cleanHtml(s) {
  return decodeEntities(String(s || '').replace(/<[^>]+>/g, ' '));
}

async function liveWebSearch(q) {
  const results = [];

  try {
    const { html: ddgHtml } = await fetchText('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q) + '&kp=1', 5500);
    const matches = [...ddgHtml.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/div>)/gi)];
    for (const m of matches.slice(0, 10)) {
      let href = cleanHtml(m[1]);
      const uddg = href.match(/uddg=([^&]+)/);
      if (uddg) { try { href = decodeURIComponent(uddg[1]); } catch (e) {} }
      if (!/^https?:\/\//i.test(href)) continue;
      if (guard.classify(href, guard.DEFAULT_SETTINGS)) continue;
      results.push({
        title: cleanHtml(m[2]),
        url: href,
        host: guard.hostnameOf(href),
        snippet: cleanHtml(m[3] || m[4] || '')
      });
    }
  } catch (e) {}

  if (results.length < 4) {
    try {
      const { html: raw } = await fetchText('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&utf8=&format=json&srlimit=6', 4500);
      const parsed = JSON.parse(raw);
      const items = (parsed && parsed.query && parsed.query.search) || [];
      for (const it of items) {
        const url = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(it.title.replace(/ /g, '_'));
        if (results.some(r => r.url === url)) continue;
        results.push({
          title: it.title + ' — Wikipedia',
          url,
          host: 'en.wikipedia.org',
          snippet: cleanHtml(it.snippet)
        });
      }
    } catch (e) {}
  }

  return results.slice(0, 10);
}

async function liveBrowsePage(targetUrl) {
  const { finalUrl, html } = await fetchText(targetUrl, 6500);

  /* Count third-party trackers present in the raw HTML so Air Ad & Tracker Blocker shows real stats */
  let trackersFound = 0;
  const srcMatches = html.match(/(?:src|href)=["'](https?:\/\/[^"']+)["']/gi) || [];
  const seenHosts = new Set();
  for (const m of srcMatches) {
    const u = m.replace(/^(?:src|href)=["']|["']$/gi, '');
    const h = guard.hostnameOf(u);
    if (h && !seenHosts.has(h) && guard.isTracker(u)) {
      seenHosts.add(h);
      trackersFound += 1;
    }
  }

  const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descM = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const title = cleanHtml(titleM && titleM[1]) || guard.hostnameOf(finalUrl);
  const description = cleanHtml(descM && descM[1]);

  /* Prefer semantic article/main content, then remove chrome and executable markup. */
  const semanticBlocks = [...html.matchAll(/<(main|article)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m => m[0]);
  const readingSource = semanticBlocks.sort((a, b) => b.length - a.length)[0] || html;
  const stripped = readingSource
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(?:header|nav|footer|aside|form|dialog)\b[\s\S]*?<\/(?:header|nav|footer|aside|form|dialog)>/gi, ' ')
    .replace(/<(?:button|input|select|textarea)\b[^>]*>[\s\S]*?<\/(?:button|select|textarea)>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');

  /* Extract headings and paragraphs in document order */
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

  /* Extract clean safe links so the user can keep clicking around the web inside Selah */
  const links = [];
  const seenUrls = new Set();
  const linkRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm;
  while ((lm = linkRe.exec(stripped)) !== null && links.length < 14) {
    const label = cleanHtml(lm[2]);
    if (label.length < 4 || label.length > 72) continue;
    let abs;
    try { abs = new URL(lm[1], finalUrl).toString(); } catch (e) { continue; }
    if (!/^https?:\/\//i.test(abs) || seenUrls.has(abs)) continue;
    if (guard.classify(abs, guard.DEFAULT_SETTINGS)) continue;
    seenUrls.add(abs);
    links.push({ label, url: abs, host: guard.hostnameOf(abs) });
  }

  return {
    blocked: false,
    url: finalUrl,
    host: guard.hostnameOf(finalUrl),
    title,
    description,
    trackersFound,
    blocks,
    links
  };
}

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
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function parseRssXml(xml, feed) {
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
      category: feed.category,
      source: feed.source,
      time: relativeDate(pubDate),
      pubTs: Date.parse(pubDate) || 0,
      readTime: 'Live RSS',
      title,
      summary: summary || ('Read the full article from ' + feed.source + '.'),
      url,
      accent: feed.accent || '#3d6b57',
      live: true
    });
  }
  return items;
}

async function fetchLiveNews(force) {
  if (newsCache.items && !force && Date.now() - newsCache.at < 10 * 60000) {
    return newsCache.items;
  }
  const results = await Promise.allSettled(
    browserData.RSS_FEEDS.map(async (feed) => {
      const { html } = await fetchText(feed.url, 5500, 0, { allowPrivate: Boolean(process.env.SELAH_TEST_FEEDS) });
      return parseRssXml(html, feed);
    })
  );
  const buckets = results.filter(r => r.status === 'fulfilled' && r.value.length).map(r => r.value);
  /* Interleave feeds round-robin so every category & source appears prominently */
  const interleaved = [];
  for (let i = 0; i < 4; i++) {
    for (const b of buckets) {
      if (b[i]) interleaved.push(b[i]);
    }
  }
  const items = interleaved.length ? interleaved : browserData.CURATED_NEWS;
  if (items.length) items[0].featured = true;
  newsCache = { at: Date.now(), items };
  return items;
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function getFileChecksums() {
  const version = pkg.version;
    const names = [
      `Selah-Setup-${version}.exe`,
      `Selah-Portable-${version}.exe`,
      `Selah-${version}.apk`,
      `Selah-${version}-Linux-x86_64.AppImage`,
      `Selah-${version}-macOS-arm64.zip`,
      `Selah-${version}-macOS-x64.zip`
    ];
  const newestMtime = names.reduce((m, name) => {
    const p = path.join(ROOT, 'dist', name);
    return fs.existsSync(p) ? Math.max(m, fs.statSync(p).mtimeMs) : m;
  }, 0);
  if (checksumCache && checksumCache.version === version && checksumCache.mtime === newestMtime) return checksumCache.files;
  const out = {};
  for (const name of names) {
    const p = path.join(ROOT, 'dist', name);
    if (!fs.existsSync(p)) continue;
    const stat = fs.statSync(p);
    out[name] = { bytes: stat.size, sha256: await sha256File(p) };
  }
  checksumCache = { version, mtime: newestMtime, files: out };
  return out;
}

async function getReleaseInfo() {
  const files = await getFileChecksums();
  return {
    product: pkg.productName || 'Selah',
    version: pkg.version,
    platforms: [
      { platform: 'Windows 10/11 x64', artifact: `Selah-Setup-${pkg.version}.exe`, signing: 'Authenticode (self-signed)' },
      { platform: 'Windows 10/11 x64 (portable)', artifact: `Selah-Portable-${pkg.version}.exe`, signing: 'Authenticode (self-signed)' },
      { platform: 'Linux x64', artifact: `Selah-${pkg.version}-Linux-x86_64.AppImage`, signing: 'Unsigned' },
      { platform: 'macOS 11+ (Apple silicon & Intel)', artifact: `Selah-${pkg.version}-macOS-*.zip`, signing: 'Unsigned; notarization requires an Apple Developer ID' },
      { platform: 'Android 7+ (APK)', artifact: `Selah-${pkg.version}.apk`, signing: 'Self-signed release keystore' },
      { platform: 'iOS/iPadOS', artifact: null, signing: 'Not available: Apple requires iOS browsers to use WebKit and build natively with Xcode; Chromium code cannot ship on iOS.' }
    ],
    channel: 'Preview build',
    signing: 'Self-signed project certificates; publisher identity is not verified by a public certificate authority.',
    extensionSupport: 'Unpacked Chrome extensions only, with a documented subset of extension APIs; CRX/Chrome Web Store installation is not supported by Electron.',
    files
  };
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, 'http://localhost:' + PORT);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (pathname === '/api/version') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    let selfHash = '';
    try { selfHash = crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex').slice(0, 16); } catch (e) {}
    res.end('selah-preview-' + PORT + '-' + selfHash);
    return;
  }

  if (pathname === '/api/news') {
    const force = urlObj.searchParams.get('force') === '1';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const items = await fetchLiveNews(force);
    res.end(JSON.stringify({ live: items.some(x => x.live), count: items.length, items }));
    return;
  }

  if (pathname === '/api/checksums') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(await getFileChecksums()));
    return;
  }

  if (pathname === '/api/releases') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(await getReleaseInfo()));
    return;
  }

  if (pathname === '/api/search') {
    const q = (urlObj.searchParams.get('q') || '').trim();
    const engine = urlObj.searchParams.get('engine') || 'duckduckgo';
    const targetUrl = guard.normalizeInput(q, engine).url;
    const hit = guard.classify(targetUrl, guard.DEFAULT_SETTINGS);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (hit) {
      res.end(JSON.stringify({ blocked: true, hit, results: [] }));
      return;
    }
    const results = q ? await liveWebSearch(q) : [];
    res.end(JSON.stringify({ blocked: false, query: q, engine, externalUrl: targetUrl, results }));
    return;
  }

  if (pathname === '/api/browse') {
    const rawUrl = (urlObj.searchParams.get('url') || '').trim();
    const safeUrl = guard.enforceSafeSearch(rawUrl);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const hit = guard.classify(safeUrl, guard.DEFAULT_SETTINGS);
    if (hit) {
      res.end(JSON.stringify({ blocked: true, hit }));
      return;
    }
    try {
      const page = await liveBrowsePage(safeUrl);
      res.end(JSON.stringify(page));
    } catch (err) {
      res.end(JSON.stringify({ blocked: false, error: err.message, url: rawUrl, host: guard.hostnameOf(rawUrl), blocks: [], links: [] }));
    }
    return;
  }

  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (!isPublicFile(rel)) { res.writeHead(404); res.end('Not found'); return; }
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.jpg' || ext === '.png' ? 'public, max-age=3600' : 'no-cache'
    });
    fs.createReadStream(full).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Selah Preview Server listening on http://0.0.0.0:' + PORT);
  console.log('[preview] feed sources: ' + browserData.RSS_FEEDS.map(f => f.source + ' <' + f.url + '>').join(' | '));
  process.send && process.send('ready');
});
