/* content.js — every line of copy in the experience, kept out of the code.
   Bilingual: English is the ritual language of the documents; Chinese appears
   where the brief calls for it (titles, wishes, the final poem).

   Personal details come from profile.js, not from this file. The strings below
   are templates over `profile.age` / `profile.prevAge`, so the same experience
   works for any age. `PROFILE` is re-exported for the chapters that read the
   personal fields directly. */

import { profile, finalLines } from './profile.js';

export const PROFILE = profile;

export const CH1 = {
  title: 'THE FRACTAL UNIVERSE',
  subtitle: 'z → z² + c',
  hint: '一束数学的光，正在向无穷深处坠落',
  layers: [
    'MANDELBROT SET',
    'ITERATION 1 — MAPPING THE BOUNDARY',
    'Z → Z² + C',
    'DEPTH 04 · SEAHORSE VALLEY',
    'DEPTH 08 · THE ELEPHANT VALLEY',
    'DEPTH 12 · MINI-BROT EXPEDITION',
    'DEPTH 16 · SELF-SIMILARITY',
    'DEPTH 18 · FIXING FRAME',
  ],
  freeze: [
    'COORDINATE LOCKED',
    'SCALE 10⁻⁹',
    'SELF-SIMILARITY CONFIRMED',
  ],
  particles: {
    headline: String(PROFILE.age),
    caption: `${PROFILE.ageWord} · ${PROFILE.age} YEARS OF ITERATIONS`,
  },
};

export const CH2 = {
  bootLines: [
    `PROJECT${PROFILE.age}-BOOT v${PROFILE.age}.0.0 (build ${PROFILE.documentNo})`,
    `kernel: temporal-core 5.${PROFILE.age}.0`,
    'mounting /dev/childhood ... done',
    'loading identity_manifest.json ... done',
    'starting age-daemon ... [ OK ]',
    '',
  ],
  warnings: [
    'WARNING: System time anomaly detected',
    'WARNING: Biological age mismatch',
    'WARNING: Temporal boundary approaching',
  ],
  checks: [
    '> checking user_state...',
    '> checking legal_status...',
    '> checking childhood_process...',
    '> checking memory...',
    '> checking future...',
  ],
  error: 'ERROR: Previous version is no longer supported.',
  lateWarn: ['WARNING: System time anomaly', 'TARGET REACHED: ADULTHOOD'],
  recalc: '> recalculating...',
  aphorisms: [
    'Age is a number.',
    'Time is a sequence.',
    'Growing up is neither.',
  ],
  searches: [
    { q: '> searching for an endpoint...', a: '[ NOT FOUND ]' },
    { q: '> searching for a beginning...', a: '[ NOT FOUND ]' },
    { q: '> redefining "adulthood"...', a: 'ERROR 404:\nDefinition not found.' },
  ],
  truths: [
    ['> Responsibility?', '[ TRUE ]'],
    ['> Freedom?', '[ TRUE ]'],
    ['> Certainty?', '[ FALSE ]'],
    ["> Knowing what you're doing?", '[ FALSE ]'],
    ['> Having everything figured out?', '[ FALSE ]'],
    ['> Still becoming?', '[ TRUE ]'],
  ],
  conclusionLabel: '> conclusion:',
  conclusion: 'ADULTHOOD IS NOT A FINAL STATE.',
  giftChars: '01{}[]<>/¦§¤†‡∂∆∑∏√∞≠≈≡ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789·+=*%$#&@~^',
  moebiusHint: 'it was never a line',
};

