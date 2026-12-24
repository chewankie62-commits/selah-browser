'use strict';

const path = require('path');
const fs = require('fs');
const https = require('https');
const crypto = require('crypto');
const electron = require('electron');
const {
  app, net, BrowserWindow, ipcMain, session, shell, Menu, dialog, clipboard
} = electron;

const Store = require('./store');
const guard = require('../shared/guard');
const content = require('../shared/content');
const browserData = require('../shared/browser-data');
const bookmarksFile = require('../shared/bookmarks');
const selahAI = require('../shared/ai');
let autoUpdater = null;
try {
  if (process.platform !== 'darwin') { /* macOS zips are unsigned; electron-updater requires signed mac builds */
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true; /* never force a restart — applies when the user quits */
    /* The project signs with a self-signed certificate, so the CA-anchored
     * signature check cannot pass until a real certificate is bought. Update
     * integrity is still enforced by the SHA-512 block map that
     * electron-updater always verifies, over HTTPS from the project's GitHub
     * releases. Set false with eyes open; revisit when a CA cert lands. */
    if (process.platform === 'win32') autoUpdater.verifyUpdateCodeSignature = false;
  }
} catch (e) { autoUpdater = null; }

const IS_DEV = process.argv.includes('--dev');
/* Chromium feature flags: parallel (multi-connection) downloads and faster page loads. */
app.commandLine.appendSwitch('enable-parallel-downloading');
app.commandLine.appendSwitch('enable-features', 'ParallelDownloading,PrefetchPrivacyChanges');
/* No background chatter: Chromium component updates (spellcheck dictionaries,
 * safety lists) would otherwise phone Google's CDN (gvt1.com) on launch.
 * Verified by net-log capture 2026-12-22; see PRIVACY.md. */
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
/* Harden every renderer (UI + web views) with the Chromium sandbox. */
app.enableSandbox();
/* Stop Chromium's spellchecker from downloading Hunspell dictionaries from
 * Google's CDN (redirector.gvt1.com/edgedl/chrome/dict/…). Chromium starts the
 * download the moment ANY session is created — regardless of spellcheck:false
 * webPreferences or setSpellCheckerEnabled(false) — so the language list must
 * be emptied in the session-created event, before app ready. Verified by
 * net-log capture 2026-12-22; see PRIVACY.md. */
app.on('session-created', (createdSession) => {
  try {
    createdSession.setSpellCheckerLanguages([]);
    createdSession.setSpellCheckerEnabled(false);
  } catch (e) { /* macOS no-op or session teardown race */ }
});
const RENDERER = path.join(__dirname, '..', 'renderer', 'index.html');
const ViewCtor = electron.WebContentsView || electron.BrowserView;
const MODERN_VIEW = Boolean(electron.WebContentsView);
const PRIVATE_PARTITION = 'selah-private';

let win = null;
let store = null;
let ses = null;
let privateSes = null;
let chromeHeight = 88;
let uiInsets = { top: 0, right: 0, left: 56, bottom: 0, hideWeb: false };
let tabs = [];
let activeId = null;
let closedStack = [];
let downloads = [];
let downloadSeq = 1;
const downloadItems = new Map();
let trackerBlocked = 0;
let focusTimer = null;
let cachedNews = null;

/* Built-in CSS injection payloads for real Chromium extensions */
const EXT_CSS = {
  'quiet-feeds': `
    ytd-reel-shelf-renderer, ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
    a[title="Shorts"], ytd-mini-guide-entry-renderer[aria-label="Shorts"],
    [aria-label="Reels"], [data-testid="trend"] { display: none !important; }
  `,
  'cookie-calm': `
    #onetrust-banner-sdk, #onetrust-consent-sdk, .fc-consent-root,
    #CybotCookiebotDialog, .qc-cmp2-container, [id*="cookie-banner"],
    [class*="cookie-banner"], [class*="cookie-consent"], [aria-label*="cookie" i][role="dialog"] {
      display: none !important;
    }
  `,
  'evening-dim': `
    html { filter: invert(0.9) hue-rotate(180deg) sepia(0.08) !important; background: #14171a !important; }
    img, video, picture, svg, canvas, iframe { filter: invert(1) hue-rotate(180deg) !important; }
  `,
  'clean-reader': `
    article, main, [role="main"] { max-width: 76ch !important; margin-left: auto !important; margin-right: auto !important; line-height: 1.75 !important; }
    aside, [class*="sidebar"], [class*="newsletter-popup"], [class*="sticky-ad"] { opacity: 0.25 !important; }
  `,
  'sponsor-skip': `
    [class*="breaking-banner"], [class*="notification-badge"], [aria-label*="Sponsored" i],
    ytd-promoted-sparkles-web-renderer, .ytd-ad-slot-renderer { display: none !important; }
  `
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function uid(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function activeTab() {
  return tabs.find(t => t.id === activeId) || null;
}

function tabById(id) {
  return tabs.find(t => t.id === id) || null;
}

function isInternal(url) {
  return /^selah:\/\//i.test(String(url || ''));
}

function internalName(url) {
  try { return new URL(url).hostname; } catch (e) { return 'newtab'; }
}

function send(channel, payload) {
  if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

function toast(text, kind) {
  send('toast', { text, kind: kind || 'info' });
}

function publicTab(t) {
  const wc = t.wc;
  return {
    id: t.id,
    workspace: t.workspace || 'general',
    private: Boolean(t.private),
    type: t.type,
    url: t.url,
    title: t.title,
    favicon: t.favicon || null,
    loading: Boolean(t.loading),
    blocked: Boolean(t.blockedInfo),
    blockedInfo: t.blockedInfo || null,
    errorInfo: t.errorInfo || null,
    readerData: t.readerData || null,
    internalName: t.type === 'internal' ? internalName(t.url) : null,
    canBack: Boolean(wc && wc.canGoBack()),
    canForward: Boolean(wc && wc.canGoForward()),
    zoom: t.zoom || 1,
    active: t.id === activeId,
    muted: Boolean(t.muted),
    sleeping: Boolean(t.sleeping),
    trackersBlocked: t.trackersBlocked || 0
  };
}

function statePayload(full) {
  const payload = {
    tabs: tabs.map(publicTab),
    activeId,
    settings: store.settings(),
    stats: Object.assign({}, store.get('stats')),
    focus: focusState(),
    trackerBlocked,
    version: app.getVersion(),
    platform: process.platform,
    maximized: win ? win.isMaximized() : false,
    fullscreen: win ? win.isFullScreen() : false,
    chromeHeight,
    isDev: IS_DEV,
    updateInfo: updateInfo || null
  };
  if (full) {
    payload.speedDial = store.get('speedDial');
    payload.workspaces = store.get('workspaces');
    payload.extensions = store.get('extensions');
    payload.bookmarks = store.get('bookmarks');
    payload.history = store.get('history').slice(0, 300);
    payload.journal = store.get('journal') || [];
    payload.readingPlan = store.get('readingPlan') || {};
    const isPrivate = Boolean(activeTab() && activeTab().private);
    payload.downloads = downloads.filter(d => Boolean(d.private) === isPrivate);
    payload.engines = Object.keys(guard.ENGINES).map(k => ({ id: k, label: guard.ENGINES[k].label }));
    payload.bangs = Object.keys(guard.BANGS).map(k => ({ id: k, label: guard.BANGS[k].label }));
    payload.categories = Object.keys(guard.CATEGORIES).map(k => Object.assign({ id: k }, guard.CATEGORIES[k]));
    payload.levels = Object.keys(guard.LEVELS).map(k => ({ id: k, cats: guard.LEVELS[k].cats }));
    payload.themes = content.themeKeys.map(k => ({ id: k, label: content.THEMES[k].label }));
  }
  return payload;
}

function sendState(full) {
  send('state', statePayload(Boolean(full)));
}

function focusState() {
  const settings = store.settings();
  if (focusTimer && settings.focusUntil && settings.focusUntil > Date.now()) {
    return { active: true, until: settings.focusUntil, minutes: settings.focusMinutes || 10 };
  }
  return { active: false, until: 0, minutes: settings.focusMinutes || 10 };
}

/* ------------------------------------------------------------------ */
/* extensions (CSS injection + unpacked Chrome extensions)             */
/* ------------------------------------------------------------------ */

function isExtEnabled(id) {
  const ext = (store.get('extensions') || []).find(e => e.id === id);
  return Boolean(ext && ext.installed && ext.enabled);
}

async function applyExtensionsToView(t) {
  if (!t || !t.wc || t.wc.isDestroyed()) return;
  if (!t.extCssKeys) t.extCssKeys = {};
  for (const [id, css] of Object.entries(EXT_CSS)) {
    const enabled = isExtEnabled(id);
    if (enabled && !t.extCssKeys[id]) {
      try { t.extCssKeys[id] = await t.wc.insertCSS(css); } catch (e) {}
    } else if (!enabled && t.extCssKeys[id]) {
      try { await t.wc.removeInsertedCSS(t.extCssKeys[id]); } catch (e) {}
      delete t.extCssKeys[id];
    }
  }
}

async function clearInjectedStyles(t) {
  if (!t || !t.wc || t.wc.isDestroyed()) return;
  const keys = Object.values(t.extCssKeys || {});
  t.extCssKeys = {};
  await Promise.allSettled(keys.map(key => t.wc.removeInsertedCSS(key)));
}

function applyExtensionsToAllTabs() {
  for (const t of tabs) {
    if (t.type === 'web' && t.wc) applyExtensionsToView(t);
  }
}

async function loadSavedUnpackedExtensions() {
  if (!ses || !ses.extensions || typeof ses.extensions.loadExtension !== 'function') return;
  for (const ext of store.get('extensions') || []) {
    if (!ext.unpackedPath) continue;
    /* Runtime extension IDs are session-scoped; never trust one saved on disk. */
    ext.runtimeId = '';
    if (!ext.installed || !ext.enabled || !fs.existsSync(ext.unpackedPath)) continue;
    try {
      const loaded = await ses.extensions.loadExtension(ext.unpackedPath, { allowFileAccess: false });
      ext.runtimeId = loaded.id;
    } catch (e) {
      ext.enabled = false;
      ext.loadError = e.message;
    }
  }
  store.set('extensions', store.get('extensions'));
}

async function syncUnpackedExtension(ext) {
  if (!ext || !ext.unpackedPath || !ses || !ses.extensions) return;
  try {
    if (ext.enabled && ext.installed && !ext.runtimeId) {
      const loaded = await ses.extensions.loadExtension(ext.unpackedPath, { allowFileAccess: false });
      ext.runtimeId = loaded.id;
      ext.loadError = '';
    } else if ((!ext.enabled || !ext.installed) && ext.runtimeId) {
      if (ses.extensions.getExtension(ext.runtimeId)) await ses.extensions.removeExtension(ext.runtimeId);
      ext.runtimeId = '';
    }
    store.set('extensions', store.get('extensions'));
  } catch (err) {
    ext.enabled = false;
    ext.loadError = err.message;
    store.set('extensions', store.get('extensions'));
    toast('Extension could not be loaded: ' + err.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* live RSS news fetcher (graceful offline fallback)                   */
/* ------------------------------------------------------------------ */

function fetchUrlText(url, timeoutMs, depth) {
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
    }, (timeoutMs || 5500) + 1000);
    if ((depth || 0) > 4) return finish(reject, new Error('Too many redirects'));
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 SelahBrowser/2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return fetchUrlText(res.headers.location, timeoutMs, (depth || 0) + 1).then(v => finish(resolve, v), e => finish(reject, e));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return finish(reject, new Error('HTTP ' + res.statusCode));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 400000) {
          finish(resolve, data);
          try { req.destroy(); } catch (e) {}
        }
      });
      res.on('end', () => finish(resolve, data));
      res.on('close', () => finish(resolve, data));
    });
    req.setTimeout(timeoutMs || 5500, () => { try { req.destroy(); } catch (e) {} finish(reject, new Error('timeout')); });
    req.on('error', (err) => finish(reject, err));
  });
}

