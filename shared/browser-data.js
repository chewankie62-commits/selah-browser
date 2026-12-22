/* Selah shared browser data: wallpapers, extensions, curated news,
 * speed-dial defaults, soundscape presets, and guided break exercises.
 * Dependency-free UMD so it works in Electron main, renderer, Node, and preview.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (typeof window !== 'undefined') window.SelahBrowser = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WALLPAPERS = [
    {
      id: 'valley',
      name: 'Golden Valley',
      subtitle: 'Alpine morning mist',
      file: 'assets/wall-valley.jpg',
      mode: 'light',
      scrim: 'rgba(24, 30, 26, 0.14)',
      accent: '#3d6b57'
    },
    {
      id: 'air',
      name: 'Iridescent Air',
      subtitle: 'Luminous soft mist',
      file: 'assets/wall-air.jpg',
      mode: 'light',
      scrim: 'rgba(30, 36, 48, 0.06)',
      accent: '#4a6b8a'
    },
    {
      id: 'sage',
      name: 'Sage Mist',
      subtitle: 'Scandinavian watercolor',
      file: 'assets/wall-sage.jpg',
      mode: 'light',
      scrim: 'rgba(28, 36, 30, 0.04)',
      accent: '#4f735b'
    },
    {
      id: 'waters',
      name: 'Still Waters',
      subtitle: 'Nordic dawn fjord',
      file: 'assets/wall-waters.jpg',
      mode: 'light',
      scrim: 'rgba(20, 30, 42, 0.12)',
      accent: '#426982'
    },
    {
      id: 'vespers',
      name: 'Evening Fjord',
      subtitle: 'Quiet twilight lake',
      file: 'assets/wall-vespers.jpg',
      mode: 'dark',
      scrim: 'rgba(8, 12, 18, 0.22)',
      accent: '#7aa9c4'
    }
  ];

  var ACCENTS = [
    { id: 'sage',   name: 'Nordic Sage',   hex: '#3d6b57', darkHex: '#7cb59a' },
    { id: 'sky',    name: 'Fjord Blue',    hex: '#3e6889', darkHex: '#7aaed6' },
    { id: 'clay',   name: 'Warm Clay',     hex: '#8e4a3b', darkHex: '#d48d7a' },
    { id: 'amber',  name: 'Candle Gold',   hex: '#9a7438', darkHex: '#d8b473' },
    { id: 'slate',  name: 'Graphite',      hex: '#475569', darkHex: '#94a3b8' },
    { id: 'plum',   name: 'Quiet Plum',    hex: '#6d4c73', darkHex: '#b894bf' }
  ];

  var DEFAULT_SPEED_DIAL = [
    { id: 'sd1', title: 'Bible Gateway', url: 'https://www.biblegateway.com/', glyph: 'BG', color: '#8f3f2f' },
    { id: 'sd2', title: 'YouVersion',    url: 'https://www.bible.com/',        glyph: 'YV', color: '#6b4c3b' },
    { id: 'sd3', title: 'Desiring God',  url: 'https://www.desiringgod.org/',  glyph: 'DG', color: '#395d52' },
    { id: 'sd4', title: 'Wikipedia',     url: 'https://en.wikipedia.org/',     glyph: 'W',  color: '#334155' },
    { id: 'sd5', title: 'Hymnary',       url: 'https://hymnary.org/',          glyph: 'Hy', color: '#7c5d3a' },
    { id: 'sd6', title: 'Maps',          url: 'https://www.openstreetmap.org/',glyph: 'M',  color: '#3d6b57' },
    { id: 'sd7', title: 'GitHub',        url: 'https://github.com/',           glyph: 'GH', color: '#24292f' }
  ];

  var BUILTIN_EXTENSIONS = [
    {
      id: 'selah-guard',
      name: 'Pure Web Guard',
      version: '2.0.0',
      author: 'Selah Browser',
      category: 'Protection',
      description: 'Keeps pornography, gambling, occult, and harmful domains out of reach with a calm pause screen and Scripture.',
      enabled: true,
      installed: true,
      pinned: true,
      builtIn: true,
      color: '#3d6b57',
      badge: 'PG', shortLabel: 'Guard'
    },
    {
      id: 'selah-shield',
      name: 'Tracker & Ad Filter',
      version: '2.0.0',
      author: 'Selah Browser',
      category: 'Privacy',
      description: 'Blocks known advertising and tracking hosts. It is a maintained local list, not a complete anti-tracking guarantee.',
      enabled: true,
      installed: true,
      pinned: true,
      builtIn: true,
      color: '#3e6889',
      badge: 'AD', shortLabel: 'Ad filter'
    },
    {
      id: 'scripture-lens',
      name: 'Scripture Quick Lookup',
      version: '1.4.0',
      author: 'Selah Browser',
      category: 'Faith',
      description: 'Adds !b address-bar Bible search, instant KJV verse cards in suggestions, and right-click Scripture lookup.',
      enabled: true,
      installed: true,
      pinned: true,
      builtIn: true,
      color: '#9a7438',
      badge: 'KJV', shortLabel: 'Scripture'
    },
    {
      id: 'quiet-feeds',
      name: 'Algorithmic Feed Quieter',
      version: '1.2.0',
      author: 'Selah Browser',
      category: 'Focus',
      description: 'Hides YouTube Shorts, endless Reels carousels, and distracting sidebar recommendations so you browse intentionally.',
      enabled: true,
      installed: true,
      pinned: false,
      builtIn: true,
      color: '#6d4c73',
      badge: 'QF', shortLabel: 'Feeds'
    },
    {
      id: 'cookie-calm',
      name: 'Cookie Consent Banner Hider',
      version: '1.1.0',
      author: 'Selah Browser',
      category: 'Privacy',
      description: 'Hides some recognized consent overlays with CSS only. It does not choose or submit a consent preference and may not work on every site.',
      enabled: false,
      installed: true,
      pinned: false,
      builtIn: true,
      color: '#475569',
      badge: 'CC', shortLabel: 'Cookies'
    },
    {
      id: 'evening-dim',
      name: 'Evening Page Dimmer',
      version: '1.0.0',
      author: 'Selah Browser',
      category: 'Appearance',
      description: 'Applies a gentle warm dark filter to bright web pages during evening browsing to reduce eye strain.',
      enabled: false,
      installed: true,
      pinned: false,
      builtIn: true,
      color: '#2c3e50',
      badge: 'ED', shortLabel: 'Evening'
    }
  ];

  var SELAH_ADDONS = [
    {
      id: 'reading-plan',
      name: 'Daily Reading Plan',
      version: '1.3.0',
      author: 'Selah Browser',
      category: 'Faith',
      description: 'Tracks daily Old Testament, New Testament, and Psalm chapters right from your Selah Start Page and Today view.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#8e4a3b',
      badge: 'BP', shortLabel: 'Plan'
    },
    {
      id: 'clean-reader',
      name: 'Readable Page Width',
      version: '1.5.2',
      author: 'Selah Browser',
      category: 'Focus',
      description: 'Limits article width and softens common sidebars for easier reading. Page layouts vary, so results depend on each site.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#3d6b57',
      badge: 'CR', shortLabel: 'Reader'
    },
    {
      id: 'prayer-bell',
      name: 'Prayer Bell',
      version: '1.0.4',
      author: 'Selah Browser',
      category: 'Faith',
      description: 'A manually triggered, quiet chime for a short prayer pause. It does not run scheduled reminders.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#9a7438',
      badge: 'LH', shortLabel: 'Chime'
    },
    {
      id: 'tab-sleep',
      name: 'Tab Rest & Memory Saver',
      version: '2.1.0',
      author: 'Selah Browser',
      category: 'Productivity',
      description: 'Puts inactive background tabs to sleep after 20 minutes to keep your laptop quiet, cool, and fast.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#3e6889',
      badge: 'TS', shortLabel: 'Tab rest'
    },
    {
      id: 'accountability-log',
      name: 'Weekly Reflection Journal',
      version: '1.1.0',
      author: 'Selah Browser',
      category: 'Protection',
      description: 'Private, on-device weekly check-in notes to review habits, gratitude, and victories with a mentor.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#5b6e58',
      badge: 'RJ', shortLabel: 'Journal'
    },
    {
      id: 'sponsor-skip',
      name: 'Distraction & Clickbait Filter',
      version: '1.2.1',
      author: 'Selah Browser',
      category: 'Focus',
      description: 'Hides a small set of common promoted and sensational elements on supported sites. Coverage varies by page layout.',
      enabled: false,
      installed: false,
      pinned: false,
      builtIn: false,
      color: '#6d4c73',
      badge: 'DC', shortLabel: 'Focus'
    }
  ];

  var SOUNDSCAPES = [
    {
      id: 'still-waters',
      name: 'Still Waters',
      subtitle: 'Gentle shore waves · Alpha 10 Hz',
      ambientType: 'waves',
      padNotes: [261.63, 329.63, 392.00], /* C major */
      beatHz: 10,
      carrierHz: 180,
      defaults: { ambient: 65, pad: 45, beats: 30 },
      color: '#3e6889'
    },
    {
      id: 'morning-rain',
      name: 'Morning Rain',
      subtitle: 'Soft steady rain · Calm 8 Hz',
      ambientType: 'rain',
      padNotes: [220.00, 261.63, 329.63], /* A minor warm */
      beatHz: 8,
      carrierHz: 164,
      defaults: { ambient: 72, pad: 38, beats: 25 },
      color: '#3d6b57'
    },
    {
      id: 'deep-study',
      name: 'Deep Study',
      subtitle: 'Warm pine wind · Focus Beta 14 Hz',
      ambientType: 'wind',
      padNotes: [293.66, 369.99, 440.00], /* D major */
      beatHz: 14,
      carrierHz: 200,
      defaults: { ambient: 50, pad: 42, beats: 38 },
      color: '#9a7438'
    },
    {
      id: 'cathedral',
      name: 'Cathedral Stillness',
      subtitle: 'Soft resonant fifths · Prayer Theta 6 Hz',
      ambientType: 'wind',
      padNotes: [196.00, 293.66, 392.00], /* G open fifth */
      beatHz: 6,
      carrierHz: 148,
      defaults: { ambient: 30, pad: 68, beats: 32 },
      color: '#6d4c73'
    },
    {
      id: 'evening-peace',
      name: 'Evening Peace',
      subtitle: 'Quiet night breeze · Rest Theta 5 Hz',
      ambientType: 'waves',
      padNotes: [174.61, 220.00, 261.63], /* F major */
      beatHz: 5,
      carrierHz: 140,
      defaults: { ambient: 60, pad: 52, beats: 28 },
      color: '#475569'
    }
  ];

  var BREAK_EXERCISES = [
    {
      id: 'breath-prayer',
      name: 'Breath Prayer',
      duration: 3,
      tagline: '4-4-4-4 box breathing paired with Scripture',
      pattern: [
        { phase: 'Inhale', secs: 4, line: '“The LORD is my shepherd…”' },
        { phase: 'Hold',   secs: 4, line: 'Rest in His presence' },
        { phase: 'Exhale', secs: 4, line: '“…I shall not want.”' },
        { phase: 'Rest',   secs: 4, line: 'Psalm 23:1' }
      ],
      verse: { ref: 'Psalm 46:10', text: 'Be still, and know that I am God.' }
    },
    {
      id: 'temptation-reset',
      name: 'Temptation Escape',
      duration: 3,
      tagline: 'Step back, slow your pulse, and choose on purpose',
      pattern: [
        { phase: 'Inhale', secs: 4, line: '“Create in me a clean heart, O God”' },
        { phase: 'Hold',   secs: 7, line: 'Step back from the screen' },
        { phase: 'Exhale', secs: 8, line: '“…and renew a right spirit within me.”' }
      ],
      verse: { ref: '1 Corinthians 10:13', text: 'God is faithful… and will with the temptation also make a way to escape.' },
      steps: [
        'Close the tab that triggered the pull.',
        'Stand up and move to another room or open a window.',
        'Text one trusted friend if today has been heavy.'
      ]
    },
    {
      id: 'eye-posture',
      name: 'Eyes & Posture',
      duration: 2,
      tagline: '20-20-20 eye rest and gentle neck release',
      pattern: [
        { phase: 'Inhale', secs: 4, line: 'Look 20 feet away from your screen' },
        { phase: 'Hold',   secs: 4, line: 'Drop your shoulders away from your ears' },
        { phase: 'Exhale', secs: 6, line: 'Unclench your jaw and soften your gaze' }
      ],
      verse: { ref: 'Psalm 127:2', text: 'For so he giveth his beloved sleep.' }
    },
    {
      id: 'examen',
      name: 'Quiet Examen',
      duration: 4,
      tagline: 'Notice gratitude, confess honestly, begin again',
      pattern: [
        { phase: 'Inhale', secs: 5, line: 'Name one gift from today' },
        { phase: 'Hold',   secs: 4, line: 'Give thanks quietly' },
        { phase: 'Exhale', secs: 6, line: 'Release one burden to Christ' }
      ],
      verse: { ref: '1 Peter 5:7', text: 'Casting all your care upon him; for he careth for you.' }
    }
  ];

  var NEWS_CATEGORIES = ['All', 'Faith & Church', 'World', 'Technology & Science', 'Family & Living'];

  var RSS_FEEDS = [
    { category: 'Faith & Church',       source: 'Christianity Today',    url: 'https://www.christianitytoday.com/feed/',              accent: '#3d6b57' },
    { category: 'Faith & Church',       source: 'The Gospel Coalition',  url: 'https://www.thegospelcoalition.org/feed/',           accent: '#4a6b5b' },
    { category: 'Faith & Church',       source: 'Relevant Magazine',     url: 'https://relevantmagazine.com/feed/',                 accent: '#8e4a3b' },
    { category: 'Family & Living',      source: 'Focus on the Family',   url: 'https://www.focusonthefamily.com/feed/',             accent: '#9a7438' },
    { category: 'World',                source: 'BBC World News',        url: 'https://feeds.bbci.co.uk/news/world/rss.xml',        accent: '#3e6889' },
    { category: 'World',                source: 'NPR News',              url: 'https://feeds.npr.org/1001/rss.xml',                 accent: '#475569' },
    { category: 'World',                source: 'PBS NewsHour',          url: 'https://www.pbs.org/newshour/feeds/rss/headlines',   accent: '#3a5d7c' },
    { category: 'Technology & Science', source: 'Ars Technica',          url: 'https://feeds.arstechnica.com/arstechnica/index',    accent: '#6d4c73' },
    { category: 'Technology & Science', source: 'NASA',                  url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',     accent: '#2f5d8a' }
  ];

  /* Test hook: a sandbox can point the feed list at a local capture server
   * (SELAH_TEST_FEEDS = JSON array of {url, source, category, accent}) so the
   * news pipeline's exact requests can be counted. Never set in production. */
  if (typeof process !== 'undefined' && process.env && process.env.SELAH_TEST_FEEDS) {
    try {
      const testFeeds = JSON.parse(process.env.SELAH_TEST_FEEDS);
      if (Array.isArray(testFeeds) && testFeeds.length) RSS_FEEDS = testFeeds;
    } catch (e) { /* ignore malformed override */ }
  }

  /* Offline fallback pointers to real, official organizations (replaced automatically by live RSS when online). */
  var CURATED_NEWS = [
    {
      id: 'off-ct',
      category: 'Faith & Church',
      source: 'Christianity Today',
      time: 'Source directory',
      readTime: 'Website',
      title: 'Christianity Today — Church News, Theology & Global Christian Reporting',
      summary: 'Read current news, essays, and reporting on the global church directly from Christianity Today.',
      url: 'https://www.christianitytoday.com/',
      accent: '#3d6b57',
      featured: true
    },
    {
      id: 'off-tgc',
      category: 'Faith & Church',
      source: 'The Gospel Coalition',
      time: 'Source directory',
      readTime: 'Website',
      title: 'The Gospel Coalition — Biblical Resources, Articles & Cultural Commentary',
      summary: 'Explore Scripture-centered articles, book reviews, and essays on faith and everyday life.',
      url: 'https://www.thegospelcoalition.org/',
      accent: '#4a6b5b'
    },
    {
      id: 'off-bg',
      category: 'Faith & Church',
      source: 'Bible Gateway Blog',
      time: 'Source directory',
      readTime: 'Website',
      title: 'Bible Gateway — Daily Devotionals, Reading Plans & Scripture Study',
      summary: 'Search passages in multiple translations, follow reading plans, and explore study notes.',
      url: 'https://www.biblegateway.com/blog/',
      accent: '#8e4a3b'
    },
    {
      id: 'off-fotf',
      category: 'Family & Living',
      source: 'Focus on the Family',
      time: 'Source directory',
      readTime: 'Website',
      title: 'Focus on the Family — Marriage, Parenting & Christian Home Guidance',
      summary: 'Practical biblical counsel for families, parents, and healthy household rhythms.',
      url: 'https://www.focusonthefamily.com/',
      accent: '#9a7438'
    },
    {
      id: 'off-bbc',
      category: 'World',
      source: 'BBC World News',
      time: 'Source directory',
      readTime: 'Website',
      title: 'BBC News — International Headlines & World Reporting',
      summary: 'Global news coverage and in-depth reporting from BBC correspondents worldwide.',
      url: 'https://www.bbc.com/news/world',
      accent: '#3e6889'
    },
    {
      id: 'off-npr',
      category: 'World',
      source: 'NPR News',
      time: 'Source directory',
      readTime: 'Website',
      title: 'NPR — National & International Public Radio Journalism',
      summary: 'Breaking stories, science, culture, and global reporting from National Public Radio.',
      url: 'https://www.npr.org/sections/news/',
      accent: '#475569'
    },
    {
      id: 'off-ars',
      category: 'Technology & Science',
      source: 'Ars Technica',
      time: 'Source directory',
      readTime: 'Website',
      title: 'Ars Technica — Technology, Computing, Security & Science',
      summary: 'In-depth reporting on software, privacy, science, and computing.',
      url: 'https://arstechnica.com/',
      accent: '#6d4c73'
    },
    {
      id: 'off-nasa',
      category: 'Technology & Science',
      source: 'NASA',
      time: 'Source directory',
      readTime: 'Website',
      title: 'NASA — Space Exploration, Earth Science & Mission Updates',
      summary: 'Official mission dispatches and imagery from the National Aeronautics and Space Administration.',
      url: 'https://www.nasa.gov/news/',
      accent: '#2f5d8a'
    }
  ];

  var WORKSPACES = [
    { id: 'general', name: 'Main',  icon: 'i-grid' },
    { id: 'faith',   name: 'Faith', icon: 'i-verse' },
    { id: 'study',   name: 'Study', icon: 'i-bookmarks' }
  ];

  return {
    WALLPAPERS: WALLPAPERS,
    ACCENTS: ACCENTS,
    DEFAULT_SPEED_DIAL: DEFAULT_SPEED_DIAL,
    BUILTIN_EXTENSIONS: BUILTIN_EXTENSIONS,
    SELAH_ADDONS: SELAH_ADDONS,
    SOUNDSCAPES: SOUNDSCAPES,
    BREAK_EXERCISES: BREAK_EXERCISES,
    NEWS_CATEGORIES: NEWS_CATEGORIES,
    RSS_FEEDS: RSS_FEEDS,
    CURATED_NEWS: CURATED_NEWS,
    WORKSPACES: WORKSPACES
  };
});
