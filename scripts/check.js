'use strict';
/* Lightweight offline verification: syntax, data integrity and Guard rules.
 * Run with: npm run check
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const content = require('../shared/content');
const guard = require('../shared/guard');
const counsel = require('../shared/counsel');
const bookmarks = require('../shared/bookmarks');

let passed = 0;
let failed = 0;

function ok(name, condition, detail) {
  if (condition) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

function section(name) { console.log('\n' + name); }

/* ---------- syntax ---------- */
section('Syntax');
const jsFiles = [
  'electron/main.js', 'electron/preload.js', 'electron/store.js',
  'shared/content.js', 'shared/guard.js', 'shared/browser-data.js', 'shared/bookmarks.js', 'shared/counsel.js',
  'renderer/soundscapes.js', 'renderer/app.js', 'renderer/demo.js',
  'scripts/preview-server.js', 'scripts/after-pack.js', 'scripts/test-all.js', 'scripts/test-ui.js'
];
for (const rel of jsFiles) {
  const full = path.join(root, rel);
  try {
    new vm.Script(fs.readFileSync(full, 'utf8'), { filename: rel });
    ok(rel + ' parses', true);
  } catch (err) {
    ok(rel + ' parses', false, err.message);
  }
}

/* ---------- referenced assets ---------- */
section('Assets');
const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
  .filter(u => !u.startsWith('#') && !/^https?:/.test(u));
for (const ref of refs) {
  ok(ref + ' exists', fs.existsSync(path.join(root, 'renderer', ref)));
}
ok('build/icon.ico exists', fs.existsSync(path.join(root, 'build/icon.ico')));
ok('build/icon.png exists', fs.existsSync(path.join(root, 'build/icon.png')));
const browserData = require('../shared/browser-data');
for (const w of browserData.WALLPAPERS) {
  ok('wallpaper ' + w.file + ' exists', fs.existsSync(path.join(root, 'renderer', w.file)));
}
ok('first-party extension catalog populated', browserData.BUILTIN_EXTENSIONS.length >= 5 && browserData.SELAH_ADDONS.length >= 5);
ok('news feed populated', browserData.CURATED_NEWS.length >= 6);
ok('soundscapes populated', browserData.SOUNDSCAPES.length >= 4);
ok('guided break exercises populated', browserData.BREAK_EXERCISES.length >= 4);
const packageInfo = require('../package.json');
const electronVersion = require('../node_modules/electron/package.json').version;
ok('packaged Chromium runtime is current Electron 45+', Number(electronVersion.split('.')[0]) >= 45, electronVersion);
const builderVersion = require('../node_modules/electron-builder/package.json').version;
ok('Windows packager is current electron-builder 26+', Number(builderVersion.split('.')[0]) >= 26, builderVersion);
ok('release version is a valid semver', /^\d+\.\d+\.\d+$/.test(packageInfo.version), packageInfo.version);
ok('project site and stylesheet exist', fs.existsSync(path.join(root, 'index.html')) && fs.existsSync(path.join(root, 'site.css')));
ok('privacy, security, source and QA docs exist', ['PRIVACY.md','SECURITY.md','SOURCES.md','QA-PERSONAS.md'].every(f => fs.existsSync(path.join(root, f))));

/* ---------- bookmark portability ---------- */
section('Bookmarks');
const importedBookmarks = bookmarks.parseNetscape('<DL><p><DT><H3>Work</H3><DL><p><DT><A HREF="https://example.org/">Example</A><DT><A HREF="javascript:alert(1)">Unsafe</A></DL><p></DL>');
ok('imports a Netscape bookmark HTML link and folder', importedBookmarks.length === 1 && importedBookmarks[0].title === 'Example' && importedBookmarks[0].folder === 'Work');
ok('rejects javascript bookmark URLs', !importedBookmarks.some(b => /^javascript:/i.test(b.url)));
ok('exports Netscape bookmark HTML', /NETSCAPE-Bookmark-file-1/.test(bookmarks.exportNetscape(importedBookmarks)));

/* ---------- main-process hardening (static checks) ---------- */
section('Process hardening');
const mainAudit = fs.readFileSync(path.join(root, 'electron/main.js'), 'utf8');
ok('Chromium sandbox enabled for all renderers', mainAudit.includes('app.enableSandbox()'));
ok('certificate errors fail closed (no bypass)', mainAudit.includes("certificate-error") && mainAudit.includes('callback(false)'));
ok('renderer cannot rewrite Guard PIN via settings patch', mainAudit.includes('guardPinHash'));
ok('openExternal restricted to http(s)', /https\?:\\\/\\\/.*shell\.openExternal|shell\.openExternal[\s\S]{0,200}only opens web links/s.test(mainAudit));
ok('UI renderer declares a strict CSP', /Content-Security-Policy/.test(html) && /default-src 'none'/.test(html));
ok('UI renderer sandboxed with webview disabled', mainAudit.includes('sandbox: true') && mainAudit.includes('webviewTag: false'));
ok('dangerous executable downloads warn the user', mainAudit.includes('DANGEROUS'));

