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
      'bingo.com','tombola.co.uk','mechanicallotto.com','lotto247.com',
      /* Cameroon and West/Central Africa — added 2026-12-21. Cameroon names
       * verified against MINAT licence listings and local traffic data;
       * user-approved before inclusion. Supergooal's exact web address could
       * not be independently verified (MINAT-licensed brand, inferred domain). */
      '1xbet.cm','betpawa.cm','premierbet.cm','betmomo.com','22bet.cm',
      'bettomax.cm','roisbet.cm','pmuc.cm','pmubet.cm','supergooal.com',
      'betwinner.com','megapari.com','paripesa.com','premierbetzone.com',
      'bet9ja.com','sportybet.com','nairabet.com','betking.com','accessbet.com',
      'merrybet.com','lionsbet.com','betbonanza.com','bangbet.com','msport.com',
      'betclic.com','betpawa.com','22bet.com',
      'premierbet.ci','premierbet.sn','premierbet.bj','premierbet.cd',
      'premierbet.cg','premierbet.ga','premierbet.gq','premierbet.td',
      'premierbet.ml','premierbet.bf','premierbet.ne','premierbet.tz','premierbet.ug'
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
    'applovin.com','ironsrc.com','unityads.unity3d.com','mopub.com','verizonmedia.com',
    /* Chromium component-update CDN: with background networking off this host
     * should never be contacted; listed so the tracker filter cancels any
     * attempt (spellcheck dictionary fetches appeared in a net-log capture). */
    'gvt1.com'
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

  /* ── Hostname normalization ────────────────────────────────────────────
   * Every match in this file goes through normalizeHost / hostnameOf so
   * that trailing FQDN dots ("stake.com."), capital letters ("STAKE.com"),
   * percent-encoding ("st%61ke.com"), userinfo tricks ("stake.com@evil"),
   * ports, and internationalized names (IDN → punycode) all land on the
   * exact same canonical form before any list is consulted — including the
   * user's own custom block and allow lists. */
  function toAsciiHost(s) {
    if (!/[^\x00-\x7F]/.test(s)) return s;
    try { return new URL('http://' + s).hostname; } catch (e) { return s; }
  }

  function normalizeHost(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!s) return '';
    /* A full URL (or any scheme-bearing string) reduces to its hostname. */
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return hostnameOf(s);
    s = s.replace(/^[^@]*@/, '');            /* userinfo cannot hide the real host */
    if (s.charAt(0) === '[') {               /* IPv6 literal — keep as-is */
      s = (s.match(/^\[[^\]]*\]/) || [s])[0];
    } else {
      s = s.split('/')[0].split(':')[0];     /* path and port are not part of the match */
    }
    try { s = decodeURIComponent(s); } catch (e) { /* keep raw */ }
    s = s.toLowerCase();
    while (s.charAt(s.length - 1) === '.') s = s.slice(0, -1);   /* FQDN dots, one or many */
    while (s.lastIndexOf('www.', 0) === 0) s = s.slice(4);
    return toAsciiHost(s);                   /* unicode (IDN) → punycode form */
  }

  function hostnameOf(url) {
    try {
      var value = String(url || '');
      if (/^view-source:/i.test(value)) value = value.slice('view-source:'.length);
      var parsed = new URL(value);
      if (parsed.protocol === 'blob:' || parsed.protocol === 'filesystem:') {
        if (!parsed.origin || parsed.origin === 'null') return '';
        parsed = new URL(parsed.origin);
      }
      return normalizeHost(parsed.hostname);
    } catch (e) { return ''; }
  }

  function matchesDomain(host, rule) {
    var r = String(rule || '');
    if (/:\/\//.test(r) || /^view-source:/i.test(r)) r = hostnameOf(r);
    else r = normalizeHost(r);
    var h = normalizeHost(host);
    if (!r || !h) return false;
    if (r.lastIndexOf('*.', 0) === 0) r = r.slice(2);
    return h === r || h.slice(-(r.length + 1)) === '.' + r;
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

  /* YouTube Restricted Mode is cookie-based — no URL parameter exists, so
   * enforceSafeSearch leaves YouTube URLs untouched and main.js applies the
   * documented PREF flag (f2=8000000) to the session on every visit. */
  var YT_RESTRICT_COOKIE = 'PREF=f2=8000000';

  function isYouTubeHost(url) {
    var h = hostnameOf(url);
    return h === 'youtube.com' || h === 'youtu.be' ||
      /(^|\.)youtube\.com$/.test(h) || /(^|\.)youtube-nocookie\.com$/.test(h);
  }

  function enforceSafeSearch(rawUrl) {
    try {
      var u = new URL(rawUrl);
      var h = u.hostname.toLowerCase();
      var bare = h.replace(/^www\./, '');
      /* Google (any real country domain) — web results and image tabs. */
      if (/^google\.[a-z]{2,3}(\.[a-z]{2,3})?$/.test(bare)) {
        if (/^\/search\/?$/i.test(u.pathname)) u.searchParams.set('safe', 'active');
        else if (/^\/imgres\/?$/i.test(u.pathname)) u.searchParams.set('safe', 'active');
        else if (/^\/search\/?$/i.test(u.pathname) === false && (u.searchParams.get('tbm') === 'isch' || u.searchParams.get('udm') === '2')) u.searchParams.set('safe', 'active');
        return u.toString();
      }
      if (isYouTubeHost(bare)) return u.toString();
      /* Yahoo: strict SafeSearch rides the vm= flag the service documents for
       * exactly this use (network-enforcement guides; Yahoo stores vm= itself). */
      if (/^([a-z]{2}\.)?search\.yahoo\.com$/.test(bare) && (u.searchParams.has('p') || u.searchParams.has('q'))) {
        u.searchParams.set('vm', 'r');
        return u.toString();
      }
      /* Yandex: Family mode is the service's own safe search (official help
       * center); family=yes selects it on /search/ results pages. */
      if (/^([a-z]{2}\.)?yandex\.(com|ru|net|by|kz|uz|fr|tr)$/.test(bare) || bare === 'ya.ru') {
        if (/^\/search\//i.test(u.pathname) && (u.searchParams.has('text') || u.searchParams.has('q'))) {
          u.searchParams.set('family', 'yes');
          return u.toString();
        }
        return u.toString();
      }
      var hasQuery = u.searchParams.has('q') || u.searchParams.has('query');
      if (!hasQuery) return u.toString();
      if (bare === 'duckduckgo.com') u.searchParams.set('kp', '1');
      else if (bare === 'bing.com' && /^\/search\/?$/i.test(u.pathname)) u.searchParams.set('adlt', 'strict');
      else if (bare === 'search.brave.com' && /^\/search\/?$/i.test(u.pathname)) u.searchParams.set('safesearch', 'strict');
      else if (bare === 'startpage.com' && /\/sp\/search\/?$/i.test(u.pathname)) {
        u.searchParams.set('cat', 'web');
        u.searchParams.set('plop', '1');
      }
      return u.toString();
    } catch (e) {
      return rawUrl;
    }
  }

  /* ── Block-page advice, matched to the category that fired ─────────────
   * The held-back page shows one verse plus advice that actually names the
   * struggle the category represents, instead of a generic note. */
  var BLOCK_ADVICE = {
    adult: {
      title: 'The pull is real — and it passes faster than it feels',
      body: 'You were heading somewhere your Guard is set against, and some part of you wanted it. That pull is not who you are. It loses most of its power the moment you are not alone with it.',
      practice: 'Stand up and change rooms now, and tell one trusted person tonight that this is a struggle.'
    },
    gambling: {
      title: 'The stake was your money; the loss is also yours',
      body: 'Betting sells a way out and delivers the opposite. Chasing what you lost is how small losses become big ones — the next bet is not a plan, it is the trap again.',
      practice: 'Delete the app and block the site in Guard settings now, then tell one person the real number you have lost.'
    },
    substances: {
      title: 'The escape you are shopping for is not on this page',
      body: 'Drinking, smoking, or scoring feels like relief because it works for an hour. What it costs is the rest of the day and the trust of the people watching you.',
      practice: 'Name in one word the feeling you were trying to escape, and tell that word to someone tonight.'
    },
    occult: {
      title: 'The unseen is not a toy — and not where your answers live',
      body: 'Horoscopes, spells, and psychics promise certainty about tomorrow. What they trade on is anxiety about today. Your life is not decided by a card draw or a star chart.',
      practice: 'Remove one horoscope or psychic app or bookmark tonight, and replace the moment it filled with a real prayer.'
    },
    hatred: {
      title: 'What you feed your eyes, you feed your heart',
      body: 'Cruelty and contempt are contagious: watch enough of them and they start to feel normal. You were meant for better company than this.',
      practice: 'Mute or unfollow one account or channel today that reliably leaves you angrier, and say one kind thing out loud instead.'
    },
    piracy: {
      title: 'Someone worked for this, and it is being taken',
      body: 'A cracked game or a stolen film looks free because the cost is hidden on someone else\u2019s side of the screen. These copies also carry the highest malware risk of anything you can download.',
      practice: 'Delete the download you were reaching for, and if it mattered to you, pay for one thing you streamed this month.'
    },
    scams: {
      title: 'If it doubles your money, it will also halve it',
      body: 'Doublers, robot traders, and guaranteed profits are arithmetic lies: they only pay the first people with the later people\u2019s money. Urgency is the tell — no honest investment needs your Mobile Money in the next ten minutes.',
      practice: 'Send the address or number to one person you trust before you send anything else, and never pay a stranger to release money back to you.'
    },
    custom: {
      title: 'You built this fence for a reason',
      body: 'This one is on your own block list — a line you drew for yourself when you could see clearly. The fact that you drew it is the part of you worth listening to right now.',
      practice: 'Write one sentence about why this ended up on your list, and read it out loud.'
    }
  };

  function blockAdvice(category) {
    return BLOCK_ADVICE[category] || BLOCK_ADVICE.custom;
  }

  return {
    CATEGORIES: CATEGORIES,
    LEVELS: LEVELS,
    ENGINES: ENGINES,
    BANGS: BANGS,
    DOMAINS: DOMAINS,
    TRACKERS: TRACKERS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    normalizeHost: normalizeHost,
    hostnameOf: hostnameOf,
    matchesDomain: matchesDomain,
    isTracker: isTracker,
    isAllowed: isAllowed,
    classify: classify,
    normalizeInput: normalizeInput,
    upgradeHttps: upgradeHttps,
    enforceSafeSearch: enforceSafeSearch,
    isYouTubeHost: isYouTubeHost,
    YT_RESTRICT_COOKIE: YT_RESTRICT_COOKIE,
    blockAdvice: blockAdvice,
    BLOCK_ADVICE: BLOCK_ADVICE,
    schemeOf: schemeOf,
    isUnsafeScheme: isUnsafeScheme
  };
});