function stripTags(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#8217;/g, '’').replace(/&#8220;|&#8221;/g, '"')
    .replace(/\s+/g, ' ').trim();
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

function parseRssItems(xml, feedMeta) {
  const items = [];
  const blocks = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of blocks.slice(0, 4)) {
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link[^>]*href="([^"]+)"/i) || block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<(?:description|summary)[^>]*>([\s\S]*?)<\/(?:description|summary)>/i);
    const dateM = block.match(/<(?:pubDate|published|updated)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i);
    const title = stripTags(titleM && titleM[1]);
    const url = stripTags(linkM && linkM[1]);
    const summary = stripTags(descM && descM[1]).slice(0, 240);
    const pubDate = stripTags(dateM && dateM[1]);
    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    if (guard.classify(url, store.settings())) continue;
    items.push({
      id: 'rss-' + crypto.createHash('sha1').update(url).digest('hex').slice(0, 10),
      category: feedMeta.category,
      source: feedMeta.source,
      time: relativeDate(pubDate),
      readTime: 'Live RSS',
      title,
      summary: summary || ('Read the full article from ' + feedMeta.source + '.'),
      url,
      accent: feedMeta.accent || '#3d6b57',
      live: true
    });
  }
  return items;
}

async function fetchLiveNews(force) {
  if (cachedNews && !force && Date.now() - cachedNews.at < 10 * 60000) {
    return cachedNews.items;
  }
  const results = await Promise.allSettled(
    browserData.RSS_FEEDS.map(async (f) => {
      const xml = await fetchUrlText(f.url, 5500);
      return parseRssItems(xml, f);
    })
  );
  const buckets = results.filter(r => r.status === 'fulfilled' && r.value.length).map(r => r.value);
  const interleaved = [];
  for (let i = 0; i < 4; i++) {
    for (const b of buckets) { if (b[i]) interleaved.push(b[i]); }
  }
  const items = interleaved.length ? interleaved : browserData.CURATED_NEWS;
  if (items.length) items[0].featured = true;
  cachedNews = { at: Date.now(), items };
  return items;
}

/* ------------------------------------------------------------------ */
/* optional cloud AI (bring your own key — direct to the provider)      */
/* ------------------------------------------------------------------ */

async function aiChat(payload) {
  const settings = store.settings();
  if (!settings.aiEnabled || !selahAI.isConfigured(settings)) {
    return { error: 'disabled' };
  }
  const req = selahAI.buildChatRequest(payload.messages || [], settings);
  if (req.error) return { error: req.error };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const res = await net.fetch(req.url, Object.assign({}, req.init, {
      session: ses,
      signal: ctrl.signal,
      redirect: 'error' /* a provider must not bounce the key to another host */
    }));
    clearTimeout(timer);
    if (res.status === 401 || res.status === 403) return { error: 'auth' };
    if (res.status === 429) return { error: 'rate-limited' };
    if (!res.ok) return { error: 'provider (' + res.status + ')' };
    const json = await res.json();
    const text = selahAI.extractReply(json);
    if (!text) return { error: 'empty' };
    return { text };
  } catch (err) {
    return { error: err && err.name === 'AbortError' ? 'timeout' : 'network' };
  }
}

/* ------------------------------------------------------------------ */
/* update check — automatic install on Windows and Linux                */
/* ------------------------------------------------------------------ */

const UPDATE_CHECK_URL = process.env.SELAH_UPDATE_URL ||
  'https://api.github.com/repos/chewankie62-commits/selah-browser/releases/latest';
const UPDATE_CHECK_INTERVAL_MS = 20 * 60 * 60 * 1000; /* at most once every 20 h */
let updateInfo = null;

function versionNewer(candidate, current) {
  const pa = String(candidate || '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(current || '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const a = pa[i] || 0, b = pb[i] || 0;
    if (a !== b) return a > b;
  }
  return false;
}

async function checkForUpdates(manual) {
  const s = store.settings();
  if (!manual && s.checkUpdates === false) return null;
  if (!manual && Date.now() - (store.get('lastUpdateCheckAt') || 0) < UPDATE_CHECK_INTERVAL_MS) {
    return updateInfo;
  }
  try {
    /* net.fetch rides the Chromium network stack (and this app's session), so
     * the request is visible in net-log captures and honors session settings,
     * unlike Node's https stack in the main process. */
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await net.fetch(UPDATE_CHECK_URL, {
      session: ses,
      headers: { 'User-Agent': 'Mozilla/5.0 SelahBrowser/2.0', 'Accept': 'application/vnd.github+json' },
      signal: ctrl.signal
    });
    clearTimeout(timer);
    const text = await res.text();
    const release = JSON.parse(text);
    const latest = String(release.tag_name || '').replace(/^v/i, '');
    const available = Boolean(latest) && versionNewer(latest, app.getVersion());
    updateInfo = {
      available,
      latest,
      url: release.html_url || '',
      current: app.getVersion(),
      checkedAt: Date.now()
    };
    if (available) toast('Selah ' + latest + ' is available — open About for the download page.', 'info');
  } catch (err) {
    /* No release published yet, offline, or rate-limited: stay silent. */
    updateInfo = { available: false, latest: null, url: '', current: app.getVersion(), checkedAt: Date.now() };
  }
  store.set('lastUpdateCheckAt', Date.now());
  sendState(true);
  return updateInfo;
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto.scryptSync(String(pin || ''), salt, 32).toString('hex');
  return 'scrypt$' + salt + '$' + digest;
}

function verifyPin(pin, stored) {
  const value = String(stored || '');
  const parts = value.split('$');
  if (parts.length === 3 && parts[0] === 'scrypt') {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(pin || ''), parts[1], 32);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  /* Upgrade PINs created by earlier local builds after their next successful unlock. */
  const legacy = crypto.createHash('sha256').update('selah-guard-v1:' + String(pin || '')).digest('hex');
  return /^[\da-f]{64}$/i.test(value) && crypto.timingSafeEqual(Buffer.from(value, 'hex'), Buffer.from(legacy, 'hex'));
}

/* ------------------------------------------------------------------ */
/* view management                                                     */
/* ------------------------------------------------------------------ */

function attachView(view) {
  if (!view || !win) return;
  try {
    if (MODERN_VIEW) win.contentView.addChildView(view);
    else win.addBrowserView(view);
  } catch (err) {
    console.error('[Selah] attachView:', err.message);
  }
}

function detachView(view) {
  if (!view || !win) return;
  try {
    if (MODERN_VIEW) win.contentView.removeChildView(view);
    else win.removeBrowserView(view);
  } catch (err) {}
}

function setViewBounds() {
  if (!win || win.isDestroyed()) return;
  const b = win.getContentBounds();
  const left = Math.max(0, uiInsets.left || 0);
  const top = chromeHeight + Math.max(0, uiInsets.top || 0);
  const right = Math.max(0, uiInsets.right || 0);
  const bottom = Math.max(0, uiInsets.bottom || 0);
  const w = Math.max(1, b.width - left - right);
  const h = Math.max(1, b.height - top - bottom);
  for (const t of tabs) {
    if (!t.view) continue;
    const bounds = t.id === activeId
      ? { x: left, y: top, width: w, height: h }
      : { x: left, y: top, width: 1, height: 1 };
    try { t.view.setBounds(bounds); } catch (err) {}
  }
}

function refreshVisibleView() {
  const active = activeTab();
  const shouldShow = Boolean(active && active.type === 'web' && active.view && !focusState().active && !uiInsets.hideWeb);
  for (const t of tabs) {
    if (!t.view) continue;
    if (!shouldShow || t.id !== active.id) detachView(t.view);
  }
  if (shouldShow) {
    detachView(active.view);
    attachView(active.view);
  }
  setViewBounds();
  if (shouldShow && active.wc && !uiInsets.right && !uiInsets.top) {
    try { active.wc.focus(); } catch (e) {}
  }
}

function destroyView(t) {
  if (!t || !t.view) return;
  detachView(t.view);
  try {
    if (MODERN_VIEW) t.view.webContents.close();
    else t.view.webContents.destroy();
  } catch (err) {}
  t.view = null;
  t.wc = null;
  t.extCssKeys = null;
}

/* ------------------------------------------------------------------ */
/* guard / navigation                                                  */
/* ------------------------------------------------------------------ */

