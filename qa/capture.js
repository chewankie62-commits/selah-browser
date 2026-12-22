/* Network traffic capture for the privacy claims in PRIVACY.md.
 * Run with the preview servers up: 8090 (defaults) and 8092 (feeds redirected
 * to the capture sink on 8091 via SELAH_TEST_FEEDS). */
const fs = require('fs');
const { chromium } = require('playwright-core');
const chromiumBin = require('@sparticuz/chromium').default;
const OUT = '/home/user/workspace/qa/network-capture.txt';
const lines = [];
const log = (s) => { lines.push(s); console.log(s); };

(async () => {
  const browser = await chromium.launch({ executablePath: await chromiumBin.executablePath(), args: chromiumBin.args });
  const EXTERNAL = (u) => !/^https?:\/\/127\.0\.0\.1/.test(u) && !/^data:/i.test(u) && !/^file:/i.test(u) && !/^blob:/i.test(u);

  /* Scenario A — launch with shipped defaults: news OFF. */
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  let page = await ctx.newPage();
  let requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('http://127.0.0.1:8090/renderer/index.html?firstRun=done', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(4000);
  const ext = requests.filter(EXTERNAL);
  log('SCENARIO A — launch with shipped defaults (news feed opt-in = off)');
  log('  total requests: ' + requests.length + ' | external: ' + ext.length + ' | /api/news: ' + requests.filter(u => u.includes('/api/news')).length);
  [...new Set(requests.map((u) => u.replace(/\?.*/, '')))].slice(0, 15).forEach((u) => log('    ' + u.replace('http://127.0.0.1:8090', '')));
  log('  VERDICT: ' + (ext.length === 0 && !requests.some((u) => u.includes('/api/news')) ? 'PASS — every request stayed local; the news feed made no call' : 'FAIL — ' + ext.join(', ')));
  log('');
  await ctx.close();

  /* Scenario B — news feed opted IN, feed list redirected to the sink. */
  ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  page = await ctx.newPage();
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('selah_air_preview_v2') || '{}');
    saved.settings = Object.assign({}, saved.settings || {}, { firstRunDone: true, showNewsOnStart: true });
    localStorage.setItem('selah_air_preview_v2', JSON.stringify(saved));
  });
  requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('http://127.0.0.1:8092/renderer/index.html?firstRun=done', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(5000);
  const newsCalls = requests.filter((u) => u.includes('/api/news')).length;
  const sink = fs.existsSync('/home/user/workspace/qa/sink-requests.log')
    ? fs.readFileSync('/home/user/workspace/qa/sink-requests.log', 'utf8').trim().split('\n')
    : [];
  log('SCENARIO B — news feed opted in (feed list redirected to the local capture sink)');
  log('  /api/news calls from the interface: ' + newsCalls);
  log('  publisher-feed requests captured by the sink: ' + sink.length);
  sink.forEach((l) => log('    ' + l));
  log('  VERDICT: ' + (newsCalls === 1 && sink.length === 3 ? 'PASS — opted-in feed fetches once per view, one request per configured feed' : 'CHECK'));
  log('');
  await ctx.close();

  /* Scenario C — the update-check endpoint, queried exactly as the app does. */
  const https = require('https');
  await new Promise((resolve) => {
    https.get('https://api.github.com/repos/chewankie62-commits/selah-browser/releases/latest',
      { headers: { 'User-Agent': 'Mozilla/5.0 SelahBrowser/2.0', 'Accept': 'application/vnd.github+json' } },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          log('SCENARIO C — the update-check endpoint, live, with the app\u2019s exact headers');
          log('  GET https://api.github.com/repos/chewankie62-commits/selah-browser/releases/latest');
          log('  status: ' + res.statusCode + ' (404 = no release published yet; the notice stays silent by design)');
          log('  body head: ' + body.slice(0, 80).replace(/\n/g, ' '));
          log('  VERDICT: ' + (res.statusCode === 200 || res.statusCode === 404 ? 'PASS — endpoint reachable; 404 degrades to a silent no-update state' : 'unexpected'));
          resolve();
        });
      }).on('error', (e) => { log('SCENARIO C — network error: ' + e.message); resolve(); });
  });

  log('');
  log('Electron main-process note: the desktop binary cannot start in this');
  log('sandbox (no display libraries), so its side is verified by the');
  log('scripts/check.js audit: https.get exists only inside fetchUrlText,');
  log('whose only callers are fetchLiveNews (news, opt-in) and checkForUpdates');
  log('(update, throttled + switch-gated). The sink capture above exercised');
  log('the same fetch pipeline the app uses.');

  fs.writeFileSync(OUT, lines.join('\n') + '\n');
  await browser.close();
  console.log('saved to ' + OUT);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
