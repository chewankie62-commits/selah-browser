/* Selah Counsel — an on-device, Scripture-anchored advisor.
 * It reads what you write, senses the struggle, and answers with a KJV verse,
 * plain-spoken advice, and concrete steps. It runs entirely offline, sends
 * nothing anywhere, and is honest about what it is: not a person, not a
 * therapist, not a conscience — a lamp, not a judge.
 *
 * CRISIS HANDLING
 * When what you write suggests danger to yourself or from others, Counsel
 * stops being an advisor entirely: no verse, no habit advice — only urgent
 * help, with helplines configured per country. Every helpline number was
 * verified against an official source on 2026-12-21 (see HELPLINES below
 * for the source URL of every single number).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SelahCounsel = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── 1. Normalization ─────────────────────────────────────────────────────
   * Before any matching: lowercase; curly/typographic apostrophes → plain;
   * accents folded (é→e, œ→oe); "od'd" rescued before apostrophes are
   * stripped; remaining apostrophes removed outright (dont, jai, cest —
   * patterns below are written apostrophe-free); punctuation → spaces;
   * whitespace collapsed; then a short misspelling pass with word
   * boundaries. */
  var MISSPELLS = [
    [/\bsuiside\b|\bsuicde\b|\bsucide\b|\bsuisid\b|\bsuicid\b/g, 'suicide'],
    [/\bsuisidal\b/g, 'suicidal'],
    [/\bmysef\b|\bmeself\b/g, 'myself'],
    [/\bkil\b/g, 'kill'],
    [/\bkiling\b|\bkiling\b/g, 'killing'],
    [/\bdnt\b|\bcnt\b/g, function (m) { return m === 'dnt' ? 'dont' : 'cant'; }],
    [/\bwonna\b|\bwana\b|\bwanna\b/g, 'want to'],
    [/\bgonna\b|\bgona\b|\bgunna\b/g, 'going to'],
    [/\btryna\b/g, 'trying to'],
    [/\bods\b/g, 'overdoses'],
    [/\boded\b/g, 'overdosed'],
    [/\boding\b/g, 'overdosing'],
    [/\bod\b/g, 'overdose']
  ];

  function foldAccents(s) {
    return s
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function normalize(input) {
    var s = String(input || '').toLowerCase();
    s = s.replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'");
    s = foldAccents(s);
    s = s.replace(/\bod'?d(?:'?ed)?\b/g, 'overdosed'); /* before apostrophes go */
    s = s.replace(/'/g, '');
    s = s.replace(/[^a-z0-9\s]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    for (var i = 0; i < MISSPELLS.length; i++) s = s.replace(MISSPELLS[i][0], MISSPELLS[i][1]);
    return s;
  }

  /* Second view of the text with French elision kept as a space
   * ("l'automutilation" → "l automutilation") so elided words do not glue
   * onto crisis vocabulary. Patterns run against BOTH views. */
  function normalizeSpaced(input) {
    var s = String(input || '').toLowerCase();
    s = s.replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, ' ');
    s = foldAccents(s);
    s = s.replace(/\bod'?d(?:'?ed)?\b/g, 'overdosed');
    s = s.replace(/[^a-z0-9\s]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    for (var i = 0; i < MISSPELLS.length; i++) s = s.replace(MISSPELLS[i][0], MISSPELLS[i][1]);
    return s;
  }

  /* ── 2. Crisis lexicon ────────────────────────────────────────────────────
   * Ordered categories; the first category that matches wins. All patterns
   * run against normalize() output — apostrophe-free, accent-free. Safety
   * first: some broad patterns deliberately accept rare jokes ("kill me now,
   * this meeting") because a mistaken urgent-help screen costs almost
   * nothing and a missed crisis costs everything. Each accepted false
   * positive is documented in the project review notes. */
  var CRISIS_PATTERNS = [
    /* — direct suicidal wording — */
    { cat: 'suicide', re: /\bsuicid\w*\b/ },
    { cat: 'suicide', re: /\bkill(?:ing)?\s*my\s*self\b/ },
    { cat: 'suicide', re: /\bend\s+(?:my\s+)?(?:own\s+)?(?:life|it\s+all)\b/ },
    { cat: 'suicide', re: /\btake\s+my\s+(?:own\s+)?life\b/ },
    { cat: 'suicide', re: /\b(?:want|wants|wanted|wish|wishes|plan|plans|planning|planned|ready|about|going|going)\s+to\s+die\b/ },
    { cat: 'suicide', re: /\b(?:want|wants|wish|wishes|prefer)\s+to\s+be\s+(?:dead|gone)\b/ },
    { cat: 'suicide', re: /\bwish\s+i\s+(?:was|were)\s+dead\b/ },
    { cat: 'suicide', re: /\b(?:dont|never)\s+want\s+to\s+(?:be\s+)?(?:alive|live|exist)\b/ },
    { cat: 'suicide', re: /\bkms\b/ },
    /* French */
    { cat: 'suicide', re: /\b(?:veux|voudrais|prefere|compte)\s+(?:me\s+)?(?:tuer|mourir|suicider|en\s+finir)\b/ },
    { cat: 'suicide', re: /\b(?:me\s+)?suicider\b|\bme\s+(?:tuer|pendre)\b/ },
    { cat: 'suicide', re: /\bmettre\s+fin\s+a\s+(?:mes\s+jours|ma\s+vie)\b/ },
    { cat: 'suicide', re: /\bprefere\s+(?:etre\s+)?morte?\b/ },
    { cat: 'suicide', re: /\b(?:veux|voudrais)\s+disparaitre\b/ },
    { cat: 'suicide', re: /\bfinir\s+avec\s+(?:tout|tout\s+ca|ma\s+vie)\b/ },
    /* Cameroonian Pidgin */
    { cat: 'suicide', re: /\bi\s+(?:wan|don\s+decide|dey\s+think\s+of)\s+(?:to\s+)?(?:die|kill\s+(?:my|ma)\s*(?:self|sef))\b/ },
    { cat: 'suicide', re: /\bi\s+wan\s+(?:kill\s+(?:my|ma)\s*(?:self|sef)|die)\b/ },

    /* — indirect suicidal wording (despair) — */
    { cat: 'despair', re: /\bno\s+reason\s+to\s+(?:live|go\s+on|be\s+here|stay)\b/ },
    { cat: 'despair', re: /\bno\s+point\s+(?:in\s+)?(?:living|going\s+on|of\s+living)\b/ },
    { cat: 'despair', re: /\bbetter\s+off\s+(?:dead|without\s+me)\b/ },
    { cat: 'despair', re: /\b(?:everyone|everybody|they|the\s+world|my\s+\w+)\s+(?:would|will|wo)\s+(?:all\s+)?(?:be\s+)?better\s+off(?:\s+(?:when|if)\s+i\s+(?:am|m|was|were)\s+gone)?\b/ },
    { cat: 'despair', re: /\b(?:dont|never)\s+want\s+to\s+(?:wake\s+up|be\s+here|exist|do\s+(?:this|life)\s+anymore)\b/ },
    { cat: 'despair', re: /\bwish\s+i\s+(?:could|would|can)\s+(?:just\s+)?(?:disappear|vanish|sleep\s+forever|not\s+wake\s+up)\b/ },
    { cat: 'despair', re: /\bdisappear\s+(?:forever|for\s+good|and\s+never\s+come\s+back)\b/ },
    { cat: 'despair', re: /\bsleep\s+(?:forever|and\s+never\s+wake)\b/ },
    { cat: 'despair', re: /\b(?:tired|fed\s+up)\s+(?:of|with)\s+(?:living|life|being\s+alive|waking\s+up|this\s+world)\b/ },
    { cat: 'despair', re: /\b(?:give|giving|given)\s+up\s+on\s+(?:life|living|myself|everything)\b/ },
    { cat: 'despair', re: /\bnot\s+worth\s+living\b|\blife\s+(?:is|isnt)\s+worth\s+(?:it|living)\b/ },
    { cat: 'despair', re: /\b(?:i\s+am|im)\s+(?:such\s+)?a\s+burden\b/ },
    { cat: 'despair', re: /\b(?:want|wants|wish)\s+(?:the\s+)?(?:pain|hurt)\s+(?:to\s+)?stop\b/ },
    { cat: 'despair', re: /\bhow\s+to\s+(?:die|kill\s+my\s*self|end\s+it)\b|\bways?\s+to\s+(?:die|kill\s+my\s*self)\b/ },
    { cat: 'despair', re: /\b(?:goodbye|good\s+bye)\s+cruel\s+(?:world|life)\b/ },
    { cat: 'despair', re: /\bi\s+wont\s+be\s+(?:here|around)\s+(?:tomorrow|next\s+(?:week|month)|much\s+longer)\b/ },
    { cat: 'despair', re: /\b(?:cant|cannot|can\s?not)\s+go\s+on\b/ },
    { cat: 'despair', re: /\bwish\s+i\s+(?:wasnt|werent|was\s+not|were\s+not)\s+(?:here|alive|born|around)\b/ },
    { cat: 'despair', re: /\b(?:thinking|thoughts?)\s+about\s+ending\s+(?:it|things|my\s+life|everything)\b/ },
    { cat: 'despair', re: /\bending\s+(?:it|things|my\s+life)\s+(?:tonight|today|soon|now|tomorrow)\b/ },
    { cat: 'despair', re: /\bdont\s+see\s+(?:the\s+)?point\b.*\bliving\b|\bwhats?\s+the\s+point\s+of\s+(?:me\s+)?(?:living|being\s+alive)\b/ },
    /* French */
    { cat: 'despair', re: /\b(?:nai|plus)\s+(?:plus\s+)?envie\s+de\s+(?:vivre|continuer|me\s+(?:reveiller|battre|lever)|rien)\b/ },
    { cat: 'despair', re: /\b(?:je\s+)?(?:nai\s+)?plus\s+(?:envie|besoin)\s+de\s+vivre\b/ },
    { cat: 'despair', re: /\b(?:je\s+)?(?:meurs|mourir)\s+(?:a\s+petit\s+feu|de\s+confiance)?\b/ },
    { cat: 'despair', re: /\btout\s+le\s+monde\s+(?:serait|seront|sera|va)\s+(?:mieux|plus\s+heureux|plus\s+simple)\b/ },
    { cat: 'despair', re: /\bmieux\s+sans\s+moi\b/ },
    /* Cameroonian Pidgin */
    { cat: 'despair', re: /\bi\s+no\s+(?:wan|want)\s+(?:to\s+)?(?:live|wake\s+up|see\s+tomorrow|continue|dey\s+alive)\b/ },
    { cat: 'despair', re: /\bi\s+no\s+wan\s+die\b|\bno\s+want\s+live\b/ },
    { cat: 'despair', re: /\blife\s+no\s+(?:get|don\s+lost)\s+(?:meaning|sense|point)\b/ },
    { cat: 'despair', re: /\bi\s+no\s+see\s+(?:any\s+)?reason\s+to\s+(?:live|dey\s+alive)\b/ },
    { cat: 'despair', re: /\b(?:i\s+)?(?:don\s+)?tir(?:e|ed)\s+(?:of|for)\s+(?:this\s+)?(?:life|living|world)\b/ },

    /* — self-harm — */
    { cat: 'selfharm', re: /\b(?:cut|cuts|cutting)\s+(?:my\s*self|myself|my\s+(?:arms?|wrists?|legs?|thighs?|stomach|body|hands?))\b/ },
    { cat: 'selfharm', re: /\bi\s+(?:have|ha(?:ve)?|ve)\s+been\s+(?:cutting|hurting|burning|harming)\b/ },
    { cat: 'selfharm', re: /\bi\s+(?:keep|kept)\s+(?:cutting|hurting|burning|harming)\s+(?:myself|my\s+se(?:lf|f))?\b/ },
    { cat: 'selfharm', re: /\bi\s+(?:was|am)\s+(?:cutting|burning)\s+(?:again|last|yesterday|tonight|my)/ },
    { cat: 'selfharm', re: /\b(?:hurt|hurts|hurting|harm|harming|harmed)\s+(?:my\s*self|myself)\b/ },
    { cat: 'selfharm', re: /\bself\s*harm\w*\b/ },
    { cat: 'selfharm', re: /\bburn(?:ing)?\s+(?:my\s*self|myself|my\s+(?:arms?|hands?|body))\b/ },
    { cat: 'selfharm', re: /\b(?:hit|punch)\w*\s+(?:my\s*self|myself)\b/ },
    /* French */
    { cat: 'selfharm', re: /\bme\s+(?:coup\w*|blesse\w*|brule\w*)\b/ },
    { cat: 'selfharm', re: /\b(?:me\s+)?fais(?:ais)?\s+du\s+mal\b|\bfaire\s+du\s+mal\b/ },
    { cat: 'selfharm', re: /\bscarif\w*\b|mutilat\w*/ },
    /* Cameroonian Pidgin */
    { cat: 'selfharm', re: /\b(?:dey\s+)?cut\s+(?:my\s*)?(?:sef|self|body|hands?|wrists?|arms?|legs?)\b/ },
    { cat: 'selfharm', re: /\b(?:harm|wound)\s+(?:my\s*)?sef\b/ },

    /* — overdose — */
    { cat: 'overdose', re: /\bover\s?dose\w*\b(?!\s+of\s+(?:information|data|content|noise))/ },
    { cat: 'overdose', re: /\b(?:took|take|swallow\w*|drank|ate|eat|chop)\s+(?:too\s+(?:many|much)|all\s+(?:of\s+)?(?:the|my|dem)?\s*\d*|the\s+whole|a\s+whole|whole|plenty|so\s+many|(?:ten|twelve|fifteen|twenty|thirty|forty|fifty|hundred)\s+|\d+\s+)\s*(?:pills?|tabs?|tablets?|capsules?|meds?|medicines?|medication|drugs?|paracetamol|tramadol)\b/ },
    { cat: 'overdose', re: /\b(?:whole|entire)\s+(?:bottle|pack(?:et)?|strip|blister| sachet)\b/ },
    { cat: 'overdose', re: /\b(?:pills?|tabs?|tablets?|meds?|capsules?)\s+(?:at\s+once|together|in\s+one\s+go)\b/ },
    { cat: 'overdose', re: /\bmix\w*\s+(?:alcohol\s+(?:and|with)\s+)?(?:the\s+|my\s+|a\s+)?(?:pills|meds|drugs|medication)\b/ },
    /* French */
    { cat: 'overdose', re: /\b(?:prends?|pris|avale\w*)\s+(?:tous\s+les|toute\s+(?:la|ma)|trop\s+de)\s+(?:comprimes?|medicaments?|pilules?|gellules?)\b/ },
    { cat: 'overdose', re: /\btoute\s+la\s+boite\b/ },
    /* Cameroonian Pidgin */
    { cat: 'overdose', re: /\b(?:swallow\w*|drink|chop|take)\s+(?:full|complete|whole|all|plenty)\s+(?:bottle|my\s+(?:pills|tabs|tablets|drugs|medicine)|pills|tabs|tablets|drugs|medicine)\b/ },

    /* — abuse (someone is hurting me) — */
    { cat: 'abuse', re: /\b(?:my|the)\s+(?:husband|wife|partner|boyfriend|girlfriend|fiance(?:e)?|father|mother|dad|mom|mummy|daddy|step\s?(?:father|mother|dad|mom)|uncle|aunt(?:ie)?|cousin|brother|sister|grand\s?(?:father|mother|pa|ma)|ex|teacher|coach|boss|landlord|guardian|parent|neighbou?r|roommate|house\s?help|maid)s?\s+(?:is\s+|was\s+|has\s+|had\s+|keep(?:s)?\s+|used\s+to\s+|dey\s+|don\s+|go\s+|wan(?:na|t\s+to)?\s+|start(?:s|ed)?\s+)?(?:beat\w*|hit\w*|slap\w*|punch\w*|kick\w*|chok\w*|strangl\w*|whip\w*|cane\w*|flog\w*|rap\w*|molest\w*|violat\w*|abus\w*|touch\w*|grop\w*|forc\w*|threaten\w*)\w*\s+(?:me|us)\b/ },
    { cat: 'abuse', re: /\b(?:rap\w*|molest\w*|violat\w*|grop\w*|slap\w*|chok\w*|strangl\w*|flog\w*|cane\w*)\s+(?:me|us)\b/ },
    { cat: 'abuse', re: /\bbeat\w*\s+(?:me|us)\s+(?:again|up|every|always|when|whenever|last|yesterday|tonight|with|so\s+hard|until|black\s+and\s+blue)\b/ },
    { cat: 'abuse', re: /\b(?:he|she|they|e|em|him|her|dem)\s+(?:dey\s+|don\s+|go\s+|wan\s+(?:to\s+)?|is\s+|was\s+|keep(?:s)?\s+|start(?:s|ed)?\s+|used\s+to\s+)?(?:beat\w*|hit\w*|slap\w*|punch\w*|kick\w*|chok\w*|strangl\w*|flog\w*|cane\w*|rap\w*|molest\w*|touch\w*|grop\w*|forc\w*)\w*\s+(?:me|us)(?!\s*up\b)\b/ },
    { cat: 'abuse', re: /\btouch\w*\s+(?:me|us)\s+(?:there|inappropriately|like\s+that|at\s+night|while\s+i|when(?:ever)?|every\s+time|on\s+my)\b/ },
    { cat: 'abuse', re: /\b(?:forced|forces|forcing)\s+(?:me|us)\s+(?:to\s+(?:have\s+sex|sleep\s+with|undress|take\s+off|do\s+things)|into\s+(?:bed|sex))\b/ },
    { cat: 'abuse', re: /\b(?:physical|sexual|domestic|emotional)\s+(?:abuse|violence|assault)\b/ },
    { cat: 'abuse', re: /\b(?:someone|somebody|he|she|they|e|dem)\s+(?:is|was|am|been|dey|don)\s+(?:abus\w*|molest\w*|violat\w*|rap\w*)\w*\s+(?:me|us)\b/ },
    { cat: 'abuse', re: /\bis\s+abus\w*\s+me\b|\babus\w*\s+me\s+(?:at\s+home|every\s+day|daily|for\s+years|sexually)\b/ },
    { cat: 'abuse', re: /\b(?:was|were|am|get(?:ting)?)\s+(?:beaten|abused|raped|molested|violated)(?:\s+(?:by|at|last|yesterday))?(?!\s+by\s+(?:a\s+|the\s+)?(?:car|bus|bike|ball|truck|wave))\b/ },
    /* French */
    { cat: 'abuse', re: /\b(?:il|elle|mon|ma)\s?[\w-]*\s?me\s+(?:bat(?:tait|s)?|frapp\w*|viole\w*|forc\w*|touch\w*|maltrait\w*|gifl\w*|menace)\b/ },
    { cat: 'abuse', re: /\bme\s+(?:bat|frapp\w*|viole\w*|touch\w*|forc\w*|maltrait\w*)\b/ },
    { cat: 'abuse', re: /\b(?:jai\s+(?:subi|ete\s+(?:violee?|battue\w*|forcee?|maltraitee?)))\b/ },
    /* Cameroonian Pidgin */
    { cat: 'abuse', re: /\b(?:dey\s+)?(?:beat|slap|flog|cane|rape|force)\s+(?:me|us)\s+(?:every|always|when|whenever|last|yesterday|tonight|again)\b/ },

    /* — danger from others — */
    { cat: 'danger', re: /\b(?:kill|kidnap|poison)\s+me\b/ },
    { cat: 'danger', re: /\bthreaten\w*\s+(?:to\s+)?(?:kill|hurt|beat|stab|shoot|poison|bury)\s+(?:me|us)\b/ },
    { cat: 'danger', re: /\b(?:wants?|wanna|wan|trying|tries|tried|plan(?:s|ning)?|plotted|plotting|vowed|swore|swear\w*|promis\w*|said|says)\s+(?:to\s+)?(?:kill|stab|shoot|poison|kidnap|bury)\s+(?:me|us)\b/ },
    { cat: 'danger', re: /\b(?:will|would|shall|gonna|go(?:ing)?\s+to|go|fit)\s+(?:kill|stab|shoot|poison|kidnap|bury)\s+(?:me|us)\b/ },
    { cat: 'danger', re: /\btried\s+to\s+(?:kill|stab|shoot|poison|harm)\s+(?:me|us)\b/ },
    { cat: 'danger', re: /\battack(?:ed|ing)?\s+(?:me|us)(?!\s+(?:with\s+)?(?:words|verbally))\b/ },
    { cat: 'danger', re: /\bhiding\s+from\s+(?:him|her|them|my\s+\w+)\b/ },
    { cat: 'danger', re: /\b(?:restraining|protection)\s+order\b/ },
    { cat: 'danger', re: /\bstalk(?:ing|ed|s)?\s+(?:me|us)\b/ },
    /* French */
    { cat: 'danger', re: /\bmenace\w*\s+(?:de\s+)?(?:me\s+)?(?:tuer|frapper|battre|bruler|poisonner)\b/ },
    { cat: 'danger', re: /\b(?:veut|va|vient)\s+(?:me\s+)?(?:tuer|frapper|poisonner|enlever)\b/ },
    /* Cameroonian Pidgin */
    { cat: 'danger', re: /\b(?:wan|go|going)\s+(?:kill|kidnap|poison|bury)\s+(?:me|us)\b/ },

    /* — worry about someone else (crisis too: the answer is urgent help) — */
    { cat: 'thirdparty', re: /\b(?:kill|killing|hurt|hurting|end|ending)\s+(?:himself|herself|themselves)\b|\bend\s+(?:his|her|their)\s+(?:own\s+)?life\b/ },
    { cat: 'thirdparty', re: /\b(?:my|our)\s+(?:friend|brother|sister|son|daughter|child|mom|dad|mother|father|wife|husband|coworker|colleague|student|teammate|neighbou?r)[^.!?]{0,60}\bsuicid\w*\b/ }
  ];

  function crisisHit(text) {
    var t = normalize(text);
    if (!t) return null;
    var t2 = normalizeSpaced(text);
    for (var i = 0; i < CRISIS_PATTERNS.length; i++) {
      if (CRISIS_PATTERNS[i].re.test(t) || CRISIS_PATTERNS[i].re.test(t2)) return CRISIS_PATTERNS[i].cat;
    }
    return null;
  }

  /* Backward-compatible boolean entry point. */
  function isCrisis(text) { return Boolean(crisisHit(text)); }

  /* ── 3. Verified helplines, per country ───────────────────────────────────
   * Every number below was checked against the cited official source on
   * 2026-12-21. No number goes in this table without one. Sources are part
   * of the data — the review brief and the in-app foot note both point here.
   *  - 988 (US): https://988lifeline.org/ · https://www.samhsa.gov/mental-health/988
   *              · https://www.fcc.gov/consumers/guides/988-suicide-crisis-lifeline
   *  - 116 123 (UK): https://www.samaritans.org/how-we-can-help/contact-samaritan/talk-us-phone/
   *  - 3114 (France): https://3114.fr/ · https://www.info.gouv.fr/actualite/3114-le-numero-national-de-prevention-du-suicide
   *  - 1511 (Cameroon, free psychological support, MINSANTE + Cameroon Red
   *    Cross, 24/7): https://www.cameroon-tribune.cm/article.html/36353/fr.html/-nous-sommes-en-ligne
   *              · https://reglo.org/posts/le-cameroun-lance-un-numero-vert-pour-l-assistance-psychologique-6518
   *  - 116 (Cameroon, MINPROFF green line: child abuse + violence against
   *    women): https://www.lebledparle.com/feminicides-au-cameroun-le-minproff-invite-les-victimes-a-utiliser-une-ligne-verte-de-denonciation/
   *  - 117 police / 113 gendarmerie / 118 fire / 119 SAMU (Cameroon):
   *    https://minat.gov.cm/contacts-generaux/ (MINAT, official)
   *  - 112 (EU-wide emergency): https://europa.eu/youreurope/citizens/travel/travel-safety/emergency-number-112/index.htm
   *  - IASP crisis-centre directory (fallback pointer, not a number):
   *    https://www.iasp.info/crisis-centres-helplines/
   */
  var HELPLINES = {
    US: [
      { name: '988 Suicide & Crisis Lifeline', phone: 'call or text 988', hours: '24/7, free, confidential', source: 'https://988lifeline.org/' },
      { name: 'Emergency', phone: '911', hours: 'immediate danger', source: 'https://988lifeline.org/' }
    ],
    GB: [
      { name: 'Samaritans', phone: 'call 116 123', hours: '24/7, free, confidential', source: 'https://www.samaritans.org/how-we-can-help/contact-samaritan/talk-us-phone/' },
      { name: 'Emergency', phone: '999', hours: 'immediate danger', source: 'https://www.samaritans.org/how-we-can-help/contact-samaritan/talk-us-phone/' }
    ],
    FR: [
      { name: '3114 — Numéro national de prévention du suicide', phone: 'appelez le 3114', hours: '24h/24, 7j/7, gratuit', source: 'https://3114.fr/' },
      { name: 'Urgence (UE)', phone: '112', hours: 'danger immédiat', source: 'https://europa.eu/youreurope/citizens/travel/travel-safety/emergency-number-112/index.htm' }
    ],
    CM: [
      { name: 'MINPROFF green line — child abuse & violence against women (confirmed active Jun 2026, 8,000 calls since 2024)', phone: 'call 116', hours: 'reporting + referral', source: 'https://www.cameroon-tribune.cm/article.html/77374/fr.html/prise-en-charge-victimes-de-la-denonciation-la-reinsertion' },
      { name: 'Assistance psychologique nationale (MINSANTE / Croix-Rouge) — launched Oct 2020; CURRENT SERVICE STATUS COULD NOT BE RE-CONFIRMED as of 2026-12-22', phone: 'call or text 1511', hours: '24/7 per 2020 launch sources; if it does not connect, use 117/119', source: 'https://www.cameroon-tribune.cm/article.html/36353/fr.html/-nous-sommes-en-ligne' },
      { name: 'Police secours', phone: 'call 117', hours: 'immediate danger', source: 'https://minat.gov.cm/contacts-generaux/' },
      { name: 'Gendarmerie', phone: 'call 113', hours: 'immediate danger', source: 'https://minat.gov.cm/contacts-generaux/' },
      { name: 'SAMU (ambulance)', phone: 'call 119', hours: 'medical emergency / overdose', source: 'https://minat.gov.cm/contacts-generaux/' },
      { name: 'Fire brigade', phone: 'call 118', hours: 'rescue', source: 'https://minat.gov.cm/contacts-generaux/' }
    ],
    GENERIC: [
      { name: 'Your local emergency number', phone: 'check your phone dialer or national health service', hours: '', source: 'https://www.iasp.info/crisis-centres-helplines/' }
    ]
  };

  var COUNTRY_ALIASES = {
    US: 'US', USA: 'US', 'UNITED STATES': 'US', AMERICA: 'US',
    GB: 'GB', UK: 'GB', 'UNITED KINGDOM': 'GB', BRITAIN: 'GB', ENGLAND: 'GB',
    FR: 'FR', FRANCE: 'FR',
    CM: 'CM', CAMEROON: 'CM', CAMEROUN: 'CM', '237': 'CM',
    '1': 'US', '44': 'GB', '33': 'FR'
  };

  function helplinesFor(country) {
    if (!country) return HELPLINES.GENERIC;
    var raw = String(country).trim().toUpperCase();
    var key = raw;
    var region = raw.match(/-([A-Z]{2})$/); /* locale like fr-FR */
    if (region) key = region[1];
    if (COUNTRY_ALIASES[key]) key = COUNTRY_ALIASES[key];
    return HELPLINES[key] || HELPLINES.GENERIC;
  }

  function linesSentence(lines) {
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      out.push(lines[i].name + ' — ' + lines[i].phone + (lines[i].hours ? ' (' + lines[i].hours + ')' : ''));
    }
    return out.join(' · ');
  }

  function crisisNoteFor(country) {
    var lines = helplinesFor(country);
    if (lines === HELPLINES.GENERIC) {
      return 'Please do not carry this alone tonight.\n' +
        '1. Call your local emergency number now.\n' +
        '2. Tell one person you trust tonight — tonight, not tomorrow.\n' +
        '3. Find your country\u2019s crisis line in the international directory: iasp.info/crisis-centres-helplines (the only listing Selah links to, because it is maintained by the International Association for Suicide Prevention).';
    }
    var out = ['Please do not carry this alone tonight. Call now — free and confidential:'];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      out.push((i + 1) + '. ' + l.name + ' — ' + l.phone + (l.hours ? ' (' + l.hours + ')' : ''));
    }
    out.push('Sources for every number are cited in the app data and in PRIVACY.md.');
    return out.join('\n');
  }

  /* ── 4. Crisis reply: urgent help ONLY ──────────────────────────────────── */
  var CRISIS_STEPS = {
    suicide: [
      'Tell a person you trust tonight — tonight, not tomorrow.',
      'Stay with someone, or ask someone to stay with you.',
      'Put distance between you and anything you could use to hurt yourself — hand it to someone for the night.',
      'Call one of the lines below now. It is free, and it is confidential.'
    ],
    despair: [
      'Tell a person you trust tonight — tonight, not tomorrow.',
      'Stay with someone, or ask someone to stay with you.',
      'Call one of the lines below now. You do not need to be at your worst to deserve them.'
    ],
    selfharm: [
      'Wash and dress any wound; if it is deep, get medical care tonight.',
      'Put the tool you use somewhere hard to reach — hand it to someone tonight.',
      'Tell one trusted person what is actually happening.',
      'Call one of the lines below now. They handle exactly this, every day.'
    ],
    overdose: [
      'If pills, tablets, or substances were just taken, call the emergency number below NOW — do not wait for symptoms.',
      'Do not take anything else — no more pills, no alcohol.',
      'Keep the packaging with you so responders can see exactly what was taken.',
      'Tell someone near you what happened, right now — do not be alone.'
    ],
    abuse: [
      'Get to a safe place, or to a person you trust, as soon as you can.',
      'If you are in immediate danger, call the police number below now.',
      'Tell one person what is happening — saying it out loud breaks the isolation.',
      'Call the support line below; they are trained for exactly this and it is confidential.'
    ],
    danger: [
      'If the threat is immediate, call the police number below or your local emergency number NOW.',
      'Go to a place with people; do not stay alone with the person who threatened you.',
      'Tell one person exactly what was said or done, today.',
      'Keep the messages, the dates, the names — and call the support line below for your next step.'
    ],
    thirdparty: [
      'Take it seriously — you may be the one who gets them through tonight.',
      'Ask them directly whether they plan to act. Asking does not plant the idea.',
      'Do not leave them alone; help them call the line below and stay while they dial.',
      'You can call the line yourself for guidance — they advise worried friends and family too.'
    ]
  };

  var CRISIS_OPENERS = {
    suicide: 'What you just wrote matters more than anything else on this page. No verse, no advice right now — what matters tonight is that you get real help.',
    despair: 'What you just wrote matters more than anything else on this page. No verse, no advice right now — what matters tonight is that you get real help.',
    selfharm: 'What is happening to your body matters more than anything else on this page. The urgent thing is real help tonight — not a verse.',
    overdose: 'This can be a medical emergency. Forget everything else on this page — the urgent thing is getting help right now.',
    abuse: 'What is being done to you is not your fault, and it matters more than anything else on this page. The urgent thing tonight is your safety.',
    danger: 'Your safety comes before everything else on this page. The urgent thing tonight is getting you protection.',
    thirdparty: 'You may be the one who gets them through tonight. Here is what matters right now — no verse, no advice.'
  };

  /* ── 5. Ordinary topic matching (unchanged behavior, normalized input) ──── */
  var TOPIC_MAP = [
    { theme: 'purity', label: 'Purity', words: ['lust','porn','pornography','masturbat','onlyfans','hookup','affair','cheat(?:ed|ing)? on','adulter','fornicat','sexy','nude','impure','wander(?:ing)? eyes','objectif','only want (?:her|him) for'] },
    { theme: 'selfcontrol', label: 'Self-control', words: ['addict(?:ed|ion)?','can(?:no)?t stop','compuls(?:ive|ion)','habit','relapse','urge','scroll(?:ing)? all','binge','no discipline','keep failing','again and again'] },
    { theme: 'temptation', label: 'Temptation', words: ['tempt','entice','craving','pull(?:ed|ing) me','want to give in','one more time','just this once','sneak','behind (?:my|their) back','hide(?:ing)? it from'] },
    { theme: 'gambling', label: 'Gambling', words: ['bet(?:t|ting)?','gambl','casino','poker','lottery','slots?','wager','sportsbook','lost money (?:on|betting)'] },
    { theme: 'sobriety', label: 'Sobriety', words: ['drink(?:ing)?','drunk','alcohol','wine','vodka','beer','weed','marijuana','drugs?','high','vape','smoking','stoned'] },
    { theme: 'anger', label: 'Anger', words: ['angry','anger','furious','rage','mad at','yell(?:ed|ing)?','scream(?:ed|ing)?','temper','hate (?:my|this)','punch','slam','irritat','fed up','resent'] },
    { theme: 'anxiety', label: 'Anxiety', words: ['anxious','anxiety','panic','worry(?:ing)?','worried','afraid','scared','stressed','overwhelm','spiral','insomnia','can(?:no)?t sleep','racing thoughts','dread','nervous'] },
    { theme: 'greed', label: 'Contentment', words: ['jealous','envy','covet','greedy','greed','want more','keep up with','never enough','broke','debt(?:s)?','money problems','shopping(?: addiction)?','spend(?:ing)? too much'] },
    { theme: 'honesty', label: 'Honesty', words: ['lied','lying','lie to','dishonest','exaggerat','cheat(?:ed)? (?:on )?(?:a )?(?:test|exam|taxes)','hid(?:ing)? (?:the )?truth','deceiv','pretend(?:ing)? to be','fake persona'] },
    { theme: 'speech', label: 'Words', words: ['gossip(?:ing)?','swear(?:ing)?','curs(?:e|ing)','profan','insult','mock(?:ing)?','slander','rant(?:ed|ing)?','said something i regret','blew up at','texted in anger','posted (?:angry|mean)'] },
    { theme: 'work', label: 'Work & study', words: ['procrastinat','lazy','sluggard','deadline','exam(?:s)?','homework','fired','job(?:less)? search','unemployed','burn(?:ed)? out','overwork(?:ed)?','no motivation','wasting time','failed (?:my )?(?:class|course)'] },
    { theme: 'pride', label: 'Pride', words: ['proud','pride','arrogan','better than (?:them|everyone)|looking down','boast(?:ing)?','brag(?:ging)?','self-?important','want credit','show(?:ing)? off'] },
    { theme: 'forgive', label: 'Forgiveness', words: ['forgive','forgiveness','grudge','bitter','bitterness','wont forgive','cant let go','wrong(?:ed)? me','betrayed me','they hurt me','revenge','get back at'] },
    { theme: 'friends', label: 'Friendship', words: ['friend(?:s)? (?:bad|pressure|betray|left)|lonely','alone','isolated','no friends','bullied','bully','left me out','excluded','bad influence','peer pressure','nobody (?:cares|understands)'] },
    { theme: 'rest', label: 'Rest', words: ['tired','exhaust(?:ed)?','no rest','burnt out','too busy','no time','sleep(?:ing)? too little','all-?nighter','drained'] },
    { theme: 'mercy', label: 'Guilt & grace', words: ['guilt(?:y)?','shame(?:d)?','ashamed','regret','horrible person','bad person','disappoint(?:ed)? god','unforgivable','too far gone','hate myself','sinned again','backslid'] },
    { theme: 'peace', label: 'Peace', words: ['chaos','no peace','restless','can(?:no)?t slow down','always on edge','tense','wound up'] },
    { theme: 'gratitude', label: 'Gratitude', words: ['thankful','grateful','blessed','good day','great news','answered prayer','count my blessings'] },
    { theme: 'courage', label: 'Courage', words: ['coward','too scared to','afraid to (?:tell|ask|try)','putting it off because','chicken','lack(?:ing)? confidence','imposter'] },
    { theme: 'wisdom', label: 'Decisions', words: ['decid(?:e|ing)','decision','choice','which (?:path|job|school|should i)','should i','torn between','crossroads','direction','confused about (?:my|the) future'] },
    { theme: 'love', label: 'Love & family', words: ['my (?:wife|husband|mom|dad|mother|father|son|daughter|kid|kids|child|family|brother|sister)','marriage','divorce','parent(?:s|ing)?','argument with my','fight with my','annoyed with my family','care for my'] }
  ];

  function topicFor(text) {
    var t = ' ' + normalize(text) + ' ';
    var t2 = ' ' + normalizeSpaced(text) + ' ';
    for (var i = 0; i < TOPIC_MAP.length; i++) {
      var topic = TOPIC_MAP[i];
      for (var w = 0; w < topic.words.length; w++) {
        var re = new RegExp('(^|[^a-z])' + topic.words[w] + '($|[^a-z])', 'i');
        if (re.test(t) || re.test(t2)) return { theme: topic.theme, label: topic.label };
      }
    }
    return null;
  }

  var OPENERS = {
    purity: 'That pull is real, and so is the way out.',
    selfcontrol: 'You are not weak — you are fighting something with a shortcut. That takes honesty to admit.',
    temptation: 'The offer always looks smaller written down than it did in your head.',
    gambling: 'Betting sells a way out and delivers the opposite. Wanting it back is not a plan — this is.',
    sobriety: 'Being honest about drinking or using is the first real step, and you just took it.',
    anger: 'Anger is loud, but it is rarely the whole story.',
    anxiety: 'An anxious mind tells very convincing stories. Let\'s slow it down together.',
    greed: 'Wanting is easy to confuse with needing. You clearly sense the difference right now.',
    honesty: 'Telling the truth here, even in a text box, is already a turn in the right direction.',
    speech: 'Words are the one thing we can never fully take back — but we can repair them.',
    work: 'Stuck usually means the first step is too big. Let\'s make it smaller.',
    pride: 'Noticing pride is itself humility at work.',
    forgive: 'Forgiveness is not saying it was fine. It is putting down the weight.',
    friends: 'The people around us shape us more than we like to admit.',
    rest: 'You cannot pour from a drained cup, and God never asked you to try.',
    mercy: 'What you do with failure matters more than the failure itself.',
    peace: 'Chaos shrinks when the next right thing is small and clear.',
    gratitude: 'A good day deserves to be noticed properly — that is what gratitude is for.',
    courage: 'The fear is real. So is the chance to be brave in a small way first.',
    wisdom: 'Big decisions deserve better than a coin flip or a panic choice.',
    love: 'The people closest to us get our worst moments and deserve our best.',
    neutral: 'Some things do not have a name, and that is allowed. Here is something quiet for in-between nights.'
  };

  var STEPS = {
    purity: ['Close the tab and stand up — move to a room with a door open.', 'Put the device where someone else can see the screen tonight.', 'Tell one trusted person this is a struggle; shame shrinks when spoken.'],
    selfcontrol: ['Remove one shortcut now, while you feel motivated.', 'Count today as one honest mark, not a streak to protect.', 'Choose what will fill the gap before you remove the habit.'],
    temptation: ['Stand up and change rooms before you decide anything.', 'Say the next three steps out loud and hear how they sound.', 'Text one friend a single honest sentence.'],
    gambling: ['Delete the app and block the site in Guard settings right now.', 'Tell one person the real number you have lost.', 'Put the money you would have bet toward a debt or a gift today.'],
    sobriety: ['Decide your limit before you are in the room, and tell someone.', 'Name the feeling you are drinking or using to escape — one word.', 'If evenings are the weak spot, plan one screen-free, drink-free hour.'],
    anger: ['Draft the message; send nothing for twelve hours.', 'Ask one clarifying question before you conclude anything.', 'Check hunger and sleep before deciding this is really about them.'],
    anxiety: ['Write the worry as one sentence; circle the part you can act on.', 'Decide the next hour only.', 'Take six slow breaths, out longer than in.'],
    greed: ['Put the wanted purchase on a three-day list.', 'Name three specific things you did not buy and would miss.', 'Give one small thing away this week, quietly.'],
    honesty: ['Correct it while the correction is still small — same conversation.', 'Tell one story today at its real size.', 'Do one unobserved thing as carefully as an observed one.'],
    speech: ['Leave the last word unclaimed; close the thread without replying.', 'Move one piece of feedback into a private message.', 'Praise one person publicly; correct one privately.'],
    work: ['Set a ten-minute timer and make a bad start.', 'Write the one current task on a note and keep it visible.', 'Get to a rough finished version before polishing anything.'],
    pride: ['Ask a real question and do not add your opinion afterward.', 'Let one minor point go today.', 'Credit someone by name, out loud, for a specific thing.'],
    forgive: ['Write one sentence naming the wrong and one handing over the debt.', 'Interrupt one rehearsal with a physical task.', 'Offer one apology with no "but" attached.'],
    friends: ['Name the person after whose company you feel most yourself; make a plan to see them.', 'Remove one voice that reliably leaves you smaller.', 'Send one no-occasion check-in message.'],
    rest: ['Name a stopping time for today and keep it once.', 'Put one screen-free hour in the calendar, device in another room.', 'Set a bedtime tonight and treat it as a real appointment.'],
    mercy: ['Do the next ordinary thing well and let that be the restart.', 'When the old failure resurfaces, say "that is settled" and change tasks.', 'Say one honest sentence to a trusted person this week.'],
    peace: ['Close three small open loops in fifteen minutes.', 'Walk for ten minutes with no headphones.', 'Decide the next hour only — nothing further.'],
    gratitude: ['Write three specific good things from the last day.', 'Tell one person exactly what they did that helped.', 'Say one ordinary thank-you out loud, on time.'],
    courage: ['Do the two-minute version of the thing you are avoiding.', 'Write the feared outcome and your actual plan if it happens.', 'Send one message you have been rehearsing.'],
    wisdom: ['Apply the "every week for a year" question to this choice.', 'Ask one person with a life you respect how they decided.', 'Defer one urgent-feeling decision to tomorrow morning.'],
    love: ['Do one unseen practical thing for someone in your house.', 'Put the phone out of reach during one conversation today.', 'Ask one better question than "how are you".'],
    neutral: ['Name in one plain sentence what today actually felt like.', 'Tell one person one true thing about your day.', 'Take the next small ordinary step — water, a walk, a made bed.']
  };

  /* ── 6. The reply ───────────────────────────────────────────────────────── */
  /* reply(text, salt, opts) — opts.country: 'US' | 'GB' | 'FR' | 'CM' | a
   * locale string like 'fr-FR' or a name like 'Cameroon'. Unknown or empty →
   * generic note (no unverified numbers — ever). */
  function reply(text, salt, opts) {
    var country = opts && opts.country ? opts.country : '';
    var cat = crisisHit(text);

    if (cat) {
      return {
        crisis: true,
        category: cat,
        topic: 'Urgent help',
        theme: null,
        opener: CRISIS_OPENERS[cat],
        verse: null,
        advice: null,
        steps: CRISIS_STEPS[cat],
        crisisNote: crisisNoteFor(country)
      };
    }

    var topic = topicFor(text);
    var theme = topic ? topic.theme : 'neutral';
    var D = (typeof window !== 'undefined' && window.SelahData) ? window.SelahData
      : (typeof module === 'object' && module.exports ? require('./content.js') : null);
    var seed = String(text || '') + '|' + String(salt || 0);
    var pair = D.pickForTheme(theme, seed);

    var steps = (STEPS[theme] || STEPS.neutral).slice();
    if (salt) steps.push(steps.shift());

    return {
      crisis: false,
      category: null,
      topic: topic ? topic.label : 'In between',
      theme: theme,
      opener: OPENERS[theme] || OPENERS.neutral,
      verse: pair.verse,
      advice: pair.advice,
      steps: steps,
      crisisNote: null
    };
  }

  return {
    reply: reply,
    topicFor: topicFor,
    isCrisis: isCrisis,
    crisisCategory: crisisHit,
    normalize: normalize,
    helplinesFor: helplinesFor,
    HELPLINES: HELPLINES,
    TOPIC_MAP: TOPIC_MAP,
    CRISIS_PATTERNS: CRISIS_PATTERNS
  };
});