function showBlocked(t, url, hit) {
  t.previousUrl = (t.type === 'web' && t.url && !isInternal(t.url) && t.url !== url) ? t.url : null;
  destroyView(t);
  t.type = 'internal';
  t.url = 'selah://blocked';
  t.title = 'Held back';
  t.favicon = null;
  t.loading = false;
  t.blockedInfo = {
    url,
    host: hit.host,
    category: hit.category,
    label: hit.label,
    blurb: hit.blurb,
    matchedIn: hit.matchedIn || 'domain',
    searchQuery: hit.searchQuery || ''
  };
  t.errorInfo = null;
  const pick = content.pickForTheme(
    ({ adult: 'purity', gambling: 'greed', substances: 'sobriety', occult: 'truth', hatred: 'love', piracy: 'honesty', scams: 'wisdom', custom: 'selfcontrol' })[hit.category] || 'temptation',
    url
  );
  t.blockedInfo.verse = pick.verse;
  t.blockedInfo.categoryAdvice = guard.blockAdvice(hit.category);
  t.blockedInfo.advice = t.blockedInfo.categoryAdvice;
  if (!t.private) store.recordBlock(hit.category);
  refreshVisibleView();
  sendState();
}

function checkUrl(t, url) {
  /* Only real web schemes may be loaded into a web view. Anything else
   * (file:, blob:, data:, javascript:, custom protocol handlers) is refused
   * here so no navigation path can slip past the Guard. */
  if (guard.isUnsafeScheme(url)) {
    t.previousUrl = (t.type === 'web' && t.url && !isInternal(t.url) && t.url !== url) ? t.url : null;
    destroyView(t);
    t.type = 'internal';
    t.url = 'selah://error';
    t.title = 'Address blocked';
    t.loading = false;
    t.blockedInfo = null;
    t.errorInfo = {
      code: 'SELAH_SCHEME_BLOCKED',
      description: 'Selah does not open “' + guard.schemeOf(url) + '” addresses for safety. Only web (http/https) addresses can be loaded.',
      url
    };
    refreshVisibleView();
    sendState();
    return null;
  }
  const s = store.settings();
  let candidate = url;
  if (s.httpsOnly) candidate = guard.upgradeHttps(candidate);
  candidate = guard.enforceSafeSearch(candidate);
  const hit = guard.classify(candidate, s);
  if (hit) {
    showBlocked(t, candidate, hit);
    return null;
  }
  return candidate;
}

/* ------------------------------------------------------------------ */
/* tab lifecycle                                                       */
/* ------------------------------------------------------------------ */

function makeWebView(t) {
  const view = new ViewCtor({
    webPreferences: {
      partition: t.private ? PRIVATE_PARTITION : 'persist:selah',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      experimentalFeatures: false,
      allowRunningInsecureContent: false,
      plugins: true, /* in-app Chromium PDF viewer */
      scrollBounce: true
    }
  });
  t.view = view;
  t.wc = view.webContents;
  t.extCssKeys = {};
  attachViewEvents(t);
  return view;
}

function attachViewEvents(t) {
  const wc = t.wc;
  if (!wc) return;

  wc.on('did-start-loading', () => {
    t.loading = true;
    t.errorInfo = null;
    t.cssCleanup = clearInjectedStyles(t);
    sendState();
  });

  wc.on('did-stop-loading', () => {
    t.loading = false;
    sendState();
  });

  wc.on('did-finish-load', () => {
    Promise.resolve(t.cssCleanup).then(() => applyExtensionsToView(t));
  });

  wc.on('page-title-updated', (event, title) => {
    if (title && title !== t.title) {
      t.title = title;
      if (!t.private && t.type === 'web' && t.historyUrl) store.updateHistoryTitle(t.historyUrl, title);
      sendState();
    }
  });

  wc.on('page-favicon-updated', (event, favicons) => {
    if (favicons && favicons.length) {
      t.favicon = favicons[0];
      sendState();
    }
  });

  wc.on('did-navigate', (event, url) => {
    if (isInternal(url)) return;
    t.url = url;
    t.historyUrl = url;
    t.type = 'web';
    t.blockedInfo = null;
    t.errorInfo = null;
    if (!t.private) store.addHistory({ url, title: t.title && t.title !== 'Start Page' ? t.title : '', host: guard.hostnameOf(url) });
    sendState();
  });

  wc.on('did-navigate-in-page', (event, url) => {
    if (isInternal(url) || url === t.url) return;
    t.url = url;
    sendState();
  });

  wc.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || errorCode === 0) return;
    const failedUrl = validatedURL || t.url;
    destroyView(t);
    t.type = 'internal';
    t.url = 'selah://error';
    t.title = 'Could not load';
    t.loading = false;
    t.errorInfo = { code: errorCode, description: errorDescription, url: failedUrl };
    refreshVisibleView();
    sendState();
  });

  /* Crash recovery: a renderer process that dies gets an honest error page
   * with one-click recovery, and the session is preserved for restore. */
  wc.on('render-process-gone', (event, details) => {
    if (details.reason === 'clean-exit') return;
    console.warn('[Selah] renderer gone:', details.reason, details.exitCode);
    destroyView(t);
    t.type = 'internal';
    t.url = 'selah://error';
    t.title = 'Page recovered';
    t.loading = false;
    t.errorInfo = {
      code: 'SELAH_RENDER_CRASH',
      description: 'This page\u2019s renderer stopped (' + details.reason + '). Your session is safe — reload to try again.',
      url: t.url
    };
    refreshVisibleView();
    sendState();
  });

  wc.on('will-navigate', (event, url) => {
    if (isInternal(url)) return;
    let protocol = '';
    try { protocol = new URL(url).protocol; } catch (e) {}
    if (protocol === 'mailto:') { event.preventDefault(); shell.openExternal(url); return; }
    if (protocol === 'file:' && /^https?:/i.test(wc.getURL())) { event.preventDefault(); toast('Web pages cannot navigate directly to local files.', 'guard'); return; }
    if (!['http:', 'https:', 'file:', 'view-source:'].includes(protocol)) { event.preventDefault(); return; }
    const ok = checkUrl(t, url);
    if (ok === null) { event.preventDefault(); return; }
    if (ok !== url) { event.preventDefault(); wc.loadURL(ok); }
  });

  wc.on('will-redirect', (event, url) => {
    if (isInternal(url)) return;
    let protocol = '';
    try { protocol = new URL(url).protocol; } catch (e) {}
    if (protocol !== 'http:' && protocol !== 'https:') { event.preventDefault(); return; }
    const ok = checkUrl(t, url);
    if (ok === null) { event.preventDefault(); return; }
    if (ok !== url) { event.preventDefault(); wc.loadURL(ok); }
  });

  wc.setWindowOpenHandler((details) => {
    if (details.url && !isInternal(details.url)) {
      let protocol = '';
      try { protocol = new URL(details.url).protocol; } catch (e) {}
      if (protocol === 'mailto:') setImmediate(() => shell.openExternal(details.url));
      else if (protocol === 'http:' || protocol === 'https:') {
        setImmediate(() => createTab(details.url, details.disposition !== 'background-tab', {
          workspace: t.workspace,
          private: t.private
        }));
      }
    }
    return { action: 'deny' };
  });

  wc.on('context-menu', (event, params) => {
    buildContextMenu(t, params).popup({ window: win });
  });

  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (String(input.key).toLowerCase() === 'escape' && t.loading) {
      event.preventDefault();
      wc.stop();
      return;
    }
    const combo = shortcutName(input);
    if (combo) { event.preventDefault(); handleShortcut(combo); }
  });

  wc.on('found-in-page', (event, result) => {
    send('find:result', {
      matches: result.matches,
      activeMatchOrdinal: result.activeMatchOrdinal,
      finalUpdate: result.finalUpdate
    });
  });

  wc.on('zoom-changed', () => {
    t.zoom = wc.getZoomFactor();
    sendState();
  });

  wc.on('enter-html-full-screen', () => send('fullscreen:html', true));
  wc.on('leave-html-full-screen', () => send('fullscreen:html', false));
}

function buildContextMenu(t, params) {
  const items = [];
  items.push({ label: t.muted ? 'Unmute tab audio' : 'Mute tab audio', click: () => toggleTabMute(t.id) });
  if (params.linkURL) {
    items.push({ label: 'Open link in new tab', click: () => createTab(params.linkURL, true, { workspace: t.workspace, private: t.private }) });
    items.push({ label: 'Open link in background tab', click: () => createTab(params.linkURL, false, { workspace: t.workspace, private: t.private }) });
    items.push({ label: 'Copy link address', click: () => clipboard.writeText(params.linkURL) });
    items.push({ type: 'separator' });
  }
  if (params.selectionText) {
    const sel = params.selectionText.trim().slice(0, 120);
    items.push({ label: 'Copy', click: () => clipboard.writeText(params.selectionText) });
    items.push({ label: 'Search for “' + sel.slice(0, 28) + '”', click: () => createTab(guard.ENGINES[store.settings().searchEngine || 'duckduckgo'].build(sel), true, { workspace: t.workspace, private: t.private }) });
    items.push({ label: 'Look up in Scripture (KJV)', click: () => createTab(guard.BANGS.b.build(sel), true, { workspace: t.workspace, private: t.private }) });
    items.push({ type: 'separator' });
  }
  if (params.hasImage && params.srcURL) {
    items.push({ label: 'Copy image address', click: () => clipboard.writeText(params.srcURL) });
    items.push({ label: 'Open image in new tab', click: () => createTab(params.srcURL, true, { workspace: t.workspace, private: t.private }) });
    items.push({ type: 'separator' });
  }
  if (params.isEditable) {
    items.push({ label: 'Paste', click: () => t.wc && t.wc.paste() });
    items.push({ type: 'separator' });
  }
  items.push({ label: 'Back', enabled: Boolean(t.wc && t.wc.canGoBack()), click: () => t.wc && t.wc.goBack() });
  items.push({ label: 'Forward', enabled: Boolean(t.wc && t.wc.canGoForward()), click: () => t.wc && t.wc.goForward() });
  items.push({ label: 'Reload', click: () => t.wc && t.wc.reload() });
  items.push({ type: 'separator' });
  items.push({ label: 'Open Reader view', enabled: t.type === 'web', click: () => toggleReader(t) });
  items.push({ label: 'Save page as…', click: () => savePage(t) });
  items.push({ label: 'Print…', click: () => printPage(t) });
  if (IS_DEV) {
    items.push({ type: 'separator' });
    items.push({ label: 'Inspect element', click: () => t.wc && t.wc.inspectElement(params.x, params.y) });
  }
  return Menu.buildFromTemplate(items);
}

function defaultStartUrl() {
  /* First run opens the three-step welcome instead of the plain start page. */
  const s = store.settings();
  if (!s.firstRunDone) return 'selah://welcome';
  return s.homepage || 'selah://newtab';
}

