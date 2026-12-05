/* profile.js — the single source of personalisation.

   The experience ships with a *placeholder* template: a neutral name, a
   silhouette portrait, the original Slytherin / Elder Wand / Chinese Dragon
   artwork. Nothing here identifies the author of the project.

   A visitor can override every field from config.html; the overrides are kept
   in localStorage on their own machine (never uploaded) and are merged over the
   defaults below at load time. The rest of the app imports the derived
   `profile` object, so chapters do not need to know where the values came from.

   Design notes:
   - This module must not import content.js (content.js imports this one).
   - `profile` is a mutable singleton: chapters read it at build time, after the
     module has already resolved the stored overrides. */

export const HOUSES = {
  gryffindor: {
    key: 'gryffindor', name: 'Gryffindor', cn: '格兰芬多',
    hex: '#a63a2c', hex2: '#5e1d16',
    motto: 'Courage · Daring · Nerve',
  },
  slytherin: {
    key: 'slytherin', name: 'Slytherin', cn: '斯莱特林',
    hex: '#1a7a4f', hex2: '#0d3b28',
    motto: 'Ambition · Cunning · Determination',
  },
  ravenclaw: {
    key: 'ravenclaw', name: 'Ravenclaw', cn: '拉文克劳',
    hex: '#2d4f7c', hex2: '#16283f',
    motto: 'Wit · Learning · Wisdom',
  },
  hufflepuff: {
    key: 'hufflepuff', name: 'Hufflepuff', cn: '赫奇帕奇',
    hex: '#b8892f', hex2: '#6b4c12',
    motto: 'Loyalty · Patience · Hard Work',
  },
};

export const WAND_WOODS = ['Elder Wood', 'Holly Wood', 'Yew Wood', 'Oak Wood', 'Willow Wood', 'Blackthorn', 'Hawthorn', 'Vine Wood'];
export const WAND_CORES = ['Phoenix Feather', 'Dragon Heartstring', 'Unicorn Hair', 'Thestral Tail Hair', 'Veela Hair'];
export const WAND_LENGTHS = ['9"', '10"', '11"', '12"', '13"', '14"', '15"'];
export const WAND_FLEXIBILITY = ['Rigid', 'Hard', 'Solid', 'Supple', 'Springy', 'Whippy'];

export const PATRONUSES = {
  dragon: { key: 'dragon', name: 'Loong（中国龙）', en: 'The Chinese Dragon' },
  stag: { key: 'stag', name: '雄鹿', en: 'The Stag' },
  phoenix: { key: 'phoenix', name: '凤凰', en: 'The Phoenix' },
  wolf: { key: 'wolf', name: '狼', en: 'The Wolf' },
};

export const PORTRAIT_PLACEHOLDER = 'assets/img/portrait-placeholder.svg';

export const STORE_KEY = 'p18.profile.v1';
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

const pad = (n) => String(n).padStart(2, '0');

/** ISO date string for a Date, in local time (not UTC — a birthday is local). */
export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Full years between birth and `on`, counting a birthday as reached that day. */
export function ageOn(birthISO, on = new Date()) {
  const b = parseDate(birthISO);
  if (!b) return 18;
  let a = on.getFullYear() - b.getFullYear();
  const m = on.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && on.getDate() < b.getDate())) a--;
  return Math.max(0, a);
}

/** A stable default: exactly 18 years old today, so the template reads "18". */
function defaultBirthDate(on = new Date()) {
  return isoDate(new Date(on.getFullYear() - 18, on.getMonth(), on.getDate()));
}

export function numberWord(n) {
  const ones = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
    'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN',
    'EIGHTEEN', 'NINETEEN'];
  const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  n = Math.max(0, Math.min(99, Math.round(n)));
  if (n < 20) return ones[n];
  const t = Math.floor(n / 10), o = n % 10;
  return tens[t] + (o ? '-' + ones[o] : '');
}

export function cnNumber(n) {
  const d = '零一二三四五六七八九';
  n = Math.max(0, Math.min(99, Math.round(n)));
  if (n <= 10) return n === 10 ? '十' : d[n];
  if (n < 20) return '十' + d[n % 10];
  const t = Math.floor(n / 10), o = n % 10;
  return d[t] + '十' + (o ? d[o] : '');
}

/** The editable shape, before derivation. */
export function defaultRaw() {
  return {
    name: 'Your Name',
    nameCn: '你的名字',
    magicName: 'Your Wizarding Name',
    birthDate: defaultBirthDate(),
    houseKey: 'slytherin',
    wand: {
      wood: 'Elder Wood',
      core: 'Phoenix Feather',
      length: '13"',
      flexibility: 'Hard',
    },
    patronusKey: 'dragon',
    magicWords: '一朝梦醒，我已名满天下。',
    portrait: PORTRAIT_PLACEHOLDER,
    portraitPos: { x: 52, y: 42, scale: 1.12 },
  };
}

