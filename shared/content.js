/* Selah shared content.
 * Scripture quotations are from the King James Version (public domain).
 * The notes and practices are original, plain-language writing for this app.
 * This file is intentionally dependency-free so it can load in Electron,
 * in Node, and in a plain browser preview.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (typeof window !== 'undefined') window.SelahData = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var THEMES = {
    temptation: { label: 'Temptation', note: 'When the pull is strong' },
    purity:     { label: 'Purity',     note: 'On guarding the eyes and heart' },
    anxiety:    { label: 'Anxiety',    note: 'When the mind will not settle' },
    anger:      { label: 'Anger',      note: 'Before you speak or send' },
    greed:      { label: 'Greed',      note: 'On wanting more' },
    honesty:    { label: 'Honesty',    note: 'On telling the truth' },
    speech:     { label: 'Speech',     note: 'On the words you let out' },
    work:       { label: 'Work',       note: 'On showing up well' },
    pride:      { label: 'Pride',      note: 'On thinking rightly of yourself' },
    forgive:    { label: 'Forgiveness',note: 'On letting a debt go' },
    love:       { label: 'Love',       note: 'On the people near you' },
    friends:    { label: 'Company',    note: 'On who shapes you' },
    wisdom:     { label: 'Wisdom',     note: 'On choosing a path' },
    courage:    { label: 'Courage',    note: 'When you are afraid' },
    gratitude:  { label: 'Gratitude',  note: 'On noticing what is good' },
    rest:       { label: 'Rest',       note: 'On stopping' },
    peace:      { label: 'Peace',      note: 'On a quiet mind' },
    prayer:     { label: 'Prayer',     note: 'On talking with God' },
    mercy:      { label: 'Mercy',      note: 'On starting again' },
    truth:      { label: 'Truth',      note: 'On what is real' },
    sobriety:   { label: 'Sobriety',   note: 'On clear judgment' },
    selfcontrol:{ label: 'Self-control', note: 'On ruling your own spirit' },
    neutral:    { label: 'In between', note: 'When there is no name for it' }
  };

  var VERSES = [
    { theme: 'temptation', ref: '1 Corinthians 10:13', text: 'There hath no temptation taken you but such as is common to man: but God is faithful, who will not suffer you to be tempted above that ye are able; but will with the temptation also make a way to escape, that ye may be able to bear it.' },
    { theme: 'temptation', ref: 'Matthew 26:41', text: 'Watch and pray, that ye enter not into temptation: the spirit indeed is willing, but the flesh is weak.' },
    { theme: 'temptation', ref: 'Matthew 6:13', text: 'And lead us not into temptation, but deliver us from evil: For thine is the kingdom, and the power, and the glory, for ever. Amen.' },
    { theme: 'temptation', ref: 'James 1:12', text: 'Blessed is the man that endureth temptation: for when he is tried, he shall receive the crown of life, which the Lord hath promised to them that love him.' },
    { theme: 'temptation', ref: 'James 4:7', text: 'Submit yourselves therefore to God. Resist the devil, and he will flee from you.' },
    { theme: 'temptation', ref: '2 Timothy 2:22', text: 'Flee also youthful lusts: but follow righteousness, faith, charity, peace, with them that call on the Lord out of a pure heart.' },
    { theme: 'temptation', ref: 'Romans 13:14', text: 'But put ye on the Lord Jesus Christ, and make not provision for the flesh, to fulfil the lusts thereof.' },
    { theme: 'temptation', ref: 'Proverbs 1:10', text: 'My son, if sinners entice thee, consent thou not.' },
    { theme: 'temptation', ref: 'Proverbs 4:14', text: 'Enter not into the path of the wicked, and go not in the way of evil men.' },
    { theme: 'temptation', ref: 'Proverbs 6:27', text: 'Can a man take fire in his bosom, and his clothes not be burned?' },
    { theme: 'temptation', ref: '1 Thessalonians 5:22', text: 'Abstain from all appearance of evil.' },
    { theme: 'temptation', ref: 'Hebrews 4:15', text: 'For we have not an high priest which cannot be touched with the feeling of our infirmities; but was in all points tempted like as we are, yet without sin.' },
    { theme: 'temptation', ref: 'Galatians 5:1', text: 'Stand fast therefore in the liberty wherewith Christ hath made us free, and be not entangled again with the yoke of bondage.' },
    { theme: 'temptation', ref: 'Titus 2:11', text: 'For the grace of God that bringeth salvation hath appeared to all men,' },
    { theme: 'temptation', ref: 'Titus 2:12', text: 'Teaching us that, denying ungodliness and worldly lusts, we should live soberly, righteously, and godly, in this present world;' },

    { theme: 'purity', ref: 'Psalm 119:11', text: 'Thy word have I hid in mine heart, that I might not sin against thee.' },
    { theme: 'purity', ref: 'Psalm 119:9', text: 'Wherewithal shall a young man cleanse his way? by taking heed thereto according to thy word.' },
    { theme: 'purity', ref: 'Psalm 101:3', text: 'I will set no wicked thing before mine eyes: I hate the work of them that turn aside; it shall not cleave to me.' },
    { theme: 'purity', ref: 'Matthew 5:8', text: 'Blessed are the pure in heart: for they shall see God.' },
    { theme: 'purity', ref: 'Matthew 5:28', text: 'But I say unto you, That whosoever looketh on a woman to lust after her hath committed adultery with her already in his heart.' },
    { theme: 'purity', ref: '1 Corinthians 6:19', text: 'What? know ye not that your body is the temple of the Holy Ghost which is in you, which ye have of God, and ye are not your own?' },
    { theme: 'purity', ref: '1 Corinthians 6:20', text: 'For ye are bought with a price: therefore glorify God in your body, and in your spirit, which are God\'s.' },
    { theme: 'purity', ref: '1 Thessalonians 4:3', text: 'For this is the will of God, even your sanctification, that ye should abstain from fornication:' },
    { theme: 'purity', ref: 'Hebrews 13:4', text: 'Marriage is honourable in all, and the bed undefiled: but whoremongers and adulterers God will judge.' },
    { theme: 'purity', ref: 'Philippians 4:8', text: 'Finally, brethren, whatsoever things are true, whatsoever things are honest, whatsoever things are just, whatsoever things are pure, whatsoever things are lovely, whatsoever things are of good report; if there be any virtue, and if there be any praise, think on these things.' },
    { theme: 'purity', ref: 'Psalm 51:10', text: 'Create in me a clean heart, O God; and renew a right spirit within me.' },
    { theme: 'purity', ref: 'Psalm 139:23', text: 'Search me, O God, and know my heart: try me, and know my thoughts:' },
    { theme: 'purity', ref: 'Psalm 139:24', text: 'And see if there be any wicked way in me, and lead me in the way everlasting.' },
    { theme: 'purity', ref: '2 Corinthians 10:5', text: 'Casting down imaginations, and every high thing that exalteth itself against the knowledge of God, and bringing into captivity every thought to the obedience of Christ.' },

    { theme: 'anxiety', ref: 'Philippians 4:6', text: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.' },
    { theme: 'anxiety', ref: 'Philippians 4:7', text: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.' },
    { theme: 'anxiety', ref: '1 Peter 5:7', text: 'Casting all your care upon him; for he careth for you.' },
    { theme: 'anxiety', ref: 'Matthew 11:28', text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
    { theme: 'anxiety', ref: 'Matthew 6:25', text: 'Therefore I say unto you, Take no thought for your life, what ye shall eat, or what ye shall drink; nor yet for your body, what ye shall put on. Is not the life more than meat, and the body than raiment?' },
    { theme: 'anxiety', ref: 'Matthew 6:34', text: 'Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself. Sufficient unto the day is the evil thereof.' },
    { theme: 'anxiety', ref: '2 Timothy 1:7', text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
    { theme: 'anxiety', ref: 'Psalm 127:2', text: 'It is vain for you to rise up early, to sit up late, to eat the bread of sorrows: for so he giveth his beloved sleep.' },
    { theme: 'anxiety', ref: 'Proverbs 3:5', text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.' },
    { theme: 'anxiety', ref: 'Proverbs 3:6', text: 'In all thy ways acknowledge him, and he shall direct thy paths.' },
    { theme: 'anxiety', ref: 'Psalm 37:5', text: 'Commit thy way unto the LORD; trust also in him; and he shall bring it to pass.' },
    { theme: 'anxiety', ref: 'Romans 8:28', text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },

    { theme: 'anger', ref: 'Ephesians 4:26', text: 'Be ye angry, and sin not: let not the sun go down upon your wrath.' },
    { theme: 'anger', ref: 'Ephesians 4:31', text: 'Let all bitterness, and wrath, and anger, and clamour, and evil speaking, be put away from you, with all malice:' },
    { theme: 'anger', ref: 'Proverbs 16:32', text: 'He that is slow to anger is better than the mighty; and he that ruleth his spirit than he that taketh a city.' },
    { theme: 'anger', ref: 'Proverbs 15:1', text: 'A soft answer turneth away wrath: but grievous words stir up anger.' },
    { theme: 'anger', ref: 'James 1:19', text: 'Wherefore, my beloved brethren, let every man be swift to hear, slow to speak, slow to wrath:' },
    { theme: 'anger', ref: 'Proverbs 17:28', text: 'Even a fool, when he holdeth his peace, is counted wise: and he that shutteth his lips is esteemed a man of understanding.' },
    { theme: 'anger', ref: 'Colossians 3:8', text: 'But now ye also put off all these; anger, wrath, malice, blasphemy, filthy communication out of your mouth.' },
    { theme: 'anger', ref: '1 Peter 3:9', text: 'Not rendering evil for evil, or railing for railing: but contrariwise blessing; knowing that ye are thereunto called, that ye should inherit a blessing.' },
    { theme: 'anger', ref: 'Ephesians 4:32', text: 'And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ\'s sake hath forgiven you.' },

    { theme: 'greed', ref: 'Luke 12:15', text: 'And he said unto them, Take heed, and beware of covetousness: for a man\'s life consisteth not in the abundance of the things which he possesseth.' },
    { theme: 'greed', ref: 'Matthew 6:19', text: 'Lay not up for yourselves treasures upon earth, where moth and rust doth corrupt, and where thieves break through and steal:' },
    { theme: 'greed', ref: 'Matthew 6:21', text: 'For where your treasure is, there will your heart be also.' },
    { theme: 'greed', ref: 'Matthew 6:24', text: 'No man can serve two masters: for either he will hate the one, and love the other; or else he will hold to the one, and despise the other. Ye cannot serve God and mammon.' },
    { theme: 'greed', ref: '1 Timothy 6:6', text: 'But godliness with contentment is great gain.' },
    { theme: 'greed', ref: '1 Timothy 6:10', text: 'For the love of money is the root of all evil: which while some coveted after, they have erred from the faith, and pierced themselves through with many sorrows.' },
    { theme: 'greed', ref: 'Hebrews 13:5', text: 'Let your conversation be without covetousness; and be content with such things as ye have: for he hath said, I will never leave thee, nor forsake thee.' },
    { theme: 'greed', ref: 'Proverbs 23:4', text: 'Labour not to be rich: cease from thine own wisdom.' },
    { theme: 'greed', ref: 'Proverbs 16:8', text: 'Better is a little with righteousness than great revenues without right.' },
    { theme: 'greed', ref: 'Mark 8:36', text: 'For what shall it profit a man, if he shall gain the whole world, and lose his own soul?' },
    { theme: 'greed', ref: 'Ecclesiastes 5:10', text: 'He that loveth silver shall not be satisfied with silver; nor he that loveth abundance with increase: this is also vanity.' },

    { theme: 'honesty', ref: 'Proverbs 12:22', text: 'Lying lips are abomination to the LORD: but they that deal truly are his delight.' },
    { theme: 'honesty', ref: 'Proverbs 11:1', text: 'A false balance is abomination to the LORD: but a just weight is his delight.' },
    { theme: 'honesty', ref: 'Ephesians 4:25', text: 'Wherefore putting away lying, speak every man truth with his neighbour: for we are members one of another.' },
    { theme: 'honesty', ref: 'Exodus 20:16', text: 'Thou shalt not bear false witness against thy neighbour.' },
    { theme: 'honesty', ref: 'Colossians 3:9', text: 'Lie not one to another, seeing that ye have put off the old man with his deeds;' },
    { theme: 'honesty', ref: 'Psalm 15:2', text: 'He that walketh uprightly, and worketh righteousness, and speaketh the truth in his heart.' },
    { theme: 'honesty', ref: '2 Corinthians 8:21', text: 'Providing for honest things, not only in the sight of the Lord, but also in the sight of men.' },

    { theme: 'speech', ref: 'Proverbs 18:21', text: 'Death and life are in the power of the tongue: and they that love it shall eat the fruit thereof.' },
    { theme: 'speech', ref: 'Ephesians 4:29', text: 'Let no corrupt communication proceed out of your mouth, but that which is good to the use of edifying, that it may minister grace unto the hearers.' },
    { theme: 'speech', ref: 'Matthew 12:36', text: 'But I say unto you, That every idle word that men shall speak, they shall give account thereof in the day of judgment.' },
    { theme: 'speech', ref: 'Psalm 141:3', text: 'Set a watch, O LORD, before my mouth; keep the door of my lips.' },
    { theme: 'speech', ref: 'Proverbs 21:23', text: 'Whoso keepeth his mouth and his tongue keepeth his soul from troubles.' },
    { theme: 'speech', ref: 'James 3:5', text: 'Even so the tongue is a little member, and boasteth great things. Behold, how great a matter a little fire kindleth!' },
    { theme: 'speech', ref: '1 Peter 3:10', text: 'For he that will love life, and see good days, let him refrain his tongue from evil, and his lips that they speak no guile:' },

    { theme: 'work', ref: 'Colossians 3:23', text: 'And whatsoever ye do, do it heartily, as to the Lord, and not unto men;' },
    { theme: 'work', ref: '1 Corinthians 10:31', text: 'Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.' },
    { theme: 'work', ref: 'Proverbs 13:4', text: 'The soul of the sluggard desireth, and hath nothing: but the soul of the diligent shall be made fat.' },
    { theme: 'work', ref: 'Proverbs 22:29', text: 'Seest thou a man diligent in his business? he shall stand before kings; he shall not stand before mean men.' },
    { theme: 'work', ref: 'Ecclesiastes 9:10', text: 'Whatsoever thy hand findeth to do, do it with thy might; for there is no work, nor device, nor knowledge, nor wisdom, in the grave, whither thou goest.' },
    { theme: 'work', ref: 'Ephesians 4:28', text: 'Let him that stole steal no more: but rather let him labour, working with his hands the thing which is good, that he may have to give to him that needeth.' },
    { theme: 'work', ref: 'Galatians 6:9', text: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.' },
    { theme: 'work', ref: 'Proverbs 16:3', text: 'Commit thy works unto the LORD, and thy thoughts shall be established.' },

    { theme: 'pride', ref: 'Proverbs 16:18', text: 'Pride goeth before destruction, and an haughty spirit before a fall.' },
    { theme: 'pride', ref: 'Proverbs 11:2', text: 'When pride cometh, then cometh shame: but with the lowly is wisdom.' },
    { theme: 'pride', ref: 'James 4:6', text: 'God resisteth the proud, but giveth grace unto the humble.' },
    { theme: 'pride', ref: '1 Peter 5:6', text: 'Humble yourselves therefore under the mighty hand of God, that he may exalt you in due time:' },
    { theme: 'pride', ref: 'Philippians 2:3', text: 'Let nothing be done through strife or vainglory; but in lowliness of mind let each esteem other better than themselves.' },
    { theme: 'pride', ref: 'Matthew 7:3', text: 'And why beholdest thou the mote that is in thy brother\'s eye, but considerest not the beam that is in thine own eye?' },
    { theme: 'pride', ref: 'Matthew 7:1', text: 'Judge not, that ye be not judged.' },
    { theme: 'pride', ref: 'Romans 12:3', text: 'For I say, through the grace given unto me, to every man that is among you, not to think of himself more highly than he ought to think; but to think soberly, according as God hath dealt to every man the measure of faith.' },

    { theme: 'forgive', ref: 'Matthew 6:14', text: 'For if ye forgive men their trespasses, your heavenly Father will also forgive you:' },
    { theme: 'forgive', ref: 'Ephesians 4:32', text: 'And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ\'s sake hath forgiven you.' },
    { theme: 'forgive', ref: 'Colossians 3:13', text: 'Forbearing one another, and forgiving one another, if any man have a quarrel against any: even as Christ forgave you, so also do ye.' },
    { theme: 'forgive', ref: 'Matthew 18:22', text: 'Jesus saith unto him, I say not unto thee, Until seven times: but, Until seventy times seven.' },
    { theme: 'forgive', ref: '1 Peter 4:8', text: 'And above all things have fervent charity among yourselves: for charity shall cover the multitude of sins.' },
    { theme: 'forgive', ref: 'Luke 6:37', text: 'Judge not, and ye shall not be judged: condemn not, and ye shall not be condemned: forgive, and ye shall be forgiven:' },

    { theme: 'love', ref: 'John 13:34', text: 'A new commandment I give unto you, That ye love one another; as I have loved you, that ye also love one another.' },
    { theme: 'love', ref: '1 Corinthians 13:4', text: 'Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up,' },
    { theme: 'love', ref: '1 Corinthians 13:13', text: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.' },
    { theme: 'love', ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
    { theme: 'love', ref: 'Romans 5:8', text: 'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.' },
    { theme: 'love', ref: 'Galatians 6:2', text: 'Bear ye one another\'s burdens, and so fulfil the law of Christ.' },
    { theme: 'love', ref: 'Matthew 7:12', text: 'Therefore all things whatsoever ye would that men should do to you, do ye even so to them: for this is the law and the prophets.' },
    { theme: 'love', ref: '1 John 4:19', text: 'We love him, because he first loved us.' },

    { theme: 'friends', ref: 'Proverbs 27:17', text: 'Iron sharpeneth iron; so a man sharpeneth the countenance of his friend.' },
    { theme: 'friends', ref: 'Proverbs 13:20', text: 'He that walketh with wise men shall be wise: but a companion of fools shall be destroyed.' },
    { theme: 'friends', ref: '1 Corinthians 15:33', text: 'Be not deceived: evil communications corrupt good manners.' },
    { theme: 'friends', ref: 'Ecclesiastes 4:9', text: 'Two are better than one; because they have a good reward for their labour.' },
    { theme: 'friends', ref: 'Hebrews 10:24', text: 'And let us consider one another to provoke unto love and to good works:' },
    { theme: 'friends', ref: 'Hebrews 10:25', text: 'Not forsaking the assembling of ourselves together, as the manner of some is; but exhorting one another: and so much the more, as ye see the day approaching.' },

    { theme: 'wisdom', ref: 'Proverbs 9:10', text: 'The fear of the LORD is the beginning of wisdom: and the knowledge of the holy is understanding.' },
    { theme: 'wisdom', ref: 'James 1:5', text: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.' },
    { theme: 'wisdom', ref: 'Psalm 37:23', text: 'The steps of a good man are ordered by the LORD: and he delighteth in his way.' },
    { theme: 'wisdom', ref: 'Proverbs 4:18', text: 'But the path of the just is as the shining light, that shineth more and more unto the perfect day.' },
    { theme: 'wisdom', ref: 'Isaiah 30:21', text: 'And thine ears shall hear a word behind thee, saying, This is the way, walk ye in it, when ye turn to the right hand, and when ye turn to the left.' },
    { theme: 'wisdom', ref: 'Matthew 7:13', text: 'Enter ye in at the strait gate: for wide is the gate, and broad is the way, that leadeth to destruction, and many there be which go in thereat:' },
    { theme: 'wisdom', ref: 'Matthew 7:14', text: 'Because strait is the gate, and narrow is the way, which leadeth unto life, and few there be that find it.' },
    { theme: 'wisdom', ref: 'James 1:22', text: 'But be ye doers of the word, and not hearers only, deceiving your own selves.' },
    { theme: 'wisdom', ref: 'Romans 12:2', text: 'And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God.' },

    { theme: 'courage', ref: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
    { theme: 'courage', ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
    { theme: 'courage', ref: 'Psalm 27:1', text: 'The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?' },
    { theme: 'courage', ref: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
    { theme: 'courage', ref: 'Isaiah 40:31', text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.' },
    { theme: 'courage', ref: 'Psalm 23:4', text: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.' },

    { theme: 'gratitude', ref: '1 Thessalonians 5:18', text: 'In every thing give thanks: for this is the will of God in Christ Jesus concerning you.' },
    { theme: 'gratitude', ref: 'Psalm 118:24', text: 'This is the day which the LORD hath made; we will rejoice and be glad in it.' },
    { theme: 'gratitude', ref: 'Psalm 136:1', text: 'O give thanks unto the LORD; for he is good: for his mercy endureth for ever.' },
    { theme: 'gratitude', ref: 'Psalm 103:2', text: 'Bless the LORD, O my soul, and forget not all his benefits:' },
    { theme: 'gratitude', ref: 'James 1:17', text: 'Every good gift and every perfect gift is from above, and cometh down from the Father of lights, with whom is no variableness, neither shadow of turning.' },

    { theme: 'rest', ref: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
    { theme: 'rest', ref: 'Psalm 23:2', text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
    { theme: 'rest', ref: 'Psalm 46:10', text: 'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.' },
    { theme: 'rest', ref: 'Psalm 116:7', text: 'Return unto thy rest, O my soul; for the LORD hath dealt bountifully with thee.' },
    { theme: 'rest', ref: 'Ecclesiastes 3:1', text: 'To every thing there is a season, and a time to every purpose under the heaven:' },
    { theme: 'rest', ref: 'Exodus 20:8', text: 'Remember the sabbath day, to keep it holy.' },
    { theme: 'rest', ref: 'Psalm 107:9', text: 'For he satisfieth the longing soul, and filleth the hungry soul with goodness.' },

    { theme: 'peace', ref: 'John 14:27', text: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.' },
    { theme: 'peace', ref: 'Isaiah 26:3', text: 'Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee.' },
    { theme: 'peace', ref: 'Romans 15:13', text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.' },
    { theme: 'peace', ref: 'Numbers 6:26', text: 'The LORD lift up his countenance upon thee, and give thee peace.' },
    { theme: 'peace', ref: 'Matthew 5:9', text: 'Blessed are the peacemakers: for they shall be called the children of God.' },
    { theme: 'peace', ref: 'Psalm 34:14', text: 'Depart from evil, and do good; seek peace, and pursue it.' },

    { theme: 'prayer', ref: '1 Thessalonians 5:17', text: 'Pray without ceasing.' },
    { theme: 'prayer', ref: 'Matthew 6:6', text: 'But thou, when thou prayest, enter into thy closet, and when thou hast shut thy door, pray to thy Father which is in secret; and thy Father which seeth in secret shall reward thee openly.' },
    { theme: 'prayer', ref: 'Matthew 7:7', text: 'Ask, and it shall be given you; seek, and ye shall find; knock, and it shall be opened unto you:' },
    { theme: 'prayer', ref: 'Colossians 4:2', text: 'Continue in prayer, and watch in the same with thanksgiving;' },
    { theme: 'prayer', ref: 'James 5:16', text: 'Confess your faults one to another, and pray one for another, that ye may be healed. The effectual fervent prayer of a righteous man availeth much.' },
    { theme: 'prayer', ref: 'Matthew 18:20', text: 'For where two or three are gathered together in my name, there am I in the midst of them.' },
    { theme: 'prayer', ref: 'Hebrews 4:16', text: 'Let us therefore come boldly unto the throne of grace, that we may obtain mercy, and find grace to help in time of need.' },

    { theme: 'mercy', ref: '1 John 1:9', text: 'If we confess our sins, he is faithful and just to forgive us our sins, and to cleanse us from all unrighteousness.' },
    { theme: 'mercy', ref: 'Isaiah 1:18', text: 'Come now, and let us reason together, saith the LORD: though your sins be as scarlet, they shall be as white as snow; though they be red like crimson, they shall be as wool.' },
    { theme: 'mercy', ref: 'Psalm 103:12', text: 'As far as the east is from the west, so far hath he removed our transgressions from us.' },
    { theme: 'mercy', ref: 'Psalm 51:17', text: 'The sacrifices of God are a broken spirit: a broken and a contrite heart, O God, thou wilt not despise.' },
    { theme: 'mercy', ref: 'Romans 6:14', text: 'For sin shall not have dominion over you: for ye are not under the law, but under grace.' },
    { theme: 'mercy', ref: 'James 4:8', text: 'Draw nigh to God, and he will draw nigh to you. Cleanse your hands, ye sinners; and purify your hearts, ye double minded.' },
    { theme: 'mercy', ref: 'Hebrews 8:12', text: 'For I will be merciful to their unrighteousness, and their sins and their iniquities will I remember no more.' },

    { theme: 'truth', ref: 'John 8:32', text: 'And ye shall know the truth, and the truth shall make you free.' },
    { theme: 'truth', ref: 'John 8:36', text: 'If the Son therefore shall make you free, ye shall be free indeed.' },
    { theme: 'truth', ref: 'John 17:17', text: 'Sanctify them through thy truth: thy word is truth.' },
    { theme: 'truth', ref: 'John 10:10', text: 'The thief cometh not, but for to steal, and to kill, and to destroy: I am come that they might have life, and that they might have it more abundantly.' },
    { theme: 'truth', ref: 'Ephesians 5:11', text: 'And have no fellowship with the unfruitful works of darkness, but rather reprove them.' },

    { theme: 'sobriety', ref: 'Ephesians 5:18', text: 'And be not drunk with wine, wherein is excess; but be filled with the Spirit;' },
    { theme: 'sobriety', ref: 'Proverbs 20:1', text: 'Wine is a mocker, strong drink is raging: and whosoever is deceived thereby is not wise.' },
    { theme: 'sobriety', ref: 'Proverbs 21:17', text: 'He that loveth pleasure shall be a poor man: he that loveth wine and oil shall not be rich.' },
    { theme: 'sobriety', ref: '1 Peter 5:8', text: 'Be sober, be vigilant; because your adversary the devil, as a roaring lion, walketh about, seeking whom he may devour.' },
    { theme: 'sobriety', ref: 'Galatians 5:22', text: 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith,' },
    { theme: 'sobriety', ref: 'Galatians 5:23', text: 'Meekness, temperance: against such there is no law.' },

    { theme: 'selfcontrol', ref: 'Proverbs 25:28', text: 'He that hath no rule over his own spirit is like a city that is broken down, and without walls.' },
    { theme: 'selfcontrol', ref: 'Romans 6:11', text: 'Likewise reckon ye also yourselves to be dead indeed unto sin, but alive unto God through Jesus Christ our Lord.' },
    { theme: 'selfcontrol', ref: 'Romans 6:12', text: 'Let not sin therefore reign in your mortal body, that ye should obey it in the lusts thereof.' },
    { theme: 'selfcontrol', ref: 'Romans 12:1', text: 'I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living sacrifice, holy, acceptable unto God, which is your reasonable service.' },
    { theme: 'selfcontrol', ref: '1 Corinthians 9:27', text: 'But I keep under my body, and bring it into subjection: lest that by any means, when I have preached to others, I myself should be a castaway.' },
    { theme: 'selfcontrol', ref: 'Colossians 3:2', text: 'Set your affection on things above, not on things on the earth.' },
    { theme: 'selfcontrol', ref: '1 John 5:21', text: 'Little children, keep yourselves from idols. Amen.' },

    { theme: 'neutral', ref: 'Psalm 46:10', text: 'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.' },
    { theme: 'neutral', ref: 'John 16:33', text: 'These things I have spoken unto you, that in me ye might have peace. In the world ye shall have tribulation: but be of good cheer; I have overcome the world.' },
    { theme: 'neutral', ref: 'Ecclesiastes 3:1', text: 'To every thing there is a season, and a time to every purpose under the heaven:' },
    { theme: 'neutral', ref: 'Psalm 4:8', text: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.' },
    { theme: 'neutral', ref: 'Lamentations 3:22', text: 'It is of the LORD\u2019s mercies that we are not consumed, because his compassions fail not.' },
    { theme: 'neutral', ref: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' }
  ];

  var ADVICE = [
    { theme: 'temptation', title: 'Change the room before you change your mind', body: 'Willpower is a poor match for a habit with a shortcut. The fastest way out is usually physical: stand up, leave the room, put the device face down, or move to a chair where someone can see the screen. You do not have to win an argument with yourself. You only have to break the first ten seconds.', practice: 'When you feel the pull, stand up and walk to another room before you decide anything.' },
    { theme: 'temptation', title: 'Name the next step out loud', body: 'Temptation offers a whole evening and only shows you the first click. Say the actual next step plainly, in a sentence: "I am about to open this site, then I will be here for an hour, and I will feel worse afterward." Said out loud, the bargain usually stops sounding like one.', practice: 'Say the next three steps out loud before you click.' },
    { theme: 'temptation', title: 'Make the good path the easy one', body: 'You will not always choose the hard thing at 11pm. So arrange the room now: log out, put the app in a folder you have to open on purpose, keep a book on the desk, charge the phone in the kitchen. Design beats resolve on tired days.', practice: 'Remove one shortcut today, while you are calm.' },
    { theme: 'temptation', title: 'A slip is an event, not an identity', body: 'One bad hour does not make you a hypocrite, and it is not a reason to make the rest of the day worse. Stop, close the tab, drink some water, and begin again at the next ordinary thing. Shame is what turns a stumble into a spiral.', practice: 'If you slipped, do the next right small thing immediately. No speech to yourself required.' },
    { theme: 'temptation', title: 'Tell one person', body: 'A private struggle grows in private. You do not need a dramatic confession; a single honest sentence to a trusted friend — "I am having a hard time with this lately" — changes the shape of it. Ask them to check in on Friday.', practice: 'Send one honest sentence to one person you trust.' },

    { theme: 'purity', title: 'Guard the first look, not the tenth', body: 'Most people try to stop at the point where it is already hard. The decision that matters is earlier: which links you hover over, which thumbnails you let sit in front of you, which account you keep following. Turn your eyes while the choice is still cheap.', practice: 'Unfollow or mute one account that keeps putting things in front of you.' },
    { theme: 'purity', title: 'Remember there is a person on the other side', body: 'Images online are of real people with real histories, and the industry behind them is not kind to them. Reducing a person to a picture reshapes how you see everyone you meet afterward, including people you love. That cost is yours too.', practice: 'When an image catches you, say one concrete true thing about the person beyond the image.' },
    { theme: 'purity', title: 'Boredom is often the real trigger', body: 'A lot of scrolling that turns into trouble starts with nothing to do and no plan for the next twenty minutes. Keep a short list of boring-but-satisfying alternatives: a walk round the block, dishes, a chapter, a message to your sister. Put the list where the temptation happens.', practice: 'Write three alternatives on a note near your screen.' },
    { theme: 'purity', title: 'Late nights are not neutral', body: 'Judgment is worst when you are tired and alone with a screen. If this is a pattern, the most practical spiritual discipline available to you may be a fixed time to put the device away. It is not a rule; it is a fence on a cliff edge.', practice: 'Set a device curfew for tonight and plug it in somewhere outside the bedroom.' },

    { theme: 'anxiety', title: 'Write the worry down as a sentence', body: 'Worry stays vague on purpose; a sentence has edges. Write exactly what you are afraid will happen, then underline the part you can act on today. Most of the page will be outside your control, which is useful information rather than a verdict.', practice: 'Put one worry into one sentence on paper, and circle the part you can act on.' },
    { theme: 'anxiety', title: 'Shrink the day to the next hour', body: 'You cannot carry a whole week before breakfast. Ask only what is required of you in the next hour, and do that. It is not avoidance; it is the size of a human life.', practice: 'Decide the next hour only. Write down the one thing in it.' },
    { theme: 'anxiety', title: 'Breathe slower than you want to', body: 'A long exhale tells your body the emergency is over even when your thoughts disagree. Six breaths, out longer than in, is enough to make the next decision a little clearer. It is a tool, not a cure, and tools are worth using.', practice: 'Take six slow breaths, with the out-breath longer than the in-breath.' },
    { theme: 'anxiety', title: 'Do one thing with your hands', body: 'An anxious mind loops because it has nothing to finish. Wipe a counter, wash a cup, sort a drawer, walk to the shop. A small completed task gives the day a floor to stand on.', practice: 'Finish one small physical task before you open another tab.' },
    { theme: 'anxiety', title: 'Ask for help before it is impressive', body: 'You do not have to be in crisis to call someone. "I have been wound tight all week, do you have ten minutes?" is a complete and sufficient request. If it keeps happening, a doctor or a counsellor is a wise place to go, not a last resort.', practice: 'Ask one person for ten minutes today.' },

    { theme: 'anger', title: 'Draft it, do not send it', body: 'Write the whole message if you need to. Then leave it in drafts until tomorrow. Almost everything written in heat is either too much or aimed at the wrong person, and a night of sleep is a very cheap edit.', practice: 'Put the angry message in drafts. Send nothing for twelve hours.' },
    { theme: 'anger', title: 'Get the story straight first', body: 'Anger usually arrives with a full explanation already attached, and the explanation is often wrong. Ask one question before you conclude anything: "Did I understand you right?" It is the least dramatic and most effective sentence in a conflict.', practice: 'Ask one clarifying question before you respond.' },
    { theme: 'anger', title: 'Notice what else you are', body: 'Anger is frequently tiredness, hunger, or embarrassment wearing a louder coat. Eat something, sleep, or step outside before you decide this is about the other person. You will still be allowed to be angry afterward if it is real.', practice: 'Check hunger and sleep before you act on anger.' },
    { theme: 'anger', title: 'Repair quickly, even if you were right', body: 'Being correct does not undo a hard tone. A short "that came out sharper than I meant" costs very little and saves a week. Speed matters more than eloquence here.', practice: 'Send one short repair message today.' },

    { theme: 'greed', title: 'Wait three days on anything nonessential', body: 'Wanting is not the same as needing, but the two feel identical for about forty-eight hours. Put the item in a list and come back on Thursday. Most things will have quietly stopped mattering, and the ones that remain are worth buying properly.', practice: 'Move one wanted purchase to a three-day list.' },
    { theme: 'greed', title: 'Count what you already have out loud', body: 'Advertising works by keeping your attention on the gap. Name three specific things in your life that money did not buy and that you would miss. Specifics work; general gratitude does not.', practice: 'Name three specific good things you did not buy.' },
    { theme: 'greed', title: 'Give a little away on purpose', body: 'Generosity is the most direct way to loosen the grip of stuff, and it does not require wealth. Ten minutes, a small amount, an old coat. Do it quietly, and do not turn it into a story about yourself.', practice: 'Give away one small thing this week without mentioning it.' },
    { theme: 'greed', title: 'Be careful with feeds built on comparison', body: 'A feed full of other people\'s purchases, houses, and holidays will make an ordinary, good life feel like a failure by lunchtime. That is a design choice someone made for you. You are allowed to decline it.', practice: 'Mute one account that reliably makes your own life look small.' },

    { theme: 'honesty', title: 'Correct it while the correction is small', body: 'A small untruth grows teeth when it has to be maintained. The easiest time to fix it is the same conversation: "Actually, that is not quite right." It feels worse in the moment and far better for the next six months.', practice: 'Fix one small inaccuracy today, in the same conversation.' },
    { theme: 'honesty', title: 'Do not exaggerate to be interesting', body: 'Most everyday lying is decoration: slightly bigger numbers, slightly better stories, slightly firmer opinions. Nobody is fooled for long, and it makes your true statements worth a little less too.', practice: 'Tell one story today exactly at its real size.' },
    { theme: 'honesty', title: 'Be the same person in an empty room', body: 'Character is mostly what you do when nobody can check: the expense claim, the hours you report, the tab you opened. There is no audience for it, which is precisely why it counts.', practice: 'Do one unobserved thing today as carefully as an observed one.' },

    { theme: 'speech', title: 'Ask what the words will do', body: 'Before you post, ask a plain question: will this make the person reading it more able to do what is good tomorrow? If the answer is no, it may still be true; it just may not need to be said by you, today, in public.', practice: 'Hold one comment for a minute and ask what it will do.' },
    { theme: 'speech', title: 'Praise in public, correct in private', body: 'The same sentence is kindness in a message to one person and humiliation in a thread. Most lasting damage in friendships is a matter of audience, not content.', practice: 'Move one piece of feedback out of a group and into a private message.' },
    { theme: 'speech', title: 'Leave the last word unclaimed', body: 'An argument online has no finish line, only a last person who typed. Let it be someone else. You will lose nothing that you would have kept.', practice: 'Close one thread without replying.' },

    { theme: 'work', title: 'Start with the ugly ten minutes', body: 'The hardest part of a task is the first ten minutes, when it is still shapeless and you can see all of it at once. Begin badly, on purpose. A poor first paragraph is infinitely more useful than a perfect plan.', practice: 'Set a ten-minute timer and make a bad start on the thing you are avoiding.' },
    { theme: 'work', title: 'One thing at a time, visibly', body: 'Keep a single note with the one task you are doing. When something else arrives, write it on a separate list and go back. Switching feels productive and is mostly just expensive.', practice: 'Write down the one current task and keep it visible.' },
    { theme: 'work', title: 'Finish, then polish', body: 'Many good projects die in an endless middle because polishing feels like progress. Get to a rough complete version first. You can only improve something that exists.', practice: 'Get one project to a rough finished state before refining any part of it.' },
    { theme: 'work', title: 'Work is not your worth', body: 'Do your work well because it is worth doing and because people depend on it — not to prove you deserve to exist. A bad day at your desk says nothing about your standing with God.', practice: 'At the end of today, leave the work at the desk. Say so out loud.' },

    { theme: 'pride', title: 'Ask a question you do not know the answer to', body: 'Being the person who knows things is a comfortable cage. Ask someone to explain something they understand better than you, and listen without preparing a reply. It is a small, practical way to be teachable.', practice: 'Ask one genuine question today and do not add your own opinion afterward.' },
    { theme: 'pride', title: 'Let someone else be right', body: 'You can be accurate and still be impossible to be around. If the point is minor and the person is not harmed by being wrong, let it stand. You will not be diminished.', practice: 'Let one minor point go today.' },
    { theme: 'pride', title: 'Credit out loud', body: 'When something goes well, name the people who made it possible, by name, in front of others. Generosity with credit costs nothing and is immediately noticeable in a team.', practice: 'Thank one person by name for a specific thing they did.' },

    { theme: 'forgive', title: 'Forgiveness is not saying it was fine', body: 'You can name a wrong as a wrong and still refuse to keep replaying it. Forgiveness is putting down the right to keep charging interest; it is not a statement that nothing happened, and it does not always mean restored closeness.', practice: 'Write one sentence naming the wrong, and one sentence handing over the debt.' },
    { theme: 'forgive', title: 'Stop rehearsing the case', body: 'The speech you keep composing against someone is mostly for an audience that will never convene. Every rehearsal keeps the wound open. When it starts, deliberately turn to something with your hands.', practice: 'Interrupt one rehearsal today with a physical task.' },
    { theme: 'forgive', title: 'Apologise without a defence attached', body: '"I am sorry" followed by "but" is a negotiation. If you did wrong, say the wrong plainly, say what you will do differently, and stop. Let the other person have their own timeline.', practice: 'Offer one apology with no explanation attached.' },

    { theme: 'love', title: 'Do the unglamorous thing', body: 'Love is mostly logistics: the lift, the dish, the message that says "did you get home", the appointment you remembered. Grand gestures are rare and easy; small reliable ones are what people actually build a life on.', practice: 'Do one unseen practical thing for someone in your house today.' },
    { theme: 'love', title: 'Put the phone down when someone is talking', body: 'Attention is the clearest form of affection most of us have to give, and it is the one we spend most casually. Turning a screen face down for four minutes says more than a long conversation half-heard.', practice: 'During one conversation today, put the phone out of reach.' },
    { theme: 'love', title: 'Ask a better question than "how are you"', body: 'Try "what has been taking up most of your head this week?" or "what are you looking forward to?" People usually want to answer something real; they just need a door that opens wider.', practice: 'Ask one specific question instead of the automatic one.' },

    { theme: 'friends', title: 'Notice how you feel after spending time with someone', body: 'You do not need a theory about a friendship. After you leave, are you more able to be patient, honest, and glad — or less? That answer is usually enough to know which invitations to make more of.', practice: 'Name one person after whose company you feel more yourself. Make a plan to see them.' },
    { theme: 'friends', title: 'You become what you scroll past', body: 'Company is not only the people in the room; it is the voices you give an hour a day to. If a feed leaves you contemptuous or envious, it is shaping you as surely as a friend would.', practice: 'Remove one voice that reliably leaves you smaller.' },
    { theme: 'friends', title: 'Be the one who checks in', body: 'Most people wait to be asked. A two-line message on an ordinary Tuesday — no occasion, no request — is a rare and steadying thing to receive.', practice: 'Send one no-occasion check-in message.' },

    { theme: 'wisdom', title: 'Ask what kind of person the choice makes', body: 'Beyond "is this allowed" there is a better question: what sort of person do I become if I do this every week for a year? Habits vote on your character long before you notice the result.', practice: 'Apply the "every week for a year" question to one decision.' },
    { theme: 'wisdom', title: 'Get advice from someone with a life you respect', body: 'Opinions are cheap; a track record is not. Ask one person whose ordinary Tuesday you would be glad to have, and ask how they decided, not what they think.', practice: 'Ask one trusted person how they made a similar decision.' },
    { theme: 'wisdom', title: 'Sleep on anything that feels urgent', body: 'Urgency is often a sales tactic, including when you are the one selling to yourself. A decision that cannot survive one night is rarely as time-sensitive as it feels.', practice: 'Defer one urgent-feeling decision to tomorrow morning.' },

    { theme: 'courage', title: 'Do the small brave thing first', body: 'Courage is usually not a dramatic moment but a short, uncomfortable sentence: the honest answer, the apology, the appointment, the boundary. Do the two-minute version today; the larger ones get easier afterward.', practice: 'Do the two-minute version of the thing you have been putting off.' },
    { theme: 'courage', title: 'Take your fear seriously, not literally', body: 'Fear is good evidence that something matters and poor evidence about what will happen. Thank it for the warning and then check the facts: what is the actual likely outcome, and what would you do if it happened?', practice: 'Write the feared outcome and your actual plan if it happens.' },

    { theme: 'gratitude', title: 'Be specific or it does not land', body: '"I am grateful for my family" changes very little. "I am glad my brother called on Tuesday" does. Specific gratitude trains your attention to notice, which is the whole point.', practice: 'Write three specific good things from the last twenty-four hours.' },
    { theme: 'gratitude', title: 'Say thank you in the moment', body: 'We tend to save appreciation for a later occasion that rarely comes. A plain "that helped me" said while it is still true is worth more than a polished speech months afterward.', practice: 'Tell one person today exactly what they did that helped.' },

    { theme: 'rest', title: 'Stop while you can still enjoy stopping', body: 'Working until you collapse turns rest into recovery rather than delight. Finish at a point you could have continued, and the evening belongs to you instead of to the repair bill.', practice: 'Name a stopping time today and honour it once.' },
    { theme: 'rest', title: 'Have one screen-free hour', body: 'Not a whole day of digital detox, just one ordinary hour with nothing glowing: a walk, a meal, a chapter, sitting outside. Boredom at minute ten is part of the process, not a sign it is failing.', practice: 'Put one hour in the calendar with the device in another room.' },
    { theme: 'rest', title: 'Sleep is not a reward', body: 'It is not the thing left over after the important work; it is what makes the work and the patience possible. Protecting it is a fairly ordinary form of stewardship.', practice: 'Set a bedtime tonight and treat it as a real appointment.' },

    { theme: 'peace', title: 'Lower the number of open loops', body: 'A restless mind is often just twelve unfinished small things. Spend fifteen minutes closing the cheap ones: reply, pay, put away, delete. Quiet frequently follows a short list rather than a long thought.', practice: 'Close three small open loops in fifteen minutes.' },
    { theme: 'peace', title: 'Go outside without headphones', body: 'Ten minutes with no input, moving at walking speed, resets more than an hour of scrolling designed to relax you. Leave the phone in a pocket.', practice: 'Walk for ten minutes with no audio.' },

    { theme: 'prayer', title: 'Pray in ordinary words', body: 'You do not need the right register. "I am tired and I do not want to do the right thing today" is a complete prayer. Speak as you would to someone who already knows the whole situation, because that is the case.', practice: 'Pray one honest sentence in your own words.' },
    { theme: 'prayer', title: 'Keep a short list of people', body: 'Prayer gets vague when it is general. Three names on a card by your desk, remembered for a minute each morning, is enough to keep it concrete for a year.', practice: 'Write three names somewhere you will see them tomorrow.' },
    { theme: 'prayer', title: 'Be quiet for one minute afterward', body: 'We tend to fill the space immediately. Sit still for sixty seconds with no request on your lips. It is harder than it sounds and it changes the tone of the rest of the day.', practice: 'Sit quietly for one minute after praying.' },

    { theme: 'mercy', title: 'Begin again at the next ordinary thing', body: 'You do not need a fresh start ceremony. Wash the cup, answer the message, go to bed at a reasonable hour. Grace meets people in the middle of ordinary Tuesday afternoons.', practice: 'Do the next ordinary thing well and let that be the restart.' },
    { theme: 'mercy', title: 'Do not keep a ledger against yourself', body: 'If God has put something down, picking it back up each night to examine it again is not humility. It is a refusal to be forgiven. Let the record stay closed.', practice: 'When an old failure resurfaces, say "that is settled" and change tasks.' },
    { theme: 'mercy', title: 'Confess to a person, not only in your head', body: 'Shame thrives on being the only one who knows. One honest sentence to a mature, kind person usually shrinks the thing to its real size. Choose someone who knows how to be quiet.', practice: 'Say one honest sentence to a trusted person this week.' },

    { theme: 'truth', title: 'Check before you share', body: 'A striking claim is worth thirty seconds of checking: who said it first, what is the date, is there a source at all. Being the person who does not pass on a false story is a quiet, real service.', practice: 'Verify one thing before you forward it.' },
    { theme: 'truth', title: 'Let reality be uninteresting', body: 'Not everything needs a hot take, a conspiracy, or a hidden explanation. Some things are simply ordinary and sad or ordinary and good. Being able to say "I do not know" is a form of freedom.', practice: 'Say "I do not know" once today instead of filling the gap.' },

    { theme: 'sobriety', title: 'Decide before the first drink, not after', body: 'A limit set at the start of an evening is a decision; a limit set after two is a negotiation. If it is a struggle, the kindest plan is often not to have the first one, and to tell one person that beforehand.', practice: 'Set the boundary before you are in the room.' },
    { theme: 'sobriety', title: 'Notice what you are using it for', body: 'Numbing works briefly and then charges interest. If you reach for something most nights to get through a feeling, the feeling is the thing asking for attention — and there are better, slower ways to answer it.', practice: 'Name the feeling underneath the habit, in one word.' },

    { theme: 'selfcontrol', title: 'Build one fence, not twenty rules', body: 'A long list of prohibitions is exhausting and easy to abandon. One clear, concrete fence — no device in the bedroom, no browsing after ten, no second tab — protects more than a page of resolutions.', practice: 'Choose one concrete fence for this week and keep just that one.' },
    { theme: 'selfcontrol', title: 'Track it without drama', body: 'A small private tally of days is often more useful than any speech about change. No rewards, no streaks to be proud of, no self-punishment for a break — just an honest mark so you can see the shape of it.', practice: 'Make one quiet mark today. Nothing else.' },
    { theme: 'selfcontrol', title: 'Replace, do not only remove', body: 'A habit leaves an empty slot and something will fill it. Choose what goes there before you take anything away: a walk after lunch, a psalm on the commute, a call instead of a feed.', practice: 'Name what will fill the gap before you remove the habit.' },

    { theme: 'neutral', title: 'Name it plainly', body: 'Some nights do not have a topic. Write one honest sentence about how the day actually felt — not to fix it, just to stop carrying it unnamed.', practice: 'Write that sentence in Notes or on paper; keep it or shred it, your choice.' },
    { theme: 'neutral', title: 'Small and ordinary', body: 'When nothing is wrong and nothing is right, ordinary routine is the anchor: water, a short walk, a made bed, one real conversation.', practice: 'Pick the smallest ordinary thing and do it before you check your phone again.' },
    { theme: 'neutral', title: 'Say it to a person', body: '"I don\u2019t know what I\u2019m feeling" is a real thing to tell someone. You do not need a crisis to deserve a check-in.', practice: 'Send one message tonight: "No big news \u2014 just checking in. How are you?" \u2014 then answer honestly when they ask back.' }
  ];

  function dayNumber(date) {
    var d = date || new Date();
    var start = Date.UTC(d.getFullYear(), 0, 0);
    var now = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((now - start) / 86400000);
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function dateKey(date) {
    var d = date || new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function verseOfDay(date) {
    var n = dayNumber(date);
    return VERSES[(n * 7 + 3) % VERSES.length];
  }

  function adviceOfDay(date) {
    var n = dayNumber(date);
    return ADVICE[(n * 5 + 11) % ADVICE.length];
  }

  function versesFor(theme) {
    return VERSES.filter(function (v) { return v.theme === theme; });
  }

  function adviceFor(theme) {
    return ADVICE.filter(function (a) { return a.theme === theme; });
  }

  function pickForTheme(theme, seed) {
    var vs = versesFor(theme);
    var as = adviceFor(theme);
    if (!vs.length && !as.length) {
      vs = VERSES;
      as = ADVICE;
    }
    var s = typeof seed === 'string' ? hashString(seed) : (seed || Date.now());
    return {
      verse: vs.length ? vs[s % vs.length] : verseOfDay(),
      advice: as.length ? as[Math.floor(s / 7) % as.length] : adviceOfDay()
    };
  }

  return {
    THEMES: THEMES,
    VERSES: VERSES,
    ADVICE: ADVICE,
    dayNumber: dayNumber,
    dateKey: dateKey,
    verseOfDay: verseOfDay,
    adviceOfDay: adviceOfDay,
    versesFor: versesFor,
    adviceFor: adviceFor,
    pickForTheme: pickForTheme,
    themeKeys: Object.keys(THEMES)
  };
});