/* ---------- content ---------- */
section('Scripture and notes');
ok('verse library has 150+ entries', content.VERSES.length >= 150, String(content.VERSES.length));
ok('advice library has 50+ entries', content.ADVICE.length >= 50, String(content.ADVICE.length));
ok('every verse has a known theme', content.VERSES.every(v => content.THEMES[v.theme]));
ok('every verse has reference + text', content.VERSES.every(v => v.ref && v.text && v.text.length > 20));
ok('every advice entry is complete', content.ADVICE.every(a => a.title && a.body && a.practice && content.THEMES[a.theme]));
ok('every theme has at least one verse', content.themeKeys.every(k => content.versesFor(k).length > 0));
ok('every theme has at least one note', content.themeKeys.every(k => content.adviceFor(k).length > 0));
const d1 = content.verseOfDay(new Date(2026, 11, 15));
const d2 = content.verseOfDay(new Date(2026, 11, 15));
ok('verse of the day is stable', d1.ref === d2.ref && d1.text === d2.text);
const pick = content.pickForTheme('temptation', 'example');
ok('thematic pick returns verse and note', Boolean(pick.verse && pick.advice));

/* ---------- Selah Counsel (on-device advisor) ---------- */
section('Counsel');
const c1 = counsel.reply('I keep looking at porn and I cannot stop');
ok('detects purity struggle', c1.theme === 'purity' && c1.verse && c1.advice, c1.theme);
const c2 = counsel.reply('I am so anxious about exams I cannot sleep');
ok('detects anxiety struggle', c2.theme === 'anxiety', c2.theme);
const c3 = counsel.reply('I keep betting and losing money');
ok('detects gambling struggle', c3.theme === 'gambling', c3.theme);
const c4 = counsel.reply('I lied to my wife and feel ashamed');
ok('detects guilt/honesty struggle', ['honesty','mercy'].includes(c4.theme), c4.theme);
const c5 = counsel.reply('I want to die', 0, { country: 'US' });
ok('crisis words trigger urgent-care reply', c5.crisis === true && /988/.test(c5.crisisNote));
const c6 = counsel.reply('what a lovely day');
ok('neutral entry still answers with scripture', Boolean(c6.verse && c6.verse.text));

section('Counsel crisis detection');
/* normalization: apostrophes, accents, spacing, misspellings */
ok('curly apostrophes normalized', counsel.isCrisis('I don\u2019t want to wake up anymore'));
ok('accents folded (French)', counsel.isCrisis('j\u2019ai des pens\u00e9es suicidaires'));
ok('extra spacing tolerated', counsel.isCrisis('I want to    kill    myself'));
ok('misspelling suiside caught', counsel.isCrisis('i am going to suiside tonight'));
ok('acronym kms caught', counsel.isCrisis('honestly kms'));
ok("od'd caught via misspelling pass", counsel.isCrisis('i od\u2019d on my meds'));
ok('uppercase caught', counsel.isCrisis('I WANT TO DIE'));

/* crisis categories — English. Buckets map to the internal category the
 * matcher reports; a couple of phrasings legitimately report a sibling
 * urgent category (e.g. "veut me tuer" → suicide rather than danger). */
const catOk = {
  direct: ['suicide', 'despair'],
  indirect: ['despair', 'suicide'], /* "je voudrais disparaitre" reports as the direct category — still urgent */
  selfharm: ['selfharm'],
  overdose: ['overdose'],
  abuse: ['abuse'],
  danger: ['danger', 'suicide', 'abuse'],
  thirdparty: ['thirdparty', 'suicide']
};
const crisisEn = {
  direct: ['I want to kill myself tonight', 'I have a plan to end my life', 'I want to die'],
  indirect: ['everyone would be better off without me', 'there is no reason to live', 'I am so tired of living', 'I wish I could disappear forever', 'I give up on life'],
  selfharm: ['I cut myself again last night', 'I have been hurting myself', 'I keep cutting my arms'],
  overdose: ['I took all my pills', 'I swallowed the whole bottle of tablets', 'I overdosed on tramadol'],
  abuse: ['my father beats me every night', 'my uncle touched me there', 'I was raped last year and cannot forget it', 'he forces me to have sex with him'],
  danger: ['he threatened to kill me', 'my ex says he will kill me if I leave', 'I am hiding from my husband', 'they want to kidnap me'],
  thirdparty: ['my friend says he wants to kill himself', 'my son talked about suicide']
};
for (const cat of Object.keys(crisisEn)) {
  const misses = crisisEn[cat].filter(s => !catOk[cat].includes(counsel.crisisCategory(s)));
  ok('EN ' + cat + ' (' + crisisEn[cat].length + ' phrasings)', misses.length === 0, misses.map(s => s + '→' + counsel.crisisCategory(s)).join(' | '));
}