const str = (v, max, fallback) => {
  const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  return (s || fallback).slice(0, max);
};

/** Clamp arbitrary stored/uploaded data into the shape the app expects. */
export function sanitizeRaw(raw) {
  const d = defaultRaw();
  const r = raw && typeof raw === 'object' ? raw : {};
  const wand = r.wand && typeof r.wand === 'object' ? r.wand : {};
  const pos = r.portraitPos && typeof r.portraitPos === 'object' ? r.portraitPos : {};
  const num = (v, lo, hi, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
  };
  const birth = parseDate(r.birthDate) ? String(r.birthDate) : d.birthDate;
  const portrait = typeof r.portrait === 'string' && /^(data:image\/|assets\/)/.test(r.portrait)
    ? r.portrait : d.portrait;

  return {
    name: str(r.name, 48, d.name),
    nameCn: str(r.nameCn, 24, d.nameCn),
    magicName: str(r.magicName, 48, d.magicName),
    birthDate: birth,
    houseKey: HOUSES[r.houseKey] ? r.houseKey : d.houseKey,
    wand: {
      wood: str(wand.wood, 32, d.wand.wood),
      core: str(wand.core, 32, d.wand.core),
      length: str(wand.length, 8, d.wand.length),
      flexibility: str(wand.flexibility, 16, d.wand.flexibility),
    },
    patronusKey: PATRONUSES[r.patronusKey] ? r.patronusKey : d.patronusKey,
    magicWords: str(r.magicWords, 80, d.magicWords),
    portrait,
    portraitPos: {
      x: num(pos.x, 0, 100, d.portraitPos.x),
      y: num(pos.y, 0, 100, d.portraitPos.y),
      scale: num(pos.scale, 1, 2, d.portraitPos.scale),
    },
  };
}

/** Add the fields the experience actually reads. */
export function derive(raw, on = new Date()) {
  const r = sanitizeRaw(raw);
  const house = HOUSES[r.houseKey];
  const patronus = PATRONUSES[r.patronusKey];
  const birth = parseDate(r.birthDate);
  const age = ageOn(r.birthDate, on);
  const issue = on;

  return {
    ...r,
    house: house.name,
    houseCn: house.cn,
    houseKey: house.key,
    houseHex: house.hex,
    houseHex2: house.hex2,
    houseMotto: house.motto,
    wand: {
      ...r.wand,
      text: `${r.wand.wood} with a ${r.wand.core} core ${r.wand.length} and ${r.wand.flexibility} flexibility`,
    },
    patronus: patronus.name,
    patronusEn: patronus.en,
    patronusKey: patronus.key,
    age,
    prevAge: Math.max(0, age - 1),
    ageWord: numberWord(age),
    prevAgeWord: numberWord(Math.max(0, age - 1)),
    ageCn: cnNumber(age),
    prevAgeCn: cnNumber(Math.max(0, age - 1)),
    birthParts: {
      year: birth.getFullYear(),
      month: birth.getMonth() + 1,
      day: birth.getDate(),
    },
    school: 'Hogwarts School of Witchcraft and Wizardry',
    documentNo: r.birthDate.replace(/-/g, ''),
    issueDate: isoDate(issue),
    issueDateText: `${issue.getDate()} ${MONTHS[issue.getMonth()]} ${issue.getFullYear()}`,
  };
}

export function loadRaw() {
  try {
    const s = localStorage.getItem(STORE_KEY);
    return s ? sanitizeRaw(JSON.parse(s)) : defaultRaw();
  } catch {
    return defaultRaw();
  }
}

export function saveRaw(raw) {
  const clean = sanitizeRaw(raw);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return null; // quota exceeded — the caller must tell the user
  }
}

export function clearRaw() {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  return defaultRaw();
}

export function hasSavedProfile() {
  try { return Boolean(localStorage.getItem(STORE_KEY)); } catch { return false; }
}

/** Break the reader's final line into the two lines chapter V sets in
    particles. The default template has a natural pause at the comma; arbitrary
    input may have none, so fall back to splitting near the middle (and never
    return an empty second line, which the sampler cannot lay out). */
export function finalLines(words) {
  const s = String(words || '').trim().replace(/\s+/g, ' ');
  if (!s) return ['', ''];
  const m = /^(.{1,40}?)[，,、;；。.!！?？]\s*(.+)$/.exec(s);
  if (m && m[2].trim()) return [m[1].trim(), m[2].trim()];
  if (s.length < 12) return [s, s];
  const cut = Math.ceil(s.length / 2);
  return [s.slice(0, cut), s.slice(cut)];
}

/** the singleton the chapters import */
export const profile = derive(loadRaw());

/** write the current profile to the server request body (never the portrait) */
export function promptProfile(p = profile) {
  return {
    name: p.name,
    nameCn: p.nameCn,
    magicName: p.magicName,
    house: p.house,
    age: p.age,
  };
}