export const CH3 = {
  ministry: 'THE MINISTRY OF MAGIC',
  dept: 'DEPARTMENT OF MAGICAL ADULTHOOD',
  energy: {
    lines: [
      'WARNING:',
      'UNIDENTIFIED ENERGY DETECTED.',
      '',
      'SOURCE: UNKNOWN',
      'ORIGIN: UNKNOWN',
      'CLASSIFICATION: NON-DIGITAL',
    ],
    attempt: '> attempting to decode...',
    error: 'ERROR:\nThis phenomenon cannot be explained by\nconventional computational logic.',
    invite: 'An invitation has been received.',
  },
  letter: {
    head1: 'THE MINISTRY OF MAGIC',
    head2: 'OFFICIAL CORRESPONDENCE',
    p1: 'A document has been issued\nin recognition of your coming of age.',
    salutation: 'To the newly recognized adult witch/wizard,',
    p2: 'Your previous status is hereby concluded.',
    p3: 'The Ministry of Magic\nformally acknowledges your transition\ninto the world of adult magic.',
  },
  certificate: {
    dept: 'DEPARTMENT OF MAGICAL ADULTHOOD',
    title: 'CERTIFICATE OF MAGICAL ADULTHOOD',
    titleCn: '魔法成年认证书',
    subtitle: 'CERTIFICATE OF RECOGNITION',
    certify: 'This document hereby certifies that',
    reached1: 'has officially reached the age of',
    reachedEm: 'magical adulthood.',
    body: 'Having completed the required passage\nfrom childhood into the wider world,\nthe individual is hereby recognized\nas an independent witch/wizard.',
    prev: ['Previous classification', 'MINOR'],
    curr: ['Current classification', 'ADULT'],
    status: ['Status', 'OFFICIALLY RECOGNIZED'],
  },
  record: {
    kicker: 'PERSONAL MAGICAL RECORD',
    title: 'MAGICAL IDENTITY RECORD',
    titleCn: '魔法身份档案',
    intro: 'Compiled by the Department of Magical Records on the occasion of adulthood.',
    entries: [
      { key: 'Wizarding Identity', label: '巫师身份', type: 'portrait' },
      { key: 'Hogwarts House', label: '霍格沃茨学院', type: 'house' },
      { key: 'Wand', label: '魔杖', type: 'wand' },
      { key: 'Patronus', label: '守护神', type: 'patronus' },
      { key: 'School', label: '魔法学校', type: 'school' },
    ],
  },
  privileges: {
    kicker: 'GRANTED PRIVILEGES',
    title: '成年巫师特别授权',
    intro: 'Upon recognition of magical adulthood,\nthe following privileges are hereby granted:',
    items: [
      {
        num: 'I.', name: 'WORLD MODIFICATION',
        lines: ['The right to question, rewrite,', "and redefine the rules of one's world."],
      },
      {
        num: 'II.', name: 'INDEPENDENT DECISION',
        lines: ["The right to choose one's own path,", 'regardless of previously assigned expectations.'],
      },
      {
        num: 'III.', name: 'UNRESTRICTED EXPLORATION',
        lines: ['The right to explore unknown territories,', 'both magical and mundane.'],
      },
      {
        num: 'IV.', name: 'THE RIGHT TO REMAIN UNDEFINED',
        lines: ['No prophecy, classification,', 'or predetermined narrative', 'shall have absolute authority', 'over the individual.'],
        emphasis: true,
      },
    ],
  },
  disclaimer: {
    title: 'IMPORTANT NOTICE',
    sub: 'Official Disclaimer · 魔法部特别声明',
    intro: 'The Ministry reminds all newly recognized adults:',
    items: [
      'Magical adulthood does not guarantee mastery of all spells.',
      "Full responsibility for one's decisions shall now be assumed.",
      'The Ministry is not responsible for unexpected consequences of experimental magic.',
      'There is no known spell that eliminates deadlines, assignments, or existential questions.',
      "Further updates to this document may be issued at the individual's discretion.",
    ],
  },
  auth: {
    issuedBy: 'ISSUED BY AUTHORITY OF',
    ministry: 'THE MINISTRY OF MAGIC',
    dept: 'DEPARTMENT OF MAGICAL ADULTHOOD',
    signature: 'AUTHORIZED SIGNATURE:',
    signatureValue: 'The Ministry of Magic',
    date: 'DATE OF ISSUE:',
    docStatus: 'DOCUMENT STATUS:',
    valid: 'VALID',
    docNo: 'DOCUMENT No.',
  },
  sealed: ['THE CONTRACT IS SEALED.', 'WELCOME TO THE NEXT CHAPTER.'],
};

