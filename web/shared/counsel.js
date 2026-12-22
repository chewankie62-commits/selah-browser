/* Selah Counsel — an on-device, Scripture-anchored advisor.
 * It reads what you write, senses the struggle, and answers with a KJV verse,
 * plain-spoken advice, and concrete steps. It runs entirely offline, sends
 * nothing anywhere, and is honest about what it is: not a person, not a
 * therapist, not a conscience — a lamp, not a judge.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SelahCounsel = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Map the vocabulary of real struggles onto Selah's content themes. */
  var TOPIC_MAP = [
    { theme: 'purity', label: 'Purity', words: ['lust','porn','pornography','masturbat','onlyfans','hookup','affair','cheat(?:ed|ing)? on','adulter','fornicat','sexy','nude','impure','wander(?:ing)? eyes','objectif','only want (?:her|him) for'] },
    { theme: 'selfcontrol', label: 'Self-control', words: ['addict(?:ed|ion)?','can\s?not stop','can\'?t stop','compuls(?:ive|ion)','habit','relapse','urge','scroll(?:ing)? all','binge','no discipline','keep failing','again and again'] },
    { theme: 'temptation', label: 'Temptation', words: ['tempt','entice','craving','pull(?:ed|ing) me','want to give in','one more time','just this once','sneak','behind (?:my|their) back','hide(?:ing)? it from'] },
    { theme: 'gambling', label: 'Gambling', words: ['bet(?:t|ting)?','gambl','casino','poker','lottery','slots?','wager','sportsbook','lost money (?:on|betting)'] },
    { theme: 'sobriety', label: 'Sobriety', words: ['drink(?:ing)?','drunk','alcohol','wine','vodka','beer','weed','marijuana','drugs?','high','vape','smoking','stoned','drunk again'] },
    { theme: 'anger', label: 'Anger', words: ['angry','anger','furious','rage','mad at','yell(?:ed|ing)?','scream(?:ed|ing)?','temper','hate (?:my|this)','punch','slam','irritat','fed up','resent'] },
    { theme: 'anxiety', label: 'Anxiety', words: ['anxious','anxiety','panic','worry(?:ing)?','worried','afraid','scared','stressed','overwhelm','spiral','insomnia','can\'?t sleep','racing thoughts','dread','nervous'] },
    { theme: 'greed', label: 'Contentment', words: ['jealous','envy','covet','greedy','greed','want more','keep up with','never enough','broke','debt(?:s)?','money problems','shopping(?: addiction)?','spend(?:ing)? too much'] },
    { theme: 'honesty', label: 'Honesty', words: ['lied','lying','lie to','dishonest','exaggerat','cheat(?:ed)? (?:on )?(?:a )?(?:test|exam|taxes)','hid(?:ing)? (?:the )?truth','deceiv','pretend(?:ing)? to be','fake persona'] },
    { theme: 'speech', label: 'Words', words: ['gossip(?:ing)?','swear(?:ing)?','curs(?:e|ing)','profan','insult','mock(?:ing)?','slander','rant(?:ed|ing)?','said something i regret','blew up at','texted in anger','posted (?:angry|mean)'] },
    { theme: 'work', label: 'Work & study', words: ['procrastinat','lazy','sluggard','deadline','exam(?:s)?','homework','fired','job(?:less)? search','unemployed','burn(?:ed)? out','overwork(?:ed)?','no motivation','wasting time','failed (?:my )?(?:class|course)'] },
    { theme: 'pride', label: 'Pride', words: ['proud','pride','arrogan','better than (?:them|everyone)|looking down','boast(?:ing)?','brag(?:ging)?','self-?important','want credit','show(?:ing)? off'] },
    { theme: 'forgive', label: 'Forgiveness', words: ['forgive','forgiveness','grudge','bitter','bitterness','won\'?t forgive','can\'?t let go','wrong(?:ed)? me','betrayed me','they hurt me','revenge','get back at'] },
    { theme: 'friends', label: 'Friendship', words: ['friend(?:s)? (?:bad|pressure|betray|left)|lonely','alone','isolated','no friends','bullied','bully','left me out','excluded','bad influence','peer pressure','nobody (?:cares|understands)'] },
    { theme: 'rest', label: 'Rest', words: ['tired','exhaust(?:ed)?','no rest','burnt out','too busy','no time','sleep(?:ing)? too little','all-?nighter','drained'] },
    { theme: 'mercy', label: 'Guilt & grace', words: ['guilt(?:y)?','guilt','shame(?:d)?','ashamed','regret','horrible person','bad person','disappoint(?:ed)? god','unforgivable','too far gone','hate myself','sinned again','backslid'] },
    { theme: 'peace', label: 'Peace', words: ['chaos','no peace','restless','can\'?t slow down','always on edge','tense','wound up'] },
    { theme: 'gratitude', label: 'Gratitude', words: ['thankful','grateful','blessed','good day','great news','answered prayer','count my blessings'] },
    { theme: 'courage', label: 'Courage', words: ['coward','too scared to','afraid to (?:tell|ask|try)','putting it off because','chicken','lack(?:ing)? confidence','imposter'] },
    { theme: 'wisdom', label: 'Decisions', words: ['decid(?:e|ing)','decision','choice','which (?:path|job|school|should i)','should i','torn between','crossroads','direction','confused about (?:my|the) future'] },
    { theme: 'love', label: 'Love & family', words: ['my (?:wife|husband|mom|dad|mother|father|son|daughter|kid|kids|child|family|brother|sister)','marriage','divorce','parent(?:s|ing)?','argument with my','fight with my','annoyed with my family','care for my'] }
  ];

  /* Any of these must short-circuit everything else with urgent care. */
  var CRISIS_WORDS = [
    'suicide','suicidal','kill myself','end my life','end it all','self[- ]?harm','cut(?:ting)? myself',
    'hurt(?:ing)? myself','no reason to live','don\'?t want to (?:live|be alive|wake up)','better off dead',
    'want to die','plan(?:ning)? to die'
  ];

  function topicFor(text) {
    var t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ') + ' ';
    /* TOPIC_MAP is ordered by specificity: the first topic whose vocabulary
     * matches wins. Purity, self-control and temptation are deliberately
     * checked before broader topics like work or family. */
    for (var i = 0; i < TOPIC_MAP.length; i++) {
      var topic = TOPIC_MAP[i];
      for (var w = 0; w < topic.words.length; w++) {
        var re = new RegExp('(^|[^a-z])' + topic.words[w] + '($|[^a-z])', 'i');
        if (re.test(t)) {
          return { theme: topic.theme, label: topic.label };
        }
      }
    }
    return null;
  }

  function isCrisis(text) {
    var t = String(text || '').toLowerCase();
    for (var i = 0; i < CRISIS_WORDS.length; i++) {
      if (new RegExp('(^|[^a-z])' + CRISIS_WORDS[i] + '($|[^a-z])', 'i').test(t)) return true;
    }
    return false;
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
    love: 'The people closest to us get our worst moments and deserve our best.'
  };

  /* Concrete, non-preachy next steps keyed by theme. */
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
    love: ['Do one unseen practical thing for someone in your house.', 'Put the phone out of reach during one conversation today.', 'Ask one better question than "how are you".']
  };

  /* Compose the full reply. `history` allows a different verse on repeat asks. */
  function reply(text, salt) {
    var seed = String(text || '') + '|' + String(salt || 0);
    var crisis = isCrisis(text);
    var topic = topicFor(text);
    var theme = topic ? topic.theme : 'temptation';
    var D = (typeof window !== 'undefined' && window.SelahData) ? window.SelahData
      : (typeof module === 'object' && module.exports ? require('./content.js') : null);
    var pair = D.pickForTheme(theme, seed);

    var steps = (STEPS[theme] || STEPS.selfcontrol).slice();
    if (salt) steps.push(steps.shift());

    return {
      crisis: crisis,
      topic: topic ? topic.label : 'Temptation',
      theme: theme,
      opener: crisis
        ? 'What you just wrote matters more than anything else on this page.'
        : (OPENERS[theme] || OPENERS.temptation),
      verse: pair.verse,
      advice: pair.advice,
      steps: crisis ? ['Tell a person you trust tonight — tonight, not tomorrow.'] : steps,
      crisisNote: crisis
        ? 'Please do not carry this alone tonight. In the US you can call or text 988 (Suicide & Crisis Lifeline) any time, day or night. Anywhere else, contact your local emergency number, a pastor, a parent, or a doctor you trust. Your life is worth a phone call.'
        : null
    };
  }

  return {
    reply: reply,
    topicFor: topicFor,
    isCrisis: isCrisis,
    TOPIC_MAP: TOPIC_MAP
  };
});