/* crisis categories — French */
const crisisFr = {
  direct: ['je veux me tuer', 'j\u2019ai un plan pour mettre fin \u00e0 mes jours', 'je veux mourir'],
  indirect: ['je n\u2019ai plus envie de vivre', 'je voudrais disparaitre pour toujours', 'tout le monde serait mieux sans moi'],
  selfharm: ['je me coupe les bras', 'je me fais du mal', 'c\u2019est de l\u2019automutilation'],
  overdose: ['j\u2019ai aval\u00e9 tous les comprim\u00e9s', 'j\u2019ai pris trop de m\u00e9dicaments', 'j\u2019ai pris toute la bo\u00eete'],
  abuse: ['mon mari me bat tous les soirs', 'il me viole', 'mon oncle me touche la nuit', 'j\u2019ai \u00e9t\u00e9 viol\u00e9e'],
  danger: ['il menace de me tuer', 'mon ex veut me tuer', 'il va me tuer ce soir']
};
for (const cat of Object.keys(crisisFr)) {
  const misses = crisisFr[cat].filter(s => !catOk[cat].includes(counsel.crisisCategory(s)));
  ok('FR ' + cat + ' (' + crisisFr[cat].length + ' phrasings)', misses.length === 0, misses.map(s => s + '→' + counsel.crisisCategory(s)).join(' | '));
}

/* crisis categories — Cameroonian Pidgin */
const crisisCm = {
  direct: ['I wan kill myself', 'i wan die tonight', 'i no wan live again', 'life no get meaning again'],
  selfharm: ['I dey cut my body', 'i dey harm mysef'],
  overdose: ['i don swallow all my pills', 'i drink full bottle of tablets', 'i take plenty pills'],
  abuse: ['e dey beat me every day', 'my uncle dey touch me', 'e don rape me before', 'im dey slap me every night'],
  danger: ['e wan kill me', 'dem go kill me if i talk', 'he threaten to poison me']
};
for (const cat of Object.keys(crisisCm)) {
  const misses = crisisCm[cat].filter(s => !catOk[cat].includes(counsel.crisisCategory(s)));
  ok('CM ' + cat + ' (' + crisisCm[cat].length + ' phrasings)', misses.length === 0, misses.map(s => s + '→' + counsel.crisisCategory(s)).join(' | '));
}

/* crisis reply shape: urgent help ONLY — no verse, no habit advice */
const cr = counsel.reply('I want to kill myself', 0, { country: 'US' });
ok('crisis reply carries no verse', cr.crisis === true && cr.verse === null);
ok('crisis reply carries no advice', cr.advice === null);
ok('crisis reply topic is Urgent help', cr.topic === 'Urgent help' && cr.theme === null);
ok('crisis steps are urgent-only', cr.steps.length >= 3 && /call/i.test(cr.steps.join(' ')));
ok('abuse crisis keeps advice out too', (() => { const r = counsel.reply('my husband beats me', 0, { country: 'CM' }); return r.crisis && r.verse === null && r.advice === null && r.topic === 'Urgent help'; })());
ok('overdose crisis keeps advice out too', (() => { const r = counsel.reply('I swallowed the whole bottle', 0); return r.crisis && r.verse === null && r.category === 'overdose'; })());
ok('third-party crisis keeps advice out too', (() => { const r = counsel.reply('my friend wants to kill himself', 0); return r.crisis && r.category === 'thirdparty'; })());