function createTab(rawUrl, activate, options) {
  options = options || {};
  const url = rawUrl || defaultStartUrl();
  const ws = options.workspace || store.settings().activeWorkspace || 'general';
  const current = activeTab();
  const isPrivate = options.private === true || (options.private !== false && current && current.private);
  const t = {
    id: uid('t'),
    workspace: ws,
    private: Boolean(isPrivate),
    type: isInternal(url) ? 'internal' : 'web',
    url,
    title: isInternal(url) ? pageTitle(url) : hostTitle(url),
    favicon: null,
    loading: false,
    muted: false,
    zoom: 1,
    view: null,
    wc: null,
    blockedInfo: null,
    errorInfo: null,
    historyUrl: null
  };

  if (t.type === 'web') {
    const ok = checkUrl(t, url);
    if (ok === null) {
      tabs.push(t);
      if (activate !== false) activeId = t.id;
      refreshVisibleView();
      sendState();
      return t;
    }
    t.url = ok;
    makeWebView(t);
  }

  const insertAfter = options.afterId ? tabs.findIndex(x => x.id === options.afterId) : -1;
  if (insertAfter >= 0) tabs.splice(insertAfter + 1, 0, t);
  else tabs.push(t);

  if (activate !== false) activeId = t.id;
  refreshVisibleView();

    if (t.type === 'web' && t.wc) {
      t.loading = true;
    try { t.wc.loadURL(t.url); } catch (err) { toast('Could not open that address', 'error'); }
  }
  sendState();
  return t;
}

function hostTitle(url) {
  const h = guard.hostnameOf(url) || 'Start Page';
  return h.replace(/^www\./, '');
}

function pageTitle(url) {
  const n = internalName(url);
  return ({
    newtab: 'Start Page',
    blocked: 'Held back',
    welcome: 'Welcome',
    today: 'Daily Counsel',
    news: 'News',
    extensions: 'Extensions',
    settings: 'Settings',
    about: 'About Selah',
    reader: 'Reader view',
    error: 'Could not load'
  })[n] || 'Selah';
}

function closeTab(id) {
  const idx = tabs.findIndex(t => t.id === id);
  if (idx < 0) return;
  const t = tabs[idx];
  const ws = t.workspace || 'general';
  closedStack.push({ url: t.url, title: t.title, type: t.type, workspace: ws, private: Boolean(t.private) });
  if (closedStack.length > 25) closedStack.shift();
  destroyView(t);
  tabs.splice(idx, 1);
  if (t.private && !tabs.some(x => x.private) && privateSes) {
    privateSes.clearStorageData().catch(() => {});
    privateSes.clearCache().catch(() => {});
  }
  const wsTabs = tabs.filter(x => (x.workspace || 'general') === ws);
  if (activeId === id) {
    const next = wsTabs[wsTabs.length - 1] || tabs[Math.min(idx, tabs.length - 1)];
    activeId = next ? next.id : null;
  }
  if (!wsTabs.length) createTab('selah://newtab', true, { workspace: ws });
  refreshVisibleView();
  sendState();
}

function exitPrivateTabs() {
  const privateTabs = tabs.filter(t => t.private);
  if (!privateTabs.length) return;
  for (const t of privateTabs) destroyView(t);
  tabs = tabs.filter(t => !t.private);
  closedStack = closedStack.filter(t => !t.private);
  let target = tabs.find(t => t.id === activeId) || tabs.find(t => t.workspace === (store.settings().activeWorkspace || 'general')) || tabs[tabs.length - 1];
  if (!target) {
    store.updateSettings({ activeWorkspace: 'general' });
    target = createTab('selah://newtab', true, { workspace: 'general', private: false });
  } else {
    activeId = target.id;
    store.updateSettings({ activeWorkspace: target.workspace || 'general' });
  }
  if (privateSes) {
    privateSes.clearStorageData().catch(() => {});
    privateSes.clearCache().catch(() => {});
  }
  refreshVisibleView();
  sendState(true);
  toast('Private tabs closed. Private session data cleared.', 'success');
}

function restoreClosedTab() {
  const last = closedStack.pop();
  if (!last) { toast('No recently closed tabs'); return; }
  createTab(last.url, true, { workspace: last.workspace, private: Boolean(last.private) });
}

function activateTab(id) {
  const t = tabById(id);
  if (!t) return;
  activeId = id;
  t.lastActiveAt = Date.now();
  if (t.sleeping && t.type === 'web' && t.url) {
    t.sleeping = false;
    makeWebView(t);
    t.loading = true;
    try { t.wc.loadURL(t.url); } catch (e) {}
  }
  if (t.workspace && t.workspace !== store.settings().activeWorkspace) {
    store.updateSettings({ activeWorkspace: t.workspace });
  }
  refreshVisibleView();
  sendState();
}

/* Tab Rest & Memory Saver (tab-sleep extension): suspends idle background web tabs after 20 min */
setInterval(() => {
  if (!store || !isExtEnabled('tab-sleep')) return;
  const cutoff = Date.now() - 20 * 60000;
  let changed = false;
  for (const t of tabs) {
    if (t.id !== activeId && t.type === 'web' && t.view && !t.sleeping && (t.lastActiveAt || 0) < cutoff) {
      destroyView(t);
      t.sleeping = true;
      changed = true;
    }
  }
  if (changed) sendState();
}, 60000);

function switchWorkspace(wsId) {
  if (!(store.get('workspaces') || []).some(w => w.id === wsId)) return;
  store.updateSettings({ activeWorkspace: wsId });
  const matching = tabs.filter(t => (t.workspace || 'general') === wsId);
  if (matching.length) {
    activeId = matching[matching.length - 1].id;
  } else {
    createTab('selah://newtab', true, { workspace: wsId });
    return;
  }
  refreshVisibleView();
  sendState();
}

