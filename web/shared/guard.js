/* Selah Guard — on-device, transparent URL classification.
 * Nothing here phones home. All lists are local, visible and editable in Settings.
 * This is a coarse hostname/URL filter, not a content scanner: it is a fence,
 * not a guarantee. The user can always allow a domain or turn the Guard off.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (typeof window !== 'undefined') window.SelahGuard = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORIES = {
    adult:      { label: 'Sexual content',       blurb: 'Pornography and explicit material',        level: 1 },
    gambling:   { label: 'Gambling',             blurb: 'Betting, casinos and wagering',             level: 1 },
    substances: { label: 'Intoxicants',          blurb: 'Drug marketplaces and glorification',      level: 2 },
    occult:     { label: 'Occult & divination',  blurb: 'Horoscopes, psychics and spellcraft',      level: 2 },
    hatred:     { label: 'Hatred & cruelty',     blurb: 'Hate groups, gore and abuse',              level: 1 },
    piracy:     { label: 'Piracy',               blurb: 'Stolen media and cracked software',        level: 2 },
    scams:      { label: 'Fraud & schemes',      blurb: 'Doublers, phishing and fake shops',        level: 2 }
  };

  var DOMAINS = {
    adult: [
      'pornhub.com','xvideos.com','xnxx.com','xhamster.com','redtube.com','youporn.com',
      'tube8.com','spankbang.com','brazzers.com','bangbros.com','naughtyamerica.com',
      'realitykings.com','kink.com','playboy.com','hustler.com','penthouse.com',
      'onlyfans.com','fansly.com','manyvids.com','chaturbate.com','stripchat.com',
      'livejasmin.com','bonga.com','cam4.com','myfreecams.com','camsoda.com',
      'tinder.com','grindr.com','adam4adam.com','ashleymadison.com','fling.com',
      'adultfriendfinder.com','seeking.com','fetlife.com','xvideos2.com','porn.com',
      'sex.com','xxx.com','porntube.com','drtuber.com','empflix.com','pornoxo.com',
      '4tube.com','fapdu.com','beeg.com','hqporner.com','pornhat.com','nuvid.com',
      'megaporn.com','pornmd.com','pornolab.net','sexybabes.com','nudegals.com',
      'erome.com','rule34.xxx','rule34.com','e621.net','gelbooru.com','danbooru.donmai.us',
      'exhentai.org','e-hentai.org','hentai.tv','hanime.tv','nhentai.net','hitomi.la',
      'literotica.com','sexstories.com','lustylips.co','escort.com','rubmaps.ch'
    ],
    gambling: [
      'bet365.com','bet365.net','williamhill.com','ladbrokes.com','coral.co.uk',
      'paddypower.com','skybet.com','unibet.com','888.com','888poker.com','888casino.com',
      'partypoker.com','pokerstars.com','fulltiltpoker.com','wsop.com','bovada.lv',
      'bodog.eu','betway.com','1xbet.com','1xbet.co','parimatch.com','marathonbet.com',
      'pinnacle.com','sbobet.com','dafabet.com','betfair.com','matchbook.com',
      'draftkings.com','fanduel.com','fanatics.com','betmgm.com','caesars.com',
      'ballys.com','hardrock.bet','pointsbet.com','betano.com','stake.com','roobet.com',
      'rollbit.com','shuffle.com','bc.game','cloudbet.com','bitstarz.com','mbitcasino.com',
      'casino.com','jackpotcity.com','royalvegas.com','spinpalace.com','mrgreen.com',
      'leovegas.com','casumo.com','slot.com','slots.lv','ignitioncasino.eu',
      'bovada.com','everygame.eu','betonline.ag','sportsbook.ag','mybookie.ag',
      'lottery.com','powerball.com','megamillions.com','euro-millions.com',
      'bingo.com','tombola.co.uk','mechanicallotto.com','lotto247.com'
    ],
    substances: [
      'silkroad.com','dreammarket.com','alphabay.com','hansa-market.com',
      'weedmaps.com','leafly.com','cannabis.com','high-times.com','hightimes.com',
      '420.com','buyweedonline.com','weedshop.co','grasscity.com','marijuana.com',
      'dankbudz.co','cbd.io','drugstore.com','buymodafinil.com'
    ],
    occult: [
      'astrology.com','horoscope.com','horoscopes.co','astro.com','astro-seek.com',
      'dailyhoroscope.com','zodiac.com','co-star.app','costarapp.com','thepattern.com',
      'tarot.com','biddytarot.com','psychic.com','californiapsychics.com','keen.com',
      'kasamba.com','oranum.com','asknow.com','psychicsource.com','mediumchat.com',
      'numerology.com','numerologist.com','palmreading.com','spellsofmagic.com',
      'witchcraft.com','wicca.com','theouija.com','ghostwatchers.com','zodiacsign.com',
      'sunsigns.org','ganeshaspeaks.com','astrosage.com','astrotalk.com',
      'mysticmag.com','chakrahealing.com','crystalvaults.com','fengshui.com'
    ],
    hatred: [
      'stormfront.org','dailystormer.com','vanguardnewsnetwork.com','counter-currents.com',
      'americanrenaissance.com','vdare.com','8kun.top','8chan.net','bestgore.com',
      'liveleak.com','goregrish.com','documentingreality.com','kaotic.com',
      'gab.com','parler.com','truthsocial.com','voat.co','kiwifarms.net',
      'hatebase.org','bloodandsoil.org','nazi.org','kkk.com'
    ],
    piracy: [
      'thepiratebay.org','piratebay.net','1337x.to','rarbg.to','rarbg.com','yts.mx','yify.com',
      'torrentz2.eu','torrent9.to','limetorrents.info','eztv.re','torlock.com',
      'kickasstorrents.to','kat.cr','magnetdl.com','nyaa.si','nyaa.net',
      'z-library.sk','b-ok.org','libgen.is','libgen.rs','sci-hub.se','sci-hub.st',
      'uploaded.net','rapidgator.net','nitroflare.com','mega.nz','1fichier.com',
      'putlocker.is','123movies.to','fmovies.to','solarmovie.to','gomovies.to',
      'crackdownload.com','cracked-games.org','keygenninja.com','skidrowreloaded.com',
      'fitgirl-repacks.site','dodi-repacks.site','steamunlocked.net','oceanofgames.com'
    ],
    scams: [
      'crypto-doubler.net','bitcoin-doubler.com','doubler.io','invest-cloud.com',
      'free-bitcoin.io','btc-generator.net','earn-bitcoin-fast.com','trading-robot.online',
      'binary-options.com','iqoption.com','olymptrade.com','pocketoption.com',
      'forex-genius.com','expert-option.com','get-rich-quick.co','work-from-home-now.net'
    ]
  };

  /* Third-party advertising and tracking hosts. Blocked quietly, no warning page. */
  var TRACKERS = [
    'doubleclick.net','googlesyndication.com','googleadservices.com','google-analytics.com',
    'googletagmanager.com','googleoptimize.com','adservice.google.com','adsafeprotected.com',
    'adnxs.com','adsrvr.org','adtechus.com','advertising.com','atemda.com','bat.bing.com',
    'adform.net','adform.com','criteo.com','criteo.net','casalemedia.com','pubmatic.com',
    'rubiconproject.com','openx.net','indexww.com','yieldmo.com','sovrn.com','taboola.com',
    'outbrain.com','revcontent.com','mgid.com','adblade.com','adroll.com','perfectaudience.com',
    'quantserve.com','scorecardresearch.com','segment.com','segment.io','mixpanel.com',
    'amplitude.com','hotjar.com','fullstory.com','mouseflow.com','clarity.ms','heapanalytics.com',
    'newrelic.com','nr-data.net','sentry.io','bugsnag.com','branch.io','appsflyer.com',
    'adjust.com','kochava.com','facebook.net','connect.facebook.net','pixel.facebook.com',
    'analytics.twitter.com','static.ads-twitter.com','analytics.tiktok.com','ads.tiktok.com',
    'bat.bing.com','bat.r.msn.com','a.ads2.msads.net','ads1.msn.com','ad.doubleclick.net',
    'trc.taboola.com','cdn.taboola.com','image6.pubmatic.com','ads.pubmatic.com',
    'securepubads.g.doubleclick.net','pagead2.googlesyndication.com','tpc.googlesyndication.com',
    'adserver.org','adserving.com','zedo.com','yieldmanager.com','contextweb.com',
    'media.net','inmobi.com','chartbeat.com','chartbeat.net','parsely.com','nielsen.com',
    'imrworldwide.com','fwmrm.net','innovid.com','spotxchange.com','teads.tv','triplelift.com',
    'sharethrough.com','nativo.com','districtm.io','33across.com','underdogmedia.com',
    'adyoulike.com','smartadserver.com','smartclip.net','loopme.com','vungle.com',
    'applovin.com','ironsrc.com','unityads.unity3d.com','mopub.com','verizonmedia.com'
  ];

  /* URL-path & search-query signals. Require clear word boundaries to avoid false positives. */
  var PATH_SIGNALS = [
    { cat: 'adult', re: /(^|[\/?&=_\-.+\s])porn(?:o|ography|hub|tube|star|s)?(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'adult', re: /(^|[\/?&=_\-.+\s])xxx(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'adult', re: /(^|[\/?&=_\-.+\s])(?:xvideos|xnxx|xhamster|redtube|youporn|spankbang|brazzers|onlyfans|fansly|chaturbate|stripchat|cam4|myfreecams|fetlife|rule34|erome|literotica|eporner|tnaflix|motherless)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'adult', re: /(^|[\/?&=_\-.+\s])(?:hentai|nsfw|milf|bdsm|erotica|camgirl|camgirls|strip[\s\-]?club|escort|escorts)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'adult', re: /(^|[\/?&=_\-.+\s])(?:nude(?:s|\s+girls|\s+women|\s+pics|\s+photos)?|naked\s+(?:girls|women|men|pics|videos)|sex\s+(?:videos?|tape|chat|cams?)|adult\s+(?:videos?|chat|cams?|dating)|boobs|tits|hot\s+sexy\s+girls)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'gambling', re: /(^|[\/?&=_\-.+\s])(?:online[\s\-]casino|free[\s\-]spins|sportsbook|sports[\s\-]betting|bet365|draftkings|fanduel|pokerstars|online[\s\-]gambling|gamble[\s\-]online|blackjack[\s\-]online|roulette[\s\-]online|poker[\s\-]online|slot[\s\-]machines?|crypto[\s\-]casino|stake[\s\-]casino)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'occult', re: /(^|[\/?&=_\-.+\s])(?:daily[\s\-]horoscope|tarot[\s\-]reading|ouija[\s\-]board|psychic[\s\-]reading|love[\s\-]spells?|cast[\s\-]a[\s\-]spell|witchcraft[\s\-]spells?|black[\s\-]magic[\s\-]spells?)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'substances', re: /(^|[\/?&=_\-.+\s])(?:buy[\s\-]weed|buy[\s\-]marijuana|buy[\s\-]cocaine|buy[\s\-]drugs|darknet[\s\-]market|magic[\s\-]mushrooms[\s\-]buy)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'hatred', re: /(^|[\/?&=_\-.+\s])(?:gore[\s\-]videos?|watch[\s\-]gore|bestgore|snuff[\s\-]film)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'piracy', re: /(^|[\/?&=_\-.+\s])(?:torrent|torrents|piratebay|cracked[\s\-]games|free[\s\-]movies[\s\-]stream|keygen[\s\-]download)(?:[\/?&=_\-.+\s]|$)/i },
    { cat: 'scams', re: /(^|[\/?&=_\-.+\s])(?:bitcoin[\s\-]doubler|crypto[\s\-]doubler|get[\s\-]rich[\s\-]quick|guaranteed[\s\-]forex[\s\-]profit)(?:[\/?&=_\-.+\s]|$)/i }
  ];

  var LEVELS = {
    light:    { cats: ['adult', 'hatred'],                                        trackers: false },
    balanced: { cats: ['adult', 'gambling', 'hatred', 'occult', 'substances'],    trackers: true },
    strict:   { cats: Object.keys(CATEGORIES),                                     trackers: true }
  };

  var DEFAULT_SETTINGS = {
    guardEnabled: true,
    guardLevel: 'balanced',
    blockTrackers: true,
    httpsOnly: true,
    customBlock: [],
    customAllow: [],
    disabledCategories: [],
    allowOnceUntil: 0,
    allowOnceHost: ''
  };

  var ENGINES = {
    duckduckgo: {
      label: 'DuckDuckGo (strict safe search)',
      build: function (q) { return 'https://duckduckgo.com/?q=' + encodeURIComponent(q) + '&kp=1'; }
    },
    bing: {
      label: 'Bing (strict family filter)',
      build: function (q) { return 'https://www.bing.com/search?q=' + encodeURIComponent(q) + '&adlt=strict'; }
    },
    google: {
      label: 'Google (SafeSearch on)',
      build: function (q) { return 'https://www.google.com/search?q=' + encodeURIComponent(q) + '&safe=active'; }
    },
    brave: {
      label: 'Brave Search (strict)',
      build: function (q) { return 'https://search.brave.com/search?q=' + encodeURIComponent(q) + '&safesearch=strict'; }
    },
    startpage: {
      label: 'Startpage (family filter)',
      build: function (q) { return 'https://www.startpage.com/sp/search?query=' + encodeURIComponent(q) + '&cat=web&plop=1'; }
    }
  };

  var BANGS = {
    b:  { label: 'Search the Scriptures (KJV)', build: function (q) { return 'https://www.biblegateway.com/quicksearch/?quicksearch=' + encodeURIComponent(q) + '&qs_version=KJV'; } },
    w:  { label: 'Wikipedia',                  build: function (q) { return 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(q); } },
    m:  { label: 'Maps',                       build: function (q) { return 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(q); } },
    g:  { label: 'GitHub',                     build: function (q) { return 'https://github.com/search?q=' + encodeURIComponent(q); } },
    r:  { label: 'Reddit (guarded)',           build: function (q) { return 'https://www.reddit.com/search/?q=' + encodeURIComponent(q); } },
    y:  { label: 'YouTube (guarded)',          build: function (q) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); } }
  };

  function hostnameOf(url) {
    try {
      var value = String(url || '');
      if (/^view-source:/i.test(value)) value = value.slice('view-source:'.length);
      var parsed = new URL(value);
      if (parsed.protocol === 'blob:' || parsed.protocol === 'filesystem:') {
        if (!parsed.origin || parsed.origin === 'null') return '';
        parsed = new URL(parsed.origin);
      }
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch (e) { return ''; }
  }

  function matchesDomain(host, rule) {
    rule = String(rule || '').toLowerCase().trim().replace(/^www\./, '').replace(/^\*\./, '');
    if (!rule) return false;
    return host === rule || host.slice(-(rule.length + 1)) === '.' + rule;
  }

  function isTracker(url) {
    var h = hostnameOf(url);
    var parts = h.split('.');
    for (var i = 0; i < TRACKERS.length; i++) {
      if (matchesDomain(h, TRACKERS[i])) return true;
    }
    /* catch obvious ad subdomains on otherwise fine hosts */
    return /^(ads?|adserver|analytics|tracking|telemetry|pixel|beacon|tracker)\./i.test(parts[0] || '') && parts.length > 2;
  }

  function isAllowed(url, settings) {
    var list = (settings && settings.customAllow) || [];
    var h = hostnameOf(url);
    for (var i = 0; i < list.length; i++) if (matchesDomain(h, list[i])) return true;
    if (settings && settings.allowOnceUntil && Date.now() < settings.allowOnceUntil &&
        settings.allowOnceHost && h === settings.allowOnceHost) return true;
    return false;
  }

  /* classify(url, settings, options) -> null | { category, label, blurb, host } */
  function classify(url, settings, options) {
    settings = Object.assign({}, DEFAULT_SETTINGS, settings || {});
    if (!settings.guardEnabled) return null;
    if (isAllowed(url, settings)) return null;

    var level = LEVELS[settings.guardLevel] || LEVELS.balanced;
    var cats = level.cats.filter(function (c) {
      return (settings.disabledCategories || []).indexOf(c) === -1;
    });

    var host = hostnameOf(url);
    if (!host) return null;

    var custom = (settings.customBlock || []);
    for (var i = 0; i < custom.length; i++) {
      if (matchesDomain(host, custom[i])) {
        return { category: 'custom', label: 'Blocked by you', blurb: 'Added to your personal block list', host: host };
      }
    }

    for (var ci = 0; ci < cats.length; ci++) {
      var cat = cats[ci];
      var list = DOMAINS[cat] || [];
      for (var j = 0; j < list.length; j++) {
        if (matchesDomain(host, list[j])) {
          var meta = CATEGORIES[cat];
          return { category: cat, label: meta.label, blurb: meta.blurb, host: host };
        }
      }
    }

    if (!options || options.checkPath !== false) {
      var pathText = '';
      var queryText = '';
      try {
        var parseTarget = String(url || '');
        if (/^view-source:/i.test(parseTarget)) parseTarget = parseTarget.slice('view-source:'.length);
        var u = new URL(parseTarget);
        if (u.protocol === 'blob:' || u.protocol === 'filesystem:') u = new URL(u.origin);
        pathText = u.pathname;
        try { pathText = decodeURIComponent(pathText); } catch (e2) {}
        queryText = Array.from(u.searchParams.values()).join(' ');
      } catch (e) { pathText = String(url); }
      for (var p = 0; p < PATH_SIGNALS.length; p++) {
        var sig = PATH_SIGNALS[p];
        if (cats.indexOf(sig.cat) !== -1 && sig.re.test(pathText)) {
          var m = CATEGORIES[sig.cat];
          return { category: sig.cat, label: m.label, blurb: m.blurb, host: host, matchedIn: 'path' };
        }
        if (cats.indexOf(sig.cat) !== -1 && queryText && sig.re.test(queryText)) {
          var queryMeta = CATEGORIES[sig.cat];
          return { category: sig.cat, label: queryMeta.label, blurb: queryMeta.blurb, host: host, matchedIn: 'search', searchQuery: queryText.slice(0, 240) };
        }
      }
    }
    return null;
  }

  /* Schemes that must never be loaded as top-level web pages. Navigations to
   * these are refused with an error page instead of passed to Chromium. */
  var UNSAFE_SCHEMES = ['blob:', 'data:', 'javascript:', 'vbscript:', 'file:',
    'chrome:', 'chrome-extension:', 'devtools:', 'moz-extension:', 'ms-msdt:',
    'search-ms:', 'wyciwyg:', 'res:', 'about:'];

  function schemeOf(url) {
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(String(url || ''));
    return m ? m[1].toLowerCase() + ':' : '';
  }

  function isUnsafeScheme(url) {
    var s = schemeOf(url);
    return s !== '' && UNSAFE_SCHEMES.indexOf(s) !== -1;
  }

  /* Turn address-bar input into a real URL. */
  function normalizeInput(raw, engineKey) {
    var input = String(raw || '').trim();
    if (!input) return { url: '', kind: 'empty' };

    /* view-source is unwrapped so the Guard inspects the real target. */
    var vs = input.match(/^view-source:(.+)$/i);
    if (vs) {
      var inner = normalizeInput(vs[1], engineKey);
      if (inner.kind !== 'url' && inner.kind !== 'bang' && inner.kind !== 'search') {
        return { url: '', kind: 'unsafe' };
      }
      return { url: 'view-source:' + inner.url, kind: 'view-source', label: 'Source of ' + inner.url };
    }

    if (isUnsafeScheme(input)) return { url: '', kind: 'unsafe' };

    var bang = input.match(/^!([a-z]+)\s+(.+)$/i);
    if (bang && BANGS[bang[1].toLowerCase()]) {
      var b = BANGS[bang[1].toLowerCase()];
      return { url: b.build(bang[2].trim()), kind: 'bang', label: b.label };
    }

    if (/^(https?|selah):\/\//i.test(input)) {
      return { url: input, kind: 'url' };
    }

    /* localhost / IP / dotted host with no spaces => treat as URL */
    if (/^localhost(:\d+)?(\/|$)/i.test(input) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(input)) {
      return { url: 'http://' + input, kind: 'url' };
    }
    if (/^[^\s]+\.[a-z]{2,}(\/|$|:)/i.test(input) && !/\s/.test(input)) {
      return { url: 'https://' + input, kind: 'url' };
    }
    var eng = ENGINES[engineKey] || ENGINES.duckduckgo;
    return { url: eng.build(input), kind: 'search', label: eng.label };
  }

  function upgradeHttps(url) {
    try {
      var u = new URL(url);
      if (u.protocol === 'http:' && u.hostname !== 'localhost' && !/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname)) {
        u.protocol = 'https:';
        return u.toString();
      }
    } catch (e) { /* leave unchanged */ }
    return url;
  }

  function enforceSafeSearch(rawUrl) {
    try {
      var u = new URL(rawUrl);
      var h = u.hostname.toLowerCase().replace(/^www\./, '');
      var hasQuery = u.searchParams.has('q') || u.searchParams.has('query');
      if (!hasQuery) return rawUrl;
      if (h === 'duckduckgo.com') u.searchParams.set('kp', '1');
      else if (h === 'bing.com' && /^\/search\/?$/i.test(u.pathname)) u.searchParams.set('adlt', 'strict');
      else if ((h === 'google.com' || /^google\.[a-z.]+$/i.test(h)) && /^\/search\/?$/i.test(u.pathname)) u.searchParams.set('safe', 'active');
      else if (h === 'search.brave.com' && /^\/search\/?$/i.test(u.pathname)) u.searchParams.set('safesearch', 'strict');
      else if (h === 'startpage.com' && /\/sp\/search\/?$/i.test(u.pathname)) {
        u.searchParams.set('cat', 'web');
        u.searchParams.set('plop', '1');
      }
      return u.toString();
    } catch (e) {
      return rawUrl;
    }
  }

  return {
    CATEGORIES: CATEGORIES,
    LEVELS: LEVELS,
    ENGINES: ENGINES,
    BANGS: BANGS,
    DOMAINS: DOMAINS,
    TRACKERS: TRACKERS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    hostnameOf: hostnameOf,
    isTracker: isTracker,
    isAllowed: isAllowed,
    classify: classify,
    normalizeInput: normalizeInput,
    upgradeHttps: upgradeHttps,
    enforceSafeSearch: enforceSafeSearch,
    schemeOf: schemeOf,
    isUnsafeScheme: isUnsafeScheme
  };
});