export const CH4 = {
  actTitle: 'THE ART OF MAGIC',
  actSub: '魔法的艺术 · An Interactive Wizarding Experience',
  part1: {
    archiveNotice: {
      head: 'MINISTRY ARCHIVE NOTICE',
      lines: [
        'A final record remains incomplete.',
        '',
        'Before proceeding to adulthood,',
        'the individual is requested to leave',
        'one final message from their former self.',
      ],
    },
    title: `THE LAST PAGE OF ${PROFILE.prevAgeWord}`,
    titleCn: `${PROFILE.prevAgeCn}岁的最后一页`,
    dear: `Dear ${PROFILE.prevAgeWord[0]}${PROFILE.prevAgeWord.slice(1).toLowerCase()}...`,
    prompt: 'The quill is waiting. What would you like to leave behind?',
    q: `马上就要是 ${PROFILE.age} 岁了，${PROFILE.prevAge} 岁的你，写一句话：`,
    hint: 'Write your final message before the next chapter begins.',
    preserved: 'Your words will be preserved in the archive...',
    placeholder: '在这里写下你的话……',
    counter: `${PROFILE.prevAge} years, one sentence.`,
    seal: '✦ SEAL THIS MEMORY ✦',
    sealHint: '建议 200 字以内 · 任意内容皆可',
    sending: [
      '> MESSAGE RECEIVED',
      '> ANALYZING EMOTIONAL CONTEXT...',
      '> IDENTIFYING RESPONSE PERSONA...',
      '> SUMMONING THE WIZARD...',
    ],
    dataNote: 'Online mode sends your sentence, plus your name, house and age, to the AI service to write the reply. Your photo and full birth date are never sent. Without an API key, nothing leaves this machine.',
    dataNoteCn: '在线模式会把你的这句话，以及姓名、学院、年龄发给 AI 服务来生成回信；照片和完整生日不会发送。未配置密钥时，一切都在本机离线完成。',
  },
  characters: [
    { id: 'dumbledore', name: 'Albus Dumbledore', cn: '邓布利多', house: 'Gryffindor', accent: '#c8a45c' },
    { id: 'voldemort', name: 'Lord Voldemort', cn: '伏地魔', house: 'Slytherin', accent: '#9a2a2a' },
    { id: 'snape', name: 'Severus Snape', cn: '斯内普', house: 'Slytherin', accent: '#6b7f6b' },
    { id: 'draco', name: 'Draco Malfoy', cn: '德拉科·马尔福', house: 'Slytherin', accent: '#b9c6c0' },
    { id: 'harry', name: 'Harry Potter', cn: '哈利·波特', house: 'Gryffindor', accent: '#b8975a' },
    { id: 'cho', name: 'Cho Chang', cn: '秋张', house: 'Ravenclaw', accent: '#8fa9c9' },
    { id: 'scorpius', name: 'Scorpius Malfoy', cn: '斯科皮·马尔福', house: 'Slytherin', accent: '#a8c4b0' },
    { id: 'albus', name: 'Albus Potter', cn: '阿不思·波特', house: 'Slytherin', accent: '#c9a86e' },
  ],
  transition: [
    'MEMORY PRESERVED.',
    '',
    'THE PAST HAS BEEN RECORDED.',
    '',
    'BUT MAGIC IS NOT ONLY ABOUT',
    'WHAT HAS ALREADY HAPPENED.',
    '',
    'IT IS ALSO ABOUT',
    'WHAT HAS YET TO BE CREATED.',
  ],
  nextExperiment: ['NEXT EXPERIMENT:', 'BREW YOUR OWN DESTINY.'],
  part2: {
    title: 'BREW YOUR OWN FELIX FELICIS',
    titleCn: '炼制属于自己的幸运魔药',
    partLabel: 'Part II · The Art of Potion Making',
    opening: 'Fortune favors the prepared.',
    openingSub: 'Every wish begins with a thought. Every potion begins with a single ingredient.',
    question: 'What do you wish for?',
    questionCn: '告诉坩埚，你希望这瓶魔药为你带来什么。',
    examples: '例如：勇气、探索未知的能力、灵感、好运、自由、坚定的信念……',
    placeholder: 'Speak your wish, and let the cauldron listen.',
    hmm: '只需关键词，坩埚自己知道该放什么。',
    begin: 'LIGHT THE FIRE',
    stages: [
      '> Interpreting your intention...',
      '> Selecting compatible ingredients...',
      '> Balancing magical properties...',
      '> Initiating transmutation...',
      '> Naming your potion...',
    ],
    stageNames: ['INTENTION', 'INGREDIENTS', 'BREWING', 'TRANSMUTATION', 'REVELATION'],
    success: ['POTION SUCCESSFULLY BREWED.', '', 'ONE OF A KIND.', 'NON-REPLICABLE.'],
    archiveHead: 'MINISTRY OF MAGIC · POTION ARCHIVE',
    brewedFor: 'BREWED EXCLUSIVELY FOR YOU',
    no: `NO. ${PROFILE.documentNo.slice(-3).padStart(3, '0')}`,
    labels: {
      classification: 'Potion Classification',
      properties: 'Magical Properties',
      ingredients: 'Ingredients',
      message: "The Potion's Message",
    },
    dataNote: 'Online mode sends your wish, plus your name, house and age, to the AI service to brew the potion. Your photo and full birth date are never sent. Without an API key, nothing leaves this machine.',
    dataNoteCn: '在线模式会把你的愿望，以及姓名、学院、年龄发给 AI 服务来炼制魔药；照片和完整生日不会发送。未配置密钥时，一切都在本机离线完成。',
  },
}

