/* Selah — Browser UI Renderer
 * Refined translucent browser chrome with Workspaces, Speed Dial,
 * Extensions, News Feed, Soundscapes (Web Audio Boosts), Guided Breath Prayer
 * Breaks, Easy Setup Customization, and Pure Web Guard.
 */
(function () {
  'use strict';

  const api = window.selah;
  const D = window.SelahData;
  const G = window.SelahGuard;
  const B = window.SelahBrowser;
  const BM = window.SelahBookmarks;
  const C = window.SelahCounsel;
  const Sound = window.SelahSoundscapes;

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const ico = (id, cls) => '<svg class="i ' + (cls || '') + '"><use href="#' + id + '"/></svg>';
  const visibleById = (id) => Array.from(document.querySelectorAll('[id="' + id + '"]')).find(el => el.getClientRects().length > 0) || null;
  const visibleAction = (action) => Array.from(document.querySelectorAll('[data-act="' + action + '"]')).find(el => el.getClientRects().length > 0) || null;

  let S = {};
  let panelOpen = null;        /* 'customize' | 'extensions' | 'bookmarks' | 'history' | 'downloads' */
  let railPopover = null;      /* 'break' | 'boosts' | 'guard' */
  let menuOpen = false;
  let findOpen = false;
  let suggestions = [];
  let suggCursor = -1;
  let draggingTabId = null;
  let historySearch = '';
  let toastTimer = null;
  let lastViewportSig = '';

  /* Page-local interactive state */
  let startVerse = null;
  let startVerseSeed = 0;
  let counselThread = [];   /* {who:'you'|'counsel', text, data?} */
  let counselSalt = 0;
  let newsItems = B.CURATED_NEWS.slice();
  let newsCategory = 'All';
  let newsQuery = '';
  let newsLoading = false;
  let extTab = 'installed';
  let extQuery = '';
  let todayTheme = 'temptation';
  let settingsCat = 'appearance';

  /* Guided Break / Breathing session state */
  let activeExercise = null;
  let breathInterval = null;
  let breakPhaseIdx = 0;
  let breakPhaseSec = 0;
  let sessionStartMs = Date.now();

  /* ── Helpers ───────────────────────────────────────────────────── */

  function activeTab() {
    return (S.tabs || []).find(t => t.id === S.activeId) || null;
  }

  function workspaceTabs() {
    const ws = (S.settings || {}).activeWorkspace || 'general';
    const matching = (S.tabs || []).filter(t => (t.workspace || 'general') === ws);
    return matching.length ? matching : (S.tabs || []);
  }

  function wallpaperObj() {
    const s = S.settings || {};
    if (s.wallpaper === 'custom' && s.customWallpaper) {
      return { id: 'custom', name: 'Custom', file: s.customWallpaper, mode: s.theme || 'light', custom: true };
    }
    return B.WALLPAPERS.find(w => w.id === s.wallpaper) || B.WALLPAPERS[0];
  }

  function releaseArtifact(kind) {
    return 'Selah-' + kind + '-' + (S.version || '2.0.0') + '.exe';
  }

  function timeLabel(ts) {
    const d = new Date(ts);
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today, ' + hm;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + hm;
  }

  function showToast(text, kind) {
    const el = $('toast');
    el.textContent = text;
    el.className = 'toast ' + (kind || '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  async function call(action, payload) {
    try {
      const res = await api.invoke(action, payload || {});
      if (res && typeof res === 'object' && Array.isArray(res.tabs)) {
        if (action === 'settings:set') lastViewportSig = '';
        applyState(res);
        const protectedKeys = ['guardEnabled','guardLevel','disabledCategories','customAllow','customBlock','allowBypass','blockTrackers'];
        if (action === 'settings:set' && S.settings && S.settings.guardLocked && protectedKeys.some(k => k in (payload.patch || {})) && panelOpen) renderPanel(true);
      }
      return res;
    } catch (err) {
      showToast('Something went wrong: ' + err.message, 'error');
      return null;
    }
  }

  /* ── Theme, Wallpaper & Layout Sync ────────────────────────────── */

  function effectiveTheme(themeSetting) {
    if (themeSetting !== 'auto') return themeSetting || 'light';
    const h = new Date().getHours();
    return (h >= 19 || h < 7) ? 'dark' : 'light';
  }

  function applyVisualSettings() {
    const s = S.settings || {};
    const wall = wallpaperObj();
    const theme = effectiveTheme(s.theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-accent', s.accent || 'sage');
    document.documentElement.setAttribute('data-size', s.fontSize || 'normal');
    document.documentElement.style.setProperty('--blur', (s.glassBlur != null ? s.glassBlur : 22) + 'px');
    document.documentElement.style.setProperty('--glass-op', ((s.glassOpacity != null ? s.glassOpacity : 62) / 100).toFixed(2));

    const bg = $('wallpaper-bg');
    const wallData = window.SelahWallpapers || {};
    const url = wall.custom ? wall.file : (wallData[wall.id] || wall.file);
    bg.style.backgroundImage = 'url("' + url + '")';
  }

  /* Ambient surfaces follow the hour; re-check every 10 minutes. */
  setInterval(() => {
    if ((S.settings || {}).theme === 'auto') applyVisualSettings();
  }, 600000);

  function syncInsets() {
    if (!api.isElectron) return;
    const s = S.settings || {};
    const leftRailW = s.showSidebar !== false ? 58 : 0;
    const popW = railPopover ? 414 : 0;
    const panelW = panelOpen ? ($('panel').offsetWidth + 16) : 0;
    const menuW = menuOpen ? 280 : 0;
    const findH = findOpen ? 48 : 0;
    const suggH = !$('suggestions').hidden ? ($('suggestions').offsetHeight + 12) : 0;
    const modalOpen = !$('modal-backdrop').hidden;

    api.invoke('ui:insets', {
      left: Math.max(leftRailW, popW),
      top: Math.max(findH, suggH),
      right: Math.max(panelW, menuW),
      bottom: 0,
      hideWeb: modalOpen
    });
  }

  function layoutChrome() {
    const t = $('titlebar').offsetHeight;
    const b = $('toolbar').offsetHeight;
    const k = $('bookmarksbar').hidden ? 0 : $('bookmarksbar').offsetHeight;
    const h = t + b + k;
    $('findbar').style.top = (h + 6) + 'px';
    $('menu').style.top = (t + b + 2) + 'px';
    if (S.chromeHeight !== h) {
      S.chromeHeight = h;
      if (api.isElectron) api.invoke('ui:chromeHeight', { height: h });
    }
    syncInsets();
  }

  /* ── Apply State ───────────────────────────────────────────────── */

  function applyState(next) {
    S = Object.assign({}, S, next);
    applyVisualSettings();
    renderWorkspaces();
    renderTabs();
    renderToolbar();
    renderBookmarksBar();
    renderLeftRail();
    renderViewport();
    renderPanel();
    renderRailPopover();
    renderPause();
    layoutChrome();
  }

  /* ── Workspaces & Floating Pill Tabs ───────────────────────────── */

  function renderWorkspaces() {
    const active = (S.settings || {}).activeWorkspace || 'general';
    const list = S.workspaces || B.WORKSPACES;
    $('workspaces').innerHTML = list.map(w =>
      '<button class="ws-btn' + (w.id === active ? ' active' : '') + '" data-ws="' + esc(w.id) + '" title="' + esc(w.name) + ' workspace">' +
        ico(w.icon) + '<span>' + esc(w.name) + '</span>' +
      '</button>'
    ).join('') + '<button class="ws-add" data-act="open-workspace-modal" title="Create workspace" aria-label="Create workspace">' + ico('i-plus') + '</button>';
  }

  function tabBadgeHtml(t) {
    if (t.private) return '<span class="tab-ico private-tab-ico" title="Private tab">' + ico('i-lock') + '</span>';
    if (t.type === 'internal') {
      const m = {
        newtab: 'i-grid', news: 'i-news', extensions: 'i-puzzle',
        today: 'i-verse', blocked: 'i-shield', settings: 'i-settings', about: 'i-info'
      };
      return '<span class="tab-ico">' + ico(m[t.internalName] || 'i-grid') + '</span>';
    }
    const h = G.hostnameOf(t.url).replace(/^www\./, '');
    const ch = (h[0] || 'W').toUpperCase();
    const palette = ['#3d6b57', '#3e6889', '#8e4a3b', '#9a7438', '#6d4c73', '#475569'];
    const c = palette[h.length % palette.length];
    return '<span class="tab-ico badge" style="background:' + c + '">' + esc(ch) + '</span>';
  }

  function renderTabs() {
    const list = workspaceTabs();
    $('tabstrip').innerHTML = list.map(t =>
      '<div class="tab' + (t.active ? ' active' : '') + (t.muted ? ' muted' : '') + '" data-id="' + esc(t.id) + '" role="tab" draggable="true" aria-selected="' + (t.active ? 'true' : 'false') + '" tabindex="' + (t.active ? '0' : '-1') + '" title="' + esc(t.title) + '">' +
        (t.loading ? '<span class="tab-spinner"></span>' : tabBadgeHtml(t)) +
        '<span class="tab-title">' + esc(t.title || 'Start Page') + '</span>' +
        (t.muted ? '<span class="tab-muted" title="Tab muted">M</span>' : '') +
        '<button class="tab-close" data-close="' + esc(t.id) + '" title="Close tab" aria-label="Close ' + esc(t.title || 'tab') + '">' + ico('i-close') + '</button>' +
      '</div>'
    ).join('');
  }

  /* ── Unified Omnibox Toolbar ───────────────────────────────────── */

  function renderToolbar() {
    const t = activeTab();
    const web = t && t.type === 'web';
    const s = S.settings || {};

    $('nav-back').disabled = !t || !t.canBack;
    $('nav-forward').disabled = !t || !t.canForward;
    $('nav-reload').innerHTML = ico(t && t.loading ? 'i-stop' : 'i-reload');
    $('nav-reload').title = t && t.loading ? 'Stop (Esc)' : 'Reload (Ctrl+R)';

    const addr = $('address');
    if (document.activeElement !== addr) {
      addr.value = t ? (t.internalName === 'newtab' ? '' : (t.internalName === 'reader' && t.readerData ? t.readerData.url : t.url)) : '';
    }

    const shield = $('addr-shield');
    shield.classList.toggle('off', s.guardEnabled === false);
    shield.classList.toggle('held', Boolean(t && t.blockedInfo));
    let secure = false;
    try { secure = Boolean(web && new URL(t.url).protocol === 'https:'); } catch (e) {}
    shield.classList.toggle('secure', secure);
    shield.classList.toggle('insecure', Boolean(web && !secure));
    shield.innerHTML = t && t.blockedInfo ? ico('i-shield') : (web ? ico(secure ? 'i-lock' : 'i-info') : ico(s.guardEnabled !== false ? 'i-shield' : 'i-shield-off'));
    shield.title = web
      ? (secure ? 'Connection is encrypted · Click for site information' : 'Connection is not encrypted · Click for site information')
      : (s.guardEnabled !== false ? 'Pure Web Guard active (' + (s.guardLevel || 'balanced') + ') · Click for protection settings' : 'Pure Web Guard is off');
    $('private-pill').hidden = !(t && t.private);

    const zp = $('zoom-pill');
    const zoom = t && t.zoom ? Math.round(t.zoom * 100) : 100;
    zp.hidden = zoom === 100;
    zp.textContent = zoom + '%';

    const isBookmarked = web && (S.bookmarks || []).some(b => b.url === t.url);
    $('addr-star').classList.toggle('on', isBookmarked);

    /* Pinned extension chips in omnibox — clear labels, not cryptic badges */
    const pinned = (S.extensions || []).filter(e => e.installed && e.pinned);
    $('pinned-exts').innerHTML = pinned.map(e =>
      '<button class="ext-chip' + (e.enabled ? '' : ' disabled') + '" style="--chip:' + esc(e.color) + '" data-ext-quick="' + esc(e.id) + '" title="' + esc(e.name) + ' (' + (e.enabled ? 'On' : 'Off') + ')" aria-label="' + esc(e.name) + '">' +
        '<span class="chip-dot" style="background:' + esc(e.color) + '"></span>' + esc(e.shortLabel || e.badge) +
      '</button>'
    ).join('');

    $('btn-extensions').classList.toggle('active', panelOpen === 'extensions');
    $('btn-customize').classList.toggle('active', panelOpen === 'customize');
    $('win-max').innerHTML = ico(S.maximized ? 'i-restore' : 'i-max');
  }

  function renderBookmarksBar() {
    const bar = $('bookmarksbar');
    const show = Boolean((S.settings || {}).showBookmarksBar);
    bar.hidden = !show;
    if (!show) return;
    bar.innerHTML = (S.bookmarks || []).slice(0, 10).map(b =>
      '<button class="bm-item" data-url="' + esc(b.url) + '" title="' + esc(b.url) + '">' +
        '<span class="txt">' + esc(b.title) + '</span>' +
      '</button>'
    ).join('');
  }

  /* ── Floating Left Rail ────────────────────────────────────────── */

  function renderLeftRail() {
    const s = S.settings || {};
    const faith = s.faithMode || 'full';
    $('left-rail').hidden = s.showSidebar === false;
    $('left-rail').classList.toggle('expanded', s.railExpanded === true);
    $('rail-expand').setAttribute('aria-expanded', s.railExpanded === true ? 'true' : 'false');
    const t = activeTab();
    const cur = t && t.internalName;

    /* Faith choices from the first run */
    $('rail-today').hidden = faith !== 'full';
    $('rail-counsel').hidden = faith === 'off';

    $('rail-home').classList.toggle('active', cur === 'newtab' || cur === 'welcome');
    $('rail-news').classList.toggle('active', cur === 'news');
    $('rail-extensions').classList.toggle('active', cur === 'extensions' || panelOpen === 'extensions');
    $('rail-bookmarks').classList.toggle('active', panelOpen === 'bookmarks');
    $('rail-history').classList.toggle('active', panelOpen === 'history');
    $('rail-downloads').classList.toggle('active', panelOpen === 'downloads');
    $('rail-customize').classList.toggle('active', panelOpen === 'customize' || cur === 'settings');
    $('rail-today').classList.toggle('active', cur === 'today');
    $('rail-counsel').classList.toggle('active', cur === 'counsel');
    $('rail-break').classList.toggle('active', railPopover === 'break');
    $('rail-boosts').classList.toggle('active', railPopover === 'boosts' || Sound.getState().playing);
    $('rail-guard').classList.toggle('active', railPopover === 'guard');

    const playing = Sound.getState().playing;
    $('eq-bars').hidden = !playing;
    updateBreakMeter();
  }

  function updateBreakMeter() {
    const interval = ((S.settings || {}).breakIntervalMinutes || 60) * 60000;
    const elapsed = Date.now() - sessionStartMs;
    const barsLeft = elapsed > interval ? 1 : (elapsed > interval * 0.55 ? 2 : 3);
    const meter = $('break-meter');
    if (!meter) return;
    Array.prototype.forEach.call(meter.children, (el, idx) => {
      el.classList.toggle('low', idx >= barsLeft);
    });
  }
  setInterval(updateBreakMeter, 30000);

  /* ── Viewport Routing ──────────────────────────────────────────── */

  function renderViewport() {
    const t = activeTab();
    const isElectronWeb = api.isElectron && t && t.type === 'web';
    $('viewport').dataset.mode = isElectronWeb ? 'web' : 'internal';

    const s = S.settings || {};
    const sig = [
      t ? t.id : 'none', t ? t.url : '', t ? t.internalName : '',
      t && t.blockedInfo ? t.blockedInfo.url : '',
      t && t.errorInfo ? t.errorInfo.code : '',
      t && t.readerData ? t.readerData.blocks.length + ':' + t.readerData.url : '',
      startVerseSeed, newsCategory, newsQuery, newsItems.length, newsLoading,
      extTab, extQuery, JSON.stringify((S.extensions || []).map(e => [e.id, e.installed, e.enabled, e.pinned])),
      JSON.stringify((S.speedDial || []).map(d => d.id)),
      todayTheme, settingsCat, s.theme, s.wallpaper, s.accent, s.fontSize,
      s.showQuoteOnStart, s.showSpeedDial, s.showNewsOnStart, s.showClock,
      s.guardEnabled, s.guardLevel, s.guardLocked, s.allowBypass, (S.stats || {}).blockedToday,
      s.faithMode, s.railExpanded, welcomeStep,
      t ? (t.reloadSeq || 0) : 0,
      t ? Boolean(t.private) : false,
      Sound.getState().playing, (S.journal || []).length, JSON.stringify(S.readingPlan || {}),
      isElectronWeb ? 'web' : 'page'
    ].join('|');

    if (sig === lastViewportSig) return;
    lastViewportSig = sig;

    const pages = ['newtab','welcome','news','extensions','today','counsel','reader','blocked','pdf','settings','about','error','loading'];
    pages.forEach(p => { $('page-' + p).hidden = true; });
    if (isElectronWeb) return;

    let name = t ? (t.internalName || 'newtab') : 'newtab';
    if (!api.isElectron && t && t.type === 'web') name = 'loading';
    if (pages.indexOf(name) < 0) name = 'newtab';

    $('page-' + name).hidden = false;
    if (name === 'newtab') renderStartPage();
    else if (name === 'welcome') renderWelcomePage();
    else if (name === 'news') renderNewsPage();
    else if (name === 'extensions') renderExtensionsPage();
    else if (name === 'today') renderTodayPage();
    else if (name === 'counsel') renderCounselPage(t);
    else if (name === 'reader') renderReaderPage(t);
    else if (name === 'blocked') renderBlockedPage(t);
    else if (name === 'pdf' && window.SelahPdf) window.SelahPdf.render();
    else if (name === 'settings') renderSettingsPage();
    else if (name === 'about') renderAboutPage();
    else if (name === 'error') renderErrorPage(t);
    else if (name === 'loading') renderWebMock(t);
  }

  /* ── 1. Start Page ─────────────────────────────────────────────── */

  function isExtOn(id) {
    return (S.extensions || []).some(e => e.id === id && e.installed && e.enabled);
  }

  function todaysReadingPlan() {
    const day = D.dayNumber();
    const otBooks = ['Genesis','Exodus','Psalms','Proverbs','Isaiah','Jeremiah','Daniel','Nehemiah'];
    const ntBooks = ['Matthew','Mark','Luke','John','Acts','Romans','Ephesians','Philippians','James'];
    return [
      { slot: 'ot', label: otBooks[day % otBooks.length] + ' ' + ((day % 28) + 1) },
      { slot: 'ps', label: 'Psalm ' + ((day % 150) + 1) },
      { slot: 'nt', label: ntBooks[day % ntBooks.length] + ' ' + ((day % 16) + 1) }
    ];
  }

  function hourGreeting() {
    const h = new Date().getHours();
    if (h < 12) return { hour: 'Morning', line: 'His mercies are new every morning.' };
    if (h < 17) return { hour: 'Midday',  line: 'Walk in the light while ye have the light.' };
    return { hour: 'Evening', line: 'Return unto thy rest, O my soul.' };
  }

  function ringPrayerBell() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const c = new AC();
        const now = c.currentTime;
        [528, 792].forEach((freq, i) => {
          const osc = c.createOscillator();
          const g = c.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(i === 0 ? 0.14 : 0.06, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
          osc.connect(g); g.connect(c.destination);
          osc.start(now); osc.stop(now + 2.5);
        });
      }
    } catch (e) {}
    showToast('Prayer Bell — Pause for 30 seconds and give thanks.', 'guard');
  }

  function renderStartPage() {
    const s = S.settings || {};
    const faith = s.faithMode || 'full';
    const startTab = activeTab();
    const isPrivate = Boolean(startTab && startTab.private);
    if (!startVerse) startVerse = D.verseOfDay();
    const dials = S.speedDial || [];
    const now = new Date();
    const clockStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const dateStr = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    const lightPaper = wallpaperObj().mode === 'light' && s.theme !== 'dark';
    const greet = hourGreeting();
    const snd = Sound.getState();
    const planOn = isExtOn('reading-plan');
    const planDone = Object.values((S.readingPlan || {})[D.dateKey()] || {}).filter(Boolean).length;

    const newsPreview = newsItems.slice(0, 6);

    $('page-newtab').innerHTML =
      '<div class="start-hero">' +
        (s.showClock ? '<div class="start-clock' + (lightPaper ? ' dark-ink' : '') + '"><div class="time" id="live-clock">' + clockStr + '</div><div class="date">' + esc(dateStr) + '</div></div>' : '') +

        '<div class="start-center">' +
          (isPrivate ? '<div class="private-note">' + ico('i-lock') + '<span><strong>Private tab</strong> · this tab is not saved to Selah history; websites and your network provider may still see your connection.</span><button class="pill-btn glass sm" data-act="private-exit">Exit private browsing</button></div>' : '') +
          '<div class="sanctuary-greeting' + (lightPaper ? ' dark-ink' : '') + '">' +
            '<div class="hour-kicker">' + esc(greet.hour) + ' · Selah</div>' +
            '<div class="hour-line">' + esc(greet.line) + '</div>' +
          '</div>' +

          '<form class="start-search" id="start-search-form">' +
            '<span class="s-icon">' + ico('i-search') + '</span>' +
            '<input id="start-search-input" type="text" placeholder="Search or enter an address" autocomplete="off" spellcheck="false">' +
            '<select class="engine-select" data-setting="searchEngine" title="Safe search engine">' +
              [['duckduckgo','DuckDuckGo'],['brave','Brave'],['google','Google'],['bing','Bing'],['startpage','Startpage']].map(e =>
                '<option value="' + e[0] + '"' + ((s.searchEngine || 'duckduckgo') === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'
              ).join('') +
            '</select>' +
            (faith !== 'off' ? '<button type="button" class="scripture-chip" data-act="search-scripture" title="Search Scripture (KJV)">' + ico('i-verse') + ' Scripture</button>' : '') +
          '</form>' +

          (s.showSpeedDial !== false ?
            '<div class="dial-row">' +
              dials.map(d =>
                '<div class="dial-item" data-url="' + esc(d.url) + '" title="' + esc(d.title + ' — ' + d.url) + '">' +
                  '<button class="dial-remove" data-sd-remove="' + esc(d.id) + '" title="Remove">' + ico('i-close') + '</button>' +
                  '<button class="dial-circle" data-url="' + esc(d.url) + '">' +
                    '<span class="dial-badge" style="background:' + esc(d.color || '#3d6b57') + '">' + esc(d.glyph || 'W') + '</span>' +
                  '</button>' +
                  '<span class="dial-label' + (lightPaper ? ' dark-ink' : '') + '">' + esc(d.title) + '</span>' +
                '</div>'
              ).join('') +
              '<div class="dial-item add">' +
                '<button class="dial-circle" data-act="open-add-dial" title="Add shortcut">' + ico('i-plus') + '</button>' +
                '<span class="dial-label' + (lightPaper ? ' dark-ink' : '') + '">Add</span>' +
              '</div>' +
            '</div>' : '') +

          '<div class="sanctuary-strip">' +
            '<button class="sanc-chip" data-rail="guard">' +
              '<span class="sanc-dot' + (s.guardEnabled === false ? ' off' : '') + '"></span>' +
              '<span>Guard: ' + (s.guardEnabled === false ? 'Off' : esc((s.guardLevel || 'balanced')[0].toUpperCase() + (s.guardLevel || 'balanced').slice(1))) + ' · ' + ((S.stats || {}).blockedToday || 0) + ' held</span>' +
            '</button>' +
            '<button class="sanc-chip" data-act="open-counsel"' + (faith === 'off' ? ' hidden' : '') + '>' +
              ico('i-leaf') +
              '<span>Talk it through</span>' +
            '</button>' +
            '<button class="sanc-chip" data-act="quick-sound">' +
              '<span class="sanc-dot' + (snd.playing ? ' live' : ' off') + '"></span>' +
              ico('i-waves') +
              '<span>' + (snd.playing && snd.preset ? esc(snd.preset.name) + ' · Pause' : 'Play Still Waters') + '</span>' +
            '</button>' +
            (faith !== 'off' ? '<button class="sanc-chip" data-act="open-today">' +
              ico('i-verse') +
              '<span>' + (planOn ? ('Bible Plan · ' + planDone + '/3 today') : esc(D.verseOfDay().ref + ' · Counsel')) + '</span>' +
            '</button>' : '') +
          '</div>' +
        '</div>' +

        (s.showQuoteOnStart !== false && faith === 'full' ?
          '<div class="start-quote-bar">' +
            '<div class="quote-line">“' + esc(startVerse.text) + '”</div>' +
            '<div class="quote-meta">' +
              '<span>' + esc(startVerse.ref) + ' · KJV</span>' +
              '<span class="quote-tools">' +
                '<button class="qt-btn" data-act="shuffle-verse" title="Another verse">' + ico('i-shuffle') + ' Shuffle</button>' +
                '<button class="qt-btn" data-act="open-today" title="Read today\'s life advice">' + ico('i-verse') + ' Life advice</button>' +
                '<button class="qt-btn" data-act="copy-verse" title="Copy verse">' + ico('i-copy') + '</button>' +
              '</span>' +
            '</div>' +
          '</div>' : '') +

        '<div class="start-corner-pills">' +
          (!api.isElectron ? '<button class="start-corner-btn" data-act="open-download-exe">' + ico('i-download') + ' Get Selah for Windows</button>' : '') +
          (s.showNewsOnStart !== false ? '<button class="start-corner-btn" data-act="scroll-news">' + ico('i-news') + (faith === 'full' ? ' News & Faith Feed' : ' News feed') + '</button>' : '') +
        '</div>' +
      '</div>' +

      (s.showNewsOnStart !== false ?
        '<div class="start-discover" id="start-discover">' +
          '<div class="section-bar">' +
            '<h2>' + (faith === 'full' ? 'Calm News & Daily Faith' : 'Calm News') + '</h2>' +
            '<div class="btn-row">' +
              '<button class="pill-btn glass sm" data-act="refresh-news">' + ico('i-reload') + (newsLoading ? ' Refreshing…' : ' Refresh') + '</button>' +
              '<button class="pill-btn sm" data-act="open-news">Open Full News ' + ico('i-arrow-right') + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="news-grid">' + newsPreview.map(newsCardHtml).join('') + '</div>' +
        '</div>' : '');

    /* News is opt-in: only fetch when the feed is actually shown on the page. */
    if (s.showNewsOnStart && !newsItems.length && !newsLoading) refreshNews(false);
  }

  /* ── 2. FULL NEWS FEED (selah://news) ──────────────────────────── */

  function newsCardHtml(item) {
    return '<article class="news-card' + (item.featured ? ' featured' : '') + '" data-news-open="' + esc(item.id) + '" style="cursor:pointer">' +
      '<div class="news-top">' +
        '<span class="news-cat" style="background:' + esc(item.accent || '#3d6b57') + '">' + esc(item.category) + '</span>' +
        '<span>' + esc(item.source) + '</span>' +
        '<span>· ' + esc(item.time) + '</span>' +
      '</div>' +
      '<h3>' + esc(item.title) + '</h3>' +
      '<p>' + esc(item.summary) + '</p>' +
      '<div class="news-foot">' +
        '<span>' + esc(item.readTime || '3 min read') + '</span>' +
        '<span class="btn-row">' +
          '<button class="pill-btn ghost sm" data-news-save="' + esc(item.id) + '" title="Bookmark story">' + ico('i-star') + '</button>' +
          '<button class="pill-btn glass sm" data-news-open="' + esc(item.id) + '">Read</button>' +
        '</span>' +
      '</div>' +
    '</article>';
  }

  function newsGridHtml() {
    const filtered = newsItems.filter(n => {
      const catOk = newsCategory === 'All' || n.category === newsCategory;
      const q = newsQuery.trim().toLowerCase();
      const qOk = !q || n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q) || n.source.toLowerCase().includes(q);
      return catOk && qOk;
    });
    return filtered.length
      ? filtered.map(newsCardHtml).join('')
      : '<div class="glass-card empty" style="grid-column:1/-1">' + ico('i-news') + 'No stories match that filter.</div>';
  }

  function renderNewsPage() {
    if (!newsItems.length && !newsLoading) refreshNews(false);
    $('page-news').innerHTML =
      '<div class="page-shell">' +
        '<div class="page-header-glass">' +
          '<div><h1>News & Faith Feed</h1><p>Unhurried journalism, Christian living, and good news — filtered by Pure Web Guard.</p></div>' +
          '<div class="btn-row">' +
            '<input class="text-input" id="news-search" placeholder="Filter stories…" value="' + esc(newsQuery) + '" style="width:200px">' +
            '<button class="pill-btn glass sm" data-act="refresh-news">' + ico('i-reload') + (newsLoading ? ' Refreshing…' : ' Refresh Live RSS') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="chip-row">' +
          B.NEWS_CATEGORIES.map(c => '<button class="chip' + (newsCategory === c ? ' active' : '') + '" data-news-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') +
        '</div>' +
        '<div class="news-grid" id="news-grid">' + newsGridHtml() + '</div>' +
      '</div>';
  }

  /* ── 3. EXTENSIONS MANAGER (selah://extensions) ────────────────── */

  function extGridHtml() {
    const all = S.extensions || [];
    const list = all.filter(e => {
      const tabOk = extTab === 'installed' ? e.installed : !e.installed;
      const q = extQuery.trim().toLowerCase();
      const qOk = !q || e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q);
      return tabOk && qOk;
    });
    if (!list.length) return '<div class="glass-card empty" style="grid-column:1/-1">' + ico('i-puzzle') + 'No extensions match that search.</div>';
    return list.map(e =>
      '<div class="ext-card">' +
        '<div class="ext-card-head">' +
          '<div class="ext-badge" style="background:' + esc(e.color || '#3d6b57') + '">' + esc(e.badge) + '</div>' +
          '<div class="ext-meta">' +
            '<h3>' + esc(e.name) + ' <span class="ext-ver">v' + esc(e.version) + '</span></h3>' +
            '<div class="ext-author">' + esc(e.author) + ' · ' + esc(e.category) + '</div>' +
          '</div>' +
          (e.installed ? '<label class="toggle"><input type="checkbox" data-ext-toggle="' + esc(e.id) + '"' + (e.enabled ? ' checked' : '') + '><span></span></label>' : '') +
        '</div>' +
        '<p class="ext-desc">' + esc(e.description) + '</p>' +
        (e.permissions && e.permissions.length
          ? '<p class="ext-permissions"><strong>Manifest access:</strong> ' + esc(e.permissions.slice(0, 10).join(', ')) + (e.permissions.length > 10 ? ', …' : '') + '</p>'
          : '') +
        (e.loadError ? '<p class="ext-load-error">Could not load: ' + esc(e.loadError) + '</p>' : '') +
        '<div class="ext-foot">' +
          (e.installed
            ? '<div class="btn-row">' +
                '<button class="pill-btn ghost sm" data-ext-pin="' + esc(e.id) + '">' + ico('i-pin') + (e.pinned ? ' Unpin' : ' Pin') + '</button>' +
                (e.id === 'prayer-bell' && e.enabled ? '<button class="pill-btn glass sm" data-act="ring-bell">Ring chime</button>' : '') +
              '</div>' +
              (e.builtIn
                ? '<span style="font-size:11px;color:var(--muted)">Core module</span>'
                : '<button class="pill-btn ghost sm" data-ext-remove="' + esc(e.id) + '">Remove</button>')
            : '<span style="font-size:11px;color:var(--muted)">Free · On-device</span>' +
              '<button class="pill-btn sm" data-ext-install="' + esc(e.id) + '">Add to Selah</button>') +
        '</div>' +
      '</div>'
    ).join('');
  }

  function renderExtensionsPage() {
    const all = S.extensions || [];
    const activeCount = all.filter(e => e.installed && e.enabled).length;

    $('page-extensions').innerHTML =
      '<div class="page-shell">' +
        '<div class="page-header-glass">' +
          '<div><h1>Extensions</h1><p>' + activeCount + ' active add-ons · Selah features and user-loaded unpacked Chromium extensions.</p></div>' +
          '<div class="btn-row">' +
            '<input class="text-input" id="ext-search" placeholder="Search extensions…" value="' + esc(extQuery) + '" style="width:190px">' +
            '<button class="pill-btn glass sm" data-act="load-unpacked">' + ico('i-folder') + ' Load unpacked extension folder…</button>' +
          '</div>' +
        '</div>' +
        '<div class="chip-row">' +
          '<button class="chip' + (extTab === 'installed' ? ' active' : '') + '" data-ext-tab="installed">Installed (' + all.filter(e => e.installed).length + ')</button>' +
          '<button class="chip' + (extTab === 'available' ? ' active' : '') + '" data-ext-tab="available">Selah Add-ons (' + all.filter(e => !e.installed).length + ')</button>' +
        '</div>' +
        '<p class="extension-note">Selah Add-ons are first-party browser features, not a Chrome Web Store catalogue. Unpacked Chromium extensions run only against the subset of extension APIs Electron supports; packed .crx installation and full Chrome compatibility are not supported. Review permissions before loading an extension.</p>' +
        '<div class="ext-grid" id="ext-grid">' + extGridHtml() + '</div>' +
      '</div>';
  }

  /* ── 4. DAILY COUNSEL (selah://today) ──────────────────────────── */

  function renderTodayPage() {
    const v = D.verseOfDay();
    const a = D.adviceOfDay();
    const pick = D.pickForTheme(todayTheme, todayTheme + D.dateKey());

    $('page-today').innerHTML =
      '<div class="page-shell">' +
        '<div class="glass-card today-hero-card">' +
          '<div class="kicker">Today\'s Scripture &amp; Life Counsel</div>' +
          '<blockquote class="scripture-quote">“' + esc(v.text) + '”</blockquote>' +
          '<div class="scripture-ref">' + esc(v.ref) + ' · King James Version</div>' +
          '<div class="advice-box">' +
            '<div><h3>' + esc(a.title) + '</h3><p>' + esc(a.body) + '</p></div>' +
            '<div class="practice-card"><strong>Today\'s Practice</strong><span>' + esc(a.practice) + '</span></div>' +
          '</div>' +
          '<div class="btn-row" style="margin-top:20px">' +
            '<button class="pill-btn sm" data-start-exercise="breath-prayer">' + ico('i-break') + ' Start Breath Prayer (3 min)</button>' +
            '<button class="pill-btn glass sm" data-start-exercise="temptation-reset">' + ico('i-shield') + ' Temptation Reset</button>' +
            '<button class="pill-btn glass sm" data-act="open-counsel">' + ico('i-leaf') + ' Talk it through</button>' +
          '</div>' +
        '</div>' +

        '<div class="glass-card today-hero-card">' +
          '<div class="kicker">Whatever you are facing right now</div>' +
          '<div class="chip-row" style="margin-top:14px">' +
            D.themeKeys.map(k => '<button class="chip' + (todayTheme === k ? ' active' : '') + '" data-theme-chip="' + esc(k) + '">' + esc(D.THEMES[k].label) + '</button>').join('') +
          '</div>' +
          '<blockquote class="scripture-quote" style="font-size:21px">“' + esc(pick.verse.text) + '”</blockquote>' +
          '<div class="scripture-ref">' + esc(pick.verse.ref) + ' · KJV</div>' +
          '<div class="advice-box">' +
            '<div><h3>' + esc(pick.advice.title) + '</h3><p>' + esc(pick.advice.body) + '</p></div>' +
            '<div class="practice-card"><strong>Action Step</strong><span>' + esc(pick.advice.practice) + '</span></div>' +
          '</div>' +
        '</div>' +

        (isExtOn('reading-plan') ? (function () {
          const dk = D.dateKey();
          const done = (S.readingPlan || {})[dk] || {};
          const slots = todaysReadingPlan();
          return '<div class="glass-card today-hero-card">' +
            '<div class="kicker">Extension · One-Year Bible Plan</div>' +
            '<h3 style="margin:8px 0 4px">Today\'s Three Readings</h3>' +
            '<div class="plan-grid">' +
              slots.map(sl =>
                '<button class="plan-item' + (done[sl.slot] ? ' done' : '') + '" data-plan-toggle="' + esc(sl.slot) + '">' +
                  '<span class="plan-box">' + (done[sl.slot] ? '✓' : '') + '</span>' +
                  '<span>' + esc(sl.label) + '</span>' +
                '</button>'
              ).join('') +
            '</div>' +
          '</div>';
        })() : '') +

        (isExtOn('accountability-log') ? (function () {
          const entries = S.journal || [];
          return '<div class="glass-card today-hero-card">' +
            '<div class="kicker">Extension · Private Reflection Journal</div>' +
            '<h3 style="margin:8px 0 10px">Gratitude, struggles &amp; honest check-in (stored only on this device)</h3>' +
            '<form id="journal-form" class="btn-row">' +
              '<input class="text-input" id="journal-input" placeholder="Write a private reflection or victory…" style="flex:1" required>' +
              '<button type="submit" class="pill-btn sm">Save note</button>' +
            '</form>' +
            (entries.length ? entries.slice(0, 10).map(j =>
              '<div class="journal-item"><div><div style="font-size:13px">' + esc(j.text) + '</div><div style="font-size:11px;color:var(--muted);margin-top:3px">' + esc(timeLabel(j.at)) + '</div></div>' +
              '<button class="omni-btn" data-journal-del="' + esc(j.id) + '" title="Delete">' + ico('i-close') + '</button></div>'
            ).join('') : '<p style="font-size:12px;color:var(--muted);margin-top:10px">No entries yet.</p>') +
          '</div>';
        })() : '') +
      '</div>';
  }

  /* ── SELAH COUNSEL (selah://counsel) — private, on-device advisor ── */

  function counselPrefill(t) {
    const info = t && t.blockedInfo;
    if (!info) return '';
    return ({ adult: 'I keep going back to porn and I hate it',
      gambling: 'I cannot stop betting money',
      substances: 'Drinking and drugs are running my life',
      occult: 'I have been into horoscopes and the occult',
      hatred: 'I am full of hate and I do not know what to do',
      piracy: 'I keep downloading things I should not',
      scams: 'I keep falling for get-rich schemes',
      custom: 'There is a habit I cannot shake' })[info.category] || '';
  }

  function counselBubbleHtml(msg) {
    if (msg.who === 'you') {
      return '<div class="c-msg you"><span>' + esc(msg.text) + '</span></div>';
    }
    if (msg.cloudPending) {
      return '<div class="c-msg counsel"><div class="c-opener" style="opacity:.6">' + esc(msg.text) + '</div></div>';
    }
    const d = msg.data || {};
    let html = '<div class="c-msg counsel"><div class="c-opener">' + esc(msg.text) + '</div>';
    if (d.cloud) {
      html += '<div class="kicker" style="font-size:9.5px;margin-bottom:4px">Cloud AI · your key · not stored</div>';
    }
    if (d.verse) {
      html += '<blockquote class="c-verse">“' + esc(d.verse.text) + '”</blockquote>' +
        '<div class="c-ref">' + esc(d.verse.ref) + ' · KJV</div>';
    }
    if (d.advice) {
      html += '<p class="c-advice">' + esc(d.advice.title) + '. ' + esc(d.advice.body) + '</p>';
    }
    if (d.steps && d.steps.length) {
      html += '<div class="c-steps"><strong>Do this next</strong><ol>' +
        d.steps.map(st => '<li>' + esc(st) + '</li>').join('') + '</ol></div>';
    }
    if (d.crisisNote) {
      html += '<div class="c-crisis">' + esc(d.crisisNote) + '</div>';
    }
    if (d && !d.crisis && (d.opener || d.cloud)) {
      html += '<div class="c-tools">' +
        '<button class="pill-btn ghost sm" data-act="counsel-again">Another angle</button>' +
        '<button class="pill-btn ghost sm" data-act="counsel-today">Open Daily Counsel</button>' +
      '</div>';
    }
    html += '</div>';
    return html;
  }

  function counselMode() {
    const s = S.settings || {};
    if (s.faithMode === 'off' && !s.aiEnabled) return 'none';
    return (s.aiEnabled && s.aiApiKey && s.aiBaseUrl) ? 'cloud' : 'ondevice';
  }

  function renderCounselPage(t) {
    const s = S.settings || {};
    const prefill = counselPrefill(t);
    const mode = counselMode();
    if (!counselThread.length) {
      if (prefill) {
        const data = C.reply(prefill, 0, { country: userCountry() });
        counselThread.push({ who: 'you', text: prefill });
        counselThread.push({ who: 'counsel', text: data.opener, data: data });
        if (!data.crisis) call('verse:read');
      } else {
        counselThread.push({
          who: 'counsel',
          text: mode === 'cloud'
            ? 'I am Selah Counsel in cloud mode — with your own provider key, your words go straight from this device to that provider and nowhere else; nothing is kept on any Selah side. Ask away.'
            : 'I am Selah Counsel — a small, private advisor that lives inside this browser. Nothing you write leaves this device, because there is nothing to send it to. Tell me what you are carrying tonight, in your own words.',
          data: null
        });
      }
    }

    const headKicker = 'Selah Counsel · ' + (mode === 'cloud' ? 'Cloud AI (your key)' : 'On-device');
    const privacyBadge = mode === 'cloud'
      ? '<span class="counsel-privacy">' + ico('i-external') + ' Goes to your provider only · not stored</span>'
      : '<span class="counsel-privacy">' + ico('i-lock') + ' Never leaves this device</span>';
    const crisisCountries = [['', 'Helplines: auto (device language)'], ['US', 'United States — 988'], ['GB', 'United Kingdom — Samaritans'], ['FR', 'France — 3114'], ['CM', 'Cameroon — 1511'], ['XX', 'Other country — generic guidance']];
    const countrySelect = '<select class="engine-select" id="crisis-country" title="Which country\u2019s crisis lines to show" aria-label="Crisis helpline country">' +
      crisisCountries.map(c => '<option value="' + c[0] + '"' + ((s.crisisCountry || '') === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') +
      '</select>';

    $('page-counsel').innerHTML =
      '<div class="page-shell counsel-shell">' +
        '<div class="glass-card counsel-card">' +
          '<div class="counsel-head">' +
            '<div><div class="kicker">' + headKicker + '</div>' +
            '<h1 style="font-family:var(--serif);font-weight:normal;margin:6px 0 0;font-size:24px">Talk it through.</h1></div>' +
            privacyBadge +
          '</div>' +
          '<div class="c-thread" id="c-thread">' +
            counselThread.map(counselBubbleHtml).join('') +
          '</div>' +
          '<form id="counsel-form" class="c-input-row">' +
            '<input id="counsel-input" class="text-input" placeholder="What is going on? e.g. \u201cI keep looking at things I shouldn\u2019t\u201d" autocomplete="off" style="flex:1">' +
            '<button type="submit" class="pill-btn sm">' + ico('i-send') + ' Talk</button>' +
          '</form>' +
          '<p class="c-foot">' + (mode === 'cloud'
            ? 'Cloud mode: your words go directly from this device to the provider you configured (an OpenAI-compatible endpoint) — Selah runs no server and stores nothing. The offline counselor and the urgent-help lines still take over in a crisis.'
            : 'Counsel reads a local list of topics and answers with the King James Bible and practical steps. It is not a person, a pastor, or a therapist — for real weight, talk to a real person. If your words suggest danger, Counsel stops and shows urgent help lines for your country (English, French, and Cameroonian Pidgin are all read) instead of any advice. A normal AI can be switched on in Settings \u2192 AI (it uses your own provider key).') + '</p>' +
          '<div style="margin-top:8px">' + countrySelect + '</div>' +
        '</div>' +
      '</div>';

    const thread = $('c-thread');
    thread.scrollTop = thread.scrollHeight;
    if (counselThread.length === 1 && !prefill) {
      const inp = $('counsel-input');
      if (inp) inp.focus();
    }
  }

  /* Cloud AI turn: send the recent thread to the provider via the main
   * process; on any failure fall back to the offline counselor so the
   * conversation never dead-ends. Crisis wording always wins. */
  async function sendCounselCloud(userText) {
    const country = userCountry();
    const offline = C.reply(userText, counselSalt, { country });
    if (offline.crisis) {
      counselThread.push({ who: 'you', text: userText });
      counselThread.push({ who: 'counsel', text: offline.opener, data: offline });
      lastViewportSig = '';
      renderViewport();
      return;
    }
    counselSalt += 1;
    const history = counselThread.filter(m => m.who === 'you' || (m.data && !m.data.crisis)).slice(-8)
      .map(m => m.who === 'you'
        ? { role: 'user', content: m.text }
        : { role: 'assistant', content: (m.data && m.data.opener ? m.data.opener + ' ' : '') + (m.data && m.data.verse ? ('(' + m.data.verse.ref + ') ') : '') + (m.data && m.data.advice ? m.data.advice.title : '') });
    counselThread.push({ who: 'you', text: userText });
    const thinkingId = 'cloud-' + Date.now();
    counselThread.push({ who: 'counsel', text: 'Thinking\u2026', data: null, cloudPending: true });
    lastViewportSig = '';
    renderViewport();
    const res = await call('ai:chat', { messages: history.concat([{ role: 'user', content: userText }]) });
    const idx = counselThread.findIndex(m => m.cloudPending);
    if (idx >= 0) counselThread.splice(idx, 1);
    if (res && res.text) {
      counselThread.push({ who: 'counsel', text: res.text, data: { cloud: true } });
    } else {
      counselThread.push({ who: 'counsel', text: offline.opener, data: offline });
      showToast(!res || res.error === 'disabled' ? 'Cloud AI is off — answered on-device' : 'Cloud AI unreachable — answered on-device', 'info');
    }
    lastViewportSig = '';
    renderViewport();
  }

  function userCountry() {
    const s = S.settings || {};
    if (s.crisisCountry) return s.crisisCountry === 'XX' ? '' : s.crisisCountry;
    const m = String(navigator.language || '').match(/-([A-Za-z]{2})$/);
    return m ? m[1].toUpperCase() : '';
  }

  function sendCounsel(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;
    if (counselMode() === 'cloud') { sendCounselCloud(text); return; }
    counselSalt += 1;
    const data = C.reply(text, counselSalt, { country: userCountry() });
    counselThread.push({ who: 'you', text: text });
    counselThread.push({ who: 'counsel', text: data.opener, data: data });
    if (!data.crisis) call('verse:read');
    lastViewportSig = '';
    renderViewport();
  }

  function renderReaderPage(t) {
    const data = (t && t.readerData) || {};
    const allowedTags = new Set(['h1','h2','h3','p','blockquote','li']);
    const blocks = (data.blocks || []).filter(b => allowedTags.has(b.tag));
    $('page-reader').innerHTML =
      '<div class="page-shell reader-shell">' +
        '<div class="reader-toolbar"><div><div class="eyebrow">Reader view</div><h1>' + esc(data.title || t.title || 'Article') + '</h1><div class="reader-url">' + esc(data.url || t.previousUrl || '') + '</div></div>' +
          '<div class="btn-row"><button class="pill-btn glass sm" data-act="reader-original">Open original</button><button class="pill-btn sm" data-act="reader-close">Return to page</button></div>' +
        '</div>' +
        (data.description ? '<p class="reader-deck">' + esc(data.description) + '</p>' : '') +
        '<article class="reader-article">' + blocks.map(b => '<' + b.tag + '>' + esc(b.text) + '</' + b.tag + '>').join('') + '</article>' +
        '<div class="reader-foot">Reader View is an on-device presentation of page text. Images, scripts, forms, and interactive embeds are left in the original page.</div>' +
      '</div>';
  }

  /* ── 4b. FIRST RUN — three steps, news and faith are choices ───── */

  let welcomeStep = 0;

  function renderWelcomePage() {
    const s = S.settings || {};
    const step = Math.max(0, Math.min(2, welcomeStep));
    const dots = '<div class="w-dots">' + [0, 1, 2].map(i =>
      '<span class="w-dot' + (i === step ? ' on' : '') + '"></span>').join('') + '</div>';
    const foot =
      '<div class="w-foot">' + dots +
        '<div class="w-nav">' +
          (step > 0 ? '<button class="pill-btn ghost sm" data-act="welcome-back">Back</button>' : '') +
          '<button class="pill-btn ghost sm" data-act="welcome-skip">Skip — decide later in Settings</button>' +
        '</div>' +
      '</div>';
    let body = '';

    if (step === 0) {
      body =
        '<div class="w-step">' +
          '<div class="w-kicker">Welcome · 1 of 3</div>' +
          '<h1>A quieter browser,<br>set up in three choices.</h1>' +
          '<p class="w-lead">Selah works like the browser you know — tabs, bookmarks, downloads — with two things you decide before you start: whether a calm news feed belongs on your start page, and how much of the faith side you want, if any. Nothing here is sent anywhere; every setting can be changed later in Settings.</p>' +
          '<div class="btn-row w-actions"><button class="pill-btn" data-act="welcome-next">Continue ' + ico('i-arrow-right') + '</button></div>' +
        '</div>';
    } else if (step === 1) {
      body =
        '<div class="w-step">' +
          '<div class="w-kicker">Your news feed · 2 of 3</div>' +
          '<h1>News on the start page?</h1>' +
          '<p class="w-lead">The feed pulls calm, verifiable headlines from the publishers you pick — no algorithms, no autoplay. It can also stay off entirely.</p>' +
          '<div class="w-cards">' +
            '<button class="w-card' + (s.showNewsOnStart !== false ? ' picked' : '') + '" data-wsel="news:show">' +
              '<strong>Show the news feed</strong><span>Headlines and a short faith note on the start page.</span>' +
            '</button>' +
            '<button class="w-card' + (s.showNewsOnStart === false ? ' picked' : '') + '" data-wsel="news:hide">' +
              '<strong>Keep it quiet</strong><span>Start page with search and shortcuts only. News stays one click away in the sidebar.</span>' +
            '</button>' +
          '</div>' +
          '<div class="btn-row w-actions"><button class="pill-btn" data-act="welcome-next">Continue ' + ico('i-arrow-right') + '</button></div>' +
        '</div>';
    } else {
      body =
        '<div class="w-step">' +
          '<div class="w-kicker">Faith features · 3 of 3</div>' +
          '<h1>How much of the faith side?</h1>' +
          '<p class="w-lead">Selah was built with Scripture at its center — but it is your browser, and none of it is required. The on-device Counsel advisor stays private in every mode.</p>' +
          '<div class="w-cards three">' +
            '<button class="w-card' + ((s.faithMode || 'full') === 'full' ? ' picked' : '') + '" data-wsel="faith:full">' +
              '<strong>Everything</strong><span>Daily verse on the start page, Daily Scripture, reading plan, and Counsel.</span>' +
            '</button>' +
            '<button class="w-card' + (s.faithMode === 'counsel' ? ' picked' : '') + '" data-wsel="faith:counsel">' +
              '<strong>Counsel only</strong><span>Skip the verses on screen; keep the private advisor for hard moments.</span>' +
            '</button>' +
            '<button class="w-card' + (s.faithMode === 'off' ? ' picked' : '') + '" data-wsel="faith:off">' +
              '<strong>None — just the browser</strong><span>No Scripture, no verse references anywhere. A plain, quiet browser.</span>' +
            '</button>' +
          '</div>' +
          '<div class="btn-row w-actions"><button class="pill-btn" data-act="welcome-finish">Start browsing ' + ico('i-arrow-right') + '</button></div>' +
        '</div>';
    }

    $('page-welcome').innerHTML =
      '<div class="welcome-wrap"><div class="welcome-card glass-card">' +
        body + foot +
      '</div></div>';
  }

  /* ── 4c. Guard held back page (selah://blocked) ─────────────────── */

  function renderBlockedPage(t) {
    const info = (t && t.blockedInfo) || {};
    const searchBlocked = info.matchedIn === 'search';
    const v = info.verse || D.pickForTheme('temptation', info.url).verse;
    const a = info.categoryAdvice || info.advice || D.pickForTheme('temptation', info.url).advice;

    $('page-blocked').innerHTML =
      '<div class="blocked-wrap">' +
        '<div class="glass-card blocked-glass">' +
          '<div class="kicker">' + (searchBlocked ? 'Search filter · ' : '') + esc(info.label || 'Held back by Pure Web Guard') + '</div>' +
          '<h1>' + (searchBlocked ? 'This search was held back.' : 'Pause before going this way.') + '</h1>' +
          '<div class="blocked-host">' + ico(searchBlocked ? 'i-search' : 'i-lock') + esc(searchBlocked ? ('Search: “' + (info.searchQuery || '') + '”') : (info.host || info.url || '')) + '</div>' +
          '<p style="color:var(--ink-2);line-height:1.65">' + (searchBlocked
            ? 'The search terms matched a category you asked Selah to filter. The search provider was not classified as a harmful site.'
            : esc(info.blurb || 'This destination matched a category in your local Guard list.')) + '</p>' +
          '<blockquote class="scripture-quote" style="font-size:21px">“' + esc(v.text) + '”</blockquote>' +
          '<div class="scripture-ref">' + esc(v.ref) + ' · KJV</div>' +
          '<div class="advice-box" style="grid-template-columns:1fr;gap:14px">' +
            '<div><h3>' + esc(a.title) + '</h3><p>' + esc(a.body) + '</p></div>' +
            '<div class="practice-card"><strong>One concrete step</strong><span>' + esc(a.practice) + '</span></div>' +
          '</div>' +
          '<div class="btn-row" style="margin-top:22px">' +
            '<button class="pill-btn" data-act="blocked-back">' + ico('i-back') + ' Go back safely</button>' +
            '<button class="pill-btn glass" data-start-exercise="temptation-reset">' + ico('i-break') + ' 3-min Temptation Reset</button>' +
            '<button class="pill-btn glass" data-act="open-counsel">' + ico('i-leaf') + ' Talk it through</button>' +
            (searchBlocked
              ? '<span style="font-size:12px;color:var(--muted)">Search filtering is controlled in Guard Settings.</span>'
              : (!((S.settings || {}).guardLocked || (S.settings || {}).allowBypass === false)
                  ? '<button class="pill-btn ghost" data-act="blocked-allow">Allow once (60s)</button>'
                  : '<span style="font-size:12px;color:var(--muted)">Guard PIN Lock is active</span>')) +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ── 6. FULL SETTINGS PAGE (selah://settings) ──────────────────── */

  function renderSettingsPage() {
    const s = S.settings || {};
    const navItems = [
      ['appearance', 'Appearance', 'i-sliders'],
      ['guard',      'Pure Web Guard',         'i-shield'],
      ['privacy',    'Search & Privacy',       'i-lock'],
      ['ai',         'Counsel AI',             'i-leaf'],
      ['data',       'Data & Shortcuts',       'i-settings']
    ];

    let body = '';
    if (settingsCat === 'appearance') {
      body = '<div class="glass-card settings-card"><h2>Wallpapers &amp; Appearance</h2>' + renderCustomizationControls(true) + '</div>';
    } else if (settingsCat === 'guard') {
      body = '<div class="glass-card settings-card"><h2>Pure Web Guard</h2>' + renderGuardControls(true) + '</div>';
    } else if (settingsCat === 'privacy') {
      const engines = S.engines || [{ id: 'duckduckgo', label: 'DuckDuckGo (strict safe search)' }];
      body = '<div class="glass-card settings-card"><h2>Search &amp; Privacy</h2>' +
        selectField('searchEngine', 'Default search engine', engines.map(e => [e.id, e.label]), s.searchEngine || 'duckduckgo', 'Safe search is enforced automatically.') +
        toggleField('blockTrackers', 'Tracker & Ad Filter', 'Blocks known advertising and tracking hosts. Some trackers may not be listed.', s.blockTrackers !== false) +
        toggleField('httpsOnly', 'HTTPS-First Mode', 'Upgrades plain http links to encrypted https whenever available.', s.httpsOnly !== false) +
        toggleField('denyPermissions', 'Block site permission prompts', 'When off, Selah asks before camera, microphone, location, notifications, or screen sharing.', s.denyPermissions !== false) +
        toggleField('restoreSession', 'Restore open tabs on startup', 'Pick up right where you left off across all workspaces.', s.restoreSession !== false) +
        toggleField('checkUpdates', 'Look for updates', 'At most once a day, Selah asks the GitHub releases page whether a newer build exists. No account, no identifiers, no other automatic network request. Turn off for a fully offline browser.', s.checkUpdates !== false) +
        toggleField('clearDataOnExit', 'Clear browsing data on exit', 'When on, quitting Selah wipes cookies, site storage, cache and history — a privacy reset. Settings, bookmarks and downloaded files stay.', s.clearDataOnExit === true) +
      '</div>';
    } else if (settingsCat === 'ai') {
      body = '<div class="glass-card settings-card"><h2>Counsel AI (optional)</h2>' +
        '<p style="color:var(--ink-2);font-size:13.5px;line-height:1.65">The offline counselor needs none of this. Cloud mode adds a normal AI to Counsel using <strong>your own provider key</strong>: your words travel directly from this device to the endpoint you configure — Selah runs no server and stores nothing. Any OpenAI-compatible endpoint works (OpenAI, DeepSeek, Groq, OpenRouter, or a local LM Studio / Ollama server). Crisis wording always gets the urgent-help screen instead of the AI.</p>' +
        toggleField('aiEnabled', 'Enable cloud AI for Counsel', 'Off by default. When on and a key is set, Counsel sends the last few messages to your chosen provider. Nothing else in Selah uses it.', s.aiEnabled === true) +
        '<div class="btn-row" style="margin-top:8px">' +
          '<div style="flex:1;min-width:220px"><label style="font:600 11px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">API base URL (OpenAI-compatible)</label>' +
          '<input class="text-input" style="width:100%" data-setting="aiBaseUrl" value="' + esc(s.aiBaseUrl || 'https://api.openai.com/v1') + '" spellcheck="false"></div>' +
          '<div style="flex:1;min-width:220px"><label style="font:600 11px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">API key (stored on this device only)</label>' +
          '<input class="text-input" style="width:100%" type="password" data-setting="aiApiKey" value="' + esc(s.aiApiKey || '') + '" spellcheck="false" autocomplete="off" placeholder="sk-…"></div>' +
        '</div>' +
        '<div style="margin-top:10px"><label style="font:600 11px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">Model</label>' +
          '<input class="text-input" style="width:280px" data-setting="aiModel" value="' + esc(s.aiModel || 'gpt-4o-mini') + '" spellcheck="false"></div>' +
      '</div>';
    } else {
      const stats = S.stats || {};
      body = '<div class="glass-card settings-card"><h2>Local Stats &amp; Data</h2>' +
        '<div class="stat-grid" style="margin-bottom:16px">' +
          '<div class="stat-box"><b>' + (stats.blockedToday || 0) + '</b><span>Held back today</span></div>' +
          '<div class="stat-box"><b>' + (S.trackerBlocked || 0) + '</b><span>Trackers blocked</span></div>' +
          '<div class="stat-box"><b>' + (stats.versesRead || 0) + '</b><span>Verses read</span></div>' +
        '</div>' +
        '<div class="btn-row">' +
          '<button class="pill-btn glass sm" data-act="history-clear">' + ico('i-trash') + ' Clear history</button>' +
          '<button class="pill-btn glass sm" data-act="clear-all">Reset local data</button>' +
          '<button class="pill-btn ghost sm" data-act="open-about">About Selah</button>' +
        '</div>' +
      '</div>';
    }

    $('page-settings').innerHTML =
      '<div class="page-shell">' +
        '<div class="page-header-glass"><div><h1>Settings</h1><p>Customize every detail of Selah. All preferences stay on your device.</p></div></div>' +
        '<div class="settings-layout">' +
          '<div class="glass-card settings-nav">' +
            navItems.map(n => '<button class="' + (settingsCat === n[0] ? 'active' : '') + '" data-settings-cat="' + n[0] + '">' + ico(n[2]) + '<span>' + n[1] + '</span></button>').join('') +
          '</div>' +
          '<div>' + body + '</div>' +
        '</div>' +
      '</div>';
  }

  /* ── 7. ABOUT, ERROR & PREVIEW WEBMOCK ─────────────────────────── */

  function renderAboutPage() {
    const u = S.updateInfo || {};
    const checked = u.checkedAt ? new Date(u.checkedAt).toLocaleString() : null;
    let updateLine;
    if (!api.isElectron) {
      updateLine = '<p style="color:var(--ink-2);line-height:1.7"><strong>Updates:</strong> update checks apply to the installed desktop app.</p>';
    } else if (u.available) {
      updateLine = '<p style="color:var(--ink-2);line-height:1.7"><strong>Update available:</strong> Selah ' + esc(u.latest || '') + ' is published (you have ' + esc(u.current || '') + '). ' +
        '<button class="pill-btn glass sm" data-act="update-open" style="margin-left:6px">Open the release page</button></p>';
    } else if (checked) {
      updateLine = '<p style="color:var(--ink-2);line-height:1.7"><strong>Updates:</strong> you are up to date (checked ' + esc(checked) + ' against GitHub releases — the only automatic network call Selah makes, and it can be turned off in Settings).</p>';
    } else {
      updateLine = '<p style="color:var(--ink-2);line-height:1.7"><strong>Updates:</strong> not checked yet. Selah checks GitHub releases at most once a day; it can be turned off in Settings.</p>';
    }
    $('page-about').innerHTML =
      '<div class="page-shell" style="max-width:780px">' +
        '<div class="glass-card today-hero-card">' +
          '<div class="kicker">Selah Browser · Version ' + esc(S.version || '2.0.0') + '</div>' +
          '<h1 style="margin:10px 0 8px;font-size:28px">A browser first. Optional faith and focus tools.</h1>' +
          '<p style="color:var(--ink-2);line-height:1.7">Selah is a Chromium desktop browser with ordinary browser tools first: navigation, tabs, workspaces, bookmarks, downloads, printing, history, and extension support. Scripture, soundscapes, and guardrails are optional additions.</p>' +
          '<p style="color:var(--ink-2);line-height:1.7"><strong>Data handling:</strong> Selah does not operate a sync account or analytics service. Bookmarks, local history, settings, and Guard lists are stored on this device. To browse or search, your normal requests go to the website or search provider you choose; live news requests go to the listed publishers. This preview uses a local service to fetch search and article snapshots.</p>' +
          '<p style="color:var(--ink-2);line-height:1.7"><strong>Extensions:</strong> Electron supports only a documented subset of Chrome extension APIs. Selah can load unpacked extension folders after you review their declared permissions; it does not install packed CRX files or promise compatibility with the Chrome Web Store.</p>' +
          '<p style="color:var(--ink-2);line-height:1.7"><strong>Release status:</strong> This is a project preview, not a verified commercial publisher release. The bundled Authenticode signature uses a self-signed certificate and will not establish publisher trust in Windows.</p>' +
          '<p style="color:var(--ink-2);line-height:1.7"><strong>Scripture:</strong> King James Version — public domain in the US. In the UK, rights in the Authorized Version are vested in the Crown (administered by Cambridge University Press), whose policy permits non-commercial use of up to 500 verses with attribution; Selah quotes 182, each marked KJV. Full licences: <strong>Third-Party Notices</strong> in the repository.</p>
          <p style="color:var(--ink-2);line-height:1.7"><strong>Name:</strong> “Selah Browser” is a working title and has not been trademark-cleared. Do not treat this build as an official public product until the publisher identity, domain, and name are confirmed.</p>' +
          updateLine +
          '<div class="btn-row" style="margin-top:18px">' +
            '<button class="pill-btn sm" data-act="open-settings">Open Settings</button>' +
            '<button class="pill-btn glass sm" data-act="open-extensions">Manage Extensions</button>' +
            '<button class="pill-btn ghost sm" data-act="update-check">' + ico('i-reload') + (api.isElectron ? 'Check for updates now' : 'Check for updates (desktop app only)') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function renderErrorPage(t) {
    const e = (t && t.errorInfo) || {};
    $('page-error').innerHTML =
      '<div class="blocked-wrap"><div class="glass-card blocked-glass" style="text-align:center">' +
        '<h1>This page could not be reached.</h1>' +
        '<p style="color:var(--muted)">' + esc(e.description || 'Check your connection or address.') + '</p>' +
        '<div class="blocked-host">' + esc(e.url || '') + '</div>' +
        '<div class="btn-row" style="justify-content:center;margin-top:18px">' +
          '<button class="pill-btn" data-act="retry">Try again</button>' +
          '<button class="pill-btn glass" data-act="open-newtab">Start Page</button>' +
        '</div>' +
      '</div></div>';
  }

  function renderWebMock(t) {
    const host = G.hostnameOf(t.url).replace(/^www\./, '') || 'website';
    const dimmed = isExtOn('evening-dim');
    const reader = isExtOn('clean-reader');
    const shieldOn = isExtOn('selah-shield');
    const activeExts = (S.extensions || []).filter(e => e.installed && e.enabled).map(e => e.name);
    const q = t.searchQuery;
    const isScriptureBang = t.bangKind === 'b';

    /* Instant matching KJV verses when searching Scripture with !b */
    let verseCards = '';
    if (isScriptureBang && q) {
      const low = q.toLowerCase();
      const hits = D.VERSES.filter(v =>
        v.ref.toLowerCase().includes(low) || v.text.toLowerCase().includes(low) || v.theme === low
      ).slice(0, 4);
      if (hits.length) {
        verseCards = '<div style="margin:12px 0 18px">' +
          '<div class="kicker" style="margin-bottom:8px">Scripture Quick Lookup (KJV)</div>' +
          hits.map(v =>
            '<div class="practice-card" style="margin-bottom:8px"><strong>' + esc(v.ref) + '</strong><span style="font-family:var(--serif);font-size:15px">“' + esc(v.text) + '”</span></div>'
          ).join('') +
        '</div>';
      }
    }

    $('page-loading').innerHTML =
      '<div class="page-shell">' +
        '<div class="glass-card webmock' + (dimmed ? ' dimmed' : '') + (reader ? ' reader-narrow' : '') + '">' +
          '<div class="webmock-bar">' +
            '<div><strong>' + esc(q ? ((isScriptureBang ? 'Scripture Search: ' : 'Safe Search: ') + '“' + q + '”') : host) + '</strong><div style="font-size:11.5px;color:var(--muted)">' + esc(t.url) + '</div></div>' +
            '<span class="webmock-chip" id="webmock-status">' + esc(activeExts.length) + ' extensions active</span>' +
          '</div>' +
          verseCards +
          '<div id="live-web-body"><p style="color:var(--muted)">Loading safely…</p></div>' +
          '<div class="btn-row" style="margin-top:20px;padding-top:14px;border-top:1px solid var(--hairline);justify-content:space-between">' +
            '<div class="btn-row">' +
              '<button class="pill-btn glass sm" data-act="open-extensions">' + ico('i-puzzle') + ' Extensions (' + activeExts.length + ' active)</button>' +
              '<button class="pill-btn ghost sm" data-act="open-external-tab">Open original site ' + ico('i-external') + '</button>' +
            '</div>' +
            '<span style="font-size:11.5px;color:var(--muted)">Protected by Pure Web Guard</span>' +
          '</div>' +
        '</div>' +
      '</div>';

    if (q) {
      fetch('/api/search?q=' + encodeURIComponent(isScriptureBang ? (q + ' KJV Bible') : q) + '&engine=' + encodeURIComponent((S.settings || {}).searchEngine || 'duckduckgo'))
        .then(r => r.json())
        .then(data => {
          const box = $('live-web-body');
          if (!box) return;
          if (data.blocked) { call('nav:go', { input: q }); return; }
          const items = data.results || [];
          if (!items.length) {
            box.innerHTML = '<p style="color:var(--muted)">No preview results returned. Click “Open externally” or use the Windows .exe for live Chromium browsing.</p>';
            return;
          }
          box.innerHTML = '<div class="search-res-list">' + items.map(it =>
            '<button class="search-res" data-url="' + esc(it.url) + '">' +
              '<div class="sr-host">' + esc(it.host) + '</div>' +
              '<div class="sr-title">' + esc(it.title) + '</div>' +
              '<p class="sr-snip">' + esc(it.snippet) + '</p>' +
            '</button>'
          ).join('') + '</div>';
        })
        .catch(() => {
          const box = $('live-web-body');
          if (box) box.innerHTML = '<p style="color:var(--muted)">Safe search ready. Open in the Windows .exe or externally to view live results.</p>';
        });
    } else {
      fetch('/api/browse?url=' + encodeURIComponent(t.url))
        .then(r => r.json())
        .then(data => {
          const box = $('live-web-body');
          if (!box) return;
          if (data.blocked) { call('nav:go', { input: t.url }); return; }
          const statusEl = $('webmock-status');
          if (statusEl && shieldOn && data.trackersFound) {
            statusEl.textContent = data.trackersFound + ' trackers blocked · ' + activeExts.length + ' ext on';
          }
          if (data.error || !(data.blocks && data.blocks.length)) {
            box.innerHTML = '<h2 style="margin:0 0 8px">' + esc(data.title || host) + '</h2>' +
              (data.description ? '<p style="color:var(--ink-2);line-height:1.7">' + esc(data.description) + '</p>' : '') +
              '<p style="color:var(--muted);font-size:12.5px">This source did not return a readable article snapshot. Try “Open externally” or use the Windows desktop build (<code>' + esc(releaseArtifact('Setup')) + '</code>) for full Chromium rendering.</p>';
            return;
          }
          const html = '<div class="live-article">' +
            '<h1>' + esc(data.title) + '</h1>' +
            (data.description ? '<p style="font-weight:500;color:var(--ink)">' + esc(data.description) + '</p>' : '') +
            data.blocks.map(b => '<' + b.tag + '>' + esc(b.text) + '</' + b.tag + '>').join('') +
            (data.links && data.links.length
              ? '<div class="live-links">' + data.links.map(l => '<button class="live-link-pill" data-url="' + esc(l.url) + '" title="' + esc(l.url) + '">' + esc(l.label) + '</button>').join('') + '</div>'
              : '') +
          '</div>';
          box.innerHTML = html;
        })
        .catch(() => {
          const box = $('live-web-body');
          if (box) box.innerHTML = '<p style="color:var(--muted)">Could not load preview snapshot. Open in the Windows .exe or externally.</p>';
        });
    }
  }

  /* ── Shared Form Builders ──────────────────────────────────────── */

  function toggleField(key, label, desc, checked) {
    return '<div class="field"><div><div class="field-label">' + label + '</div>' +
      (desc ? '<div class="field-desc">' + desc + '</div>' : '') + '</div>' +
      '<label class="toggle field-control"><input type="checkbox" data-setting="' + key + '"' + (checked ? ' checked' : '') + '><span></span></label></div>';
  }

  function selectField(key, label, options, value, desc) {
    return '<div class="field"><div><div class="field-label">' + label + '</div>' +
      (desc ? '<div class="field-desc">' + desc + '</div>' : '') + '</div>' +
      '<select class="field-control" data-setting="' + key + '">' +
        options.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
      '</select></div>';
  }

  function renderCustomizationControls(full) {
    const s = S.settings || {};
    return '' +
      '<div class="panel-section"><h3>Theme &amp; Text Size</h3>' +
        '<div class="field"><div class="field-label">Appearance</div>' +
          '<div class="segmented">' +
            '<button data-seg="theme" data-value="light" class="' + (s.theme === 'light' ? 'active' : '') + '">Light</button>' +
            '<button data-seg="theme" data-value="dark" class="' + (s.theme === 'dark' ? 'active' : '') + '">Dark</button>' +
            '<button data-seg="theme" data-value="auto" class="' + (s.theme === 'auto' ? 'active' : '') + '" title="Dark from 7pm, light from 7am">Ambient</button>' +
          '</div></div>' +
        '<div class="field"><div class="field-label">Text size</div>' +
          '<div class="segmented">' +
            '<button data-seg="fontSize" data-value="small" class="' + (s.fontSize === 'small' ? 'active' : '') + '">Compact</button>' +
            '<button data-seg="fontSize" data-value="normal" class="' + ((s.fontSize || 'normal') === 'normal' ? 'active' : '') + '">Standard</button>' +
            '<button data-seg="fontSize" data-value="large" class="' + (s.fontSize === 'large' ? 'active' : '') + '">Large</button>' +
          '</div></div>' +
      '</div>' +

      '<div class="panel-section"><h3>Wallpaper</h3>' +
        '<div class="wall-grid">' +
          B.WALLPAPERS.map(w =>
            '<button class="wall-thumb' + (s.wallpaper === w.id ? ' active' : '') + '" data-wall="' + esc(w.id) + '" style="background-image:url(\'' + esc((window.SelahWallpapers || {})[w.id] || w.file) + '\')"><span>' + esc(w.name) + '</span></button>'
          ).join('') +
          '<button class="wall-thumb upload' + (s.wallpaper === 'custom' ? ' active' : '') + '" data-act="pick-wallpaper">' + ico('i-image') + '<span>Custom…</span></button>' +
        '</div>' +
      '</div>' +

      '<div class="panel-section"><h3>Accent Color</h3>' +
        '<div class="swatch-row">' +
          B.ACCENTS.map(a =>
            '<button class="swatch' + ((s.accent || 'sage') === a.id ? ' active' : '') + '" data-seg="accent" data-value="' + esc(a.id) + '" style="background:' + esc(a.hex) + '" title="' + esc(a.name) + '"></button>'
          ).join('') +
        '</div>' +
      '</div>' +

      '<div class="panel-section"><h3>Window Surfaces</h3>' +
        '<div class="mixer-box">' +
          '<div class="slider-row"><label>Blur</label><input type="range" min="4" max="36" value="' + (s.glassBlur != null ? s.glassBlur : 22) + '" data-range="glassBlur"><span>' + (s.glassBlur != null ? s.glassBlur : 22) + 'px</span></div>' +
          '<div class="slider-row"><label>Translucency</label><input type="range" min="35" max="90" value="' + (s.glassOpacity != null ? s.glassOpacity : 62) + '" data-range="glassOpacity"><span>' + (s.glassOpacity != null ? s.glassOpacity : 62) + '%</span></div>' +
        '</div>' +
      '</div>' +

      '<div class="panel-section"><h3>Browser Layout</h3>' +
        toggleField('showSidebar', 'Floating left sidebar', 'Quick access to Breaks, Soundscapes, News & Guard.', s.showSidebar !== false) +
        toggleField('showBookmarksBar', 'Bookmarks bar', 'Show pinned bookmarks strip beneath the address bar.', Boolean(s.showBookmarksBar)) +
        toggleField('showSpeedDial', 'Speed Dial shortcuts', 'Circular site shortcuts on the Start Page.', s.showSpeedDial !== false) +
        toggleField('showQuoteOnStart', 'Daily Bible Verse', 'Subtle KJV Scripture quote along the Start Page footer.', s.showQuoteOnStart !== false) +
        '<div class="btn-row" style="margin-top:6px">' +
          '<button class="pill-btn ghost sm" data-act="replay-firstrun">' + ico('i-shuffle') + ' Replay the first-run choices (news & faith)</button>' +
        '</div>' +
        toggleField('showNewsOnStart', 'News feed on Start Page', 'Opt-in. When on, the Start Page fetches calm RSS headlines from the listed publishers (see PRIVACY.md).', s.showNewsOnStart === true) +
        toggleField('showClock', 'Minimalist clock', 'Display time and date above the search pill.', Boolean(s.showClock)) +
        (full ? selectField('fontSize', 'Interface size', [['small','Compact'],['normal','Comfortable'],['large','Roomy']], s.fontSize || 'normal') : '') +
      '</div>';
  }

  function renderGuardControls(full) {
    const s = S.settings || {};
    const cats = S.categories || [];
    const disabled = s.disabledCategories || [];
    const blockedList = s.customBlock || [];
    const allowList = s.customAllow || [];

    return '' +
      toggleField('guardEnabled', 'Pure Web Guard', 'Keeps temptation & harmful categories out of reach.', s.guardEnabled !== false) +
      '<div class="field"><div class="field-label">Strictness</div>' +
        '<div class="segmented">' +
          ['light','balanced','strict'].map(l => '<button data-seg="guardLevel" data-value="' + l + '" class="' + ((s.guardLevel || 'balanced') === l ? 'active' : '') + '">' + l[0].toUpperCase() + l.slice(1) + '</button>').join('') +
        '</div></div>' +
      (full ? '<div class="panel-section" style="margin-top:16px"><h3>Protected Categories</h3>' +
        cats.map(c => toggleField('category:' + c.id, esc(c.label), esc(c.blurb), disabled.indexOf(c.id) === -1)).join('') +
      '</div>' : '') +
      '<div class="panel-section" style="margin-top:16px"><h3>Accountability PIN Lock</h3>' +
        (s.guardPinHash
          ? (s.guardLocked
              ? '<p class="hint" style="margin-bottom:8px">Guard settings and 60-second bypass are locked.</p>' +
                '<div class="btn-row"><input class="text-input" id="guard-pin-in" type="password" inputmode="numeric" placeholder="Enter PIN to unlock" style="flex:1"><button class="pill-btn sm" data-act="guard-unlock">Unlock</button></div>'
              : '<p class="hint" style="margin-bottom:8px">Guard PIN is set and currently unlocked.</p>' +
                '<div class="btn-row"><button class="pill-btn sm" data-act="guard-lock">' + ico('i-lock') + ' Lock Guard now</button><button class="pill-btn ghost sm" data-act="guard-clear-pin">Remove PIN</button></div>')
          : '<p class="hint" style="margin-bottom:8px">Optional 4+ digit PIN for parents or personal accountability. Locks Guard settings and hides the 60s bypass.</p>' +
            '<div class="btn-row"><input class="text-input" id="guard-pin-in" type="password" inputmode="numeric" placeholder="Set 4+ digit PIN" style="flex:1"><button class="pill-btn sm" data-act="guard-set-pin">Set PIN</button></div>') +
      '</div>' +
      '<div class="panel-section" style="margin-top:16px"><h3>Personal Block &amp; Allow Lists</h3>' +
        '<div class="btn-row" style="margin-bottom:6px"><input class="text-input" id="block-input" placeholder="Block domain (e.g. site.com)" style="flex:1"><button class="pill-btn sm" data-act="add-block">Block</button></div>' +
        '<div class="tag-list">' + (blockedList.length ? blockedList.map(d => '<span class="tag">' + esc(d) + '<button data-list-remove="customBlock" data-domain="' + esc(d) + '">×</button></span>').join('') : '<span class="hint">No custom blocked domains.</span>') + '</div>' +
        '<div class="btn-row" style="margin:12px 0 6px"><input class="text-input" id="allow-input" placeholder="Always allow domain" style="flex:1"><button class="pill-btn glass sm" data-act="add-allow">Allow</button></div>' +
        '<div class="tag-list">' + (allowList.length ? allowList.map(d => '<span class="tag">' + esc(d) + '<button data-list-remove="customAllow" data-domain="' + esc(d) + '">×</button></span>').join('') : '<span class="hint">No custom allowed domains.</span>') + '</div>' +
      '</div>';
  }

  /* ── Left Rail Floating Popovers (Take a Break / Soundscapes / Guard) ── */

  function toggleRailPopover(name) {
    railPopover = railPopover === name ? null : name;
    if (railPopover) { panelOpen = null; $('panel').hidden = true; menuOpen = false; $('menu').hidden = true; }
    renderRailPopover();
    renderLeftRail();
    syncInsets();
  }

  function renderRailPopover() {
    const el = $('rail-popover');
    if (!railPopover) { el.hidden = true; return; }
    el.hidden = false;

    if (railPopover === 'break') {
      const interval = (S.settings || {}).breakIntervalMinutes || 60;
      el.innerHTML =
        '<div class="pop-head"><h3>Take a Break</h3><button class="omni-btn" data-act="close-rail-pop">' + ico('i-close') + '</button></div>' +
        '<p class="pop-sub">Step away from the rush for a few minutes of breathing, Scripture, and stillness. Press <kbd style="font-size:11px;padding:1px 5px;border-radius:5px;background:var(--hairline)">Ctrl+K</kbd> anytime.</p>' +
        '<div class="exercise-grid">' +
          B.BREAK_EXERCISES.map(ex =>
            '<button class="ex-tile" data-start-exercise="' + esc(ex.id) + '">' +
              '<b>' + esc(ex.name) + ' · ' + ex.duration + 'm</b>' +
              '<span>' + esc(ex.tagline) + '</span>' +
            '</button>'
          ).join('') +
        '</div>' +
        selectField('breakIntervalMinutes', 'Break reminder', [[45,'Every 45 min'],[60,'Every 60 min'],[90,'Every 90 min'],[120,'Every 2 hours']], String(interval));
    } else if (railPopover === 'boosts') {
      const st = Sound.getState();
      el.innerHTML =
        '<div class="pop-head"><h3>Soundscapes</h3><button class="omni-btn" data-act="close-rail-pop">' + ico('i-close') + '</button></div>' +
        '<p class="pop-sub">Offline calming soundscapes combining nature ambience, warm harmonic pads, and stereo binaural focus beats.</p>' +
        '<div class="sound-list">' +
          B.SOUNDSCAPES.map(sc => {
            const isThis = st.playing && st.preset && st.preset.id === sc.id;
            return '<button class="sound-row' + (isThis ? ' playing' : '') + '" data-sound-toggle="' + esc(sc.id) + '">' +
              '<span class="sound-play" style="background:' + esc(sc.color) + '">' + ico(isThis ? 'i-pause' : 'i-play') + '</span>' +
              '<span class="sound-info"><b>' + esc(sc.name) + '</b><span>' + esc(sc.subtitle) + '</span></span>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<div class="mixer-box">' +
          '<div class="slider-row"><label>Nature</label><input type="range" min="0" max="100" value="' + st.levels.ambient + '" data-sound-level="ambient"><span>' + st.levels.ambient + '%</span></div>' +
          '<div class="slider-row"><label>Warm Pad</label><input type="range" min="0" max="100" value="' + st.levels.pad + '" data-sound-level="pad"><span>' + st.levels.pad + '%</span></div>' +
          '<div class="slider-row"><label>Binaural</label><input type="range" min="0" max="100" value="' + st.levels.beats + '" data-sound-level="beats"><span>' + st.levels.beats + '%</span></div>' +
          '<div class="slider-row"><label>Beat Freq</label><input type="range" min="4" max="18" value="' + st.beatHz + '" data-sound-hz="1"><span>' + st.beatHz + ' Hz</span></div>' +
        '</div>' +
        '<div class="btn-row" style="justify-content:space-between;margin-top:12px">' +
          '<div class="segmented">' +
            [[15,'15m'],[30,'30m'],[60,'60m'],[0,'∞']].map(d => '<button data-sound-dur="' + d[0] + '" class="' + (st.durationMinutes === d[0] ? 'active' : '') + '">' + d[1] + '</button>').join('') +
          '</div>' +
          (st.playing ? '<button class="pill-btn ghost sm" data-act="sound-stop">Stop</button>' : '') +
        '</div>';
    } else if (railPopover === 'site-info') {
      const t = activeTab();
      const s = S.settings || {};
      let secure = false;
      let host = 'Selah Start Page';
      let origin = '';
      try {
        if (t && t.type === 'web') {
          const u = new URL(t.url);
          secure = u.protocol === 'https:';
          host = u.hostname;
          origin = u.origin;
        }
      } catch (e) {}
      const locked = Boolean(s.guardLocked || s.allowBypass === false);
      const savedPerms = (s.sitePermissions && s.sitePermissions[origin]) || [];
      el.innerHTML =
        '<div class="pop-head"><h3>Site information</h3><button class="omni-btn" data-act="close-rail-pop" aria-label="Close">' + ico('i-close') + '</button></div>' +
        '<div class="site-info-host">' + ico(secure ? 'i-lock' : 'i-info') + '<strong>' + esc(host) + '</strong></div>' +
        (t && t.type === 'web'
          ? '<div class="site-info-row"><span class="site-status-dot ' + (secure ? 'ok' : 'warn') + '"></span><span>' +
              (secure ? 'Encrypted connection (HTTPS)' : 'Not encrypted (HTTP)') +
            '</span></div>'
          : '<div class="site-info-row"><span class="site-status-dot ok"></span><span>Local Selah page</span></div>') +
        '<div class="site-info-row"><span class="site-status-dot ' + (s.guardEnabled === false ? 'muted' : 'ok') + '"></span><span>Pure Web Guard ' + (s.guardEnabled === false ? 'off' : 'on · ' + esc(s.guardLevel || 'balanced')) + '</span></div>' +
        '<div class="site-info-row">' + ico('i-shield') + '<span>' + ((t && t.trackersBlocked) || 0) + ' trackers blocked for this tab</span></div>' +
        (savedPerms.length ? '<div class="site-permissions"><strong>Saved permissions</strong><span>' + esc(savedPerms.map(p => (p[0] === '!' ? 'Block ' : 'Allow ') + p.replace(/^!/, '')).join(' · ')) + '</span><button class="pill-btn ghost sm" data-act="site-permissions-reset" data-origin="' + esc(origin) + '">Reset</button></div>' : '') +
        (t && t.private ? '<div class="site-private-note">Private tab: Selah does not add this visit to history. Sites you visit and your network provider can still see the connection.</div>' : '') +
        (t && t.type === 'web'
          ? '<div class="btn-row" style="margin-top:12px">' +
              '<button class="pill-btn glass sm" data-act="site-block">Block domain</button>' +
              (!locked ? '<button class="pill-btn ghost sm" data-act="site-allow">Always allow</button>' : '') +
            '</div>'
          : '') +
        '<p class="hint" style="margin-top:12px">The Guard checks local domain lists and selected URL patterns. It is not a malware reputation service and cannot guarantee that every harmful page is blocked.</p>';
    } else if (railPopover === 'guard') {
      const s = S.settings || {};
      const stats = S.stats || {};
      el.innerHTML =
        '<div class="pop-head"><h3>Pure Web Guard</h3><button class="omni-btn" data-act="close-rail-pop">' + ico('i-close') + '</button></div>' +
        '<div class="stat-grid" style="margin-bottom:14px">' +
          '<div class="stat-box"><b>' + (stats.blockedToday || 0) + '</b><span>Held back</span></div>' +
          '<div class="stat-box"><b>' + (S.trackerBlocked || 0) + '</b><span>Trackers</span></div>' +
          '<div class="stat-box"><b>' + esc((s.guardLevel || 'balanced')[0].toUpperCase() + (s.guardLevel || 'balanced').slice(1)) + '</b><span>Level</span></div>' +
        '</div>' +
        renderGuardControls(false) +
        '<div class="btn-row" style="margin-top:14px">' +
          '<button class="pill-btn glass sm" data-act="open-settings-guard">Full Guard Settings</button>' +
        '</div>';
    }
  }

  /* ── Right Drawer (Easy Setup / Extensions / Bookmarks / History / Downloads) ── */

  function openPanel(name) {
    panelOpen = name;
    railPopover = null; $('rail-popover').hidden = true;
    menuOpen = false; $('menu').hidden = true;
    $('panel').hidden = false;
    renderPanel(true);
    renderLeftRail();
    renderToolbar();
    syncInsets();
  }

  function closePanel() {
    panelOpen = null;
    $('panel').hidden = true;
    renderLeftRail();
    renderToolbar();
    syncInsets();
  }

  function fmtBytes(n) {
    if (!n) return '0 KB';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function fmtSpeed(bps) {
    if (!bps || bps < 1) return '';
    if (bps < 1048576) return (bps / 1024).toFixed(0) + ' KB/s';
    return (bps / 1048576).toFixed(1) + ' MB/s';
  }

  function historyListHtml(filtered, q) {
    const list = filtered || (S.history || []);
    const query = q !== undefined ? q : (historySearch || '').trim().toLowerCase();
    if (!list.length) return '<div class="empty">' + ico('i-history') +
      (query ? 'No history matches “' + esc(query) + '”.' : 'No browsing history yet.') + '</div>';
    return list.slice(0, 150).map(h =>
      '<div class="row">' +
        '<span class="row-icon">' + ico('i-history') + '</span>' +
        '<button class="row-click" data-url="' + esc(h.url) + '"><span class="row-main"><span class="row-title">' + esc(h.title || G.hostnameOf(h.url)) + '</span><span class="row-sub">' + esc(timeLabel(h.at)) + ' · ' + esc(h.url) + '</span></span></button>' +
      '</div>').join('');
  }

  function renderPanel(force) {
    if (!panelOpen) return;
    const body = $('panel-body');
    const ae = document.activeElement;
    if (!force && body.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;

    const titles = { customize: 'Easy Setup', extensions: 'Extensions', bookmarks: 'Bookmarks', history: 'History', downloads: 'Downloads' };
    $('panel-title').textContent = titles[panelOpen] || 'Selah';
    Array.prototype.forEach.call($('panel-tabs').children, b => b.classList.toggle('active', b.dataset.panel === panelOpen));

    if (panelOpen === 'customize') {
      body.innerHTML = renderCustomizationControls(false) +
        '<div class="panel-section"><h3>Quick Guard</h3>' +
          toggleField('guardEnabled', 'Pure Web Guard', 'Filter explicit, gambling & harmful sites.', (S.settings || {}).guardEnabled !== false) +
          toggleField('blockTrackers', 'Ad & Tracker Blocker', 'Block ads and trackers silently.', (S.settings || {}).blockTrackers !== false) +
        '</div>' +
        '<button class="pill-btn glass" style="width:100%" data-act="open-settings">Go to full browser settings ' + ico('i-arrow-right') + '</button>';
    } else if (panelOpen === 'extensions') {
      const installed = (S.extensions || []).filter(e => e.installed);
      body.innerHTML =
        '<div class="btn-row" style="margin-bottom:12px">' +
          '<button class="pill-btn sm" data-act="open-extensions">Manage &amp; Store</button>' +
          '<button class="pill-btn glass sm" data-act="load-unpacked">' + ico('i-folder') + ' Load unpacked…</button>' +
        '</div>' +
        installed.map(e =>
          '<div class="row">' +
            '<span class="row-icon" style="background:' + esc(e.color) + ';color:#fff">' + esc(e.badge) + '</span>' +
            '<span class="row-main"><span class="row-title">' + esc(e.name) + '</span><span class="row-sub">' + esc(e.category) + '</span></span>' +
            '<label class="toggle"><input type="checkbox" data-ext-toggle="' + esc(e.id) + '"' + (e.enabled ? ' checked' : '') + '><span></span></label>' +
          '</div>'
        ).join('');
    } else if (panelOpen === 'bookmarks') {
      const bms = S.bookmarks || [];
      const t = activeTab();
      body.innerHTML =
        '<div class="btn-row" style="margin-bottom:10px">' +
          '<button class="pill-btn sm" data-act="bookmark-current"' + (!t || t.type !== 'web' ? ' disabled' : '') + '>' + ico('i-plus') + ' Bookmark this tab</button>' +
        '</div>' +
        '<div class="btn-row" style="margin-bottom:12px">' +
          '<button class="pill-btn glass sm" data-act="bookmark-import">Import HTML</button>' +
          '<button class="pill-btn ghost sm" data-act="bookmark-export">Export HTML</button>' +
        '</div>' +
        '<form id="bm-add-form" class="btn-row" style="margin-bottom:12px">' +
          '<input class="text-input" id="bm-url-in" placeholder="Add bookmark URL (e.g. esv.org)" style="flex:1" required>' +
          '<button type="submit" class="pill-btn glass sm">Add</button>' +
        '</form>' +
        (bms.length ? bms.map(b =>
          '<div class="row">' +
            '<span class="row-icon">' + esc((G.hostnameOf(b.url).replace(/^www\./, '')[0] || 'B').toUpperCase()) + '</span>' +
            '<button class="row-click" data-url="' + esc(b.url) + '"><span class="row-main"><span class="row-title">' + esc(b.title) + '</span><span class="row-sub">' + esc(b.url) + '</span></span></button>' +
            '<button class="omni-btn" data-bm-remove="' + esc(b.id) + '" title="Remove">' + ico('i-close') + '</button>' +
          '</div>').join('') : '<div class="empty">' + ico('i-bookmarks') + 'No bookmarks yet.</div>');
    } else if (panelOpen === 'history') {
      const list = S.history || [];
      const q = (historySearch || '').trim().toLowerCase();
      const filtered = q ? list.filter(h =>
        (h.url || '').toLowerCase().includes(q) || (h.title || '').toLowerCase().includes(q)
      ) : list;
      body.innerHTML =
        '<input class="text-input" id="history-search" placeholder="Search history…" value="' + esc(historySearch) + '" style="width:100%;margin-bottom:10px">' +
        '<div class="btn-row" style="margin-bottom:10px"><button class="pill-btn glass sm" data-act="open-clear-data">' + ico('i-trash') + ' Clear browsing data…</button></div>' +
        '<div id="history-list">' + historyListHtml(filtered, q) + '</div>';
    } else if (panelOpen === 'downloads') {
      const list = S.downloads || [];
      const setupName = releaseArtifact('Setup');
      const portableName = releaseArtifact('Portable');
      const exeCard = !api.isElectron
        ? '<div class="panel-section"><h3>Windows Preview Builds</h3>' +
            '<a class="row" href="../dist/' + esc(setupName) + '" download="' + esc(setupName) + '" style="text-decoration:none">' +
              '<span class="row-icon">' + ico('i-download') + '</span>' +
              '<span class="row-main"><span class="row-title">' + esc(setupName) + '</span><span class="row-sub">Windows x64 installer · self-signed preview build</span></span>' +
            '</a>' +
            '<a class="row" href="../dist/' + esc(portableName) + '" download="' + esc(portableName) + '" style="text-decoration:none">' +
              '<span class="row-icon">' + ico('i-download') + '</span>' +
              '<span class="row-main"><span class="row-title">' + esc(portableName) + '</span><span class="row-sub">Portable app · self-signed preview build</span></span>' +
            '</a>' +
            '<a class="row" href="../build/certs/selah-project-selfsigned.cer" download="selah-project-selfsigned.cer" style="text-decoration:none">' +
              '<span class="row-icon">' + ico('i-shield') + '</span>' +
              '<span class="row-main"><span class="row-title">selah-project-selfsigned.cer</span><span class="row-sub">Optional local trust certificate · self-signed</span></span>' +
            '</a>' +
          '</div>' : '';
      body.innerHTML = exeCard + (list.length ? list.map(d => {
        const pct = d.total ? Math.round(d.received / d.total * 100) : 0;
        const sub = d.state === 'progressing'
          ? fmtBytes(d.received) + (d.total ? ' of ' + fmtBytes(d.total) + ' · ' + pct + '%' : '') + (d.speed ? ' · ' + fmtSpeed(d.speed) : '')
          : esc(d.state) + (d.total ? ' · ' + fmtBytes(d.total) : '');
        return '<div class="row">' +
          '<span class="row-icon">' + ico('i-download') + '</span>' +
          '<span class="row-main"><span class="row-title">' + esc(d.name) + '</span><span class="row-sub">' + sub + '</span></span>' +
          (d.state === 'progressing' ? '<button class="omni-btn" data-dl-cancel="' + esc(d.id) + '" title="Cancel download">' + ico('i-close') + '</button>' : '') +
          '<button class="omni-btn" data-dl="' + esc(d.id) + '">' + ico('i-external') + '</button>' +
        '</div>';
      }).join('') : (exeCard ? '' : '<div class="empty">' + ico('i-download') + 'No downloads this session. Files save to your Downloads folder.</div>'));
    }
  }

  /* ── Browser Menu Popover ──────────────────────────────────────── */

  function renderMenu() {
    const items = [
      ['item','New tab','Ctrl+T','i-plus','newtab'],
      ['item','New private tab','Ctrl+Shift+N','i-lock','private-tab'],
      ['item','Search tabs','Ctrl+Shift+A','i-search','tab-search'],
      ['item','News & Faith Feed','','i-news','news'],
      ['item','Daily Scripture & Advice','Ctrl+Shift+E','i-verse','today'],
      ['sep'],
      ['item','Take a Break (Breath Prayer)','Ctrl+K','i-break','break'],
      ['item','Soundscapes (Focus Boosts)','','i-waves','boosts'],
      ['sep'],
      ['item','Extensions','','i-puzzle','extensions'],
      ['item','Bookmarks','Ctrl+Shift+B','i-bookmarks','bookmarks'],
      ['item','History','Ctrl+H','i-history','history'],
      ['item','Downloads','Ctrl+J','i-download','downloads'],
      ['sep'],
      ['item','Find on page','Ctrl+F','i-search','find'],
      ['item','Reader view','','i-bookmarks','reader'],
      ['item','Print…','Ctrl+P','i-print','print'],
      ['item','Save page as…','Ctrl+S','i-download','save'],
      ['item','Save as PDF…','','i-print','save-pdf'],
      ['sep'],
      ['item','Easy Setup & Customize','','i-sliders','customize'],
      ['item','Settings','Ctrl+,','i-settings','settings'],
      ['item','About Selah','','i-info','about']
    ];
    $('menu').innerHTML = items.map(it =>
      it[0] === 'sep' ? '<div class="menu-sep"></div>' :
      '<button class="menu-item" data-menu="' + it[4] + '">' + ico(it[3]) + '<span>' + it[1] + '</span>' +
        (it[2] ? '<span class="shortcut">' + esc(it[2]) + '</span>' : '') + '</button>'
    ).join('');
    $('menu').hidden = !menuOpen;
    syncInsets();
  }

  /* ── Modal (Add Speed Dial / News Article Reader) ──────────────── */

  function openModal(html) {
    $('modal-card').innerHTML = html;
    $('modal-backdrop').hidden = false;
    syncInsets();
  }

  function closeModal() {
    $('modal-backdrop').hidden = true;
    $('modal-card').innerHTML = '';
    syncInsets();
  }

  function openClearDataModal() {
    openModal(
      '<div class="pop-head"><h2>Clear browsing data</h2><button class="omni-btn" data-act="close-modal" aria-label="Close">' + ico('i-close') + '</button></div>' +
      '<p class="pop-sub">Choose what to remove. Downloaded files are never deleted.</p>' +
      '<div style="display:flex;flex-direction:column;gap:2px;margin:12px 0 18px">' +
        '<div class="field"><div class="field-label">Browsing history</div><label class="toggle"><input type="checkbox" id="clear-history" checked><span></span></label></div>' +
        '<div class="field"><div class="field-label">Cookies and site data</div><label class="toggle"><input type="checkbox" id="clear-cookies"><span></span></label></div>' +
        '<div class="field"><div class="field-label">Cached images and files</div><label class="toggle"><input type="checkbox" id="clear-cache" checked><span></span></label></div>' +
        '<div class="field"><div class="field-label">Download list (not the files)</div><label class="toggle"><input type="checkbox" id="clear-downloads"><span></span></label></div>' +
      '</div>' +
      '<div class="btn-row" style="justify-content:flex-end"><button class="pill-btn ghost" data-act="close-modal">Cancel</button><button class="pill-btn" data-act="clear-data-confirm">Clear data</button></div>'
    );
  }

  function openTabSearch() {
    const tabs = (S.tabs || []).slice().reverse();
    openModal(
      '<div class="pop-head"><h2>Search tabs</h2><button class="omni-btn" data-act="close-modal" aria-label="Close">' + ico('i-close') + '</button></div>' +
      '<input class="text-input" id="tab-search-input" placeholder="Type a tab name or address…" style="width:100%;margin:4px 0 12px">' +
      '<div id="tab-search-list">' + tabSearchListHtml('') + '</div>'
    );
    setTimeout(() => {
      const inp = $('tab-search-input');
      if (inp) {
        inp.focus();
        inp.addEventListener('input', () => {
          const listEl = $('tab-search-list');
          if (listEl) listEl.innerHTML = tabSearchListHtml(inp.value.trim().toLowerCase());
        });
      }
    }, 30);
  }

  function tabSearchListHtml(q) {
    const list = (S.tabs || []).filter(t =>
      !q || (t.title || '').toLowerCase().includes(q) || (t.url || '').toLowerCase().includes(q)
    );
    if (!list.length) return '<div class="empty">' + ico('i-search') + 'No open tab matches.</div>';
    return list.map(t =>
      '<div class="row">' +
        '<span class="row-icon">' + esc(monogramLetter(t)) + '</span>' +
        '<button class="row-click" data-tab-switch="' + esc(t.id) + '"><span class="row-main"><span class="row-title">' + esc(t.title || 'Start Page') + (t.private ? ' · Private' : '') + '</span><span class="row-sub">' + esc(t.url) + '</span></span></button>' +
      '</div>'
    ).join('');
  }

  function monogramLetter(t) {
    if (t.type === 'internal') return { newtab:'S', news:'N', counsel:'C', reader:'R', blocked:'!', settings:'G', about:'i', error:'?' }[t.internalName] || 'S';
    return (G.hostnameOf(t.url).replace(/^www\./, '')[0] || 'W').toUpperCase();
  }

  function exportBookmarksInPreview() {
    const blob = new Blob([BM.exportNetscape(S.bookmarks || [], 'Selah Bookmarks')], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Selah Bookmarks.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  function openDownloadModal() {
    const setupName = releaseArtifact('Setup');
    const portableName = releaseArtifact('Portable');
    openModal(
      '<div class="pop-head" style="margin-bottom:12px"><h2>Get Selah for Windows</h2><button class="omni-btn" data-act="close-modal">' + ico('i-close') + '</button></div>' +
      '<p class="pop-sub">Windows 10/11 x64 project preview · Version ' + esc(S.version || '2.0.0') + '. Includes Chromium, browser essentials, local settings, and optional faith features. This is not yet a verified commercial publisher release.</p>' +
      '<div style="display:flex;flex-direction:column;gap:10px;margin:14px 0">' +
        '<a class="sound-row" href="../dist/' + esc(setupName) + '" download="' + esc(setupName) + '" style="text-decoration:none">' +
          '<span class="sound-play" style="background:var(--accent)">' + ico('i-download') + '</span>' +
          '<span class="sound-info"><b>' + esc(setupName) + ' — Windows Installer</b><span>x64 · Start Menu &amp; Desktop shortcuts + uninstaller</span></span>' +
        '</a>' +
        '<a class="sound-row" href="../dist/' + esc(portableName) + '" download="' + esc(portableName) + '" style="text-decoration:none">' +
          '<span class="sound-play" style="background:#3e6889">' + ico('i-download') + '</span>' +
          '<span class="sound-info"><b>' + esc(portableName) + ' — Portable App</b><span>x64 · Run directly with no installation</span></span>' +
        '</a>' +
        '<a class="sound-row" href="../build/certs/selah-project-selfsigned.cer" download="selah-project-selfsigned.cer" style="text-decoration:none">' +
          '<span class="sound-play" style="background:#475569">' + ico('i-shield') + '</span>' +
          '<span class="sound-info"><b>selah-project-selfsigned.cer — Authenticode Certificate</b><span>Self-signed only; Windows will not show a verified publisher. Re-sign with a trusted OV/EV certificate for public release.</span></span>' +
        '</a>' +
      '</div>' +
      '<div id="dl-checksums" style="font-family:var(--mono);font-size:10.5px;color:var(--muted);line-height:1.6;margin-bottom:10px"></div>' +
      '<div class="btn-row" style="justify-content:flex-end"><button class="pill-btn ghost sm" data-act="close-modal">Close</button></div>'
    );
    fetch('/api/checksums').then(r => r.json()).then(data => {
      const box = $('dl-checksums');
      if (!box || !data) return;
      box.innerHTML = Object.entries(data).map(([k, v]) => 'SHA-256 (' + esc(k) + '): ' + esc(v.sha256.slice(0, 32)) + '…').join('<br>');
    }).catch(() => {});
  }

  function openWorkspaceModal(id) {
    const ws = id && (S.workspaces || []).find(w => w.id === id);
    openModal(
      '<div class="pop-head" style="margin-bottom:14px"><h2>' + (ws ? 'Rename workspace' : 'Create workspace') + '</h2><button class="omni-btn" data-act="close-modal" aria-label="Close">' + ico('i-close') + '</button></div>' +
      '<form id="workspace-form"' + (ws ? ' data-workspace-id="' + esc(ws.id) + '"' : '') + ' style="display:flex;flex-direction:column;gap:12px">' +
        '<label class="field-label" for="workspace-name-in">Workspace name</label>' +
        '<input class="text-input" id="workspace-name-in" maxlength="24" value="' + esc(ws ? ws.name : '') + '" placeholder="e.g. Study, Family, Research" required>' +
        '<p class="pop-sub">Workspaces organize tabs in this window. They are not separate privacy profiles.</p>' +
        '<div class="btn-row" style="justify-content:flex-end"><button type="button" class="pill-btn ghost" data-act="close-modal">Cancel</button><button type="submit" class="pill-btn">' + (ws ? 'Save name' : 'Create workspace') + '</button></div>' +
      '</form>'
    );
    setTimeout(() => { const input = $('workspace-name-in'); if (input) input.focus(); }, 30);
  }

  function openDeleteWorkspaceModal(id) {
    const ws = (S.workspaces || []).find(w => w.id === id);
    if (!ws || id === 'general') return;
    openModal(
      '<div class="pop-head"><h2>Delete “' + esc(ws.name) + '”?</h2><button class="omni-btn" data-act="close-modal" aria-label="Close">' + ico('i-close') + '</button></div>' +
      '<p class="pop-sub">Its tabs will move to Main. Bookmarks and browsing history are unchanged.</p>' +
      '<div class="btn-row" style="justify-content:flex-end"><button class="pill-btn ghost" data-act="close-modal">Cancel</button><button class="pill-btn" data-act="workspace-delete-confirm" data-wsid="' + esc(id) + '">Delete workspace</button></div>'
    );
  }

  function openAddDialModal() {
    openModal(
      '<div class="pop-head" style="margin-bottom:14px"><h2>Add Speed Dial Shortcut</h2><button class="omni-btn" data-act="close-modal">' + ico('i-close') + '</button></div>' +
      '<form id="add-dial-form" style="display:flex;flex-direction:column;gap:12px">' +
        '<input class="text-input" id="dial-title-in" placeholder="Name (e.g. Bible Project)" required>' +
        '<input class="text-input" id="dial-url-in" placeholder="Web address (e.g. bibleproject.com)" required>' +
        '<div class="btn-row" style="justify-content:flex-end;margin-top:6px">' +
          '<button type="button" class="pill-btn ghost" data-act="close-modal">Cancel</button>' +
          '<button type="submit" class="pill-btn">Add to Start Page</button>' +
        '</div>' +
      '</form>'
    );
    setTimeout(() => { const el = $('dial-title-in'); if (el) el.focus(); }, 40);
  }

  function openNewsModal(item) {
    openModal(
      '<div class="pop-head" style="margin-bottom:10px">' +
        '<span class="news-cat" style="background:' + esc(item.accent || '#3d6b57') + '">' + esc(item.category) + '</span>' +
        '<button class="omni-btn" data-act="close-modal">' + ico('i-close') + '</button>' +
      '</div>' +
      '<h2 style="line-height:1.35">' + esc(item.title) + '</h2>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:16px">' + esc(item.source) + ' · ' + esc(item.time) + ' · ' + esc(item.readTime || '3 min read') + '</div>' +
      '<p style="font-size:14px;line-height:1.75;color:var(--ink)">' + esc(item.body || item.summary) + '</p>' +
      '<div class="btn-row" style="justify-content:space-between;margin-top:22px;padding-top:14px;border-top:1px solid var(--hairline)">' +
        '<button class="pill-btn glass sm" data-news-save="' + esc(item.id) + '">' + ico('i-star') + ' Bookmark</button>' +
        '<div class="btn-row">' +
          '<button class="pill-btn ghost sm" data-act="close-modal">Close</button>' +
          '<button class="pill-btn sm" data-url="' + esc(item.url) + '" data-act="close-modal">Open full page ' + ico('i-arrow-right') + '</button>' +
        '</div>' +
      '</div>'
    );
  }

  /* ── Guided Breathing & Prayer Session ─────────────────────────── */

  function startExercise(id) {
    const ex = B.BREAK_EXERCISES.find(x => x.id === id) || B.BREAK_EXERCISES[0];
    activeExercise = ex;
    breakPhaseIdx = 0;
    breakPhaseSec = ex.pattern[0].secs;
    railPopover = null; $('rail-popover').hidden = true;
    sessionStartMs = Date.now();
    call('focus:start', { minutes: ex.duration });
  }

  function renderPause() {
    const f = S.focus || {};
    const el = $('pause');
    if (!f.active) {
      el.hidden = true;
      if (breathInterval) { clearInterval(breathInterval); breathInterval = null; }
      return;
    }
    el.hidden = false;
    const faithOff = (S.settings || {}).faithMode === 'off';
    const ex = activeExercise || B.BREAK_EXERCISES[0];
    $('pause-badge').textContent = faithOff ? 'Breath Reset' : ex.name;
    $('pause-verse').textContent = faithOff ? '' : '“' + ex.verse.text + '”';
    $('pause-verse').hidden = faithOff;
    $('pause-ref').textContent = faithOff ? '' : ex.verse.ref + ' · KJV';
    $('pause-ref').hidden = faithOff;
    const stepsEl = $('pause-steps');
    if (ex.steps && ex.steps.length) {
      stepsEl.hidden = false;
      stepsEl.innerHTML = '<ol>' + ex.steps.map(st => '<li>' + esc(st) + '</li>').join('') + '</ol>';
    } else {
      stepsEl.hidden = true;
    }
    updateBreathOrb();
    if (!breathInterval) {
      breathInterval = setInterval(tickBreak, 1000);
    }
  }

  function updateBreathOrb() {
    const ex = activeExercise || B.BREAK_EXERCISES[0];
    const step = ex.pattern[breakPhaseIdx % ex.pattern.length];
    const orb = $('breath-orb');
    if (!orb) return;
    $('breath-phase').textContent = step.phase;
    $('breath-count').textContent = String(breakPhaseSec);
    $('pause-line').textContent = step.line;
    orb.classList.remove('expand', 'hold', 'shrink');
    const p = step.phase.toLowerCase();
    if (p === 'inhale') orb.classList.add('expand');
    else if (p === 'hold') orb.classList.add('hold');
    else orb.classList.add('shrink');
  }

  function tickBreak() {
    const f = S.focus || {};
    if (!f.active) return;
    const left = Math.max(0, f.until - Date.now());
    const total = Math.floor(left / 1000);
    $('pause-clock').textContent = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
    const ex = activeExercise || B.BREAK_EXERCISES[0];
    breakPhaseSec -= 1;
    if (breakPhaseSec <= 0) {
      breakPhaseIdx = (breakPhaseIdx + 1) % ex.pattern.length;
      breakPhaseSec = ex.pattern[breakPhaseIdx].secs;
    }
    updateBreathOrb();
  }

  /* ── Address Suggestions & Find ────────────────────────────────── */

  function buildSuggestions(q) {
    const query = q.trim();
    const out = [];
    if (!query) {
      out.push({ label: 'Try !b Psalm 23 to search Scripture, or enter any web address', sub: 'Safe search active', icon: 'i-search', value: null });
      workspaceTabs().filter(t => t.id !== S.activeId).slice(0, 4).forEach(t =>
        out.push({ label: 'Switch to ' + (t.title || 'open tab'), sub: t.url, icon: 'i-grid', tabId: t.id, value: null })
      );
      (S.speedDial || []).slice(0, 4).forEach(d => out.push({ label: d.title, sub: d.url, icon: 'i-grid', value: d.url }));
      return out;
    }
    const low = query.toLowerCase();
    const seen = new Set();
    for (const t of workspaceTabs()) {
      if (t.id === S.activeId) continue;
      if ((t.title || '').toLowerCase().includes(low) || (t.url || '').toLowerCase().includes(low)) {
        out.push({ label: 'Switch to ' + (t.title || 'open tab'), sub: t.url, icon: 'i-grid', tabId: t.id, value: null });
      }
    }
    for (const h of (S.history || [])) {
      if (seen.has(h.url)) continue;
      if (h.url.toLowerCase().includes(low) || (h.title || '').toLowerCase().includes(low)) {
        out.push({ label: h.title || G.hostnameOf(h.url), sub: h.url, icon: 'i-history', value: h.url });
        seen.add(h.url);
      }
      if (out.length >= 4) break;
    }
    for (const b of (S.bookmarks || [])) {
      if (seen.has(b.url)) continue;
      if (b.url.toLowerCase().includes(low) || b.title.toLowerCase().includes(low)) {
        out.push({ label: b.title, sub: b.url, icon: 'i-bookmarks', value: b.url });
        seen.add(b.url);
      }
    }
    const bm = query.match(/^!([a-z]+)\s+(.*)$/i);
    if (bm && G.BANGS[bm[1].toLowerCase()]) {
      out.unshift({ label: G.BANGS[bm[1].toLowerCase()].label, sub: query, icon: 'i-verse', value: query });
    }
    /* Scripture Quick Lookup extension: live KJV verse match right in the omnibox */
    if ((S.settings || {}).faithMode !== 'off' && isExtOn('scripture-lens') && low.length >= 3) {
      const match = D.VERSES.find(v => v.ref.toLowerCase().includes(low) || v.theme === low || v.text.toLowerCase().includes(low));
      if (match) {
        out.unshift({ label: match.ref + ': “' + match.text.slice(0, 76) + (match.text.length > 76 ? '…”' : '”'), sub: 'Scripture Lens · KJV', icon: 'i-verse', value: 'selah://today' });
      }
    }
    if (!/^https?:\/\//i.test(query) && !/^[^\s]+\.[a-z]{2,}/i.test(query)) {
      out.push({ label: 'Search for “' + query + '”', sub: 'Safe search', icon: 'i-search', value: query });
    } else {
      out.push({ label: 'Go to ' + query, sub: 'Open address', icon: 'i-arrow-right', value: query });
    }
    return out.slice(0, 8);
  }

  function renderSuggestions() {
    const box = $('suggestions');
    if (!suggestions.length) { box.hidden = true; syncInsets(); return; }
    box.innerHTML = suggestions.map((s, i) =>
      '<button class="sugg' + (i === suggCursor ? ' cursor' : '') + '" data-sugg="' + i + '">' +
        ico(s.icon) + '<span class="sugg-main">' + esc(s.label) + '</span><span class="sugg-sub">' + esc(s.sub) + '</span>' +
      '</button>'
    ).join('');
    box.hidden = false;
    syncInsets();
  }

  function closeSuggestions() { $('suggestions').hidden = true; suggCursor = -1; syncInsets(); }

  function submitAddress(val) {
    const input = (val !== undefined ? val : $('address').value).trim();
    if (!input) return;
    closeSuggestions();
    $('address').blur();
    call('nav:go', { input });
  }

  function openFind() {
    findOpen = true; $('findbar').hidden = false;
    $('find-input').focus(); $('find-input').select(); syncInsets();
  }
  function closeFind() {
    findOpen = false; $('findbar').hidden = true;
    $('find-input').value = ''; $('find-count').textContent = '';
    call('find:clear'); syncInsets();
  }

  /* ── Refresh Live News ─────────────────────────────────────────── */

  async function refreshNews(force) {
    newsLoading = true;
    lastViewportSig = '';
    renderViewport();
    const res = await api.invoke('news:fetch', { force: Boolean(force) });
    if (Array.isArray(res) && res.length) newsItems = res;
    newsLoading = false;
    lastViewportSig = '';
    renderViewport();
    if (force) showToast('News feed updated', 'success');
  }

  /* ── Shortcuts ─────────────────────────────────────────────────── */

  function handleShortcut(name) {
    switch (name) {
      case 'focus-address': $('address').focus(); $('address').select(); suggestions = buildSuggestions($('address').value); renderSuggestions(); break;
      case 'take-break': toggleRailPopover('break'); break;
      case 'find': openFind(); break;
      case 'history': openPanel('history'); break;
      case 'downloads': openPanel('downloads'); break;
      case 'settings': call('tab:new', { url: 'selah://settings', activate: true }); break;
      case 'clear-data': settingsCat = 'data'; call('tab:new', { url: 'selah://settings', activate: true }); break;
      case 'bookmarks-panel': openPanel('bookmarks'); break;
      case 'today': call('tab:new', { url: 'selah://today', activate: true }); break;
      case 'toggle-bookmarks-bar': call('settings:set', { patch: { showBookmarksBar: !(S.settings || {}).showBookmarksBar } }); break;
      default: break;
    }
  }

  /* ── Global Event Wiring ───────────────────────────────────────── */

  function openInternal(url) {
    const t = activeTab();
    if (t && t.type === 'internal' && t.url === url) return;
    call('nav:go', { input: url });
  }

  function wire() {
    Sound.subscribe(() => {
      renderLeftRail();
      if (railPopover === 'boosts') renderRailPopover();
    });

    document.addEventListener('submit', (e) => {
      if (e.target.id === 'start-search-form') {
        e.preventDefault();
        const q = ($('start-search-input') || {}).value || '';
        if (q.trim()) call('nav:go', { input: q.trim() });
      } else if (e.target.id === 'add-dial-form') {
        e.preventDefault();
        const title = ($('dial-title-in') || {}).value.trim();
        const url = ($('dial-url-in') || {}).value.trim();
        if (url) { call('speedDial:add', { title, url }); closeModal(); showToast('Added to Speed Dial', 'success'); }
      } else if (e.target.id === 'journal-form') {
        e.preventDefault();
        const inp = $('journal-input');
        if (inp && inp.value.trim()) {
          call('journal:add', { text: inp.value.trim() });
          inp.value = '';
          showToast('Reflection saved locally', 'success');
        }
      } else if (e.target.id === 'bm-add-form') {
        e.preventDefault();
        const inp = $('bm-url-in');
        const raw = inp ? inp.value.trim() : '';
        if (raw) {
          const url = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
          const title = G.hostnameOf(url).replace(/^www\./, '') || raw;
          call('bookmark:add', { title, url, folder: 'Saved' });
          inp.value = '';
          showToast('Bookmark added', 'success');
        }
      } else if (e.target.id === 'counsel-form') {
        e.preventDefault();
        const inp = $('counsel-input');
        if (inp && inp.value.trim()) { sendCounsel(inp.value.trim()); inp.value = ''; }
      } else if (e.target.id === 'workspace-form') {
        e.preventDefault();
        const name = ($('workspace-name-in') || {}).value || '';
        const id = e.target.dataset.workspaceId;
        if (id) call('workspace:rename', { id, name });
        else call('workspace:create', { name });
        closeModal();
      }
    });

    document.addEventListener('click', async (e) => {
      const target = e.target;
      const cl = (sel) => target.closest ? target.closest(sel) : null;

      /* Modal backdrop click */
      if (target === $('modal-backdrop')) { closeModal(); return; }

      const wsBtn = cl('[data-ws]');
      if (wsBtn) { call('workspace:switch', { id: wsBtn.dataset.ws }); return; }

      const closeTabBtn = cl('[data-close]');
      if (closeTabBtn) { e.stopPropagation(); call('tab:close', { id: closeTabBtn.dataset.close }); return; }
      const tabEl = cl('.tab');
      if (tabEl) { call('tab:activate', { id: tabEl.dataset.id }); return; }

      const sdRem = cl('[data-sd-remove]');
      if (sdRem) { e.stopPropagation(); call('speedDial:remove', { id: sdRem.dataset.sdRemove }); return; }

      const sugg = cl('[data-sugg]');
      if (sugg) {
        const s = suggestions[Number(sugg.dataset.sugg)];
        if (s && s.tabId) { closeSuggestions(); call('tab:activate', { id: s.tabId }); }
        else if (s && s.value) submitAddress(s.value);
        return;
      }

      const railBtn = cl('[data-rail]');
      if (railBtn) {
        const r = railBtn.dataset.rail;
        if (r === 'expand') {
          call('settings:set', { patch: { railExpanded: !((S.settings || {}).railExpanded) } });
        }
        else if (r === 'home') openInternal('selah://newtab');
        else if (r === 'news') openInternal('selah://news');
        else if (r === 'today') openInternal('selah://today');
        else if (r === 'counsel') openInternal('selah://counsel');
        else if (r === 'extensions') openInternal('selah://extensions');
        else if (r === 'bookmarks' || r === 'history' || r === 'downloads' || r === 'customize') {
          if (panelOpen === r) closePanel(); else openPanel(r);
        } else if (r === 'break' || r === 'boosts' || r === 'guard') {
          toggleRailPopover(r);
        }
        return;
      }

      const menuIt = cl('[data-menu]');
      if (menuIt) {
        const m = menuIt.dataset.menu;
        menuOpen = false; renderMenu();
        if (m === 'newtab') call('tab:new', { url: 'selah://newtab' });
        else if (m === 'tab-search') openTabSearch();
        else if (m === 'private-tab') call('tab:new', { url: 'selah://newtab', private: true });
        else if (m === 'news') call('tab:new', { url: 'selah://news' });
        else if (m === 'today') call('tab:new', { url: 'selah://today' });
        else if (m === 'counsel') call('tab:new', { url: 'selah://counsel' });
        else if (m === 'extensions') call('tab:new', { url: 'selah://extensions' });
        else if (m === 'settings') call('tab:new', { url: 'selah://settings' });
        else if (m === 'about') call('tab:new', { url: 'selah://about' });
        else if (m === 'break' || m === 'boosts') toggleRailPopover(m);
        else if (m === 'bookmarks' || m === 'history' || m === 'downloads' || m === 'customize') openPanel(m);
        else if (m === 'find') openFind();
        else if (m === 'reader') call('nav:action', { action: 'reader' });
        else if (m === 'print' || m === 'save') call('nav:action', { action: m });
        return;
      }

      const wallBtn = cl('[data-wall]');
      if (wallBtn) {
        const id = wallBtn.dataset.wall;
        const w = B.WALLPAPERS.find(x => x.id === id);
        const patch = { wallpaper: id };
        if (w && (S.settings || {}).theme !== 'auto') patch.theme = w.mode;
        call('settings:set', { patch });
        return;
      }

      const seg = cl('[data-seg]');
      if (seg) {
        const patch = {};
        patch[seg.dataset.seg] = seg.dataset.value;
        if (seg.dataset.seg === 'theme' && seg.dataset.value === 'dark' && (S.settings || {}).wallpaper !== 'custom') {
          patch.wallpaper = 'vespers';
        } else if (seg.dataset.seg === 'theme' && seg.dataset.value === 'light' && (S.settings || {}).wallpaper === 'vespers') {
          patch.wallpaper = 'valley';
        }
        call('settings:set', { patch });
        return;
      }

      const exBtn = cl('[data-start-exercise]');
      if (exBtn) { startExercise(exBtn.dataset.startExercise); return; }

      const soundToggle = cl('[data-sound-toggle]');
      if (soundToggle) {
        const p = B.SOUNDSCAPES.find(x => x.id === soundToggle.dataset.soundToggle);
        Sound.toggle(p);
        return;
      }
      const soundDur = cl('[data-sound-dur]');
      if (soundDur) { Sound.setDuration(Number(soundDur.dataset.soundDur)); renderRailPopover(); return; }

      const newsSave = cl('[data-news-save]');
      if (newsSave) {
        e.stopPropagation();
        const item = newsItems.find(n => n.id === newsSave.dataset.newsSave);
        if (item) { call('bookmark:add', { title: item.title, url: item.url, folder: 'News' }); showToast('Story bookmarked', 'success'); }
        return;
      }
      const newsOpen = cl('[data-news-open]');
      if (newsOpen) {
        const item = newsItems.find(n => n.id === newsOpen.dataset.newsOpen);
        if (item) openNewsModal(item);
        return;
      }
      const newsCatBtn = cl('[data-news-cat]');
      if (newsCatBtn) { newsCategory = newsCatBtn.dataset.newsCat; renderViewport(); return; }

      const extTabBtn = cl('[data-ext-tab]');
      if (extTabBtn) { extTab = extTabBtn.dataset.extTab; renderViewport(); return; }
      const extPin = cl('[data-ext-pin]');
      if (extPin) { call('extension:pin', { id: extPin.dataset.extPin }); return; }
      const extInst = cl('[data-ext-install]');
      if (extInst) { call('extension:install', { id: extInst.dataset.extInstall }); return; }
      const extRem = cl('[data-ext-remove]');
      if (extRem) { call('extension:uninstall', { id: extRem.dataset.extRemove }); return; }
      const extQuick = cl('[data-ext-quick]');
      if (extQuick) {
        const id = extQuick.dataset.extQuick;
        if (id === 'selah-guard') toggleRailPopover('guard');
        else openPanel('extensions');
        return;
      }

      const themeChip = cl('[data-theme-chip]');
      if (themeChip) { todayTheme = themeChip.dataset.themeChip; call('verse:read'); renderViewport(); return; }
      const setCat = cl('[data-settings-cat]');
      if (setCat) { settingsCat = setCat.dataset.settingsCat; renderViewport(); return; }

      const bmRem = cl('[data-bm-remove]');
      if (bmRem) { call('bookmark:remove', { id: bmRem.dataset.bmRemove }); return; }
      const planBtn = cl('[data-plan-toggle]');
      if (planBtn) { call('readingPlan:toggle', { dateKey: D.dateKey(), slot: planBtn.dataset.planToggle }); return; }
      const jDel = cl('[data-journal-del]');
      if (jDel) { call('journal:remove', { id: jDel.dataset.journalDel }); return; }
      const dlBtn = cl('[data-dl]');
      if (dlBtn) { call('download:open', { id: dlBtn.dataset.dl }); return; }
      const dlCancel = cl('[data-dl-cancel]');
      if (dlCancel) { call('download:cancel', { id: dlCancel.dataset.dlCancel }); return; }
      const listRem = cl('[data-list-remove]');
      if (listRem) { call('settings:removeListEntry', { key: listRem.dataset.listRemove, domain: listRem.dataset.domain }); return; }

      const wsel = cl('[data-wsel]');
      if (wsel) {
        const spec = wsel.dataset.wsel.split(':');
        if (spec[0] === 'news') call('settings:set', { patch: { showNewsOnStart: spec[1] === 'show' } });
        else if (spec[0] === 'faith') call('settings:set', { patch: { faithMode: spec[1] } });
        renderWelcomePage();
        return;
      }

      const actEl = cl('[data-act]');
      if (actEl) {
        const a = actEl.dataset.act;
        if (a === 'welcome-next') { welcomeStep = Math.min(2, welcomeStep + 1); renderWelcomePage(); }
        else if (a === 'welcome-back') { welcomeStep = Math.max(0, welcomeStep - 1); renderWelcomePage(); }
        else if (a === 'welcome-finish' || a === 'welcome-skip') { call('settings:set', { patch: { firstRunDone: true } }); call('nav:go', { input: 'selah://newtab' }); }
        else if (a === 'replay-firstrun') { welcomeStep = 0; call('settings:set', { patch: { firstRunDone: false } }); call('nav:go', { input: 'selah://welcome' }); }
        else if (a === 'update-check') {
          showToast(api.isElectron ? 'Checking GitHub releases…' : 'Update checks run in the installed app');
          if (api.isElectron) {
            const r = await call('update:check', {});
            if (r && r.available) showToast('Selah ' + r.latest + ' is available', 'success');
            else if (r) showToast('Selah is up to date', 'success');
            else showToast('Could not reach GitHub releases', 'error');
            const at = activeTab();
            if (at && at.internalName === 'about') renderViewport();
          }
        }
        else if (a === 'close-modal') closeModal();
        else if (a === 'close-rail-pop') { railPopover = null; renderRailPopover(); renderLeftRail(); syncInsets(); }
        else if (a === 'open-add-dial') openAddDialModal();
        else if (a === 'open-download-exe') openDownloadModal();
        else if (a === 'quick-sound') { Sound.toggle(); renderViewport(); }
        else if (a === 'ring-bell') ringPrayerBell();
        else if (a === 'private-exit') call('private:exit');
        else if (a === 'shuffle-verse') { startVerse = D.VERSES[Math.floor(Math.random() * D.VERSES.length)]; startVerseSeed++; call('verse:read'); renderViewport(); }
        else if (a === 'copy-verse') { call('clipboard:write', { text: '“' + startVerse.text + '” — ' + startVerse.ref + ' (KJV)' }); showToast('Verse copied'); }
        else if (a === 'search-scripture') {
          const inp = $('start-search-input');
          if (inp && inp.value.trim()) call('nav:go', { input: '!b ' + inp.value.trim() });
          else { $('address').value = '!b '; $('address').focus(); }
        }
        else if (a === 'scroll-news') { const d = $('start-discover'); if (d) d.scrollIntoView({ behavior: 'smooth' }); }
        else if (a === 'refresh-news') refreshNews(true);
        else if (a === 'open-news') openInternal('selah://news');
        else if (a === 'open-today') openInternal('selah://today');
        else if (a === 'open-counsel') openInternal('selah://counsel');
        else if (a === 'counsel-again') {
          const last = counselThread.filter(m => m.who === 'you').pop();
          sendCounsel(last ? last.text + ' tell me another way' : 'temptation');
        }
        else if (a === 'counsel-today') openInternal('selah://today');
        else if (a === 'open-extensions') { closePanel(); call('tab:new', { url: 'selah://extensions' }); }
        else if (a === 'open-settings') { closePanel(); call('tab:new', { url: 'selah://settings' }); }
        else if (a === 'open-settings-guard') { railPopover = null; renderRailPopover(); settingsCat = 'guard'; call('tab:new', { url: 'selah://settings' }); }
        else if (a === 'open-about') call('tab:new', { url: 'selah://about' });
        else if (a === 'open-newtab') openInternal('selah://newtab');
        else if (a === 'open-external-tab') { const t = activeTab(); if (t) call('link:external', { url: t.url }); }
        else if (a === 'load-unpacked') call('extension:loadUnpacked');
        else if (a === 'sound-stop') Sound.stop();
        else if (a === 'pick-wallpaper') {
          if (api.isElectron) call('customization:pickWallpaper');
          else $('wallpaper-file-input').click();
        }
        else if (a === 'blocked-back') call('nav:action', { action: 'back' });
        else if (a === 'blocked-allow') { const t = activeTab(); if (t && t.blockedInfo) call('nav:allowOnce', { url: t.blockedInfo.url, id: t.id }); }
        else if (a === 'retry') call('nav:action', { action: 'reload' });
        else if (a === 'reader-original') { const t = activeTab(); if (t && t.previousUrl) call('nav:go', { input: t.previousUrl, id: t.id }); }
        else if (a === 'reader-close') call('nav:action', { action: 'back' });
        else if (a === 'bookmark-current') { const t = activeTab(); if (t && t.type === 'web') { call('bookmark:add', { title: t.title, url: t.url }); showToast('Bookmarked', 'success'); } }
        else if (a === 'bookmark-import') { if (api.isElectron) call('bookmark:import'); else $('bookmark-file-input').click(); }
        else if (a === 'bookmark-export') { if (api.isElectron) call('bookmark:export'); else exportBookmarksInPreview(); }
        else if (a === 'history-clear') { call('privacy:clearData', { history: true }); showToast('History cleared'); }
        else if (a === 'clear-all') openClearDataModal();
        else if (a === 'open-clear-data') openClearDataModal();
        else if (a === 'clear-data-confirm') {
          closeModal();
          call('privacy:clearData', {
            history: $('clear-history').checked,
            cookies: $('clear-cookies').checked || $('clear-cache').checked,
            siteData: $('clear-cookies').checked,
            cache: $('clear-cache').checked,
            downloads: $('clear-downloads').checked
          });
          showToast('Selected browsing data cleared', 'success');
        }
        else if (a === 'add-block') { const inp = visibleById('block-input'); const v = (inp && inp.value) || ''; if (v.trim()) { call('settings:blockDomain', { domain: v.trim().toLowerCase() }); inp.value = ''; showToast('Domain blocked', 'guard'); } }
        else if (a === 'add-allow') { const inp = visibleById('allow-input'); const v = (inp && inp.value) || ''; if (v.trim()) { call('settings:allowDomain', { domain: v.trim().toLowerCase() }); inp.value = ''; showToast('Domain allowed'); } }
        else if (a === 'guard-set-pin') { const inp = visibleById('guard-pin-in'); if (inp && inp.value.trim()) { call('guard:setPin', { pin: inp.value.trim() }); inp.value = ''; } }
        else if (a === 'guard-unlock') { const inp = visibleById('guard-pin-in'); if (inp && inp.value.trim()) { call('guard:unlock', { pin: inp.value.trim() }); inp.value = ''; } }
        else if (a === 'guard-lock') call('guard:lock');
        else if (a === 'guard-clear-pin') call('guard:clearPin');
        else if (a === 'site-block') { const t = activeTab(); if (t && t.type === 'web') { call('settings:blockDomain', { domain: G.hostnameOf(t.url) }); showToast('Domain added to the block list', 'guard'); } }
        else if (a === 'site-allow') { const t = activeTab(); if (t && t.type === 'web') { call('settings:allowDomain', { domain: G.hostnameOf(t.url) }); showToast('Domain added to the allow list'); } }
        else if (a === 'site-permissions-reset') call('permissions:clearSite', { origin: actEl.dataset.origin });
        else if (a === 'open-workspace-modal') openWorkspaceModal();
        else if (a === 'workspace-rename') { $('tab-ctx').hidden = true; openWorkspaceModal(actEl.dataset.wsid); }
        else if (a === 'workspace-delete') { $('tab-ctx').hidden = true; openDeleteWorkspaceModal(actEl.dataset.wsid); }
        else if (a === 'workspace-delete-confirm') { closeModal(); call('workspace:delete', { id: actEl.dataset.wsid }); }
        else if (a === 'tab-move') { call('tab:moveWorkspace', { id: actEl.dataset.tid, workspaceId: actEl.dataset.wsid }); $('tab-ctx').hidden = true; }
        else if (a === 'tab-dup') { call('tab:duplicate', { id: actEl.dataset.tid }); $('tab-ctx').hidden = true; }
        else if (a === 'tab-mute') { call('tab:mute', { id: actEl.dataset.tid }); $('tab-ctx').hidden = true; }
        else if (a === 'tab-close-others') { call('tab:closeOthers', { id: actEl.dataset.tid }); $('tab-ctx').hidden = true; }
        else if (a === 'tab-restore') { call('tab:restore'); $('tab-ctx').hidden = true; }
        if (actEl.dataset.url) call('nav:go', { input: actEl.dataset.url });
        return;
      }

      const tabSwitch = cl('[data-tab-switch]');
      if (tabSwitch) { closeModal(); call('tab:activate', { id: tabSwitch.dataset.tabSwitch }); return; }

      const urlEl = cl('[data-url]');
      if (urlEl) { call('nav:go', { input: urlEl.dataset.url }); return; }

      /* Close popovers on outside click */
      if (!$('tab-ctx').hidden && !cl('#tab-ctx')) $('tab-ctx').hidden = true;
      if (menuOpen && !cl('#menu') && !cl('#btn-menu')) { menuOpen = false; renderMenu(); }
      if (railPopover && !cl('#rail-popover') && !cl('#left-rail') && !cl('#addr-shield') && !cl('[data-ext-quick]')) {
        railPopover = null; renderRailPopover(); renderLeftRail(); syncInsets();
      }
    });

    /* Change / Input delegation for toggles, selects, sliders, filters */
    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el.id === 'wallpaper-file-input' && el.files && el.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          call('settings:set', { patch: { wallpaper: 'custom', customWallpaper: reader.result } });
          showToast('Custom wallpaper applied', 'success');
        };
        reader.readAsDataURL(el.files[0]);
        el.value = '';
        return;
      }
      if (el.id === 'bookmark-file-input' && el.files && el.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          const entries = BM.parseNetscape(reader.result || '');
          call('bookmark:importData', { entries });
          el.value = '';
        };
        reader.onerror = () => showToast('Could not read that bookmarks file', 'error');
        reader.readAsText(el.files[0]);
        return;
      }
      if (el.dataset && el.dataset.extToggle) {
        call('extension:toggle', { id: el.dataset.extToggle, enabled: el.checked });
        return;
      }
      if (el.dataset && el.dataset.setting) {
        const key = el.dataset.setting;
        if (key.indexOf('category:') === 0) {
          const cat = key.slice(9);
          const cur = (S.settings || {}).disabledCategories || [];
          const next = el.checked ? cur.filter(c => c !== cat) : cur.concat([cat]);
          call('settings:set', { patch: { disabledCategories: next } });
          return;
        }
        const patch = {};
        if (el.type === 'checkbox') patch[key] = el.checked;
        else if (key === 'breakIntervalMinutes' || key === 'focusMinutes') patch[key] = Number(el.value);
        else patch[key] = el.value;
        call('settings:set', { patch });
      }
    });

    document.addEventListener('input', (e) => {
      const el = e.target;
      if (el.id === 'crisis-country') { call('settings:set', { patch: { crisisCountry: el.value } }); renderViewport(); return; }
      if (el.id === 'news-search') { newsQuery = el.value; const g = $('news-grid'); if (g) g.innerHTML = newsGridHtml(); return; }
      if (el.id === 'history-search') {
        historySearch = el.value;
        const listEl = $('history-list');
        if (listEl) { listEl.innerHTML = historyListHtml(); }
        return;
      }
      if (el.id === 'ext-search') { extQuery = el.value; const g = $('ext-grid'); if (g) g.innerHTML = extGridHtml(); return; }
      if (el.dataset && el.dataset.range) {
        const key = el.dataset.range;
        const val = Number(el.value);
        if (el.nextElementSibling) el.nextElementSibling.textContent = val + (key === 'glassBlur' ? 'px' : '%');
        call('settings:set', { patch: { [key]: val } });
      } else if (el.dataset && el.dataset.soundLevel) {
        const val = Number(el.value);
        if (el.nextElementSibling) el.nextElementSibling.textContent = val + '%';
        Sound.setLevel(el.dataset.soundLevel, val);
      } else if (el.dataset && el.dataset.soundHz) {
        const val = Number(el.value);
        if (el.nextElementSibling) el.nextElementSibling.textContent = val + ' Hz';
        Sound.setBeatHz(val);
      }
    });

    /* Top chrome controls */
    $('brand').addEventListener('click', () => openInternal('selah://newtab'));
    $('newtab-btn').addEventListener('click', () => call('tab:new', { url: 'selah://newtab' }));
    $('btn-tab-search').addEventListener('click', openTabSearch);
    $('nav-back').addEventListener('click', () => call('nav:action', { action: 'back' }));
    $('nav-forward').addEventListener('click', () => call('nav:action', { action: 'forward' }));
    $('nav-reload').addEventListener('click', () => {
      const t = activeTab();
      call('nav:action', { action: t && t.loading ? 'stop' : 'reload' });
    });
    $('nav-home').addEventListener('click', () => call('nav:action', { action: 'home' }));

    /* Real-browser tab gestures: middle-click close, double-click new tab, right-click tab menu */
    $('tabstrip').addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      const tab = e.target.closest('.tab');
      if (tab) { e.preventDefault(); call('tab:close', { id: tab.dataset.id }); }
    });
    $('tabstrip').addEventListener('dragstart', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab || e.target.closest('.tab-close')) { e.preventDefault(); return; }
      draggingTabId = tab.dataset.id;
      tab.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggingTabId);
    });
    $('tabstrip').addEventListener('dragend', () => {
      draggingTabId = null;
      document.querySelectorAll('.tab.dragging,.tab.drop-target').forEach(el => el.classList.remove('dragging', 'drop-target'));
    });
    $('tabstrip').addEventListener('dragover', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab || !draggingTabId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      document.querySelectorAll('.tab.drop-target').forEach(el => el.classList.remove('drop-target'));
      if (tab.dataset.id !== draggingTabId) tab.classList.add('drop-target');
    });
    $('tabstrip').addEventListener('drop', (e) => {
      if (!draggingTabId) return;
      e.preventDefault();
      const tab = e.target.closest('.tab');
      if (tab && tab.dataset.id !== draggingTabId) call('tab:reorder', { id: draggingTabId, beforeId: tab.dataset.id });
      draggingTabId = null;
      document.querySelectorAll('.tab.dragging,.tab.drop-target').forEach(el => el.classList.remove('dragging', 'drop-target'));
    });
    $('tabstrip').addEventListener('dblclick', (e) => {
      if (!e.target.closest('.tab')) call('tab:new', { url: 'selah://newtab' });
    });
      $('tabstrip').addEventListener('contextmenu', (e) => {
        const tab = e.target.closest('.tab');
        if (!tab) return;
        e.preventDefault();
        const ctx = $('tab-ctx');
        const tid = esc(tab.dataset.id);
        const tabState = (S.tabs || []).find(t => t.id === tab.dataset.id);
        const destinations = (S.workspaces || B.WORKSPACES).filter(w => w.id !== (tabState && tabState.workspace));
        ctx.innerHTML =
          '<button class="menu-item" data-act="tab-dup" data-tid="' + tid + '">' + ico('i-plus') + '<span>Duplicate tab</span></button>' +
          (tabState && tabState.type === 'web' ? '<button class="menu-item" data-act="tab-mute" data-tid="' + tid + '">' + ico('i-waves') + '<span>' + (tabState.muted ? 'Unmute tab' : 'Mute tab') + '</span></button>' : '') +
          '<button class="menu-item" data-act="tab-close-others" data-tid="' + tid + '">' + ico('i-close') + '<span>Close other tabs in workspace</span></button>' +
          (destinations.length ? '<div class="menu-sep"></div><div class="menu-section">Move to workspace</div>' + destinations.map(w => '<button class="menu-item" data-act="tab-move" data-tid="' + tid + '" data-wsid="' + esc(w.id) + '">' + ico(w.icon || 'i-grid') + '<span>' + esc(w.name) + '</span></button>').join('') : '') +
          '<div class="menu-sep"></div>' +
          '<button class="menu-item" data-act="tab-restore">' + ico('i-history') + '<span>Reopen closed tab</span><span class="shortcut">Ctrl+Shift+T</span></button>';
      ctx.style.left = Math.min(window.innerWidth - 220, e.clientX) + 'px';
      ctx.style.top = (e.clientY + 6) + 'px';
        ctx.hidden = false;
      });
      $('workspaces').addEventListener('contextmenu', (e) => {
        const wsBtn = e.target.closest('[data-ws]');
        if (!wsBtn) return;
        e.preventDefault();
        const ctx = $('tab-ctx');
        const id = esc(wsBtn.dataset.ws);
        const ws = (S.workspaces || []).find(w => w.id === wsBtn.dataset.ws);
        ctx.innerHTML = '<div class="menu-section">' + esc(ws ? ws.name : 'Workspace') + '</div>' +
          '<button class="menu-item" data-act="workspace-rename" data-wsid="' + id + '">' + ico('i-settings') + '<span>Rename workspace</span></button>' +
          (id !== 'general' ? '<button class="menu-item" data-act="workspace-delete" data-wsid="' + id + '">' + ico('i-trash') + '<span>Delete workspace…</span></button>' : '');
        ctx.style.left = Math.min(window.innerWidth - 230, e.clientX) + 'px';
        ctx.style.top = (e.clientY + 6) + 'px';
        ctx.hidden = false;
      });

    /* Subtle frosted bottom-left hover URL preview pill */
    document.addEventListener('mouseover', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('[data-url]') : null;
      const pill = $('hover-url');
      if (el && el.dataset.url && !/^selah:/i.test(el.dataset.url)) {
        pill.textContent = el.dataset.url;
        pill.hidden = false;
      } else if (!el) {
        pill.hidden = true;
      }
    });
    $('addr-shield').addEventListener('click', () => toggleRailPopover('site-info'));
    $('zoom-pill').addEventListener('click', () => call('zoom', { direction: 'reset' }));
    $('addr-star').addEventListener('click', () => {
      const t = activeTab();
      if (!t || t.type !== 'web') { showToast('Open a website first to bookmark it'); return; }
      const ex = (S.bookmarks || []).find(b => b.url === t.url);
      if (ex) { call('bookmark:remove', { id: ex.id }); showToast('Bookmark removed'); }
      else { call('bookmark:add', { title: t.title, url: t.url }); showToast('Bookmarked', 'success'); }
    });
    $('btn-extensions').addEventListener('click', () => panelOpen === 'extensions' ? closePanel() : openPanel('extensions'));
    $('btn-customize').addEventListener('click', () => panelOpen === 'customize' ? closePanel() : openPanel('customize'));
    $('btn-menu').addEventListener('click', (e) => { e.stopPropagation(); menuOpen = !menuOpen; renderMenu(); });

    $('panel-close').addEventListener('click', closePanel);
    $('panel-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-panel]');
      if (!b) return;
      panelOpen = b.dataset.panel;
      renderPanel(true);
      renderLeftRail();
      renderToolbar();
    });

    /* Address bar */
    const addr = $('address');
    addr.addEventListener('focus', () => { addr.select(); suggestions = buildSuggestions(addr.value); suggCursor = -1; renderSuggestions(); });
    addr.addEventListener('input', () => { suggestions = buildSuggestions(addr.value); suggCursor = -1; renderSuggestions(); });
    addr.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); suggCursor = Math.min(suggestions.length - 1, suggCursor + 1); renderSuggestions(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); suggCursor = Math.max(-1, suggCursor - 1); renderSuggestions(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (suggCursor >= 0 && suggestions[suggCursor] && suggestions[suggCursor].tabId) { closeSuggestions(); call('tab:activate', { id: suggestions[suggCursor].tabId }); }
        else if (suggCursor >= 0 && suggestions[suggCursor] && suggestions[suggCursor].value) submitAddress(suggestions[suggCursor].value);
        else submitAddress();
      } else if (e.key === 'Escape') { closeSuggestions(); addr.blur(); }
    });
    addr.addEventListener('blur', () => setTimeout(closeSuggestions, 150));

    /* Find bar */
    $('find-input').addEventListener('input', () => call('find:start', { text: $('find-input').value }));
    $('find-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); call('find:next', { text: $('find-input').value, forward: !e.shiftKey }); }
      else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
    });
    $('find-next').addEventListener('click', () => call('find:next', { text: $('find-input').value, forward: true }));
    $('find-prev').addEventListener('click', () => call('find:next', { text: $('find-input').value, forward: false }));
    $('find-close').addEventListener('click', closeFind);

    /* Window controls + break exit */
    $('win-min').addEventListener('click', () => call('window:minimize'));
    $('win-max').addEventListener('click', () => call('window:maximize'));
    $('win-close').addEventListener('click', () => call('window:close'));
    $('pause-end').addEventListener('click', () => call('focus:stop'));

    /* Keyboard */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target) {
        if (e.target.id === 'block-input') { e.preventDefault(); const b = visibleAction('add-block'); if (b) b.click(); return; }
        if (e.target.id === 'allow-input') { e.preventDefault(); const b = visibleAction('add-allow'); if (b) b.click(); return; }
        if (e.target.id === 'guard-pin-in') {
          e.preventDefault();
          const b = visibleAction('guard-unlock') || visibleAction('guard-set-pin');
          if (b) b.click();
          return;
        }
      }
      if (e.key === 'Escape') {
        if (!$('tab-ctx').hidden) { $('tab-ctx').hidden = true; return; }
        if (!$('modal-backdrop').hidden) { closeModal(); return; }
        if (!$('suggestions').hidden) { closeSuggestions(); return; }
        if (findOpen) { closeFind(); return; }
        if (menuOpen) { menuOpen = false; renderMenu(); return; }
        if (railPopover) { railPopover = null; renderRailPopover(); renderLeftRail(); syncInsets(); return; }
        if (panelOpen) { closePanel(); return; }
        return;
      }
      if (!api.isElectron && (e.ctrlKey || e.metaKey)) {
        const k = e.key.toLowerCase();
        if (k === 'k') { e.preventDefault(); toggleRailPopover('break'); }
        else if (k === 'l') { e.preventDefault(); handleShortcut('focus-address'); }
        else if (k === 'n' && e.shiftKey) { e.preventDefault(); call('tab:new', { url: 'selah://newtab', private: true }); }
        else if (k === 'n') { e.preventDefault(); call('tab:new', { url: 'selah://newtab' }); }
        else if (k === 'n' && e.shiftKey) { e.preventDefault(); call('tab:new', { url: 'selah://newtab', private: true }); }
        else if (k === 'n') { e.preventDefault(); call('tab:new', { url: 'selah://newtab' }); }
        else if (k === 't' && e.shiftKey) { e.preventDefault(); call('tab:restore'); }
        else if (k === 'a' && e.shiftKey) { e.preventDefault(); openTabSearch(); }
        else if (k === 't') { e.preventDefault(); call('tab:new', { url: 'selah://newtab' }); }
        else if (k === 'w') { e.preventDefault(); const t = activeTab(); if (t) call('tab:close', { id: t.id }); }
        else if (k === 'r') { e.preventDefault(); call('nav:action', { action: 'reload' }); }
        else if (k === 'f') { e.preventDefault(); openFind(); }
        else if (k === 'h') { e.preventDefault(); openPanel('history'); }
        else if (k === 'j') { e.preventDefault(); openPanel('downloads'); }
        else if (k === ',') { e.preventDefault(); call('tab:new', { url: 'selah://settings' }); }
        else if (k === 'b' && e.shiftKey) { e.preventDefault(); openPanel('bookmarks'); }
        else if (k === 'b') { e.preventDefault(); call('settings:set', { patch: { showBookmarksBar: !(S.settings || {}).showBookmarksBar } }); }
        else if (k === 'd') { e.preventDefault(); const t = activeTab(); if (t && t.type === 'web') call('bookmark:add', { title: t.title, url: t.url }); }
        else if (k === 'p' && e.shiftKey) { e.preventDefault(); toggleRailPopover('break'); }
        else if (k === 'p') { e.preventDefault(); call('nav:action', { action: 'print' }); }
        else if (k === 's') { e.preventDefault(); call('nav:action', { action: 'save' }); }
        else if (k === 'e' && e.shiftKey) { e.preventDefault(); call('tab:new', { url: 'selah://today' }); }
        else if (k === '=' || k === '+') { e.preventDefault(); call('zoom', { direction: 'in' }); }
        else if (k === '-') { e.preventDefault(); call('zoom', { direction: 'out' }); }
        else if (k === '0') { e.preventDefault(); call('zoom', { direction: 'reset' }); }
        else if (k === 'tab') {
          e.preventDefault();
          const list = workspaceTabs();
          const i = list.findIndex(t => t.id === S.activeId);
          const next = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length];
          if (next) call('tab:activate', { id: next.id });
        }
        else if (/^[1-9]$/.test(k)) {
          e.preventDefault();
          if (e.shiftKey) {
            const ws = S.workspaces || B.WORKSPACES;
            const idx = k === '9' ? ws.length - 1 : Number(k) - 1;
            if (ws[idx]) call('workspace:switch', { id: ws[idx].id });
          } else {
            const list = workspaceTabs();
            const idx = k === '9' ? list.length - 1 : Number(k) - 1;
            if (list[idx]) call('tab:activate', { id: list[idx].id });
          }
        }
      } else if (!api.isElectron && e.altKey && !e.ctrlKey) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); call('nav:action', { action: 'back' }); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); call('nav:action', { action: 'forward' }); }
        else if (e.key === 'Home') { e.preventDefault(); call('nav:action', { action: 'home' }); }
      } else if (!api.isElectron && e.key === 'F11') {
        call('window:fullscreen');
      }
    });

    window.addEventListener('resize', layoutChrome);

    /* Clock ticker */
    setInterval(() => {
      const c = $('live-clock');
      if (!c) return;
      const now = new Date();
      c.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    }, 15000);

    /* Main-process IPC events */
    api.on('state', (s) => applyState(s));
    api.on('toast', (p) => showToast(p.text, p.kind));
    api.on('panel:open', (name) => openPanel(name));
    api.on('shortcut', handleShortcut);
    api.on('window:resize', layoutChrome);
    api.on('find:result', (r) => {
      $('find-count').textContent = r.matches === 0 ? 'No matches' : (r.activeMatchOrdinal || 0) + ' / ' + r.matches;
    });
  }

  async function boot() {
    wire();
    const initial = await api.invoke('bootstrap');
    applyState(initial || {});
    renderMenu();
    layoutChrome();
    /* News is opt-in: fetch only when the feed is actually visible. */
    const s0 = S.settings || {};
    if ((s0.showNewsOnStart && activeTab() && activeTab().internalName === 'newtab') ||
        (activeTab() && activeTab().internalName === 'news')) refreshNews(false);
  }

  boot();
})();