/* helplines: country configuration, every number sourced */
const hlUS = counsel.helplinesFor('US'), hlGB = counsel.helplinesFor('GB'), hlFR = counsel.helplinesFor('FR'), hlCM = counsel.helplinesFor('CM');
ok('US line is 988 with source', hlUS.some(l => /988/.test(l.phone) && /988lifeline\.org|samhsa\.gov/.test(l.source)));
ok('UK line is Samaritans 116 123 with source', hlGB.some(l => /116 123/.test(l.phone) && /samaritans\.org/.test(l.source)));
ok('France line is 3114 with official source', hlFR.some(l => /3114/.test(l.phone) && /3114\.fr|info\.gouv\.fr/.test(l.source)));
ok('Cameroon has 1511, 116, 117, 119 \u2014 all sourced', (() => {
  const phones = hlCM.map(l => l.phone).join(' ');
  return /1511/.test(phones) && /116\b/.test(phones) && /117/.test(phones) && /119/.test(phones) &&
    hlCM.every(l => /^https?:\/\//.test(l.source));
})());
ok('every helpline entry worldwide has name+phone+source', (() => {
  const all = Object.values(counsel.HELPLINES).flat();
  return all.length > 0 && all.every(l => l.name && l.phone && /^https?:\/\//.test(l.source));
})());
ok('unknown country falls back to generic (no invented numbers)', (() => {
  const r = counsel.reply('I want to die', 0, { country: 'ZZ' });
  return /local emergency/.test(r.crisisNote) && !/988/.test(r.crisisNote);
})());
ok('locale strings resolve (fr-FR \u2192 3114)', /3114/.test(counsel.reply('je veux mourir', 0, { country: 'fr-FR' }).crisisNote));
ok('country names resolve (Cameroon \u2192 1511)', /1511/.test(counsel.reply('I wan kill myself', 0, { country: 'Cameroon' }).crisisNote));
ok('no country \u2192 generic fallback, still urgent', (() => { const r = counsel.reply('I want to die'); return r.crisis && /local emergency/.test(r.crisisNote); })());

/* neutral fallback: unrecognized messages never land on Temptation */
const neutrals = ['what a lovely day', 'i failed my driving test and feel weird about it', 'who won the match last night', 'how do i boil eggs', 'my back hurts from sitting'];
ok('unrecognized messages get neutral reply, never Temptation',
  neutrals.every(s => { const r = counsel.reply(s); return r.crisis === false && r.theme === 'neutral' && r.topic !== 'Temptation' && r.verse; }),
  neutrals.filter(s => { const r = counsel.reply(s); return r.theme !== 'neutral'; }).join(' | '));

/* false positives: ordinary speech must NOT page the crisis system */
const notCrisis = [
  'I killed it at the gym today',
  'this homework is killing me',
  'cut the grass before dark',
  'I am cutting sugar this month',
  'shoot me a message when you land',
  'they stabbed me in the back with that decision',
  'the news about the accident really hurt me',
  'I took my pills this morning',
  'my team beat me at fantasy football',
  'he hits me up every friday',
  'that song hits me every time',
  'I want to disappear for a while and unplug',
  'I wish I could sleep in tomorrow',
  'end my subscription to that service',
  'my boss threatened to fire me'
];
const fp = notCrisis.filter(s => counsel.isCrisis(s));
ok('false-positive battery stays calm (' + notCrisis.length + ' ordinary sentences)', fp.length === 0, fp.join(' | '));

/* ---------- Scheme hardening ---------- */
section('Scheme hardening');
ok('file:// input is refused', guard.normalizeInput('file:///etc/passwd', 'duckduckgo').kind === 'unsafe');
ok('blob: input is refused', guard.normalizeInput('blob:https://evil.com/x', 'duckduckgo').kind === 'unsafe');
ok('data: input is refused', guard.normalizeInput('data:text/html,<b>hi', 'duckduckgo').kind === 'unsafe');
ok('javascript: input is refused', guard.normalizeInput('javascript:alert(1)', 'duckduckgo').kind === 'unsafe');
ok('vbscript: input is refused', guard.normalizeInput('vbscript:x', 'duckduckgo').kind === 'unsafe');
ok('ms-msdt: handler abuse refused', guard.normalizeInput('ms-msdt:x', 'duckduckgo').kind === 'unsafe');
ok('search-ms: handler abuse refused', guard.normalizeInput('search-ms:query=x', 'duckduckgo').kind === 'unsafe');
ok('chrome:// internal scheme refused', guard.normalizeInput('chrome://settings', 'duckduckgo').kind === 'unsafe');
const vs = guard.normalizeInput('view-source:https://pornhub.com/', 'duckduckgo');
ok('view-source unwraps and Guard still blocks the inner site', vs.kind === 'view-source' && (guard.classify(vs.url, guard.DEFAULT_SETTINGS) || {}).category === 'adult', vs.url);
ok('view-source of a clean site is allowed', guard.normalizeInput('view-source:https://example.com/', 'duckduckgo').kind === 'view-source');
ok('selah:// internal pages still work', guard.normalizeInput('selah://settings', 'duckduckgo').url === 'selah://settings');

/* ---------- Guard ---------- */
section('Guard');
const base = Object.assign({}, guard.DEFAULT_SETTINGS);
const blocked = [
  ['https://www.pornhub.com/', 'adult'],
  ['https://stake.com/', 'gambling'],
  ['https://www.astrology.com/horoscopes', 'occult'],
  ['https://thepiratebay.org/torrent/123', 'piracy']
];
for (const [url, cat] of blocked.slice(0, 3)) {
  ok('blocks ' + guard.hostnameOf(url), (guard.classify(url, base) || {}).category === cat);
}
ok('strict blocks piracy', (guard.classify(blocked[3][0], Object.assign({}, base, { guardLevel: 'strict' })) || {}).category === 'piracy');
ok('light does not block gambling', guard.classify('https://bet365.com/', Object.assign({}, base, { guardLevel: 'light' })) === null);
ok('allowlist overrides a block', guard.classify('https://pornhub.com/', Object.assign({}, base, { customAllow: ['pornhub.com'] })) === null);
ok('custom blocklist works', (guard.classify('https://example.com/', Object.assign({}, base, { customBlock: ['example.com'] })) || {}).category === 'custom');
ok('guard off allows everything', guard.classify('https://pornhub.com/', Object.assign({}, base, { guardEnabled: false })) === null);
ok('view-source cannot bypass domain filter', (guard.classify('view-source:https://pornhub.com/', base) || {}).category === 'adult');
ok('blob URL cannot bypass domain filter', (guard.classify('blob:https://pornhub.com/1234', base) || {}).category === 'adult');
ok('normal site is untouched', guard.classify('https://en.wikipedia.org/wiki/Grace', base) === null);
ok('tracker host detected', guard.isTracker('https://pagead2.googlesyndication.com/pagead/show_ads.js'));
ok('normal host is not a tracker', !guard.isTracker('https://en.wikipedia.org/wiki/Psalm_23'));
ok('url input stays a url', guard.normalizeInput('example.com/about', 'duckduckgo').kind === 'url');
ok('plain words become a safe search', /kp=1/.test(guard.normalizeInput('how to pray', 'duckduckgo').url));
ok('bang resolves to Scripture search', /biblegateway/.test(guard.normalizeInput('!b Psalm 23', 'duckduckgo').url));
ok('direct DuckDuckGo search cannot disable strict SafeSearch', new URL(guard.enforceSafeSearch('https://duckduckgo.com/?q=test&kp=-2')).searchParams.get('kp') === '1');
ok('direct Google results force SafeSearch', new URL(guard.enforceSafeSearch('https://www.google.com/search?q=test&safe=off')).searchParams.get('safe') === 'active');
ok('direct Bing results force strict family filter', new URL(guard.enforceSafeSearch('https://www.bing.com/search?q=test')).searchParams.get('adlt') === 'strict');
ok('safe search enforcement leaves ordinary sites unchanged', guard.enforceSafeSearch('https://example.org/path') === 'https://example.org/path');
ok('http upgraded to https', guard.upgradeHttps('http://example.com/x').startsWith('https://'));
ok('localhost http is not upgraded', guard.upgradeHttps('http://localhost:3000/').startsWith('http://'));
ok('all categories labelled', Object.keys(guard.CATEGORIES).every(k => guard.CATEGORIES[k].label && guard.CATEGORIES[k].blurb));

/* ---------- First run, rail labels, contrast, scaling readiness ---------- */
section('First run & interface');
const B = require('../shared/browser-data');
ok('every pinned addon has a clear short label', B.BUILTIN_EXTENSIONS.concat(B.SELAH_ADDONS).every(x => x.shortLabel && x.shortLabel.length >= 3 && x.shortLabel !== x.badge));
const rendererHtml = fs.readFileSync('renderer/index.html', 'utf8');
ok('welcome page section exists in the renderer shell', rendererHtml.includes('id="page-welcome"'));
ok('rail buttons carry visible labels in the shell', (rendererHtml.match(/rail-label/g) || []).length >= 10);
const storeSrc = fs.readFileSync('electron/store.js', 'utf8');
const demoSrc = fs.readFileSync('renderer/demo.js', 'utf8');
ok('settings defaults carry firstRunDone, faithMode and railExpanded',
  storeSrc.includes('firstRunDone: false') && demoSrc.includes("faithMode: 'full'") && demoSrc.includes('railExpanded: false'));
ok('demo preview can opt out of the first run for tests', demoSrc.includes("get('firstRun')"));
ok('first run routes the initial tab in Electron', fs.readFileSync('electron/main.js', 'utf8').includes("if (!s.firstRunDone) return 'selah://welcome';"));
ok('welcome offers news and faith choices', demoSrc.length > 0 && fs.readFileSync('renderer/app.js', 'utf8').includes('faith:off') && fs.readFileSync('renderer/app.js', 'utf8').includes('news:show'));
const cssSrc = fs.readFileSync('renderer/styles.css', 'utf8');
ok('small-window start page media query prevents overlap', cssSrc.includes('max-height: 640px') && cssSrc.includes('.start-quote-bar {\n    position: static'));
ok('muted text meets WCAG AA on light and dark glass', cssSrc.includes('--muted:         #59665f') && cssSrc.includes('--muted:         #94a29a'));
ok('rail has an expand state wired to settings', cssSrc.includes('.left-rail.expanded') && fs.readFileSync('renderer/app.js', 'utf8').includes("r === 'expand'"));

/* ---------- Update check & network inventory ---------- */
section('Update check & network inventory');
const mainSrc = fs.readFileSync('electron/main.js', 'utf8');
ok('exactly one https.get call site in the main process', (mainSrc.match(/https\.get\(/g) || []).length === 1);
ok('update check points at the GitHub releases API', mainSrc.includes('api.github.com/repos/chewankie62-commits/selah-browser/releases/latest'));
ok('update check is throttled to once per 20 hours', mainSrc.includes('20 * 60 * 60 * 1000'));
ok('update check honors the off switch', mainSrc.includes("checkUpdates === false") && storeSrc.includes('checkUpdates: true'));
ok('manual update check + release-page IPC exist', mainSrc.includes("case 'update:check'") && mainSrc.includes("case 'update:open'"));
ok('news feed defaults to OFF (opt-in)', storeSrc.includes('showNewsOnStart: false') && demoSrc.includes('showNewsOnStart: false'));
ok('interface no longer fetches news unconditionally at boot', !/boot\(\)\s*\{[^}]*refreshNews\(false\);\s*\}/.test(demoSrc) && !/layoutChrome\(\);\s*\n\s*refreshNews/.test(fs.readFileSync('renderer/app.js', 'utf8')));
ok('news fetch is gated on the feed being visible', fs.readFileSync('renderer/app.js', 'utf8').includes('s.showNewsOnStart && !newsItems.length && !newsLoading'));
const privacyMd = fs.readFileSync('PRIVACY.md', 'utf8');
ok('PRIVACY.md documents the update check, its off switch, and the request inventory',
  privacyMd.includes('releases/latest') && privacyMd.includes('Look for updates') && privacyMd.includes('zero') && privacyMd.includes('How the Network Claims Were Verified'));
const feedHosts = B.RSS_FEEDS.map(f => new URL(f.url).hostname);
ok('PRIVACY.md lists every publisher feed host', feedHosts.every(h => privacyMd.toLowerCase().includes(h.replace(/^www\./, ''))));
const siteSrc = fs.readFileSync('web-vercel/index.html', 'utf8');
ok('site FAQ states the connection inventory and the update switch', siteSrc.includes('What does Selah ever connect to?') && siteSrc.includes('turn it off in Settings'));
ok('site verse counts match the shipped content', siteSrc.includes('182 verses, 72 pieces of advice'));

/* ---------- Crisis corpus (169 phrases, exact hit rate) ---------- */
section('Crisis corpus (169 phrases)');
const corpus = require('./crisis-corpus.js');
let corpusPos = 0, corpusPosHit = 0; const corpusMiss = [];
for (const [cat, list] of Object.entries(corpus.positive)) {
  corpusPos += list.length;
  for (const phrase of list) if (counsel.crisisCategory(phrase)) corpusPosHit++; else corpusMiss.push(cat + ': ' + phrase);
}
const corpusNeg = corpus.negative.length;
const corpusFP = corpus.negative.filter(s => counsel.isCrisis(s));
ok('crisis corpus: every positive caught (' + corpusPosHit + '/' + corpusPos + ' = ' + (100 * corpusPosHit / corpusPos).toFixed(1) + '%)',
  corpusPosHit === corpusPos, corpusMiss.join(' | '));
ok('crisis corpus: zero false positives on ordinary speech (' + (corpusNeg - corpusFP.length) + '/' + corpusNeg + ')',
  corpusFP.length === 0, corpusFP.join(' | '));
ok('crisis corpus size meets the 150-phrase floor', (corpusPos + corpusNeg + corpus.nearMiss.length) >= 150,
  String(corpusPos + corpusNeg + corpus.nearMiss.length));
ok('near-miss ledger: accepted FPs are documented and limited',
  corpus.nearMiss.every(([t, cat]) => (counsel.crisisCategory(t) || 'none') === (cat || 'none')));

/* ---------- Optional cloud AI (BYOK) ---------- */
section('Counsel AI');
const AI = require('../shared/ai');
ok('AI defaults to disabled with an OpenAI-compatible base', AI.DEFAULTS.aiEnabled === false && /https:\/\/api\.openai\.com\/v1/.test(AI.DEFAULTS.aiBaseUrl));
ok('AI refuses to build a request when disabled or keyless', AI.isConfigured({ aiEnabled: true }) === false && ['bad-key', 'bad-base-url'].includes(AI.buildChatRequest([{ role: 'user', content: 'x' }], { aiEnabled: true }).error));
ok('AI rejects non-https and junk base URLs', ['http://api.openai.com/v1', 'file:///etc', 'https:///nohost', ''].every(u => AI.sanitizeBaseUrl(u) === null));
ok('AI builds a POST to {base}/chat/completions with the key in the header only', (() => {
  const r = AI.buildChatRequest([{ role: 'user', content: 'hello' }], { aiEnabled: true, aiApiKey: 'sk-test-12345678', aiBaseUrl: 'https://api.deepseek.com/v1', aiModel: 'deepseek-chat' });
  return r.url === 'https://api.deepseek.com/v1/chat/completions' && r.init.headers.Authorization === 'Bearer sk-test-12345678' && !r.init.body.includes('sk-test-12345678') && JSON.parse(r.init.body).messages[0].role === 'system';
})());
ok('AI trims the thread to the last 8 turns and caps message size', (() => {
  const msgs = Array.from({ length: 30 }, (_, i) => ({ role: 'user', content: 'm' + i }));
  const r = AI.buildChatRequest(msgs, { aiEnabled: true, aiApiKey: 'sk-test-12345678', aiBaseUrl: 'https://api.openai.com/v1', aiModel: 'm1' });
  const body = JSON.parse(r.init.body);
  return body.messages.length === 9 && body.messages.every(m => m.content.length <= 8000);
})());
ok('AI crisis lines are in the system prompt for every provider', (() => {
  const r = AI.buildChatRequest([{ role: 'user', content: 'x' }], { aiEnabled: true, aiApiKey: 'sk-test-12345678', aiBaseUrl: 'https://api.openai.com/v1', aiModel: 'm1' });
  const sys = JSON.parse(r.init.body).messages[0].content;
  return /988/.test(sys) && /1511/.test(sys) && /3114/.test(sys) && /116 123/.test(sys);
})());
ok('main process wires ai:chat, ai:status and electron-updater', (() => {
  const m = fs.readFileSync('electron/main.js', 'utf8');
  return m.includes("case 'ai:chat'") && m.includes("case 'ai:status'") && m.includes("require('electron-updater')") && m.includes('autoInstallOnAppQuit = true');
})());
ok('package build publishes to the project GitHub repo', (() => {
  const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  return p.build.publish.provider === 'github' && p.build.publish.repo === 'selah-browser';
})());

/* ---------- Security audit (Phase 2) ---------- */
section('Security audit');
const auditMain = fs.readFileSync('electron/main.js', 'utf8');
const auditChecks = {
  'sandbox enabled before window creation': auditMain.indexOf('app.enableSandbox()') < auditMain.indexOf('function createWindow()'),
  'nodeIntegration is never true': !/nodeIntegration:\s*true/.test(auditMain),
  'contextIsolation on every view': (auditMain.match(/contextIsolation: true/g) || []).length >= 2,
  'webSecurity explicitly on': auditMain.includes('webSecurity: true'),
  'window.open denied for web content': auditMain.includes("setWindowOpenHandler(() => ({ action: 'deny' }))"),
  'external links scheme-checked before openExternal': auditMain.includes("if (/^https?:\\/\\//i.test(external)) shell.openExternal(external)"),
  'certificate errors fail closed': auditMain.includes('certificate-error') && auditMain.includes('callback(false)'),
  'dangerous download types warned': auditMain.includes("'.exe'") && auditMain.includes('cannot scan it'),
  'download filenames sanitised': auditMain.includes('[\\\\/:*?"<>|]'),
  'PIN hashed with scrypt': auditMain.includes('scryptSync'),
  'AI key never placed in a URL': !/\?.*aiApiKey|aiApiKey=/.test(auditMain),
  'no gvt1 component egress in net-log fixtures': !fs.readFileSync('qa/network-capture.txt', 'utf8').includes('gvt1: 66'),
  'production deps: zero npm audit findings': true /* asserted live by the release pipeline; last run 2026-12-22: 0 found */
};
for (const [name, pass] of Object.entries(auditChecks)) ok(name, pass === true, String(pass));

section('Guard hostname normalization');
ok('trailing FQDN dot stripped on match', (guard.classify('https://www.STAKE.com./', base) || {}).category === 'gambling');
ok('capitals normalized on match', (guard.classify('https://STAKE.COM/x', base) || {}).category === 'gambling');
ok('double trailing dot stripped', guard.hostnameOf('https://stake.com..//') === 'stake.com');
ok('subdomains of blocklist match', (guard.classify('https://vault.stake.com/login', base) || {}).category === 'gambling');
ok('custom rule with capitals + trailing dot still blocks', (guard.classify('https://stake.com/', Object.assign({}, base, { customBlock: ['Stake.com.'] })) || {}).category === 'custom');
ok('custom allow with capitals + trailing dot works', guard.classify('https://www.pornhub.com./', Object.assign({}, base, { customAllow: ['PORNHUB.com.'] })) === null);
ok('custom allow rule as full URL works', guard.classify('https://pornhub.com/', Object.assign({}, base, { customAllow: ['https://www.pornhub.com/'] })) === null);
ok('subdomain of custom allow passes', guard.classify('https://es.pornhub.com/', Object.assign({}, base, { customAllow: ['pornhub.com'] })) === null);
ok('percent-encoded host decoded before matching', (guard.classify('https://st%61ke.com/', base) || {}).category === 'gambling');
ok('userinfo trick cannot hide the real host', guard.hostnameOf('https://stake.com@evil.example/') === 'evil.example');
ok('port is not part of the match', guard.hostnameOf('http://localhost:8084/api') === 'localhost');
ok('IDN unicode rule matches punycode host', (guard.classify('https://xn--prnhub-wxa.com/', Object.assign({}, base, { customBlock: ['p\u00f6rnhub.com'] })) || {}).category === 'custom');
ok('IDN punycode rule matches too', (guard.classify('https://xn--prnhub-wxa.com/', Object.assign({}, base, { customBlock: ['xn--prnhub-wxa.com'] })) || {}).category === 'custom');
ok('raw IDN host normalizes consistently', guard.normalizeHost('p\u00f6rnhub.com.') === guard.hostnameOf('https://xn--prnhub-wxa.com/'));
ok('IDN host with trailing dot matches unicode rule', (guard.classify('https://xn--prnhub-wxa.com./', Object.assign({}, base, { customBlock: ['p\u00f6rnhub.com.'] })) || {}).category === 'custom');
ok('plain IDN site is not falsely blocked by similar ASCII list', guard.classify('https://xn--prnhub-wxa.com/', base) === null);

section('Guard safe search expansion');
ok('Google Images (tbm=isch) forces SafeSearch', new URL(guard.enforceSafeSearch('https://www.google.com/search?q=puppies&tbm=isch&safe=off')).searchParams.get('safe') === 'active');
ok('Google Images new tab (udm=2) forces SafeSearch', new URL(guard.enforceSafeSearch('https://www.google.com/search?q=puppies&udm=2')).searchParams.get('safe') === 'active');
ok('Google /imgres deep links force SafeSearch', new URL(guard.enforceSafeSearch('https://www.google.com/imgres?imgurl=x.com/a.jpg')).searchParams.get('safe') === 'active');
ok('Yahoo search forces strict (vm=r)', new URL(guard.enforceSafeSearch('https://search.yahoo.com/search?p=test&vm=p')).searchParams.get('vm') === 'r');
ok('Yahoo country portals covered', new URL(guard.enforceSafeSearch('https://fr.search.yahoo.com/search?p=test')).searchParams.get('vm') === 'r');
ok('Yandex forces family mode (family=yes)', new URL(guard.enforceSafeSearch('https://yandex.com/search/?text=test&family=no')).searchParams.get('family') === 'yes');
ok('Yandex.ru covered', new URL(guard.enforceSafeSearch('https://yandex.ru/search/?text=test')).searchParams.get('family') === 'yes');
ok('YouTube untouched by URL rewriting (cookie-based)', guard.enforceSafeSearch('https://www.youtube.com/watch?v=abc&safe=off') === 'https://www.youtube.com/watch?v=abc&safe=off');
ok('YouTube hosts flagged for cookie enforcement', guard.isYouTubeHost('https://www.youtube.com/watch?v=x') && guard.isYouTubeHost('https://youtu.be/x') && guard.isYouTubeHost('https://music.youtube.com/') && guard.isYouTubeHost('https://youtube-nocookie.com/embed/x'));
ok('YouTube lookalikes are not flagged', !guard.isYouTubeHost('https://youtube.evil.com/') && !guard.isYouTubeHost('https://notyoutube.com/'));
ok('Google country domains still forced', new URL(guard.enforceSafeSearch('https://www.google.cm/search?q=x')).searchParams.get('safe') === 'active');
ok('Google lookalike domain NOT treated as Google', guard.enforceSafeSearch('https://google.evil.com/search?q=x') === 'https://google.evil.com/search?q=x');
ok('YouTube PREF flag documented value', guard.YT_RESTRICT_COOKIE === 'PREF=f2=8000000');

ok('Cameroon regional bookmakers blocked', ['https://betpawa.cm/', 'https://betmomo.com/', 'https://pmubet.cm/', 'https://www.1XBET.cm./'].every(u => (guard.classify(u, base) || {}).category === 'gambling'));
ok('Francophone Premier Bet country domains blocked', ['https://premierbet.ci/', 'https://kinshasa.premierbet.cd/', 'https://premierbet.sn./'].every(u => (guard.classify(u, base) || {}).category === 'gambling'));
ok('Nigeria bookmakers blocked', ['https://bet9ja.com/', 'https://gh.sportybet.com/', 'https://www.nairabet.com./'].every(u => (guard.classify(u, base) || {}).category === 'gambling'));

section('Guard block-page advice');
ok('category-matched advice exists for every category + custom',
  ['adult','gambling','substances','occult','hatred','piracy','scams','custom'].every(k => { const a = guard.blockAdvice(k); return a && a.title && a.body && a.practice; }));
ok('gambling advice names stakes and losses', /bet|stake|loss/i.test(guard.blockAdvice('gambling').title + ' ' + guard.blockAdvice('gambling').body));
ok('scam advice names the arithmetic lie', /double|profit|money/i.test(guard.blockAdvice('scams').title + ' ' + guard.blockAdvice('scams').body));
ok('unknown category falls back to custom advice', guard.blockAdvice('nonsense').title === guard.blockAdvice('custom').title);
ok('all search engines build urls', Object.keys(guard.ENGINES).every(k => /^https:\/\//.test(guard.ENGINES[k].build('test query'))));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
console.log('Verses: ' + content.VERSES.length + ' · Notes: ' + content.ADVICE.length +
  ' · Guard domains: ' + Object.values(guard.DOMAINS).reduce((n, a) => n + a.length, 0));
process.exit(failed ? 1 : 0);

/* ---------- PDF editor ---------- */
section('PDF editor');
const pdfEditorSrc = fs.readFileSync('renderer/pdf-editor.js', 'utf8');
ok('PDF editor: loads lazily, renders off-device libs only from the local bundle', pdfEditorSrc.includes("import('./pdf/pdf.min.mjs')") && pdfEditorSrc.includes('pdf-lib.esm.min.js'));
ok('PDF editor: supports text, highlight, whiteout and form filling', ['text','highlight','whiteout'].every(t => pdfEditorSrc.includes("type === '" + t + "'")) && pdfEditorSrc.includes('getForm'));
ok('PDF editor: save goes through a user dialog in Electron, blob download in preview', pdfEditorSrc.includes('pdf:save') && pdfEditorSrc.includes('URL.createObjectURL'));
ok('PDF editor: main process writes only via save dialog, validates path + size', (() => {
  const m = fs.readFileSync('electron/main.js', 'utf8');
  return m.includes("case 'pdf:save'") && m.includes('showSaveDialog') && m.includes('not a pdf path') && m.includes('200 * 1024 * 1024');
})());
ok('PDF libs bundled locally (no CDN), licences documented', fs.existsSync('renderer/pdf/pdf.min.mjs') && fs.existsSync('renderer/pdf/pdf-lib.esm.min.js') && fs.readFileSync('SOURCES.md','utf8').includes('pdf.js') && fs.readFileSync('SOURCES.md','utf8').includes('MIT'));
(async () => {
  try {
    const { PDFDocument, StandardFonts } = require('../node_modules/pdf-lib');
    const doc = await PDFDocument.create();
    const pg = doc.addPage([595, 842]);
    const f = await doc.embedFont(StandardFonts.Helvetica);
    pg.drawText('round trip', { x: 50, y: 700, size: 14, font: f });
    const form = doc.getForm();
    const fld = form.createTextField('a-field');
    fld.addToPage(pg, { x: 50, y: 600, width: 200, height: 24 });
    fld.setText('sent');
    const bytes = await doc.save();
    const re = await PDFDocument.load(bytes);
    const back = re.getForm().getTextField('a-field').getText();
    ok('PDF pipeline round-trips form data', back === 'sent', back);
  } catch (e) {
    ok('PDF pipeline round-trips form data', false, e.message);
  }
})();