export const CH5 = {
  shutdown: [
    '> CLOSING MAGICAL ARCHIVE...',
    '> SAVING MEMORIES...',
    '> SAVING NEW IDENTITY...',
    '> ALL RECORDS PRESERVED.',
  ],
  reboot: 'REBOOTING REALITY...',
  rainChars: '01AF3C9{}[]<>/DREAMCREATEFUTUREMAGICLIFE',
  rainWords: ['DREAM', 'CREATE', 'FUTURE', 'MAGIC', 'LIFE', '0', '1', '{', '}', '[', ']', '<', '>', 'A', 'F', '3', 'C', '9'],
  transition: ['AGE TRANSITION COMPLETE.', '', `${PROFILE.prevAge} → ${PROFILE.age}`, '', `WELCOME TO VERSION ${PROFILE.age}.0`],
  fireworks: [
    { key: 'chrysanthemum', name: '01 · CHRYSANTHEMUM', color: '#f4d98b' },
    { key: 'peony', name: '02 · PEONY', color: '#a98bff' },
    { key: 'willow', name: '03 · GOLDEN WILLOW', color: '#ffc961' },
    { key: 'celebration', name: '04 · CELEBRATION', color: '#ffffff' },
  ],
  happy: {
    lines: ['HAPPY', 'BIRTHDAY'],
    sub: `FORMED BY PARTICLES · ${PROFILE.age}.0`,
  },
  declaration: {
    first: ['The world has its rules.', 'But I have my magic.'],
    second: ['No longer bound by the previous version.', 'Not yet defined by the next one.'],
    last: 'Still becoming.',
  },
  finalWords: {
    kicker: 'THE FINAL WORDS',
    /* the host's own line, split at its first pause by profile.finalLines() */
    cn: finalLines(PROFILE.magicWords),
    en: 'DREAM IT. CREATE IT. BECOME IT.',
  },
  end: {
    title: `PROJECT ${PROFILE.age}.0 · FINAL FRAME`,
    lines: ['The world has its rules.', 'But I have my magic.', PROFILE.magicWords],
    bday: `HAPPY BIRTHDAY · ${PROFILE.age}.0`,
    last: 'NOT AN ENDING. A BEGINNING.',
    replay: 'REPLAY THE EXPERIENCE',
  },
};

export const CHAPTERS = [
  { id: 'fractal', num: '01', kicker: 'INFINITE DESCENT', name: 'THE FRACTAL UNIVERSE', cn: '分形宇宙' },
  { id: 'terminal', num: '02', kicker: 'SYSTEM ANOMALY', name: 'RECONSTRUCTION', cn: '系统异常' },
  { id: 'ministry', num: '03', kicker: 'THE MINISTRY OF MAGIC', name: 'CERTIFICATE OF MAGICAL ADULTHOOD', cn: '魔法部成年契约书' },
  { id: 'magic', num: '04', kicker: 'THE ART OF MAGIC', name: `THE LAST PAGE OF ${PROFILE.prevAgeWord}`, cn: '魔法的艺术' },
  { id: 'finale', num: '05', kicker: 'BIRTH OF A NEW ERA', name: 'FINAL ACT', cn: '新纪元诞生' },
];
