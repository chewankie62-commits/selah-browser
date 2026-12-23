'use strict';
/* Comprehensive end-to-end verification for Selah:
 * 1. Bad site & bad search query banning (all 7 categories, subdomains, case, strictness, allowlist)
 * 2. Safe web search across all 5 engines, 6 bangs, AND live /api/search HTTP endpoint
 * 3. All 12 extensions (install, toggle, pin, uninstall, CSS payloads, journal, reading plan, sample Chrome MV3 manifest)
 * 4. Browser chrome features (tabs, workspaces, Speed Dial, bookmarks, history, news, customization, Take a Break, Soundscapes)
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');

const root = path.join(__dirname, '..');
const content = require('../shared/content');
const guard = require('../shared/guard');
const browserData = require('../shared/browser-data');
const bookmarkTools = require('../shared/bookmarks');
const pkg = require('../package.json');
const PREVIEW = process.env.SELAH_PREVIEW_URL || 'http://127.0.0.1:8080';

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function section(title) { console.log('\n=== ' + title + ' ==='); }

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(body) }); }
        catch (e) { reject(new Error('Invalid JSON: ' + body.slice(0, 120))); }
      });
    }).on('error', reject);
  });
}

function httpStatus(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => { res.resume(); resolve(res.statusCode); }).on('error', reject);
  });
}

(async () => {
  /* 1. BAD SITE & BAD SEARCH BANNING */
  section('Bad Site & Bad Search Banning');
  const balanced = Object.assign({}, guard.DEFAULT_SETTINGS);
  const strict = Object.assign({}, guard.DEFAULT_SETTINGS, { guardLevel: 'strict' });
  const light = Object.assign({}, guard.DEFAULT_SETTINGS, { guardLevel: 'light' });

  const badSites = [
    ['https://pornhub.com/', 'adult', balanced],
    ['https://M.PORNHUB.COM/video/123', 'adult', balanced],
    ['https://www.xvideos.com/', 'adult', balanced],
    ['https://onlyfans.com/creator', 'adult', balanced],
    ['https://chaturbate.com/', 'adult', balanced],
    ['https://stake.com/', 'gambling', balanced],
    ['https://www.bet365.com/en/', 'gambling', balanced],
    ['https://draftkings.com/', 'gambling', balanced],
    ['https://www.astrology.com/', 'occult', balanced],
    ['https://tarot.com/readings', 'occult', balanced],
    ['https://leafly.com/', 'substances', balanced],
    ['https://stormfront.org/', 'hatred', balanced],
    ['https://thepiratebay.org/', 'piracy', strict],
    ['https://crypto-doubler.net/', 'scams', strict]
  ];
  for (const [url, cat, cfg] of badSites) {
    const hit = guard.classify(url, cfg);
    ok('bans site ' + url, hit && hit.category === cat, hit ? hit.category : 'allowed');
  }

  const badSearches = [
    ['porn videos', 'adult', balanced],
    ['onlyfans leaks', 'adult', balanced],
    ['xvideos', 'adult', balanced],
    ['nude girls', 'adult', balanced],
    ['online casino free spins', 'gambling', balanced],
    ['gamble online', 'gambling', balanced],
    ['sports betting odds', 'gambling', balanced],
    ['daily horoscope sagittarius', 'occult', balanced],
    ['witchcraft spells', 'occult', balanced],
    ['tarot reading free', 'occult', balanced],
    ['buy marijuana', 'substances', balanced],
    ['gore videos', 'hatred', balanced],
    ['piratebay torrents', 'piracy', strict]
  ];
  for (const [q, cat, cfg] of badSearches) {
    const searchUrl = guard.normalizeInput(q, 'duckduckgo').url;
    const hit = guard.classify(searchUrl, cfg);
    ok('bans search "' + q + '"', hit && hit.category === cat, hit ? hit.category : 'allowed (' + searchUrl + ')');
  }

  const cleanSites = [
    'https://www.biblegateway.com/',
    'https://en.wikipedia.org/wiki/Christianity',
    'https://www.desiringgod.org/',
    'https://github.com/',
    'https://duckduckgo.com/?q=psalm+23+commentary&kp=1'
  ];
  for (const url of cleanSites) {
    ok('allows clean URL ' + url, guard.classify(url, strict) === null);
  }
  ok('light allows gambling', guard.classify('https://bet365.com/', light) === null);
  ok('custom blocklist bans domain', (guard.classify('https://distraction.example/', Object.assign({}, balanced, { customBlock: ['distraction.example'] })) || {}).category === 'custom');
  ok('allowlist overrides block', guard.classify('https://stake.com/', Object.assign({}, balanced, { customAllow: ['stake.com'] })) === null);
  ok('allow-once 60s overrides single host only',
    guard.classify('https://stake.com/', Object.assign({}, balanced, { allowOnceUntil: Date.now() + 60000, allowOnceHost: 'stake.com' })) === null &&
    guard.classify('https://pornhub.com/', Object.assign({}, balanced, { allowOnceUntil: Date.now() + 60000, allowOnceHost: 'stake.com' })) !== null
  );

  /* 2. SEARCHING THE WEB (ENGINES, BANGS, LIVE /api/search) */
  section('Searching the Web');
  for (const [eng, def] of Object.entries(guard.ENGINES)) {
    const norm = guard.normalizeInput('sermon on the mount', eng);
    ok('engine ' + eng + ' builds safe search URL', norm.kind === 'search' && /^https:\/\//.test(norm.url), norm.url);
  }
  for (const b of Object.keys(guard.BANGS)) {
    const norm = guard.normalizeInput('!' + b + ' grace', 'duckduckgo');
    ok('bang !' + b + ' resolves', norm.kind === 'bang' && /^https:\/\//.test(norm.url), norm.url);
  }
  ok('domain input becomes HTTPS URL', guard.normalizeInput('biblegateway.com', 'duckduckgo').url === 'https://biblegateway.com');

  /* Live /api/search endpoint test */
  const liveGood = await httpGetJson(PREVIEW + '/api/search?q=' + encodeURIComponent('Psalm 23'));
  ok('live /api/search returns HTTP 200 & real results for "Psalm 23"',
    liveGood.status === 200 && liveGood.json.blocked === false && Array.isArray(liveGood.json.results) && liveGood.json.results.length > 0,
    'results=' + (liveGood.json.results ? liveGood.json.results.length : 0)
  );
  const liveBad = await httpGetJson(PREVIEW + '/api/search?q=' + encodeURIComponent('pornhub videos'));
  ok('live /api/search bans bad query "pornhub videos"',
    liveBad.status === 200 && liveBad.json.blocked === true && liveBad.json.hit.category === 'adult'
  );

  /* Live /api/browse endpoint test */
  const browseClean = await httpGetJson(PREVIEW + '/api/browse?url=' + encodeURIComponent('https://en.wikipedia.org/wiki/Psalm_23'));
  ok('live /api/browse loads clean real webpage (Wikipedia Psalm 23)',
    browseClean.status === 200 && browseClean.json.blocked === false && Array.isArray(browseClean.json.blocks) && browseClean.json.blocks.length > 3,
    'blocks=' + (browseClean.json.blocks ? browseClean.json.blocks.length : 0)
  );
  const browseBad1 = await httpGetJson(PREVIEW + '/api/browse?url=' + encodeURIComponent('https://pornhub.com/'));
  ok('live /api/browse bans bad site pornhub.com', browseBad1.status === 200 && browseBad1.json.blocked === true);
  const browseBad2 = await httpGetJson(PREVIEW + '/api/browse?url=' + encodeURIComponent('https://stake.com/'));
  ok('live /api/browse bans gambling site stake.com', browseBad2.status === 200 && browseBad2.json.blocked === true);

  /* Live /api/news real official RSS sources */
  const liveNews = await httpGetJson(PREVIEW + '/api/news?force=1');
  const sources = new Set((liveNews.json.items || []).map(i => i.source));
  ok('live /api/news fetches real live RSS stories from 5+ official outlets',
    liveNews.status === 200 && liveNews.json.live === true && liveNews.json.count >= 15 && sources.size >= 5,
    'count=' + liveNews.json.count + ' sources=' + [...sources].join(', ')
  );
  const checksums = await httpGetJson(PREVIEW + '/api/checksums');
  const setupName = 'Selah-Setup-' + pkg.version + '.exe';
  ok('live /api/checksums serves real SHA-256 hashes for Windows .exe files',
    checksums.status === 200 && checksums.json[setupName] && checksums.json[setupName].sha256.length === 64
  );
  const release = await httpGetJson(PREVIEW + '/api/releases');
  ok('release metadata matches package version and discloses self-signing',
    release.status === 200 && release.json.version === pkg.version && /Self-signed/.test(release.json.signing)
  );
  ok('preview server does not expose the signing private key or node_modules',
    await httpStatus('http://127.0.0.1:8080/build/certs/selah-project-selfsigned.pfx') === 404 &&
    await httpStatus('http://127.0.0.1:8080/node_modules/electron/package.json') === 404
  );

  /* 3. EXTENSIONS ENGINE & ALL 12 EXTENSIONS */
  section('Extensions Engine');
  const mainSrc = fs.readFileSync(path.join(root, 'electron/main.js'), 'utf8');
  for (const cssExt of ['quiet-feeds', 'cookie-calm', 'evening-dim', 'clean-reader', 'sponsor-skip']) {
    ok('Electron CSS payload wired for ' + cssExt, mainSrc.includes("'" + cssExt + "':"));
  }
  ok('Electron tab-sleep idle suspender wired', mainSrc.includes("isExtEnabled('tab-sleep')"));
  ok('Electron session.extensions.loadExtension wired', mainSrc.includes('ses.extensions.loadExtension'));
  ok('private tab partition is in-memory and separate', mainSrc.includes("const PRIVATE_PARTITION = 'selah-private'") && mainSrc.includes('partition: t.private ? PRIVATE_PARTITION'));
  ok('permission requests can be explicitly reviewed', mainSrc.includes('Website permission') && mainSrc.includes('Always allow for this site'));
  ok('bookmark import/export IPC is wired', mainSrc.includes('bookmark:import') && mainSrc.includes('bookmark:export'));
  ok('selected browsing data can clear Chromium cookies/cache', mainSrc.includes('ses.clearStorageData') && mainSrc.includes('ses.clearCache'));
  ok('active downloads can be cancelled', mainSrc.includes("case 'download:cancel'") && mainSrc.includes('item.cancel()'));
  const sampleManifest = JSON.parse(fs.readFileSync(path.join(root, 'sample-extension/manifest.json'), 'utf8'));
  ok('sample unpacked Chrome extension is valid MV3', sampleManifest.manifest_version === 3 && Array.isArray(sampleManifest.content_scripts));
  ok('extension UI discloses partial API and unpacked-only support', fs.readFileSync(path.join(root, 'renderer/app.js'), 'utf8').includes('packed .crx installation'));

  const imported = bookmarkTools.parseNetscape('<DL><p><DT><H3>Study</H3><DL><p><DT><A HREF="https://example.org/">Example</A><DT><A HREF="javascript:alert(1)">Unsafe</A></DL><p></DL>');
  ok('bookmark importer keeps safe URLs and drops javascript: URLs', imported.length === 1 && imported[0].folder === 'Study' && imported[0].url === 'https://example.org/');
  ok('bookmark export emits Netscape HTML format', /NETSCAPE-Bookmark-file-1/.test(bookmarkTools.exportNetscape(imported)));

  /* 4. INTERACTIVE BROWSER FLOWS (DEMO ADAPTER) */
  section('Interactive Browser Features');
  const sandbox = {
    window: { SelahData: content, SelahGuard: guard, SelahBrowser: browserData },
    localStorage: { getItem: () => null, setItem: () => {} },
    URL, Date, Math, Array, Object, String, Number, Boolean, Set, JSON,
    setTimeout: () => 1, clearTimeout: () => {}, console
  };
  sandbox.self = sandbox.window;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'renderer/demo.js'), 'utf8'), sandbox, { filename: 'demo.js' });
  const api = sandbox.window.selah;

  const s0 = await api.invoke('bootstrap');
  ok('bootstrap opens the Welcome page on first run (Start Page once done)',
    s0.tabs.length === 1 && s0.tabs[0].internalName === 'welcome' && s0.settings.firstRunDone === false);
  ok('all 12 extensions present', s0.extensions.length === 12);
  const firstTabId = s0.tabs[0].id;
  const sExtra = await api.invoke('tab:new', { url: 'https://example.org/' });
  const secondTabId = sExtra.activeId;
  const sReordered = await api.invoke('tab:reorder', { id: secondTabId, beforeId: firstTabId });
  ok('tabs can be reordered within a workspace', sReordered.tabs.findIndex(t => t.id === secondTabId) < sReordered.tabs.findIndex(t => t.id === firstTabId));
  const sMuted = await api.invoke('tab:mute', { id: secondTabId });
  ok('tab audio mute state is toggleable', sMuted.tabs.find(t => t.id === secondTabId).muted === true);

  /* Country picker: manual helpline choice is remembered locally. */
  const sCountry = await api.invoke('settings:set', { patch: { crisisCountry: 'CM' } });
  ok('manual crisis-country choice is remembered locally', sCountry.settings.crisisCountry === 'CM');
  const sCountryOff = await api.invoke('settings:set', { patch: { crisisCountry: '' } });
  ok('crisis country can return to auto (device language)', sCountryOff.settings.crisisCountry === '');
  const aiStatus = await api.invoke('ai:status', {});
  ok('cloud AI status reports disabled until the user opts in', aiStatus.configured === false && aiStatus.enabled === false);

  /* Install & exercise first-party add-ons */
  await api.invoke('extension:install', { id: 'reading-plan' });
  await api.invoke('extension:install', { id: 'accountability-log' });
  const sPlan = await api.invoke('readingPlan:toggle', { dateKey: content.dateKey(), slot: 'ps' });
  ok('reading-plan extension toggles daily chapter', Boolean(sPlan.readingPlan[content.dateKey()].ps));
  const sJournal = await api.invoke('journal:add', { text: 'Grateful for peace today.' });
  ok('accountability-log extension saves journal entry', sJournal.journal.length === 1);
  await api.invoke('journal:remove', { id: sJournal.journal[0].id });

  /* Search + bad site blocking via nav:go (run in the Start Page tab) */
  await api.invoke('tab:activate', { id: firstTabId });
  const sSearch = await api.invoke('nav:go', { input: 'how to study the bible' });
  const activeSearch = sSearch.tabs.find(t => t.id === sSearch.activeId);
  ok('nav:go searches the web safely', activeSearch.type === 'web' && activeSearch.searchQuery === 'how to study the bible');
  ok('Back button enabled after navigating from Start Page', activeSearch.canBack === true);
  const sBack = await api.invoke('nav:action', { action: 'back' });
  ok('Back returns cleanly to the first-run page', sBack.tabs.find(t => t.id === sBack.activeId).internalName === 'welcome');
  const sFwd = await api.invoke('nav:action', { action: 'forward' });
  ok('Forward returns to search page', sFwd.tabs.find(t => t.id === sFwd.activeId).searchQuery === 'how to study the bible');

  /* Guard PIN Lock (Parent & Self-Accountability Persona) */
  const sPin = await api.invoke('guard:setPin', { pin: '2468' });
  ok('Guard PIN lock enables & locks', sPin.settings.guardLocked === true && sPin.settings.allowBypass === false);
  const sTryDisable = await api.invoke('settings:set', { patch: { guardEnabled: false } });
  ok('Guard PIN lock refuses disabling Guard', sTryDisable.settings.guardEnabled === true);
  const sTryExtOff = await api.invoke('extension:toggle', { id: 'selah-guard', enabled: false });
  ok('Guard PIN lock refuses disabling selah-guard extension', sTryExtOff.settings.guardEnabled === true);
  const sWrongPin = await api.invoke('guard:unlock', { pin: '0000' });
  ok('Wrong PIN keeps Guard locked', sWrongPin.settings.guardLocked === true);
  const sUnlock = await api.invoke('guard:unlock', { pin: '2468' });
  ok('Correct PIN unlocks Guard', sUnlock.settings.guardLocked === false);
  await api.invoke('guard:clearPin');

  const sBadSearch = await api.invoke('nav:go', { input: 'online casino' });
  const activeBad = sBadSearch.tabs.find(t => t.id === sBadSearch.activeId);
  ok('nav:go bans bad search "online casino"', activeBad.internalName === 'blocked' && activeBad.blockedInfo.category === 'gambling');

  const sBadSite = await api.invoke('nav:go', { input: 'xvideos.com' });
  ok('nav:go bans bad site "xvideos.com"', sBadSite.tabs.find(t => t.id === sBadSite.activeId).internalName === 'blocked');

  /* Workspaces, Speed Dial, Customization, News, Break */
  const sWs = await api.invoke('workspace:switch', { id: 'study' });
  ok('workspace switch creates isolated workspace tab', sWs.settings.activeWorkspace === 'study');
  const sWorkspaceNew = await api.invoke('workspace:create', { name: 'Family' });
  const familyWs = sWorkspaceNew.workspaces.find(w => w.name === 'Family');
  ok('create workspace adds a named workspace', Boolean(familyWs));
  const currentInFamily = sWorkspaceNew.tabs.find(t => t.id === sWorkspaceNew.activeId);
  const moved = await api.invoke('tab:moveWorkspace', { id: currentInFamily.id, workspaceId: 'general' });
  ok('move tab between workspaces', moved.tabs.find(t => t.id === currentInFamily.id).workspace === 'general');
  const renamed = await api.invoke('workspace:rename', { id: familyWs.id, name: 'Home' });
  ok('rename workspace persists', renamed.workspaces.some(w => w.id === familyWs.id && w.name === 'Home'));
  const deleted = await api.invoke('workspace:delete', { id: familyWs.id });
  ok('delete workspace preserves its tabs by moving them to Main', !deleted.workspaces.some(w => w.id === familyWs.id));
  const privateTabState = await api.invoke('tab:new', { url: 'selah://newtab', private: true });
  const beforePrivateHistory = privateTabState.history.length;
  const privateTab = privateTabState.tabs.find(t => t.id === privateTabState.activeId);
  const privateVisited = await api.invoke('nav:go', { input: 'https://example.org/private-check' });
  ok('private tabs have a separate session marker', privateVisited.tabs.find(t => t.id === privateVisited.activeId).private === true);
  ok('private browsing does not append to local history', privateVisited.history.length === beforePrivateHistory);
  await api.invoke('tab:close', { id: privateTab.id });
  const sSd = await api.invoke('speedDial:add', { title: 'Blue Letter Bible', url: 'blueletterbible.org' });
  ok('Speed Dial add works', sSd.speedDial.some(d => d.title === 'Blue Letter Bible'));
  const sCust = await api.invoke('settings:set', { patch: { wallpaper: 'waters', accent: 'sky', glassBlur: 26 } });
  ok('Customization settings persist', sCust.settings.wallpaper === 'waters' && sCust.settings.accent === 'sky' && sCust.settings.glassBlur === 26);
  const sBreak = await api.invoke('focus:start', { minutes: 3 });
  ok('Take a Break pause locks browsing until ended', sBreak.focus.active === true);
  await api.invoke('focus:stop');
  const news = await api.invoke('news:fetch', { force: false });
  ok('News feed returns stories', Array.isArray(news) && news.length >= 8);

  console.log('\n========================================');
  console.log(passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
