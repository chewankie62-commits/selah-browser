'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const guard = require('../shared/guard');
const browserData = require('../shared/browser-data');

const DEFAULTS = () => ({
  settings: Object.assign({}, guard.DEFAULT_SETTINGS, {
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
    focusMinutes: 10,
    firstRunDone: false,
    faithMode: 'full',
    railExpanded: false,
    guardPinHash: '',
    guardLocked: false,
    allowBypass: true,
    guardFailedAttempts: 0,
    guardLockoutUntil: 0,
    sitePermissions: {}
  }),
  speedDial: browserData.DEFAULT_SPEED_DIAL.map(x => Object.assign({}, x)),
  workspaces: browserData.WORKSPACES.map(x => Object.assign({}, x)),
  extensions: browserData.BUILTIN_EXTENSIONS.concat(browserData.SELAH_ADDONS).map(x => Object.assign({}, x)),
  unpackedExtensions: [],
  bookmarks: [
    { id: 'b1', title: 'Bible Gateway (KJV)', url: 'https://www.biblegateway.com/', folder: 'Faith' },
    { id: 'b2', title: 'YouVersion Bible', url: 'https://www.bible.com/', folder: 'Faith' },
    { id: 'b3', title: 'Desiring God', url: 'https://www.desiringgod.org/', folder: 'Faith' },
    { id: 'b4', title: 'Hymnary', url: 'https://hymnary.org/', folder: 'Faith' },
    { id: 'b5', title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/', folder: 'Everyday' },
    { id: 'b6', title: 'Wikipedia', url: 'https://en.wikipedia.org/', folder: 'Everyday' }
  ],
  quickLinks: [],
  workspaces: browserData.WORKSPACES.map(x => Object.assign({}, x)),
  history: [],
  downloads: [],
  journal: [],
  readingPlan: {},
  stats: { date: '', blockedToday: 0, blockedTotal: 0, versesRead: 0, trackersBlocked: 0, byCategory: {} },
  closedTabs: [],
  session: []
});

class Store {
  constructor() {
    this.dir = app.getPath('userData');
    this.file = path.join(this.dir, 'selah-state.json');
    this.data = DEFAULTS();
    this.load();
    this.rollStatsIfNeeded();
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        const d = DEFAULTS();
        /* Migrate legacy theme names cleanly */
        if (parsed.settings && parsed.settings.theme === 'parchment') parsed.settings.theme = 'light';
        if (parsed.settings && parsed.settings.theme === 'vespers') {
          parsed.settings.theme = 'dark';
          if (!parsed.settings.wallpaper) parsed.settings.wallpaper = 'vespers';
        }
        this.data = Object.assign(d, parsed, {
          settings: Object.assign({}, d.settings, parsed.settings || {}),
          stats: Object.assign({}, d.stats, parsed.stats || {})
        });
        /* Refresh catalog copy without overwriting the user's install/toggle/pin state. */
        const known = new Map((this.data.extensions || []).map(e => [e.id, e]));
        for (const catalogExt of d.extensions) {
          const existing = known.get(catalogExt.id);
          if (!existing) {
            this.data.extensions.push(catalogExt);
            continue;
          }
          for (const key of ['name','version','author','category','description','builtIn','color','badge']) {
            existing[key] = catalogExt[key];
          }
        }
      }
    } catch (err) {
      console.error('[Selah] Could not read saved state:', err.message);
      this.data = DEFAULTS();
    }
  }

  save() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('[Selah] Could not save state:', err.message);
    }
  }

  rollStatsIfNeeded() {
    const today = require('../shared/content').dateKey();
    if (this.data.stats.date !== today) {
      this.data.stats.date = today;
      this.data.stats.blockedToday = 0;
      this.save();
    }
  }

  get(key) { return this.data[key]; }
  set(key, value) { this.data[key] = value; this.save(); }

  settings() { return this.data.settings; }

  addWorkspace(name, icon) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) throw new Error('Workspace name is required');
    if (this.data.workspaces.some(w => w.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('A workspace with that name already exists');
    }
    const ws = {
      id: 'ws-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: clean,
      icon: icon || 'i-grid'
    };
    this.data.workspaces.push(ws);
    this.save();
    return ws;
  }

  renameWorkspace(id, name) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) throw new Error('Workspace name is required');
    if (this.data.workspaces.some(w => w.id !== id && w.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('A workspace with that name already exists');
    }
    const ws = this.data.workspaces.find(w => w.id === id);
    if (!ws) throw new Error('Workspace not found');
    ws.name = clean;
    this.save();
    return ws;
  }

  deleteWorkspace(id) {
    if (id === 'general') throw new Error('The Main workspace cannot be deleted');
    this.data.workspaces = this.data.workspaces.filter(w => w.id !== id);
    if (!this.data.workspaces.length) this.data.workspaces = DEFAULTS().workspaces;
    this.save();
    return this.data.workspaces;
  }

  addWorkspace(name, icon) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) throw new Error('Workspace name is required');
    if (this.data.workspaces.some(w => w.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('A workspace with that name already exists');
    }
    const ws = { id: 'ws-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: clean, icon: icon || 'i-grid' };
    this.data.workspaces.push(ws);
    this.save();
    return ws;
  }

  renameWorkspace(id, name) {
    const clean = String(name || '').trim().slice(0, 24);
    if (!clean) throw new Error('Workspace name is required');
    if (this.data.workspaces.some(w => w.id !== id && w.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('A workspace with that name already exists');
    }
    const ws = this.data.workspaces.find(w => w.id === id);
    if (!ws) throw new Error('Workspace not found');
    ws.name = clean;
    this.save();
    return ws;
  }

  deleteWorkspace(id) {
    if (id === 'general') throw new Error('The Main workspace cannot be deleted');
    this.data.workspaces = this.data.workspaces.filter(w => w.id !== id);
    if (!this.data.workspaces.length) this.data.workspaces = DEFAULTS().workspaces;
    this.save();
    return this.data.workspaces;
  }

  updateSettings(patch) {
    this.data.settings = Object.assign({}, this.data.settings, patch);
    /* Keep core protection extensions synced with settings */
    if ('guardEnabled' in patch) {
      const ext = (this.data.extensions || []).find(e => e.id === 'selah-guard');
      if (ext) ext.enabled = Boolean(patch.guardEnabled);
    }
    if ('blockTrackers' in patch) {
      const ext = (this.data.extensions || []).find(e => e.id === 'selah-shield');
      if (ext) ext.enabled = Boolean(patch.blockTrackers);
    }
    this.save();
    return this.data.settings;
  }

  addSpeedDial(title, url) {
    const cleanUrl = /^https?:\/\//i.test(url) ? url : 'https://' + url;
    const host = guard.hostnameOf(cleanUrl).replace(/^www\./, '');
    const glyph = (title || host || 'W').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'W';
    const colors = ['#3d6b57', '#3e6889', '#8e4a3b', '#9a7438', '#6d4c73', '#475569'];
    const color = colors[this.data.speedDial.length % colors.length];
    this.data.speedDial.push({
      id: 'sd' + Date.now().toString(36),
      title: title || host || cleanUrl,
      url: cleanUrl,
      glyph,
      color
    });
    this.save();
    return this.data.speedDial;
  }

  removeSpeedDial(id) {
    this.data.speedDial = (this.data.speedDial || []).filter(s => s.id !== id);
    this.save();
    return this.data.speedDial;
  }

  toggleExtension(id, enabled) {
    const ext = (this.data.extensions || []).find(e => e.id === id);
    if (!ext) return this.data.extensions;
    ext.enabled = typeof enabled === 'boolean' ? enabled : !ext.enabled;
    if (id === 'selah-guard') this.data.settings.guardEnabled = ext.enabled;
    if (id === 'selah-shield') this.data.settings.blockTrackers = ext.enabled;
    this.save();
    return this.data.extensions;
  }

  installExtension(id) {
    const ext = (this.data.extensions || []).find(e => e.id === id);
    if (!ext) return this.data.extensions;
    ext.installed = true;
    ext.enabled = true;
    this.save();
    return this.data.extensions;
  }

  uninstallExtension(id) {
    const ext = (this.data.extensions || []).find(e => e.id === id);
    if (!ext || ext.builtIn) return this.data.extensions;
    ext.installed = false;
    ext.enabled = false;
    ext.pinned = false;
    ext.runtimeId = '';
    this.save();
    return this.data.extensions;
  }

  pinExtension(id) {
    const ext = (this.data.extensions || []).find(e => e.id === id);
    if (!ext) return this.data.extensions;
    ext.pinned = !ext.pinned;
    this.save();
    return this.data.extensions;
  }

  addHistory(entry) {
    const h = this.data.history;
    if (h.length && h[0].url === entry.url && Date.now() - h[0].at < 60000) {
      h[0].at = Date.now();
      if (entry.title) h[0].title = entry.title;
    } else {
      h.unshift(Object.assign({ at: Date.now(), id: 'h' + Date.now() + Math.random().toString(36).slice(2, 6) }, entry));
    }
    if (h.length > 4000) h.length = 4000;
    this.save();
  }

  addDownload(entry) {
    this.data.downloads = this.data.downloads || [];
    this.data.downloads = this.data.downloads.filter(d => d.id !== entry.id);
    this.data.downloads.unshift(entry);
    if (this.data.downloads.length > 200) this.data.downloads.length = 200;
    this.save();
    return this.data.downloads;
  }

  updateHistoryTitle(url, title) {
    if (!url || !title) return;
    const item = this.data.history.find(h => h.url === url);
    if (item) { item.title = title; this.save(); }
  }

  addBookmark(title, url, folder) {
    const protocol = (() => { try { return new URL(url).protocol; } catch (e) { return ''; } })();
    if (!['http:', 'https:', 'selah:'].includes(protocol)) throw new Error('Only web links can be bookmarked');
    if (this.data.bookmarks.some(b => b.url === url)) return this.data.bookmarks;
    this.data.bookmarks.push({
      id: 'b' + Date.now() + Math.random().toString(36).slice(2, 6),
      title: title || url, url, folder: folder || 'Other'
    });
    this.save();
    return this.data.bookmarks;
  }

  removeBookmark(id) {
    this.data.bookmarks = this.data.bookmarks.filter(b => b.id !== id);
    this.save();
    return this.data.bookmarks;
  }

  recordBlock(category) {
    this.rollStatsIfNeeded();
    const s = this.data.stats;
    s.blockedToday += 1;
    s.blockedTotal += 1;
    s.byCategory[category] = (s.byCategory[category] || 0) + 1;
    this.save();
    return s;
  }

  recordVerse() {
    this.rollStatsIfNeeded();
    this.data.stats.versesRead += 1;
    this.save();
  }

  clearHistory() { this.data.history = []; this.save(); }

  addJournal(text) {
    const clean = String(text || '').trim();
    if (!clean) return this.data.journal;
    this.data.journal = this.data.journal || [];
    this.data.journal.unshift({ id: 'j' + Date.now().toString(36), text: clean, at: Date.now() });
    if (this.data.journal.length > 200) this.data.journal.length = 200;
    this.save();
    return this.data.journal;
  }

  removeJournal(id) {
    this.data.journal = (this.data.journal || []).filter(j => j.id !== id);
    this.save();
    return this.data.journal;
  }

  toggleReadingPlan(dateKey, slot) {
    this.data.readingPlan = this.data.readingPlan || {};
    const day = this.data.readingPlan[dateKey] || {};
    day[slot] = !day[slot];
    this.data.readingPlan[dateKey] = day;
    this.save();
    return this.data.readingPlan;
  }

  clearAllData() {
    const settings = this.data.settings;
    this.data = DEFAULTS();
    settings.activeWorkspace = 'general';
    this.data.settings = settings;
    this.save();
  }
}

module.exports = Store;