function createWorkspace(name) {
  try {
    const ws = store.addWorkspace(name);
    switchWorkspace(ws.id);
    toast('Workspace created', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renameWorkspace(id, name) {
  try {
    store.renameWorkspace(id, name);
    sendState(true);
    toast('Workspace renamed', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function deleteWorkspace(id) {
  if (id === 'general') { toast('The Main workspace cannot be deleted'); return; }
  try {
    store.deleteWorkspace(id);
    for (const t of tabs) if (t.workspace === id) t.workspace = 'general';
    if (store.settings().activeWorkspace === id) store.updateSettings({ activeWorkspace: 'general' });
    if (!tabs.some(t => t.workspace === 'general')) createTab('selah://newtab', true, { workspace: 'general' });
    else if (!tabs.some(t => t.id === activeId && t.workspace === 'general')) {
      const target = tabs.find(t => t.workspace === 'general');
      if (target) activeId = target.id;
    }
    refreshVisibleView();
    sendState(true);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function moveTabToWorkspace(tabId, workspaceId) {
  const t = tabById(tabId);
  if (!t || !(store.get('workspaces') || []).some(w => w.id === workspaceId)) return;
  t.workspace = workspaceId;
  store.updateSettings({ activeWorkspace: workspaceId });
  activeId = t.id;
  refreshVisibleView();
  sendState();
}

function reorderTab(tabId, beforeId) {
  const moving = tabById(tabId);
  if (!moving || tabId === beforeId) return;
  const workspaceId = moving.workspace || 'general';
  tabs.splice(tabs.indexOf(moving), 1);
  const target = beforeId ? tabById(beforeId) : null;
  let insertAt;
  if (target && (target.workspace || 'general') === workspaceId) {
    insertAt = tabs.indexOf(target);
  } else {
    const inWorkspace = tabs.filter(t => (t.workspace || 'general') === workspaceId);
    insertAt = inWorkspace.length ? tabs.indexOf(inWorkspace[inWorkspace.length - 1]) + 1 : tabs.length;
  }
  tabs.splice(Math.max(0, insertAt), 0, moving);
  sendState();
}

function toggleTabMute(id) {
  const t = id ? tabById(id) : activeTab();
  if (!t || !t.wc) return;
  t.muted = !t.muted;
  t.wc.setAudioMuted(t.muted);
  sendState();
}

function cycleTab(delta) {
  const ws = store.settings().activeWorkspace || 'general';
  const list = tabs.filter(t => (t.workspace || 'general') === ws);
  if (!list.length) return;
  const i = list.findIndex(t => t.id === activeId);
  const next = (i + delta + list.length) % list.length;
  activateTab(list[next].id);
}

/* ------------------------------------------------------------------ */
/* navigation + page actions                                           */
/* ------------------------------------------------------------------ */

function navigate(input, id) {
  const s = store.settings();
  if (focusState().active) {
    toast('Take a Break is active. Finish your break before browsing.', 'guard');
    return;
  }
  const t = id ? tabById(id) : activeTab();
  if (!t) { createTab(input, true); return; }
  const parsed = guard.normalizeInput(input, s.searchEngine);
  if (!parsed.url || parsed.kind === 'empty') return;

  /* blob:, data:, javascript:, file:, and other non-web schemes are refused
   * with an explanation rather than handed to Chromium. */
  if (parsed.kind === 'unsafe') {
    destroyView(t);
    t.type = 'internal';
    t.url = 'selah://error';
    t.title = 'Address blocked';
    t.loading = false;
    t.blockedInfo = null;
    t.errorInfo = {
      code: 'SELAH_SCHEME_BLOCKED',
      description: 'Selah does not open that kind of address for safety. Enter a web address (https://…) or a search instead.',
      url: String(input).slice(0, 200)
    };
    refreshVisibleView();
    sendState();
    return;
  }

  if (parsed.kind === 'internal' || isInternal(parsed.url)) {
    destroyView(t);
    t.type = 'internal';
    t.url = parsed.url;
    t.title = pageTitle(parsed.url);
    t.blockedInfo = null;
    t.errorInfo = null;
    t.loading = false;
    refreshVisibleView();
    sendState();
    return;
  }

  const ok = checkUrl(t, parsed.url);
  if (ok === null) return;

  if (t.type !== 'web' || !t.wc) {
    destroyView(t);
    t.type = 'web';
    t.zoom = 1;
    makeWebView(t);
    refreshVisibleView();
  }
  t.url = ok;
  t.title = hostTitle(ok);
  t.blockedInfo = null;
  t.errorInfo = null;
  t.loading = true;
  try { t.wc.loadURL(ok); } catch (err) { toast('Could not open that address', 'error'); }
  sendState();
}

function navAction(action, id) {
  const t = id ? tabById(id) : activeTab();
  if (!t) return;
  if (action === 'reader') {
    toggleReader(t);
    return;
  }
  if (action === 'home') {
    navigate(defaultStartUrl(), t.id);
    return;
  }
  if (t.type !== 'web' || !t.wc) {
    if (action === 'back') {
      if (t.previousUrl) navigate(t.previousUrl, t.id);
      else navigate('selah://newtab', t.id);
      return;
    }
    if (action === 'reload' || action === 'hard') {
      if (t.errorInfo && t.errorInfo.url) navigate(t.errorInfo.url, t.id);
      else sendState();
      return;
    }
    return;
  }
  switch (action) {
    case 'back': if (t.wc.canGoBack()) t.wc.goBack(); break;
    case 'forward': if (t.wc.canGoForward()) t.wc.goForward(); break;
    case 'reload': t.wc.reload(); break;
    case 'hard': t.wc.reloadIgnoringCache(); break;
    case 'stop': t.wc.stop(); break;
    case 'print': printPage(t); break;
    case 'save': savePage(t); break;
    case 'save-pdf': savePageAsPdf(t); break;
    case 'viewsource': createTab('view-source:' + t.url, true, { workspace: t.workspace, private: t.private }); break;
    case 'inspect': t.wc.openDevTools(); break;
    default: break;
  }
}

async function toggleReader(t) {
  if (!t) return;
  if (t.type === 'internal' && t.url === 'selah://reader') {
    if (t.previousUrl) navigate(t.previousUrl, t.id);
    return;
  }
  if (t.type !== 'web' || !t.wc) {
    toast('Reader view is available on web pages');
    return;
  }
  try {
    const result = await t.wc.executeJavaScript(`(() => {
      const root = document.querySelector('article') || document.querySelector('[role="main"]') || document.querySelector('main') || document.body;
      const blocks = Array.from(root.querySelectorAll('h1,h2,h3,p,blockquote,li'))
        .map(el => ({ tag: el.tagName.toLowerCase(), text: (el.innerText || '').trim().slice(0, 1200) }))
        .filter(x => x.text.length >= (x.tag[0] === 'h' ? 3 : 28))
        .slice(0, 120);
      return { title: document.title || location.hostname, url: location.href, blocks };
    })()`, true);
    if (!result || !result.blocks || !result.blocks.length) {
      toast('No readable article text found on this page');
      return;
    }
    t.previousUrl = t.url;
    t.readerData = result;
    destroyView(t);
    t.type = 'internal';
    t.url = 'selah://reader';
    t.title = 'Reader view';
    t.loading = false;
    refreshVisibleView();
    sendState();
  } catch (err) {
    toast('Could not create Reader view for this page', 'error');
  }
}

function printPage(t) {
  if (!t || !t.wc) return;
  t.wc.print({ silent: false, printBackground: true }, (ok, failure) => {
    if (!ok) toast('Printing was cancelled or failed: ' + (failure || ''), 'error');
  });
}

function savePage(t) {
  if (!t || !t.wc) return;
  const suggested = (t.title || 'page').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'page';
  dialog.showSaveDialog(win, {
    title: 'Save page as',
    defaultPath: path.join(app.getPath('downloads'), suggested + '.html'),
    filters: [{ name: 'Web page, complete', extensions: ['html'] }, { name: 'Web page, single file', extensions: ['mhtml'] }]
  }).then(result => {
    if (result.canceled || !result.filePath) return;
    const ext = path.extname(result.filePath).toLowerCase();
    t.wc.savePage(result.filePath, ext === '.mhtml' ? 'MHTML' : 'HTMLComplete')
      .then(() => toast('Page saved', 'success'))
      .catch(() => toast('Could not save the page', 'error'));
  }).catch(() => {});
}

/* Save the current page as a PDF — the honest kind of "PDF tool": a clean
 * print-to-PDF export with headers, background, and sane margins. */
function savePageAsPdf(t) {
  if (!t || !t.wc) return;
  const suggested = (t.title || 'page').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'page';
  dialog.showSaveDialog(win, {
    title: 'Save as PDF',
    defaultPath: path.join(app.getPath('downloads'), suggested + '.pdf'),
    filters: [{ name: 'PDF document', extensions: ['pdf'] }]
  }).then(result => {
    if (result.canceled || !result.filePath) return;
    t.wc.printToPDF({
      landscape: false,
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.6, bottom: 0.6, left: 0.5, right: 0.5 }
    }).then(buf => {
      fs.writeFileSync(result.filePath, buf);
      toast('Saved as PDF', 'success');
    }).catch(() => toast('Could not export PDF', 'error'));
  }).catch(() => {});
}

function setZoom(direction, id) {
  const t = id ? tabById(id) : activeTab();
  if (!t || !t.wc) return;
  const steps = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const cur = t.wc.getZoomFactor();
  let idx = steps.reduce((best, s, i) => Math.abs(s - cur) < Math.abs(steps[best] - cur) ? i : best, 5);
  if (direction === 'in') idx = Math.min(steps.length - 1, idx + 1);
  else if (direction === 'out') idx = Math.max(0, idx - 1);
  else idx = 5;
  t.wc.setZoomFactor(steps[idx]);
  t.zoom = steps[idx];
  sendState();
}

function findInPage(text, forward, start) {
  const t = activeTab();
  if (!t || !t.wc) return;
  if (!text) {
    t.wc.stopFindInPage('clearSelection');
    send('find:result', { matches: 0, activeMatchOrdinal: 0 });
    return;
  }
  t.wc.findInPage(text, { forward: forward !== false, findNext: !start, matchCase: false });
}

/* ------------------------------------------------------------------ */
/* focus / break mode                                                  */
/* ------------------------------------------------------------------ */

function startFocus(minutes) {
  const m = Math.max(1, Math.min(120, Number(minutes) || 5));
  store.updateSettings({ focusMinutes: m, focusUntil: Date.now() + m * 60000 });
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = setTimeout(() => {
    store.updateSettings({ focusUntil: 0 });
    focusTimer = null;
    refreshVisibleView();
    sendState();
    toast('Break finished. Welcome back.', 'success');
  }, m * 60000);
  refreshVisibleView();
  sendState();
}

function stopFocus() {
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = null;
  store.updateSettings({ focusUntil: 0 });
  refreshVisibleView();
  sendState();
}

/* ------------------------------------------------------------------ */
/* shortcuts                                                           */
/* ------------------------------------------------------------------ */

function shortcutName(input) {
  const mod = process.platform === 'darwin' ? input.meta : input.control;
  const key = String(input.key || '').toLowerCase();
  const shift = Boolean(input.shift);
  if (!mod && !input.alt && key === 'f11') return 'fullscreen';
  if (!mod && !input.alt && key === 'f5') return 'reload';
  if (!mod && !input.alt) return null;
  if (mod && input.alt) return null;
  if (input.alt && !mod) {
    if (key === 'arrowleft') return 'back';
    if (key === 'arrowright') return 'forward';
    if (key === 'd') return 'focus-address';
    if (key === 'home') return 'home';
    return null;
  }
  if (!mod) return null;
  const map = {
    t: shift ? 'restore-tab' : 'new-tab',
    n: shift ? 'private-tab' : 'new-tab',
    w: 'close-tab',
    r: shift ? 'hard-reload' : 'reload',
    l: 'focus-address',
    k: 'take-break',
    d: 'bookmark',
    f: 'find',
    p: shift ? 'take-break' : 'print',
    h: 'history',
    j: 'downloads',
    b: shift ? 'bookmarks-panel' : 'toggle-bookmarks-bar',
    s: 'save-page',
    u: 'view-source',
    '=': 'zoom-in', '+': 'zoom-in', '-': 'zoom-out', '0': 'zoom-reset',
    ',': 'settings',
    '[': 'back', ']': 'forward',
    tab: shift ? 'prev-tab' : 'next-tab',
    pageup: 'prev-tab', pagedown: 'next-tab'
  };
  if (shift && key === 'delete') return 'clear-data';
  if (shift && key === 'e') return 'today';
  if (/^[1-9]$/.test(key)) return shift ? 'workspace-index-' + key : 'tab-index-' + key;
  return map[key] || null;
}

function handleShortcut(name) {
  switch (name) {
    case 'new-tab': createTab('selah://newtab', true); break;
    case 'private-tab': createTab('selah://newtab', true, { private: true }); break;
    case 'close-tab': if (activeId) closeTab(activeId); break;
    case 'restore-tab': restoreClosedTab(); break;
    case 'next-tab': cycleTab(1); break;
    case 'prev-tab': cycleTab(-1); break;
    case 'reload': navAction('reload'); break;
    case 'hard-reload': navAction('hard'); break;
    case 'back': navAction('back'); break;
    case 'forward': navAction('forward'); break;
    case 'home': navAction('home'); break;
    case 'bookmark': {
      const t = activeTab();
      if (t && t.type === 'web') {
        store.addBookmark(t.title, t.url);
        sendState(true);
        toast('Bookmarked', 'success');
      }
      break;
    }
    case 'print': navAction('print'); break;
    case 'save-page': navAction('save'); break;
    case 'view-source': navAction('viewsource'); break;
    case 'zoom-in': setZoom('in'); break;
    case 'zoom-out': setZoom('out'); break;
    case 'zoom-reset': setZoom('reset'); break;
    case 'fullscreen': win && win.setFullScreen(!win.isFullScreen()); break;
    case 'tab-index-9': {
      const list = tabs.filter(t => (t.workspace || 'general') === (store.settings().activeWorkspace || 'general'));
      if (list.length) activateTab(list[list.length - 1].id);
      break;
    }
    case 'workspace-index-9': {
      const list = store.get('workspaces') || [];
      if (list.length) switchWorkspace(list[list.length - 1].id);
      break;
    }
    default: send('shortcut', name); break;
  }
  if (/^tab-index-[1-8]$/.test(name)) {
    const n = Number(name.slice(-1)) - 1;
    const list = tabs.filter(t => (t.workspace || 'general') === (store.settings().activeWorkspace || 'general'));
    if (list[n]) activateTab(list[n].id);
  }
  if (/^workspace-index-[1-8]$/.test(name)) {
    const n = Number(name.slice(-1)) - 1;
    const list = store.get('workspaces') || [];
    if (list[n]) switchWorkspace(list[n].id);
  }
}

/* ------------------------------------------------------------------ */
/* session + downloads                                                 */
/* ------------------------------------------------------------------ */

function saveSession() {
  if (!store.settings().restoreSession) { store.set('session', []); return; }
  store.set('session', tabs.filter(t => !t.private).map(t => ({
    url: t.type === 'web' ? t.url : t.url,
    workspace: t.workspace || 'general',
    active: t.id === activeId
  })));
}

function restoreSession() {
  const list = store.get('session') || [];
  let any = false;
  let active = null;
  for (const item of list) {
    if (!item || !item.url) continue;
    const t = createTab(item.url, false, { workspace: item.workspace || 'general' });
    any = true;
    if (item.active) active = t.id;
  }
  if (!any) {
    createTab(null, true, { workspace: 'general' });
  } else if (!store.settings().firstRunDone) {
    /* First run: open the welcome over the restored session's first tab. */
    navigate('selah://welcome', active || tabs[0].id);
  } else {
    activeId = active || tabs[0].id;
    refreshVisibleView();
    sendState();
  }
}

function downloadsDir() {
  const d = app.getPath('downloads');
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) {}
  return d;
}

function uniquePath(dir, name) {
  let candidate = path.join(dir, name);
  let i = 1;
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, base + ' (' + i + ')' + ext);
    i++;
  }
  return candidate;
}

function setupSessionFor(targetSession) {
  /* Spellcheck is off and stays off unless explicitly re-enabled: Chromium
   * downloads its spellcheck dictionary from Google's CDN (redirector.gvt1.com)
   * the moment spellcheck runs with no local dictionary — a launch-time network
   * call the rest of the privacy story forbids. Kept disabled at session level
   * as defense in depth; disclosed in PRIVACY.md. */
  targetSession.setSpellCheckerEnabled(false);
  targetSession.setSpellCheckerLanguages([]); /* no languages → Chromium never fetches a dictionary */

  /* YouTube Restricted Mode is cookie-based — there is no URL parameter, so
   * on every YouTube visit the documented PREF flag (f2=8000000) is merged
   * into the session's PREF cookie. Other PREF flags are preserved. */
  function enforceYouTubeRestricted() {
    targetSession.cookies.get({ name: 'PREF', domain: 'youtube.com' }).then((list) => {
      const existing = list.find(c => /(^|\.)youtube\.com$/.test(c.domain || '')) || list[0];
      const parts = String((existing && existing.value) || '').split('&')
        .filter(p => p && p.split('=')[0] !== 'f2');
      parts.push('f2=8000000');
      return targetSession.cookies.set({
        url: 'https://www.youtube.com/', name: 'PREF', value: parts.join('&'),
        domain: '.youtube.com', path: '/', secure: true, sameSite: 'lax',
        expirationDate: Math.floor(Date.now() / 1000) + 365 * 24 * 3600
      });
    }).catch(() => { /* private session or cookie store unavailable — skip */ });
  }
  enforceYouTubeRestricted();

  /* Certificate errors fail closed: no bypass switch exists in Selah. */
  app.on('certificate-error', (event, wc, url, error, certificate, callback) => {
    event.preventDefault();
    console.warn('[Selah] certificate error (' + error + '):', url);
    if (wc && !wc.isDestroyed() && wc !== (win && win.webContents)) {
      const owner = tabs.find(t => t.wc && t.wc.id === wc.id);
      if (owner) {
        destroyView(owner);
        owner.type = 'internal';
        owner.url = 'selah://error';
        owner.title = 'Connection blocked';
        owner.errorInfo = {
          code: 'SELAH_CERT_ERROR',
          description: 'The site\u2019s security certificate could not be verified (' + error + '). Selah never skips certificate checks.',
          url
        };
        refreshVisibleView();
        sendState();
      }
    }
    callback(false);
  });

  targetSession.setPermissionRequestHandler((wc, permission, callback) => {
    const s = store.settings();
    const promptable = new Set(['notifications', 'geolocation', 'camera', 'microphone', 'media', 'display-capture', 'clipboard-read']);
    const alwaysDeny = new Set(['midi', 'midiSysex', 'serial', 'bluetooth', 'usb', 'background-sync', 'mediaKeySystem',
      'pointerLock', 'openExternal', 'unknown', 'fileSystem', 'top-level-storage-access', 'window-management']);
    if (alwaysDeny.has(permission)) return callback(false);
    if (permission === 'fullscreen') return callback(true);
    if (!promptable.has(permission) || s.denyPermissions || !win || win.isDestroyed()) return callback(false);

    let origin = '';
    try { origin = new URL(wc.getURL()).origin; } catch (e) { return callback(false); }
    const permitted = (s.sitePermissions && s.sitePermissions[origin]) || [];
    if (permitted.includes(permission)) return callback(true);
    if (permitted.includes('!' + permission)) return callback(false);
    const privateRequest = targetSession === privateSes;
    dialog.showMessageBox(win, {
      type: 'question',
      title: 'Website permission',
      message: origin + ' wants to use ' + permission.replace('-', ' ') + '.',
      detail: 'Allow only if you started this action and trust the site. Permission is blocked by default in Selah.',
      buttons: privateRequest ? ['Block', 'Allow once'] : ['Block once', 'Allow once', 'Always block for this site', 'Always allow for this site'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    }).then(({ response }) => {
      if ((response === 2 || response === 3) && !privateRequest) {
        const current = store.settings();
        const permissions = Object.assign({}, current.sitePermissions || {});
        const savedValue = response === 2 ? '!' + permission : permission;
        permissions[origin] = Array.from(new Set((permissions[origin] || []).filter(x => x !== permission && x !== '!' + permission).concat([savedValue])));
        store.updateSettings({ sitePermissions: permissions });
      }
      callback(privateRequest ? response === 1 : response === 1 || response === 3);
    }).catch(() => callback(false));
  });

  targetSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    const s = store.settings();
    if (!s.guardEnabled && !s.blockTrackers) return callback({ cancel: false });
    if (s.blockTrackers && guard.isTracker(details.url)) {
      const owner = tabs.find(t => t.wc && t.wc.id === details.webContentsId);
      if (owner) {
        owner.trackersBlocked = (owner.trackersBlocked || 0) + 1;
        if (!owner.private) trackerBlocked += 1;
      } else {
        trackerBlocked += 1;
      }
      return callback({ cancel: true });
    }
    if (s.guardEnabled && details.resourceType !== 'mainFrame') {
      const hit = guard.classify(details.url, s, { checkPath: false });
      if (hit) return callback({ cancel: true });
    }
    if (s.guardEnabled && details.resourceType === 'mainFrame' && guard.isYouTubeHost(details.url)) {
      enforceYouTubeRestricted();
    }
    callback({ cancel: false });
  });

  targetSession.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (details, callback) => {
    const headers = Object.assign({}, details.requestHeaders);
    headers['DNT'] = '1';
    headers['Sec-GPC'] = '1';
    callback({ requestHeaders: headers });
  });

  targetSession.on('will-download', (event, item, webContents) => {
    const name = (item.getFilename() || 'download').replace(/[\\/:*?"<>|]/g, '_');
    /* Executable downloads get an explicit "Selah scanned nothing" warning. */
    const DANGEROUS = ['.exe', '.msi', '.bat', '.cmd', '.ps1', '.scr', '.vbs', '.js', '.jar', '.apk', '.msix', '.hta'];
    if (DANGEROUS.includes(path.extname(name).toLowerCase())) {
      toast(name + ' is an executable file. Selah cannot scan it — only open it if you trust where it came from.', 'error');
    }
    const filePath = uniquePath(downloadsDir(), name);
    item.setSavePath(filePath);
    const rec = {
      id: 'd' + (downloadSeq++),
      name, path: filePath, url: item.getURL(),
      state: 'progressing', received: 0, total: item.getTotalBytes() || 0, at: Date.now(),
      private: tabs.some(t => t.wc && webContents && t.wc.id === webContents.id && t.private)
    };
    downloadItems.set(rec.id, item);
    downloads.unshift(rec);
    if (downloads.length > 60) downloads.length = 60;
    sendState(true);

    item.on('updated', (e, state) => {
      rec.state = state === 'interrupted' ? 'interrupted' : 'progressing';
      const now = Date.now();
      const received = item.getReceivedBytes();
      if (rec.lastTime && received > (rec.lastReceived || 0)) {
        const inst = (received - (rec.lastReceived || 0)) / Math.max(1, now - rec.lastTime) * 1000;
        rec.speed = rec.speed ? rec.speed * 0.7 + inst * 0.3 : inst; /* smoothed */
      }
      rec.lastTime = now;
      rec.lastReceived = received;
      rec.received = received;
      rec.total = item.getTotalBytes() || rec.total;
      sendState(true);
    });
    item.once('done', (e, state) => {
      downloadItems.delete(rec.id);
      rec.state = state;
      if (state === 'completed' && !rec.private) store.addDownload(rec);
      if (state === 'completed') toast('Downloaded ' + name, 'success');
      else if (state !== 'cancelled') toast('Download failed: ' + state, 'error');
      sendState(true);
    });
  });
}

async function setupSession() {
  ses = session.fromPartition('persist:selah');
  privateSes = session.fromPartition(PRIVATE_PARTITION);
  setupSessionFor(ses);
  setupSessionFor(privateSes);
  await loadSavedUnpackedExtensions();
}

/* ------------------------------------------------------------------ */
/* IPC router                                                          */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('selah:invoke', async (event, action, payload) => {
    payload = payload || {};
    switch (action) {
      case 'bootstrap': return statePayload(true);
      case 'state': return statePayload(false);
      case 'tab:new': createTab(payload.url || 'selah://newtab', payload.activate !== false, payload); return statePayload(false);
      case 'tab:close': closeTab(payload.id); return statePayload(false);
      case 'tab:activate': activateTab(payload.id); return statePayload(false);
      case 'tab:restore': restoreClosedTab(); return statePayload(false);
      case 'tab:duplicate': {
        const t = tabById(payload.id) || activeTab();
        if (t) createTab(t.url, true, { afterId: t.id, workspace: t.workspace, private: t.private });
        return statePayload(false);
      }
      case 'tab:closeOthers': {
        const keep = payload.id;
        const current = tabById(keep);
        for (const t of tabs.slice()) if (t.id !== keep && (!current || t.workspace === current.workspace)) closeTab(t.id);
        return statePayload(false);
      }
      case 'workspace:switch': switchWorkspace(payload.id || 'general'); return statePayload(false);
      case 'workspace:create': createWorkspace(payload.name); return statePayload(true);
      case 'workspace:rename': renameWorkspace(payload.id, payload.name); return statePayload(true);
      case 'workspace:delete': deleteWorkspace(payload.id); return statePayload(true);
      case 'tab:moveWorkspace': moveTabToWorkspace(payload.id, payload.workspaceId); return statePayload(false);
      case 'tab:reorder': reorderTab(payload.id, payload.beforeId || null); return statePayload(false);
      case 'tab:mute': toggleTabMute(payload.id); return statePayload(false);
      case 'private:exit': exitPrivateTabs(); return statePayload(true);
      case 'nav:go': navigate(payload.input, payload.id); return statePayload(false);
      case 'nav:action': navAction(payload.action, payload.id); return statePayload(false);
      case 'nav:allowOnce': {
        const s = store.settings();
        if (s.guardLocked || s.allowBypass === false) {
          toast('Guard Lock is active — unlock with your PIN in Guard settings first.', 'guard');
          return statePayload(false);
        }
        const url = payload.url;
        store.updateSettings({ allowOnceUntil: Date.now() + 60000, allowOnceHost: guard.hostnameOf(url) });
        const t = tabById(payload.id) || activeTab();
        if (t) navigate(url, t.id);
        setTimeout(() => store.updateSettings({ allowOnceUntil: 0, allowOnceHost: '' }), 60000);
        return statePayload(false);
      }
      case 'guard:setPin': {
        const pin = String(payload.pin || '').trim();
        if (pin.length < 4) { toast('PIN must be at least 4 digits', 'error'); return statePayload(true); }
        if (store.settings().guardPinHash && store.settings().guardLocked) {
          toast('Unlock the current Guard PIN before changing it.', 'guard');
          return statePayload(true);
        }
        store.updateSettings({ guardPinHash: hashPin(pin), guardLocked: true, allowBypass: false, guardFailedAttempts: 0, guardLockoutUntil: 0 });
        toast('Guard PIN enabled and locked', 'success');
        return statePayload(true);
      }
      case 'guard:unlock': {
        const s = store.settings();
        if (s.guardLockoutUntil && Date.now() < s.guardLockoutUntil) {
          toast('Too many attempts. Try again in a minute.', 'error');
          return statePayload(true);
        }
        if (verifyPin(payload.pin, s.guardPinHash)) {
          store.updateSettings({ guardLocked: false, guardFailedAttempts: 0, guardLockoutUntil: 0, guardPinHash: hashPin(payload.pin) });
          toast('Guard unlocked', 'success');
        } else {
          const failed = (s.guardFailedAttempts || 0) + 1;
          store.updateSettings({ guardFailedAttempts: failed, guardLockoutUntil: failed >= 5 ? Date.now() + 60000 : 0 });
          toast('Incorrect PIN', 'error');
        }
        return statePayload(true);
      }
      case 'guard:lock':
        if (store.settings().guardPinHash) {
          store.updateSettings({ guardLocked: true });
          toast('Guard locked', 'guard');
        }
        return statePayload(true);
      case 'guard:clearPin':
        if (!store.settings().guardLocked) {
          store.updateSettings({ guardPinHash: '', guardLocked: false, allowBypass: true });
          toast('Guard PIN removed');
        }
        return statePayload(true);
      case 'speedDial:add': store.addSpeedDial(payload.title, payload.url); return statePayload(true);
      case 'speedDial:remove': store.removeSpeedDial(payload.id); return statePayload(true);
      case 'extension:toggle':
        if (store.settings().guardLocked && (payload.id === 'selah-guard' || payload.id === 'selah-shield')) {
          toast('Guard is PIN-locked. Unlock in Guard settings first.', 'guard');
          return statePayload(true);
        }
        store.toggleExtension(payload.id, payload.enabled);
        await syncUnpackedExtension((store.get('extensions') || []).find(e => e.id === payload.id));
        applyExtensionsToAllTabs();
        return statePayload(true);
      case 'extension:install':
        store.installExtension(payload.id);
        applyExtensionsToAllTabs();
        toast('Extension installed', 'success');
        return statePayload(true);
      case 'extension:uninstall':
        await syncUnpackedExtension(Object.assign({}, (store.get('extensions') || []).find(e => e.id === payload.id), { enabled: false, installed: false }));
        store.uninstallExtension(payload.id);
        applyExtensionsToAllTabs();
        toast('Extension removed');
        return statePayload(true);
      case 'extension:pin':
        store.pinExtension(payload.id);
        return statePayload(true);
      case 'extension:loadUnpacked': {
        const res = await dialog.showOpenDialog(win, {
          title: 'Select unpacked Chrome extension folder (with manifest.json)',
          properties: ['openDirectory']
        });
        if (res.canceled || !res.filePaths.length) return statePayload(true);
        const dir = res.filePaths[0];
        try {
          const manifestPath = path.join(dir, 'manifest.json');
          if (!fs.existsSync(manifestPath)) throw new Error('No manifest.json found in that folder.');
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          const contentMatches = (manifest.content_scripts || []).flatMap(script => script.matches || []);
          const permissions = [].concat(manifest.permissions || [], manifest.host_permissions || [], contentMatches);
          const permissionText = permissions.length ? permissions.slice(0, 12).join(', ') : 'No manifest permissions declared';
          const consent = await dialog.showMessageBox(win, {
            type: 'warning',
            title: 'Review Chrome Extension Permissions',
            message: 'Load “' + (manifest.name || path.basename(dir)) + '”?',
            detail: 'Selah supports a subset of Chrome extension APIs. Review this extension before enabling it.\n\nDeclared access:\n' + permissionText,
            buttons: ['Cancel', 'Load extension'],
            defaultId: 0,
            cancelId: 0,
            noLink: true
          });
          if (consent.response !== 1) return statePayload(true);
          const loaded = await ses.extensions.loadExtension(dir, { allowFileAccess: false });
          const exts = store.get('extensions') || [];
          const id = 'unpacked-' + loaded.id;
          const existing = exts.find(e => e.id === id);
          const entry = Object.assign(existing || {}, {
            id,
            name: loaded.name || manifest.name || path.basename(dir),
            version: loaded.version || manifest.version || '1.0.0',
            author: manifest.author || 'Unpacked extension',
            category: 'Chrome Extension',
            description: 'User-loaded unpacked Chrome extension. Runs with the permissions listed above.',
            enabled: true,
            installed: true,
            pinned: true,
            builtIn: false,
            unpackedPath: dir,
            runtimeId: loaded.id,
            permissions,
            color: '#3e6889',
            badge: (loaded.name || 'EX').slice(0, 2).toUpperCase()
          });
          if (!existing) exts.push(entry);
          store.set('extensions', exts);
          toast('Loaded Chrome extension: ' + loaded.name, 'success');
        } catch (err) {
          toast('Could not load extension: ' + err.message, 'error');
        }
        return statePayload(true);
      }
      case 'news:fetch': return await fetchLiveNews(Boolean(payload.force));
      case 'update:check': return await checkForUpdates(true);
      case 'update:open': if (updateInfo && updateInfo.url && /^https:\/\//i.test(updateInfo.url)) shell.openExternal(updateInfo.url); return statePayload(false);
      case 'ai:chat': return await aiChat(payload || {});
      case 'ai:status': {
        const cfg = selahAI.isConfigured(store.settings());
        return { configured: cfg, enabled: Boolean(store.settings().aiEnabled) };
      }
      case 'pdf:save': {
        /* Writes ONLY through a save dialog the user completes — the editor
         * never writes to an arbitrary path. Data is the raw edited PDF. */
        const bytes = Buffer.from(payload.data || []);
        if (!bytes.length || bytes.length > 200 * 1024 * 1024) return { error: 'invalid data' };
        const suggested = String(payload.name || 'edited.pdf').replace(/[^\w\- .]+/g, '_');
        const res = await dialog.showSaveDialog(win, {
          title: 'Save edited PDF',
          defaultPath: path.join(app.getPath('downloads'), suggested),
          filters: [{ name: 'PDF document', extensions: ['pdf'] }]
        });
        if (res.canceled || !res.filePath) return { canceled: true };
        if (!/\.pdf$/i.test(res.filePath)) return { error: 'not a pdf path' };
        fs.writeFileSync(res.filePath, bytes);
        toast('PDF saved', 'success');
        return { path: res.filePath };
      }
      case 'privacy:clearData': {
        const opts = payload || {};
        if (opts.all) {
          for (const item of downloadItems.values()) {
            try { item.cancel(); } catch (e) {}
          }
          downloadItems.clear();
          store.clearAllData();
          await Promise.allSettled([ses.clearStorageData(), privateSes.clearStorageData()]);
          await Promise.allSettled([ses.clearCache(), privateSes.clearCache()]);
          downloads = [];
          toast('Browsing data cleared. Downloaded files were not deleted.', 'success');
          sendState(true);
          return statePayload(true);
        }
        if (opts.history) store.clearHistory();
        if (opts.cookies || opts.siteData) {
          await Promise.allSettled([
            ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage', 'websql', 'filesystem'] }),
            privateSes.clearStorageData()
          ]);
        }
        if (opts.cache || opts.siteData) await Promise.allSettled([ses.clearCache(), privateSes.clearCache()]);
        if (opts.downloads) downloads = [];
        sendState(true);
        toast('Selected browsing data cleared', 'success');
        return statePayload(true);
      }
      case 'download:cancel': {
        const item = downloadItems.get(payload.id);
        if (item) item.cancel();
        return statePayload(true);
      }
      case 'customization:pickWallpaper': {
        const res = await dialog.showOpenDialog(win, {
          title: 'Choose wallpaper image',
          properties: ['openFile'],
          filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
        });
        if (res.canceled || !res.filePaths.length) return statePayload(true);
        try {
          const fp = res.filePaths[0];
          const ext = path.extname(fp).slice(1).toLowerCase().replace('jpg', 'jpeg');
          const b64 = fs.readFileSync(fp).toString('base64');
          store.updateSettings({ wallpaper: 'custom', customWallpaper: `data:image/${ext};base64,${b64}` });
          toast('Custom wallpaper applied', 'success');
        } catch (err) {
          toast('Could not read that image', 'error');
        }
        return statePayload(true);
      }
      case 'bookmark:add': store.addBookmark(payload.title, payload.url, payload.folder); return statePayload(true);
      case 'bookmark:remove': store.removeBookmark(payload.id); return statePayload(true);
      case 'permissions:clearSite': {
        const origin = String(payload.origin || '');
        const permissions = Object.assign({}, store.settings().sitePermissions || {});
        delete permissions[origin];
        store.updateSettings({ sitePermissions: permissions });
        toast('Saved permissions cleared for this site');
        return statePayload(true);
      }
      case 'bookmark:import': {
        const res = await dialog.showOpenDialog(win, {
          title: 'Import bookmarks from HTML',
          properties: ['openFile'],
          filters: [{ name: 'Netscape Bookmark HTML', extensions: ['html', 'htm'] }]
        });
        if (res.canceled || !res.filePaths.length) return statePayload(true);
        const imported = bookmarksFile.parseNetscape(fs.readFileSync(res.filePaths[0], 'utf8'));
        for (const item of imported) store.addBookmark(item.title, item.url, item.folder || 'Imported');
        toast('Imported ' + imported.length + ' safe bookmarks', 'success');
        return statePayload(true);
      }
      case 'bookmark:importData': {
        const entries = (payload.entries || []).filter(x => x && /^https?:\/\//i.test(String(x.url || '')));
        for (const item of entries) store.addBookmark(item.title, item.url, item.folder || 'Imported');
        toast('Imported ' + entries.length + ' safe bookmarks', 'success');
        return statePayload(true);
      }
      case 'bookmark:export': {
        const html = bookmarksFile.exportNetscape(store.get('bookmarks') || [], 'Selah Bookmarks');
        const res = await dialog.showSaveDialog(win, {
          title: 'Export Selah bookmarks',
          defaultPath: path.join(app.getPath('documents'), 'Selah Bookmarks.html'),
          filters: [{ name: 'HTML bookmarks', extensions: ['html'] }]
        });
        if (!res.canceled && res.filePath) {
          fs.writeFileSync(res.filePath, html, 'utf8');
          toast('Bookmarks exported', 'success');
        }
        return statePayload(true);
      }
      case 'journal:add': store.addJournal(payload.text); return statePayload(true);
      case 'journal:remove': store.removeJournal(payload.id); return statePayload(true);
      case 'readingPlan:toggle': store.toggleReadingPlan(payload.dateKey, payload.slot); return statePayload(true);
      case 'history:list': return store.get('history').slice(0, payload.limit || 300);
      case 'history:clear': store.clearHistory(); return statePayload(true);
      case 'data:clear': store.clearAllData(); return statePayload(true);
      case 'settings:set': {
        const patch = Object.assign({}, payload.patch || {});
        /* Guard state can only change through the dedicated guard:* actions;
         * a compromised UI must not be able to rewrite the PIN hash or site
         * permissions through a settings patch. */
        const PROTECTED = ['guardPinHash', 'guardFailedAttempts', 'guardLockoutUntil',
          'guardLocked', 'sitePermissions', 'focusUntil'];
        for (const key of PROTECTED) delete patch[key];
        if (store.settings().guardLocked) {
          for (const k of ['guardEnabled','guardLevel','disabledCategories','customAllow','customBlock','allowBypass','blockTrackers']) {
            if (k in patch) {
              toast('Guard is PIN-locked. Unlock in Guard settings first.', 'guard');
              delete patch[k];
            }
          }
        }
        store.updateSettings(patch);
        applyExtensionsToAllTabs();
        sendState(true);
        return statePayload(true);
      }
      case 'settings:allowDomain': {
        if (store.settings().guardLocked) { toast('Guard is PIN-locked', 'guard'); return statePayload(true); }
        const domain = String(payload.domain || '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!/^[\w.-]+\.[a-z]{2,}$/.test(domain)) { toast('Enter a plain domain like example.com', 'error'); return statePayload(true); }
        const list = Array.from(new Set((store.get('settings').customAllow || []).concat([domain])));
        store.updateSettings({ customAllow: list });
        return statePayload(true);
      }
      case 'settings:blockDomain': {
        if (store.settings().guardLocked) { toast('Guard is PIN-locked', 'guard'); return statePayload(true); }
        const domain = String(payload.domain || '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!/^[\w.-]+\.[a-z]{2,}$/.test(domain)) { toast('Enter a plain domain like example.com', 'error'); return statePayload(true); }
        const list = Array.from(new Set((store.get('settings').customBlock || []).concat([domain])));
        store.updateSettings({ customBlock: list });
        return statePayload(true);
      }
      case 'settings:removeListEntry': {
        if (store.settings().guardLocked) { toast('Guard is PIN-locked', 'guard'); return statePayload(true); }
        if (payload.key !== 'customBlock' && payload.key !== 'customAllow') return statePayload(true);
        const key = payload.key;
        const list = (store.get('settings')[key] || []).filter(x => x !== payload.domain);
        store.updateSettings({ [key]: list });
        return statePayload(true);
      }
      case 'find:start': findInPage(payload.text, true, true); return true;
      case 'find:next': findInPage(payload.text, payload.forward !== false, false); return true;
      case 'find:clear': findInPage('', true, false); return true;
      case 'zoom': setZoom(payload.direction, payload.id); return statePayload(false);
      case 'window:minimize': win && win.minimize(); return true;
      case 'window:maximize': win && (win.isMaximized() ? win.unmaximize() : win.maximize()); return true;
      case 'window:close': win && win.close(); return true;
      case 'window:fullscreen': win && win.setFullScreen(!win.isFullScreen()); return true;
      case 'ui:chromeHeight': chromeHeight = Math.max(60, Number(payload.height) || 88); setViewBounds(); return true;
      case 'ui:insets':
        uiInsets = {
          top: Math.max(0, Number(payload.top) || 0),
          right: Math.max(0, Number(payload.right) || 0),
          left: Math.max(0, Number(payload.left) || 0),
          bottom: Math.max(0, Number(payload.bottom) || 0),
          hideWeb: Boolean(payload.hideWeb)
        };
        refreshVisibleView();
        return true;
      case 'focus:start': startFocus(payload.minutes); return statePayload(false);
      case 'focus:stop': stopFocus(); return statePayload(false);
      case 'verse:read': if (!(activeTab() && activeTab().private)) store.recordVerse(); return statePayload(false);
      case 'download:open': {
        const rec = downloads.find(d => d.id === payload.id);
        if (rec && rec.state === 'completed') shell.openPath(rec.path);
        else if (rec) shell.showItemInFolder(rec.path);
        return true;
      }
      case 'download:show': {
        const rec = downloads.find(d => d.id === payload.id);
        if (rec) shell.showItemInFolder(rec.path);
        return true;
      }
      case 'link:external': {
        /* Only real web addresses may leave the app; this blocks protocol
         * handler abuse (ms-msdt:, search-ms:, file:, etc.) from a page. */
        const external = String(payload.url || '');
        if (/^https?:\/\//i.test(external)) shell.openExternal(external);
        else toast('Selah only opens web links externally.', 'guard');
        return true;
      }
      case 'clipboard:write': clipboard.writeText(payload.text || ''); return true;
      case 'shortcut': handleShortcut(payload.name); return true;
      case 'app:reload-ui': win && win.webContents.reload(); return true;
      case 'app:devtools': win && win.webContents.openDevTools({ mode: 'detach' }); return true;
      default:
        console.warn('[Selah] Unknown action:', action);
        return null;
    }
  });
}

/* ------------------------------------------------------------------ */
/* window                                                              */
/* ------------------------------------------------------------------ */

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 780,
    minHeight: 520,
    frame: false,
    backgroundColor: '#e9edea',
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    title: 'Selah',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
      experimentalFeatures: false,
      spellcheck: false,
      devTools: IS_DEV
    }
  });

  win.once('ready-to-show', () => win.show());
  win.on('resize', () => { setViewBounds(); send('window:resize'); });
  win.on('maximize', () => sendState());
  win.on('unmaximize', () => sendState());
  win.on('enter-full-screen', () => sendState());
  win.on('leave-full-screen', () => sendState());
  win.on('close', () => saveSession());
  win.on('closed', () => { win = null; });

  win.loadFile(RENDERER);
  win.webContents.on('did-finish-load', () => sendState(true));
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const combo = shortcutName(input);
    if (combo) { event.preventDefault(); handleShortcut(combo); }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });

  app.whenReady().then(async () => {
    store = new Store();
    downloads = store.get('downloads') || [];
    Menu.setApplicationMenu(null);
    await setupSession();
    registerIpc();
    createWindow();
    restoreSession();
    /* The single optional automatic network call: a throttled update check.
     * On Windows and Linux, electron-updater downloads the update in the
     * background and applies it on quit. On macOS (unsigned builds) the
     * notice-only GitHub check runs instead. */
    if (store.settings().checkUpdates !== false) {
      const markChecked = () => store.set('lastUpdateCheckAt', Date.now());
      const throttled = Date.now() - (store.get('lastUpdateCheckAt') || 0) < 20 * 60 * 60 * 1000;
      if (autoUpdater && !throttled) {
        autoUpdater.on('update-downloaded', (info) => {
          markChecked();
          toast('Selah ' + (info && info.version ? info.version : 'update') + ' downloaded — it installs next time you quit.', 'success');
          sendState(true);
        });
        autoUpdater.on('update-not-available', markChecked);
        autoUpdater.on('error', (err) => { markChecked(); console.warn('[Selah] auto-update:', err && err.message); });
        autoUpdater.checkForUpdates().catch((err) => console.warn('[Selah] auto-update:', err && err.message));
      } else if (!throttled) {
        setTimeout(() => { checkForUpdates(false); }, 4000);
      }
    }
    /* Test-only: exit cleanly after N ms so headless smoke runs flush net-log. */
    if (process.env.SELAH_SMOKE_EXIT_MS) setTimeout(() => app.quit(), Number(process.env.SELAH_SMOKE_EXIT_MS));
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    if (focusTimer) clearTimeout(focusTimer);
    /* Optional clear-on-exit: wipes browsing traces but keeps settings,
     * bookmarks and downloads — a privacy reset, not a factory reset. */
    if (store && store.settings().clearDataOnExit) {
      try {
        if (ses) { ses.flushCookiesData?.(); ses.clearStorageData().catch(() => {}); ses.clearCache().catch(() => {}); }
        if (privateSes) privateSes.clearStorageData().catch(() => {});
        store.set('session', []);
        store.clearHistory?.();
      } catch (e) { /* best effort on quit */ }
    }
  });
}
