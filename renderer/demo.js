/* Selah — browser preview adapter.
 * In the Electron app, preload.js provides window.selah and this file does
 * nothing. In a plain browser preview, it simulates the exact same IPC API
 * with workspaces, speed dial, extensions, news, and localStorage persistence.
 */
(function () {
  'use strict';
  if (window.selah) return;

  const D = window.SelahData;
  const G = window.SelahGuard;
  const B = window.SelahBrowser;
  const STORAGE_KEY = 'selah_air_preview_v2';
  const listeners = Object.create(null);
  const emit = (ch, data) => (listeners[ch] || []).slice().forEach(fn => fn(data));

  const defaults = {
    theme: 'light',
    wallpaper: 'valley',
    customWallpaper: '',
    accent: 'sage',
    glassBlur: 22,
    glassOpacity: 62,
    searchEngine: 'duckduckgo',
    homepage: 'selah://newtab',
    showBookmarksBar: false,
    showSidebar: true,
    showQuoteOnStart: true,
    showSpeedDial: true,
    showNewsOnStart: false,
    checkUpdates: true,
    aiEnabled: false,
    aiBaseUrl: 'https://api.openai.com/v1',
    aiApiKey: '',
    aiModel: 'gpt-4o-mini',
    crisisCountry: '',
    clearDataOnExit: false,
    showClock: false,
    breakIntervalMinutes: 60,
    activeWorkspace: 'general',
    restoreSession: true,
    spellcheck: false, /* enabling spellcheck downloads a dictionary from Google's CDN — opt-in, disclosed in Settings */
    denyPermissions: true,
    fontSize: 'normal',
    focusMinutes: 5,
    firstRunDone: (typeof location !== 'undefined' && location.search && new URLSearchParams(location.search).get('firstRun') === 'done'),
    faithMode: 'full',
    railExpanded: false,
    guardPinHash: '',
    guardLocked: false,
    allowBypass: true
  };

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) {}

  let settings = Object.assign({}, G.DEFAULT_SETTINGS, defaults, (saved && saved.settings) || {});
  let workspaces = (saved && saved.workspaces) || B.WORKSPACES.map(x => Object.assign({}, x));
  let speedDial = (saved && saved.speedDial) || B.DEFAULT_SPEED_DIAL.map(x => Object.assign({}, x));
  let extensions = (saved && saved.extensions) || B.BUILTIN_EXTENSIONS.concat(B.SELAH_ADDONS).map(x => Object.assign({}, x));
  let bookmarks = (saved && saved.bookmarks) || [
    { id: 'b1', title: 'Bible Gateway (KJV)', url: 'https://www.biblegateway.com/', folder: 'Faith' },
    { id: 'b2', title: 'YouVersion Bible', url: 'https://www.bible.com/', folder: 'Faith' },
    { id: 'b3', title: 'Desiring God', url: 'https://www.desiringgod.org/', folder: 'Faith' },
    { id: 'b4', title: 'Hymnary', url: 'https://hymnary.org/', folder: 'Faith' },
    { id: 'b5', title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/', folder: 'Everyday' },
    { id: 'b6', title: 'Wikipedia', url: 'https://en.wikipedia.org/', folder: 'Everyday' }
  ];
  let history = (saved && saved.history) || [];
  let journal = (saved && saved.journal) || [];
  let updateInfo = null;
  let readingPlan = (saved && saved.readingPlan) || {};
  let stats = Object.assign({ date: D.dateKey(), blockedToday: 0, blockedTotal: 0, versesRead: 0, byCategory: {} }, (saved && saved.stats) || {});
  let downloads = [];
  let trackerBlocked = 148;
  const closed = [];

  let tabs = [];
  let activeId = null;
  let seq = 1;
  let focusUntil = 0;
  let focusTimer = null;
  const uid = p => p + (seq++) + '-' + Math.random().toString(36).slice(2, 6);

  function persist() {
    try {
      const sCopy = Object.assign({}, settings);
      /* Don't blow localStorage quota with huge custom base64 images */
      if (sCopy.customWallpaper && sCopy.customWallpaper.length > 500000) sCopy.customWallpaper = '';
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        settings: sCopy, workspaces, speedDial, extensions, bookmarks, history: history.slice(0, 80), journal, readingPlan, stats
      }));
    } catch (e) {}
  }

  const engines = Object.keys(G.ENGINES).map(k => ({ id: k, label: G.ENGINES[k].label }));
  const bangs = Object.keys(G.BANGS).map(k => ({ id: k, label: G.BANGS[k].label }));
  const categories = Object.keys(G.CATEGORIES).map(k => Object.assign({ id: k }, G.CATEGORIES[k]));
  const levels = Object.keys(G.LEVELS).map(k => ({ id: k, cats: G.LEVELS[k].cats }));
  const themes = D.themeKeys.map(k => ({ id: k, label: D.THEMES[k].label }));

  function internalName(url) {
    try { return new URL(url).hostname; } catch (e) { return 'newtab'; }
  }
  function isInternal(url) { return /^selah:\/\//i.test(String(url || '')); }
  function pageTitle(url) {
    return ({
      newtab: 'Start Page', welcome: 'Welcome', blocked: 'Held back', today: 'Daily Counsel', counsel: 'Selah Counsel', reader: 'Reader view',
      news: 'News', extensions: 'Extensions', settings: 'Settings',
      about: 'About Selah', error: 'Could not load'
    })[internalName(url)] || 'Selah';
  }
  function hostTitle(url) { return G.hostnameOf(url).replace(/^www\./, '') || 'Start Page'; }

  function publicTab(t) {
    return {
      id: t.id, workspace: t.workspace || 'general', private: Boolean(t.private), type: t.type, url: t.url, title: t.title, favicon: null,
      loading: false, blocked: Boolean(t.blockedInfo), blockedInfo: t.blockedInfo || null,
      errorInfo: t.errorInfo || null,
      internalName: t.type === 'internal' ? internalName(t.url) : null,
      canBack: t.histIndex > 0, canForward: t.histIndex < (t.hist.length - 1),
      zoom: t.zoom || 1, active: t.id === activeId, muted: Boolean(t.muted),
      searchQuery: t.searchQuery || null,
      bangKind: t.bangKind || null,
      reloadSeq: t.reloadSeq || 0,
      readerData: t.readerData || null
    };
  }

  function state(full) {
    const s = {
      tabs: tabs.map(publicTab), activeId, settings: Object.assign({}, settings),
      stats: Object.assign({}, stats),
      focus: focusUntil > Date.now()
        ? { active: true, until: focusUntil, minutes: settings.focusMinutes || 5 }
        : { active: false, until: 0, minutes: settings.focusMinutes || 5 },
      trackerBlocked, version: '2.0.0', platform: 'preview', maximized: false,
      fullscreen: false, chromeHeight: 88, isDev: false,
      updateInfo: updateInfo
    };
    if (full) {
      s.speedDial = speedDial;
      s.workspaces = workspaces;
      s.extensions = extensions;
      s.bookmarks = bookmarks;
      s.history = history.slice(0, 300);
      s.journal = journal;
      s.readingPlan = readingPlan;
      s.downloads = downloads;
      s.engines = engines;
      s.bangs = bangs;
      s.categories = categories;
      s.levels = levels;
      s.themes = themes;
    }
    return s;
  }

  function pushHistory(url, title) {
    history.unshift({ id: uid('h'), url, title: title || hostTitle(url), at: Date.now(), host: G.hostnameOf(url) });
    if (history.length > 300) history.length = 300;
    persist();
  }

  function hashPin(pin) {
    let h = 2166136261;
    const s = 'selah-guard-v1:' + String(pin || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }

  function applyHistEntry(t, entry) {
    if (!entry) return;
    t.url = entry.url;
    t.searchQuery = entry.searchQuery || null;
    t.bangKind = entry.bangKind || null;
    t.blockedInfo = null;
    t.errorInfo = null;
    t.readerData = entry.readerData || null;
    if (isInternal(entry.url)) {
      t.type = 'internal';
      t.title = pageTitle(entry.url);
    } else {
      t.type = 'web';
      t.title = t.searchQuery ? (t.searchQuery + (t.bangKind === 'b' ? ' — Scripture' : ' — Search')) : hostTitle(entry.url);
    }
  }

  function makeTab(url, activate, workspace, privateMode) {
    const current = tabs.find(x => x.id === activeId);
    const t = {
      id: uid('t'), workspace: workspace || settings.activeWorkspace || 'general',
      private: privateMode === true || (privateMode !== false && Boolean(current && current.private)),
      type: isInternal(url) ? 'internal' : 'web', url,
      title: isInternal(url) ? pageTitle(url) : hostTitle(url),
      blockedInfo: null, errorInfo: null,
      hist: [{ url, searchQuery: null, bangKind: null }], histIndex: 0, zoom: 1, reloadSeq: 0
    };
    tabs.push(t);
    if (activate !== false) activeId = t.id;
    return t;
  }

  function createTab(url, activate, options) {
    options = options || {};
    const raw = url || settings.homepage || 'selah://newtab';
    const finalUrl = isInternal(raw) ? raw : G.enforceSafeSearch(settings.httpsOnly ? G.upgradeHttps(raw) : raw);
    const t = makeTab(finalUrl, activate, options.workspace, options.private);
    if (t.type === 'web') {
      const hit = G.classify(finalUrl, settings);
      if (hit) {
        t.type = 'internal'; t.url = 'selah://blocked'; t.title = 'Held back';
        const pick = D.pickForTheme('temptation', finalUrl);
        t.blockedInfo = { url: finalUrl, host: hit.host, category: hit.category, label: hit.label, blurb: hit.blurb, matchedIn: hit.matchedIn || 'domain', searchQuery: hit.searchQuery || '', verse: pick.verse, advice: pick.advice };
        if (!t.private) { stats.blockedToday += 1; stats.blockedTotal += 1; }
        persist();
        emit('toast', { text: 'Held back by Pure Web Guard', kind: 'guard' });
      } else {
        if (!t.private) pushHistory(finalUrl, t.title);
      }
    }
    return state(true);
  }

  function closeTab(id) {
    const i = tabs.findIndex(t => t.id === id);
    if (i < 0) return state(true);
    const ws = tabs[i].workspace || 'general';
    closed.push({ url: tabs[i].url, title: tabs[i].title, workspace: ws, private: Boolean(tabs[i].private) });
    tabs.splice(i, 1);
    const wsTabs = tabs.filter(x => (x.workspace || 'general') === ws);
    if (activeId === id) {
      const next = wsTabs[wsTabs.length - 1] || tabs[Math.min(i, tabs.length - 1)];
      activeId = next ? next.id : null;
    }
    if (!wsTabs.length) makeTab('selah://newtab', true, ws, false);
    return state(true);
  }

  function createWorkspace(name) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) return state(true);
    if (workspaces.some(w => w.name.toLowerCase() === clean.toLowerCase())) {
      emit('toast', { text: 'A workspace with that name already exists', kind: 'error' });
      return state(true);
    }
    const ws = { id: uid('ws'), name: clean, icon: 'i-grid' };
    workspaces.push(ws);
    settings.activeWorkspace = ws.id;
    makeTab('selah://newtab', true, ws.id, false);
    persist();
    return state(true);
  }

  function renameWorkspace(id, name) {
    const clean = String(name || '').trim().slice(0, 24);
    const ws = workspaces.find(w => w.id === id);
    if (!ws || !clean) return state(true);
    if (workspaces.some(w => w.id !== id && w.name.toLowerCase() === clean.toLowerCase())) {
      emit('toast', { text: 'A workspace with that name already exists', kind: 'error' });
      return state(true);
    }
    ws.name = clean;
    persist();
    return state(true);
  }

  function deleteWorkspace(id) {
    if (id === 'general' || !workspaces.some(w => w.id === id)) return state(true);
    workspaces = workspaces.filter(w => w.id !== id);
    tabs.forEach(t => { if (t.workspace === id) t.workspace = 'general'; });
    if (settings.activeWorkspace === id) settings.activeWorkspace = 'general';
    if (!tabs.some(t => t.workspace === 'general')) makeTab('selah://newtab', true, 'general', false);
    else if (!tabs.some(t => t.id === activeId && t.workspace === 'general')) activeId = tabs.find(t => t.workspace === 'general').id;
    persist();
    return state(true);
  }

  function navigate(input, id) {
    if (focusUntil > Date.now()) {
      emit('toast', { text: 'Take a Break is active. Finish your break before browsing.', kind: 'guard' });
      return state(true);
    }
    const parsed = G.normalizeInput(input, settings.searchEngine);
    if (!parsed.url || parsed.kind === 'empty') return state(true);
    const t = id ? tabs.find(x => x.id === id) : tabs.find(x => x.id === activeId);
    if (!t) return createTab(parsed.url, true);

    if (parsed.kind === 'internal' || isInternal(parsed.url)) {
      t.type = 'internal'; t.url = parsed.url; t.title = pageTitle(parsed.url);
      t.searchQuery = null; t.bangKind = null;
      t.blockedInfo = null; t.errorInfo = null;
      if (!t.hist.length || t.hist[t.histIndex].url !== parsed.url) {
        t.hist = t.hist.slice(0, t.histIndex + 1);
        t.hist.push({ url: parsed.url, searchQuery: null, bangKind: null });
        t.histIndex = t.hist.length - 1;
      }
      return state(true);
    }

    const url = G.enforceSafeSearch(settings.httpsOnly ? G.upgradeHttps(parsed.url) : parsed.url);
    const hit = G.classify(url, settings);
    if (hit) {
      t.previousUrl = t.url;
      t.type = 'internal'; t.url = 'selah://blocked'; t.title = 'Held back';
      const pick = D.pickForTheme('temptation', url);
      t.blockedInfo = { url, host: hit.host, category: hit.category, label: hit.label, blurb: hit.blurb, matchedIn: hit.matchedIn || 'domain', searchQuery: hit.searchQuery || '', verse: pick.verse, advice: pick.advice };
      t.errorInfo = null;
      if (!t.private) { stats.blockedToday += 1; stats.blockedTotal += 1; }
      persist();
      emit('toast', { text: 'Held back by Pure Web Guard', kind: 'guard' });
      return state(true);
    }

    t.type = 'web'; t.url = url;
    const bangMatch = input.trim().match(/^!([a-z]+)\s+(.+)$/i);
    t.bangKind = parsed.kind === 'bang' && bangMatch ? bangMatch[1].toLowerCase() : null;
    t.searchQuery = parsed.kind === 'search' ? input.trim() : (t.bangKind ? bangMatch[2].trim() : null);
    t.title = parsed.kind === 'search' ? (input.trim() + ' — Search')
      : (t.bangKind === 'b' ? (t.searchQuery + ' — Scripture') : hostTitle(url));
    t.blockedInfo = null; t.errorInfo = null;
    t.hist = t.hist.slice(0, t.histIndex + 1);
    t.hist.push({ url, searchQuery: t.searchQuery, bangKind: t.bangKind });
    t.histIndex = t.hist.length - 1;
    if (t.hist.length > 50) { t.hist.shift(); t.histIndex--; }
    if (!t.private) pushHistory(url, t.title);
    return state(true);
  }

  function navAction(action) {
    const t = tabs.find(x => x.id === activeId);
    if (!t) return state(true);
    if (action === 'home') return navigate(settings.homepage || 'selah://newtab');
    if (action === 'reader') {
      if (t.url === 'selah://reader' && t.previousUrl) return navigate(t.previousUrl, t.id);
      if (t.type !== 'web') { emit('toast', { text: 'Reader view is available on web pages' }); return state(true); }
      if (typeof fetch === 'function') {
        fetch('/api/browse?url=' + encodeURIComponent(t.url)).then(r => r.json()).then(data => {
          if (!data || data.blocked || !Array.isArray(data.blocks) || !data.blocks.length) {
            emit('toast', { text: 'No readable article text found' }); return;
          }
          t.previousUrl = t.url;
          t.readerData = data;
          t.type = 'internal'; t.url = 'selah://reader'; t.title = 'Reader view';
          emit('state', state(true));
        }).catch(() => emit('toast', { text: 'Could not create Reader view' }));
      }
      return state(true);
    }
    if (action === 'reload' || action === 'hard') {
      t.reloadSeq = (t.reloadSeq || 0) + 1;
      return state(true);
    }
    if (action === 'back') {
      if (t.url === 'selah://reader' && t.hist[t.histIndex]) {
        /* Reader is an overlay on the current entry, not a history entry. */
        applyHistEntry(t, t.hist[t.histIndex]);
        return state(true);
      }
      if (t.url === 'selah://blocked' && t.hist[t.histIndex]) {
        applyHistEntry(t, t.hist[t.histIndex]);
        return state(true);
      }
      if (t.histIndex > 0) {
        t.histIndex--;
        applyHistEntry(t, t.hist[t.histIndex]);
      } else if (t.url !== 'selah://newtab') {
        return navigate('selah://newtab', t.id);
      }
    } else if (action === 'forward' && t.histIndex < t.hist.length - 1) {
      t.histIndex++;
      applyHistEntry(t, t.hist[t.histIndex]);
    } else if (action === 'print' || action === 'save') {
      if (action === 'print' && typeof window.print === 'function') window.print();
      else emit('toast', { text: 'Download Selah for Windows for native Save Page As' });
    }
    return state(true);
  }

  function setFocus(minutes) {
    const m = Math.max(1, Math.min(120, Number(minutes) || 3));
    settings.focusMinutes = m;
    focusUntil = Date.now() + m * 60000;
    if (focusTimer) clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      focusUntil = 0;
      emit('state', state(false));
      emit('toast', { text: 'Break finished. Welcome back.', kind: 'success' });
    }, m * 60000);
    return state(true);
  }

  function shortcut(name) {
    switch (name) {
      case 'new-tab': return createTab('selah://newtab', true);
      case 'close-tab': return activeId ? closeTab(activeId) : state(true);
      case 'restore-tab': {
        const last = closed.pop();
        return last ? createTab(last.url, true, { workspace: last.workspace, private: Boolean(last.private) }) : state(true);
      }
      case 'next-tab': case 'prev-tab': {
        const ws = settings.activeWorkspace || 'general';
        const list = tabs.filter(t => (t.workspace || 'general') === ws);
        if (!list.length) return state(true);
        const i = list.findIndex(t => t.id === activeId);
        activeId = list[(i + (name === 'next-tab' ? 1 : -1) + list.length) % list.length].id;
        return state(true);
      }
      case 'back': return navAction('back');
      case 'forward': return navAction('forward');
      case 'today': return createTab('selah://today', true);
      case 'toggle-bookmarks-bar':
        settings.showBookmarksBar = !settings.showBookmarksBar;
        persist();
        return state(true);
      case 'bookmark': {
        const t = tabs.find(x => x.id === activeId);
        if (t && t.type === 'web') {
          bookmarks.push({ id: uid('b'), title: t.title, url: t.url, folder: 'Other' });
          persist();
          emit('toast', { text: 'Bookmarked', kind: 'success' });
        }
        return state(true);
      }
      default: emit('shortcut', name); return true;
    }
  }

  async function invoke(action, payload) {
    payload = payload || {};
    switch (action) {
      case 'bootstrap': return state(true);
      case 'state': return state(false);
      case 'tab:new': return createTab(payload.url || 'selah://newtab', payload.activate !== false, payload);
      case 'tab:close': return closeTab(payload.id);
      case 'tab:activate': {
        const t = tabs.find(x => x.id === payload.id);
        if (t) {
          activeId = t.id;
          if (t.workspace) settings.activeWorkspace = t.workspace;
        }
        return state(true);
      }
      case 'tab:restore': return shortcut('restore-tab');
      case 'tab:duplicate': {
        const t = tabs.find(x => x.id === payload.id) || tabs.find(x => x.id === activeId);
        return t ? createTab(t.url, true, { workspace: t.workspace, private: t.private }) : state(true);
      }
      case 'tab:closeOthers': {
        const current = tabs.find(x => x.id === payload.id);
        if (current) {
          tabs = tabs.filter(t => t.id === current.id || t.workspace !== current.workspace);
          activeId = current.id;
        }
        return state(true);
      }
      case 'private:exit': {
        tabs = tabs.filter(t => !t.private);
        closed.splice(0, closed.length, ...closed.filter(t => !t.private));
        const active = tabs.find(t => t.id === activeId) || tabs[tabs.length - 1];
        if (active) {
          activeId = active.id;
          settings.activeWorkspace = active.workspace || 'general';
        } else {
          settings.activeWorkspace = 'general';
          makeTab('selah://newtab', true, 'general', false);
        }
        persist();
        emit('toast', { text: 'Private tabs closed. Private session state cleared.', kind: 'success' });
        return state(true);
      }
      case 'workspace:switch': {
        const ws = payload.id || 'general';
        if (!workspaces.some(w => w.id === ws)) return state(true);
        settings.activeWorkspace = ws;
        const matching = tabs.filter(t => (t.workspace || 'general') === ws);
        if (matching.length) activeId = matching[matching.length - 1].id;
        else makeTab('selah://newtab', true, ws, false);
        persist();
        return state(true);
      }
      case 'workspace:create': return createWorkspace(payload.name);
      case 'workspace:rename': return renameWorkspace(payload.id, payload.name);
      case 'workspace:delete': return deleteWorkspace(payload.id);
      case 'tab:moveWorkspace': {
        const t = tabs.find(x => x.id === payload.id);
        if (t && workspaces.some(w => w.id === payload.workspaceId)) {
          t.workspace = payload.workspaceId;
          settings.activeWorkspace = payload.workspaceId;
          activeId = t.id;
          persist();
        }
        return state(true);
      }
      case 'tab:reorder': {
        const moving = tabs.find(x => x.id === payload.id);
        const before = tabs.find(x => x.id === payload.beforeId);
        if (moving) {
          tabs.splice(tabs.indexOf(moving), 1);
          const targetIndex = before && before.workspace === moving.workspace ? tabs.indexOf(before) : tabs.length;
          tabs.splice(Math.max(0, targetIndex), 0, moving);
        }
        return state(true);
      }
      case 'tab:mute': {
        const t = tabs.find(x => x.id === payload.id) || tabs.find(x => x.id === activeId);
        if (t) t.muted = !t.muted;
        return state(true);
      }
      case 'nav:go': return navigate(payload.input, payload.id);
      case 'nav:action': return navAction(payload.action);
      case 'nav:allowOnce': {
        if (settings.guardLocked || settings.allowBypass === false) {
          emit('toast', { text: 'Guard PIN Lock is active. Unlock in Guard settings first.', kind: 'guard' });
          return state(true);
        }
        settings.allowOnceUntil = Date.now() + 60000;
        settings.allowOnceHost = G.hostnameOf(payload.url);
        const res = navigate(payload.url, payload.id);
        setTimeout(() => { settings.allowOnceUntil = 0; settings.allowOnceHost = ''; }, 60000);
        return res;
      }
      case 'guard:setPin': {
        const pin = String(payload.pin || '').trim();
        if (pin.length < 4) { emit('toast', { text: 'PIN must be at least 4 digits', kind: 'error' }); return state(true); }
        if (settings.guardPinHash && settings.guardLocked) { emit('toast', { text: 'Unlock the current Guard PIN before changing it.', kind: 'guard' }); return state(true); }
        settings.guardPinHash = hashPin(pin);
        settings.guardLocked = true;
        settings.allowBypass = false;
        persist();
        emit('toast', { text: 'Guard PIN enabled and locked', kind: 'success' });
        return state(true);
      }
      case 'guard:unlock': {
        if (hashPin(payload.pin) === settings.guardPinHash) {
          settings.guardLocked = false;
          persist();
          emit('toast', { text: 'Guard unlocked', kind: 'success' });
        } else {
          emit('toast', { text: 'Incorrect PIN', kind: 'error' });
        }
        return state(true);
      }
      case 'guard:lock':
        if (settings.guardPinHash) { settings.guardLocked = true; persist(); emit('toast', { text: 'Guard locked', kind: 'guard' }); }
        return state(true);
      case 'guard:clearPin':
        if (!settings.guardLocked) { settings.guardPinHash = ''; settings.guardLocked = false; settings.allowBypass = true; persist(); emit('toast', { text: 'Guard PIN removed' }); }
        return state(true);
      case 'speedDial:add': {
        const cleanUrl = /^https?:\/\//i.test(payload.url) ? payload.url : 'https://' + payload.url;
        const host = G.hostnameOf(cleanUrl).replace(/^www\./, '');
        const glyph = (payload.title || host || 'W').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'W';
        const colors = ['#3d6b57', '#3e6889', '#8e4a3b', '#9a7438', '#6d4c73', '#475569'];
        speedDial.push({ id: uid('sd'), title: payload.title || host, url: cleanUrl, glyph, color: colors[speedDial.length % colors.length] });
        persist();
        return state(true);
      }
      case 'speedDial:remove':
        speedDial = speedDial.filter(x => x.id !== payload.id);
        persist();
        return state(true);
      case 'extension:toggle': {
        if (settings.guardLocked && (payload.id === 'selah-guard' || payload.id === 'selah-shield')) {
          emit('toast', { text: 'Guard is PIN-locked. Unlock in Guard settings first.', kind: 'guard' });
          return state(true);
        }
        const ext = extensions.find(e => e.id === payload.id);
        if (ext) {
          ext.enabled = typeof payload.enabled === 'boolean' ? payload.enabled : !ext.enabled;
          if (ext.id === 'selah-guard') settings.guardEnabled = ext.enabled;
          if (ext.id === 'selah-shield') settings.blockTrackers = ext.enabled;
          persist();
        }
        return state(true);
      }
      case 'extension:install': {
        const ext = extensions.find(e => e.id === payload.id);
        if (ext) { ext.installed = true; ext.enabled = true; persist(); emit('toast', { text: ext.name + ' installed', kind: 'success' }); }
        return state(true);
      }
      case 'extension:uninstall': {
        const ext = extensions.find(e => e.id === payload.id);
        if (ext && !ext.builtIn) { ext.installed = false; ext.enabled = false; ext.pinned = false; persist(); emit('toast', { text: ext.name + ' removed' }); }
        return state(true);
      }
      case 'extension:pin': {
        const ext = extensions.find(e => e.id === payload.id);
        if (ext) { ext.pinned = !ext.pinned; persist(); }
        return state(true);
      }
      case 'extension:loadUnpacked':
        emit('toast', { text: 'Chrome unpacked extension folder loader runs in the Windows .exe' });
        return state(true);
      case 'update:check': {
        updateInfo = { available: false, latest: null, url: '', current: '2.1.0', checkedAt: Date.now() };
        persist(); return state(true);
      }
      case 'update:open': return state(true);
      case 'ai:status': return { configured: Boolean(settings.aiApiKey && settings.aiBaseUrl && settings.aiEnabled), enabled: Boolean(settings.aiEnabled) };
      case 'ai:chat': return { error: 'disabled' }; /* the browser preview has no provider key handling — offline counselor answers instead */
      case 'news:fetch': {
        if (typeof fetch === 'function') {
          try {
            const r = await fetch('/api/news' + (payload.force ? '?force=1' : ''));
            const j = await r.json();
            if (j && Array.isArray(j.items) && j.items.length) return j.items;
          } catch (e) {}
        }
        return B.CURATED_NEWS;
      }
      case 'bookmark:add': {
        if (!bookmarks.some(b => b.url === payload.url)) {
          bookmarks.push({ id: uid('b'), title: payload.title || payload.url, url: payload.url, folder: payload.folder || 'Other' });
          persist();
        }
        return state(true);
      }
      case 'bookmark:remove': bookmarks = bookmarks.filter(b => b.id !== payload.id); persist(); return state(true);
      case 'permissions:clearSite': {
        const permissions = Object.assign({}, settings.sitePermissions || {});
        delete permissions[payload.origin];
        settings.sitePermissions = permissions;
        persist();
        emit('toast', { text: 'Saved site permissions reset' });
        return state(true);
      }
      case 'bookmark:importData': {
        let added = 0;
        for (const item of payload.entries || []) {
          if (!/^https?:\/\//i.test(String(item.url || '')) || bookmarks.some(b => b.url === item.url)) continue;
          bookmarks.push({ id: uid('b'), title: item.title || G.hostnameOf(item.url), url: item.url, folder: item.folder || 'Imported' });
          added++;
        }
        persist();
        emit('toast', { text: 'Imported ' + added + ' safe bookmarks', kind: 'success' });
        return state(true);
      }
      case 'privacy:clearData': {
        if (payload.all) {
          history = []; bookmarks = []; journal = []; readingPlan = {};
          stats = { date: D.dateKey(), blockedToday: 0, blockedTotal: 0, versesRead: 0, byCategory: {} };
        } else {
          if (payload.history) history = [];
          if (payload.downloads) downloads = [];
        }
        persist(); return state(true);
      }
      case 'download:cancel': return state(true);
      case 'journal:add': {
        const txt = String(payload.text || '').trim();
        if (txt) { journal.unshift({ id: uid('j'), text: txt, at: Date.now() }); persist(); }
        return state(true);
      }
      case 'journal:remove':
        journal = journal.filter(j => j.id !== payload.id); persist(); return state(true);
      case 'readingPlan:toggle': {
        const day = readingPlan[payload.dateKey] || {};
        day[payload.slot] = !day[payload.slot];
        readingPlan[payload.dateKey] = day;
        persist(); return state(true);
      }
      case 'history:list': return history.slice(0, payload.limit || 300);
      case 'history:clear': history = []; persist(); return state(true);
      case 'data:clear': {
        history = []; bookmarks = [];
        stats = { date: D.dateKey(), blockedToday: 0, blockedTotal: 0, versesRead: 0, byCategory: {} };
        persist();
        return state(true);
      }
      case 'settings:set': {
        const p = Object.assign({}, payload.patch || {});
        const PROTECTED = ['guardPinHash', 'guardFailedAttempts', 'guardLockoutUntil', 'guardLocked', 'sitePermissions', 'focusUntil'];
        for (const key of PROTECTED) delete p[key];
        if (settings.guardLocked) {
          for (const k of ['guardEnabled','guardLevel','disabledCategories','customAllow','customBlock','allowBypass','blockTrackers']) {
            if (k in p) { emit('toast', { text: 'Guard is PIN-locked. Unlock in Guard settings first.', kind: 'guard' }); delete p[k]; }
          }
        }
        settings = Object.assign({}, settings, p);
        if ('guardEnabled' in p) {
          const e = extensions.find(x => x.id === 'selah-guard'); if (e) e.enabled = Boolean(p.guardEnabled);
        }
        if ('blockTrackers' in p) {
          const e = extensions.find(x => x.id === 'selah-shield'); if (e) e.enabled = Boolean(p.blockTrackers);
        }
        persist();
        return state(true);
      }
      case 'settings:allowDomain':
        if (settings.guardLocked) { emit('toast', { text: 'Guard is PIN-locked', kind: 'guard' }); return state(true); }
        settings.customAllow = Array.from(new Set((settings.customAllow || []).concat([payload.domain])));
        persist(); return state(true);
      case 'settings:blockDomain':
        if (settings.guardLocked) { emit('toast', { text: 'Guard is PIN-locked', kind: 'guard' }); return state(true); }
        settings.customBlock = Array.from(new Set((settings.customBlock || []).concat([payload.domain])));
        persist(); return state(true);
      case 'settings:removeListEntry':
        if (settings.guardLocked) { emit('toast', { text: 'Guard is PIN-locked', kind: 'guard' }); return state(true); }
        if (payload.key !== 'customBlock' && payload.key !== 'customAllow') return state(true);
        settings[payload.key] = (settings[payload.key] || []).filter(x => x !== payload.domain);
        persist(); return state(true);
      case 'find:start': case 'find:next': case 'find:clear':
        emit('find:result', { matches: 0, activeMatchOrdinal: 0 }); return true;
      case 'zoom': {
        const t = tabs.find(x => x.id === activeId);
        if (t) {
          const steps = [0.75, 0.9, 1, 1.1, 1.25, 1.5];
          let idx = steps.indexOf(t.zoom || 1); if (idx < 0) idx = 2;
          if (payload.direction === 'in') idx = Math.min(steps.length - 1, idx + 1);
          else if (payload.direction === 'out') idx = Math.max(0, idx - 1);
          else idx = 2;
          t.zoom = steps[idx];
        }
        return state(true);
      }
      case 'window:minimize': case 'window:maximize': case 'window:close': case 'window:fullscreen':
        emit('toast', { text: 'Window controls work in the installed Windows app' }); return true;
      case 'ui:chromeHeight': case 'ui:insets': return true;
      case 'focus:start': return setFocus(payload.minutes);
      case 'focus:stop':
        focusUntil = 0; if (focusTimer) clearTimeout(focusTimer); return state(true);
      case 'verse:read': stats.versesRead += 1; persist(); return state(true);
      case 'download:open': case 'download:show': return true;
      case 'link:external': if (payload.url) window.open(payload.url, '_blank', 'noopener'); return true;
      case 'clipboard:write':
        try { if (navigator.clipboard) navigator.clipboard.writeText(payload.text || ''); } catch (e) {}
        emit('toast', { text: 'Copied to clipboard' }); return true;
      case 'shortcut': return shortcut(payload.name);
      case 'app:reload-ui': case 'app:devtools': return true;
      default: return null;
    }
  }

  makeTab(settings.firstRunDone ? 'selah://newtab' : 'selah://welcome', true, settings.activeWorkspace || 'general');

  window.selah = {
    isElectron: false,
    invoke,
    on: (channel, callback) => {
      (listeners[channel] || (listeners[channel] = [])).push(callback);
      return () => { listeners[channel] = (listeners[channel] || []).filter(f => f !== callback); };
    }
  };
})();
