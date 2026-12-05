#!/usr/bin/env node
/* server.js — the only place the DeepSeek key exists.

   Serves the static site AND the two AI endpoints from one zero-dependency
   Node process:

     GET  /api/health      → { ok, letter, potion }   (key configured?)
     POST /api/letter      → { character, message, text, persona }
     POST /api/potion      → { potion: {...} }

   The key is read from the environment only. It is never sent to the browser,
   never echoed in a response, and never written into a file by this process.

   Run:  node server/server.js        (or: npm start)
   */

import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PERSONAS, letterSystem, potionSystem, POTION_FALLBACK } from './prompts.js';
import { analyse, contextLine } from './nlp.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
/* The real path of ROOT, with every symlink in its own ancestry resolved. Used
   to verify that a requested file's *resolved* location is still inside the
   project — a symlink inside the tree must not become a window to the host. */
const ROOT_REAL = (() => { try { return realpathSync(ROOT); } catch { return ROOT; } })();
const HOST = process.env.HOST || '127.0.0.1';

/* ------------------------------------------------------------------ .env --- */
/* A 15-line parser rather than a dependency. Values may be quoted; `#` starts
   a comment only at the start of a line, because API keys can contain `#`. */
function loadDotEnv(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadDotEnv(join(ROOT, '.env'));

const PORT = Number(process.env.PORT || 8787);
const KEY = process.env.DEEPSEEK_API_KEY || '';
const BASE = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 45000);

/* --------------------------------------------------------------- helpers --- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(data),
  });
  res.end(data);
}

const HOUSES = new Set(['Gryffindor', 'Slytherin', 'Ravenclaw', 'Hufflepuff']);

/** The reader's profile, as the browser sends it. Everything is optional and
    everything is clamped: this text is interpolated into a system prompt, so an
    unvalidated field would be a prompt-injection hole, and a 10 KB "name" would
    burn tokens for nothing. */
function cleanProfile(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const txt = (v, max) => String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
  const name = txt(p.name, 40);
  const age = Math.round(Number(p.age));
  return {
    name: name || 'the reader',
    nameCn: txt(p.nameCn, 24),
    magicName: txt(p.magicName, 48),
    house: HOUSES.has(String(p.house || '')) ? String(p.house) : '',
    age: Number.isFinite(age) ? Math.max(1, Math.min(120, age)) : 18,
  };
}

async function body(req, limit = 64 * 1024) {
  // The endpoints speak JSON only. Requiring the content type stops a plain
  // cross-site form post (which cannot set it) from reaching the model, and
  // makes "text/plain" drive-by requests fail before any tokens are spent.
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.startsWith('application/json')) {
    const e = new Error('unsupported media type'); e.code = 415; throw e;
  }
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) { const e = new Error('too large'); e.code = 413; throw e; }
    chunks.push(c);
  }
  if (!chunks.length) return {};
  let parsed;
  try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { const e = new Error('bad json'); e.code = 400; throw e; }
  // A JSON array or scalar is not a request body we can read fields from; reject
  // it here rather than letting every field silently fall back to a default.
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const e = new Error('body must be a JSON object'); e.code = 400; throw e;
  }
  return parsed;
}

/* Only the page's own origin (or no Origin at all, e.g. curl / a same-origin
   navigation) may call the model endpoints. A browser always attaches Origin to
   a cross-origin POST, so checking it here — not merely withholding the CORS
   response header — is what actually stops another site from spending the
   user's key. `Origin: null` (sandboxed iframe, file://) is not local and is
   refused. */
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
function trustedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  return LOCAL_ORIGIN.test(origin);
}

/* single place that talks to DeepSeek. Errors are normalised so the client can
   always fall back to the offline experience without seeing a stack trace. */
async function chat(messages, { temperature = 1.0, maxTokens = 900, jsonMode = false } = {}) {
  if (!KEY) { const e = new Error('no key'); e.code = 'NOKEY'; throw e; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      const detail = await r.text().catch(() => '');
      const e = new Error(`upstream ${r.status}`);
      e.code = 'UPSTREAM';
      e.status = r.status;
      e.detail = detail.slice(0, 400);
      throw e;
    }
    const data = await r.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) { const e = new Error('empty completion'); e.code = 'UPSTREAM'; throw e; }
    return text.trim();
  } catch (err) {
    if (err.name === 'AbortError') { const e = new Error('timeout'); e.code = 'TIMEOUT'; throw e; }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------- endpoints --- */

/** POST /api/letter — one wizard reads one sentence and answers it. */
async function apiLetter(req, res) {
  if (!trustedOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden origin' });
  const b = await body(req);
  const id = String(b.character || '').toLowerCase();
  const persona = PERSONAS[id];
  if (!persona) return json(res, 400, { ok: false, error: 'unknown character' });

  // The card does not cap the writer (the brief asks for arbitrary length, with
  // only a soft ~200-character hint), so this ceiling exists purely as an abuse
  // guard on a public endpoint — not as a limit the page advertises.
  const message = String(b.message || '').trim().slice(0, 4000);
  if (!message) return json(res, 400, { ok: false, error: 'empty message' });

  // deterministic persona choice: the same sentence always summons the same
  // wizard, so a reload mid-letter never swaps the author underneath the user
  const chosen = id || pickPersona(message);
  const prof = cleanProfile(b.profile);

  const a = analyse(message);
  const messages = [
    { role: 'system', content: letterSystem(prof) + '\n\nCHARACTER:\n' + persona.style },
    {
      role: 'user',
      content:
        `Selected character: ${persona.name} (${persona.title})\n\n` +
        `The user's final message at age ${Math.max(0, prof.age - 1)}:\n${message}\n\n` +
        `${contextLine(a)}\n\n` +
        'Write a personal response to this message.',
    },
  ];

  try {
    let text = await chat(messages, { temperature: 1.05, maxTokens: 700 });
    // "Write in Chinese" lowers the chance of an English reply but cannot remove
    // it (measured 1 in ~60 on this prompt). The letter is Chinese by design, so
    // a reply that is not is a failure, not a style: retry once, then fall back
    // rather than hand the reader a page they cannot read.
    if (!mostlyChinese(text)) {
      text = await chat(messages, { temperature: 1.05, maxTokens: 700 });
      if (!mostlyChinese(text)) throw Object.assign(new Error('wrong language'), { code: 'LANG' });
    }
    const clean = tidyLetter(text, prof);
    return json(res, 200, {
      ok: true, source: 'deepseek', character: chosen,
      persona: { id: chosen, name: persona.name, title: persona.title },
      text: clean, analysis: a,
    });
  } catch (err) {
    return json(res, 200, {
      ok: true, source: 'offline', character: chosen,
      persona: { id: chosen, name: persona.name, title: persona.title },
      text: offlineLetter(chosen, message), analysis: a,
      note: err.code || 'error',
    });
  }
}

/** CJK characters against Latin letters. Latin is counted at a third of its
    length because a Chinese sentence carries roughly three times the meaning per
    character; a letter that is half Latin is already unreadable as Chinese. */
export function mostlyChinese(t) {
  const s = String(t || '');
  const cjk = (s.match(/[一-鿿]/g) || []).length;
  const latin = (s.match(/[A-Za-z]/g) || []).length;
  return cjk >= 20 && cjk >= latin / 3;
}

export function pickPersona(message) {
  const ids = Object.keys(PERSONAS);
  let h = 2166136261;
  for (const ch of message) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return ids[Math.abs(h) % ids.length];
}

const esc = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** strip the things models add that a letter does not have. `prof` supplies the
    reader's names so the salutation regex is not tied to one person. */
function tidyLetter(t, prof = {}) {
  let s = String(t || '')
    .replace(/^\s*(here is|this is)[^\n]*\n+/i, '')
    .replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^\s*(letter|response|reply)\s*:\s*/i, '')
    .trim();

  // the reader's own names, longest first so "Ada Lovelace" wins over "Ada"
  const names = [prof.name, prof.nameCn, prof.magicName]
    .filter(Boolean)
    .flatMap(n => [n, n.split(/\s+/)[0], n.split(/\s+/).pop()])
    .filter(n => n && n.length > 1)
    .sort((a, b) => b.length - a.length)
    .map(esc);
  const who = names.length ? names.join('|') : 'reader';

  // the letterhead already says "Dear …" — drop an opening salutation line.
  // The model addresses the *writer* but sometimes also opens by announcing
  // *itself* ("Draco Malfoy："), so both names have to be in here.
  s = s.replace(new RegExp(`^\\s*(亲爱的|致|给)?\\s*(${who})[^\\n]{0,12}[:：,，]\\s*\\n+`, 'i'), '');
  s = s.replace(/^\s*(?:(?:Albus Dumbledore|Lord Voldemort|Severus Snape|Draco Malfoy|Harry Potter|Cho Chang|Scorpius Malfoy|Albus Potter)\s*[:：,，]|(?:Draco|Snape|Dumbledore)\s*[:：])\s*\n+/i, '');
  s = s.replace(/^\s*(Dear|My dear)\b[^\n]{0,40}[,，:：]\s*\n+/i, '');
  // …and the same greeting with a dash instead of a comma
  s = s.replace(new RegExp(`^\\s*(${who})\\s*[—–-]{1,3}\\s*\\n+`, 'i'), '');
  // drop a trailing signature block if the model invented one
  s = s.replace(/\n+\s*[—–-]{0,3}\s*(Albus Dumbledore|Lord Voldemort|Severus Snape|Draco Malfoy|Harry Potter|Cho Chang|Scorpius Malfoy|Albus Potter)\s*$/i, '');
  s = s.replace(/\n+\s*[—–-]{1,3}\s*[一-龥A-Za-z·\s]{1,12}\s*$/u, '');
  s = s.replace(/^["“](.*)["”]$/s, '$1');
  return s.trim();
}

/** When the key is missing or the network is down the chapter must still be
    worth sitting through: the letters are written, just not generated. */
const OFFLINE_LETTERS = {
  dumbledore: '我读到你写下的那句话了，也读到你没有写出来的那部分。十七岁的最后一天，人会忍不住回头数一数脚印，再抬头找一找路。这两件事都值得做，但别同时做。你不需要在今晚就想清楚自己是谁——你只需要记得，门从来不是锁着的。祝你走进的那扇门，比你想的更宽。',
  voldemort: '你写下的东西，我读完了。多数人在这个年纪只敢许愿，你却已经开始定义自己。这很好。世界会给你很多标签，它们都不是你的名字。真正的力量从来不是被许可，而是不需要许可。记住这一点，其余的，都是装饰。',
  snape: '你的句子我读了两遍。第一遍看意思，第二遍看你在回避什么。回避本身不算错，人总要先站住，才能转身。但别把回避当成答案，它只是时间。魔法不奖赏运气，只奖赏重复。去吧，把该练的练到不必再想。',
  draco: '写得不错——至少比大多数人在这个年纪写出来的东西诚实。我知道十八岁听起来像一道门，其实更像一面镜子，照出来的全是别人期待的样子。你不必都接住。有些人值得你解释，剩下的，不值得。',
  harry: '谢谢你愿意把这句话写下来。我十七岁那年也没想明白多少事，真的。担子落下来的时候，你只需要先站稳，再决定往哪走。你不是非得一个人扛。有人愿意陪你走一段，就让他们陪。',
  cho: '我读的时候，注意到你写得很快，却在一个词上停了很久。那种停，往往比句子本身更真实。十八岁不会把旧的难过一下子治好，但它会给你更多地方安放它们。慢一点，也没关系。',
  scorpius: '我读完了，然后想了很久，久到咖啡都凉了。你写的那些，有一点我特别想告诉你：不确定不是缺点。我花了很久才敢承认自己不知道，结果发现，承认之后反而轻松了。你已经比当年的我勇敢了。',
  albus: '你写的这句话，我大概会记一阵子。我一直不太擅长成为别人希望的那个样子，后来才慢慢觉得，也许那本来就不是我的任务。你的任务也不必是。写下来，就是你已经开始了。',
};

function offlineLetter(id, message) {
  const base = OFFLINE_LETTERS[id] || OFFLINE_LETTERS.dumbledore;
  // a nod to the actual words, so the fallback is not a canned card
  const opener = message.length <= 24
    ? `「${message}」——这四个字我记住了。`
    : `「${message.slice(0, 18)}……」这一句我记住了。`;
  return opener + base;
}

/* ------------------------------ potion ------------------------------------ */

const COLOR_WHITELIST = new Set([
  '#D9A441', '#F4D98B', '#C9A0FF', '#8FA9C9', '#7EF7B0', '#B3271F',
  '#E8DCC0', '#9FD7FF', '#F2B5D4', '#C0E8E4', '#FFC961', '#A98BFF',
  '#6FCF97', '#E0773F',
]);
const EFFECT_WHITELIST = new Set([
  'golden_particles', 'silver_mist', 'blue_ember', 'violet_sparks',
  'green_drift', 'rose_glow', 'starlight', 'prism_shimmer',
]);

/** Coerce whatever the model returned into the shape the frontend can draw.
    Unknown colours and effects are snapped to the nearest allowed value rather
    than rejected, so one bad field never loses a good potion. */
function normalisePotion(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const color = COLOR_WHITELIST.has(String(p.color || '').toUpperCase())
    ? String(p.color).toUpperCase() : '#D9A441';
  let secondary = String(p.secondaryColor || '').toUpperCase();
  if (!COLOR_WHITELIST.has(secondary) || secondary === color) secondary = '#F4D98B';
  if (secondary === color) secondary = '#E8DCC0';

  const ings = Array.isArray(p.ingredients) ? p.ingredients : [];
  const ingredients = ings
    .map(i => ({
      name: str(i?.name, 40),
      symbolism: str(i?.symbolism, 120),
    }))
    .filter(i => i.name)
    .slice(0, 6);
  if (ingredients.length < 3) return { ...POTION_FALLBACK };

  const effects = (Array.isArray(p.effects) ? p.effects : [])
    .map(e => str(e, 40)).filter(Boolean).slice(0, 5);

  return {
    name: str(p.name, 34) || POTION_FALLBACK.name,
    subtitle: str(p.subtitle, 54) || POTION_FALLBACK.subtitle,
    classification: str(p.classification, 34) || 'Experimental · Personal',
    color,
    secondaryColor: secondary,
    visualEffect: EFFECT_WHITELIST.has(String(p.visualEffect || ''))
      ? String(p.visualEffect) : 'golden_particles',
    appearance: str(p.appearance, 140) || POTION_FALLBACK.appearance,
    ingredients,
    effects: effects.length ? effects : POTION_FALLBACK.effects,
    dedication: str(p.dedication, 90) || POTION_FALLBACK.dedication,
  };
}

function str(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

/** pull the first JSON object out of a completion that may still be wrapped */
function extractJson(text) {
  const t = String(text || '').trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { } }
  return null;
}

async function apiPotion(req, res) {
  if (!trustedOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden origin' });
  const b = await body(req);
  const wish = String(b.wish || b.keywords || '').trim().slice(0, 600);
  if (!wish) return json(res, 400, { ok: false, error: 'empty wish' });
  const prof = cleanProfile(b.profile);

  const messages = [
    { role: 'system', content: potionSystem(prof) },
    {
      role: 'user',
      content:
        `The user's wishes and keywords:\n${wish}\n\n` +
        'Create a unique potion exclusively for this person.\n' +
        'Return JSON only, using exactly the keys listed in the system prompt.',
    },
  ];

  try {
    const text = await chat(messages, { temperature: 1.15, maxTokens: 1100, jsonMode: true });
    const parsed = extractJson(text);
    if (!parsed) throw Object.assign(new Error('unparseable'), { code: 'PARSE' });
    return json(res, 200, { ok: true, source: 'deepseek', potion: normalisePotion(parsed) });
  } catch (err) {
    return json(res, 200, {
      ok: true, source: 'offline', potion: fallbackPotion(wish),
      note: err.code || 'error',
    });
  }
}

/** deterministic offline potion: the same wish yields the same bottle */
function fallbackPotion(wish) {
  let h = 2166136261;
  for (const ch of wish) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  h = Math.abs(h);
  const colors = [...COLOR_WHITELIST].filter(c => c !== '#B3271F');
  const effects = [...EFFECT_WHITELIST];
  const color = colors[h % colors.length];
  const secondary = colors[(h >> 5) % colors.length] === color
    ? colors[(h >> 9) % colors.length] : colors[(h >> 5) % colors.length];
  return {
    ...POTION_FALLBACK,
    color, secondaryColor: secondary,
    visualEffect: effects[(h >> 3) % effects.length],
    dedication: `愿你写下的这几分愿，${wish.slice(0, 12)}，都真的发生。`,
  };
}

/* -------------------------------------------------------------- static ---- */

async function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end('bad path'); }
  if (rel === '/' || rel === '') rel = '/index.html';

  // resolve, then verify the result is still inside ROOT — blocks ../ escapes
  const file = normalize(join(ROOT, rel));
  if (!file.startsWith(ROOT + sep) && file !== ROOT) { res.writeHead(403); return res.end('forbidden'); }

  // Follow symlinks and re-check against the *real* ROOT. `normalize()` only
  // collapses `..`; a symlink inside the tree (e.g. `link -> /etc/passwd`)
  // passes the string check above but points outside the project. Resolving
  // the target and comparing real paths closes that hole. The dotfile and
  // `server/` checks below then run against the resolved path too, so a link
  // cannot smuggle `.env` (or the server source) out either.
  let real;
  try { real = await realpath(file); } catch { res.writeHead(404); return res.end('not found'); }
  if (!real.startsWith(ROOT_REAL + sep) && real !== ROOT_REAL) {
    res.writeHead(403); return res.end('forbidden');
  }

  // Never serve dotfiles. `.env` sits in the project root and holds the API
  // key: without this check `GET /.env` returns it in plain text, which would
  // make the whole server-side-key design pointless. `.git` is denied for the
  // same reason (it can reconstruct deleted secrets and personal history).
  const relParts = real.slice(ROOT_REAL.length).split(sep);
  if (relParts.some((part) => part.startsWith('.'))) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('not found');
  }

  // Directories that are not part of the site: the server's own source (the
  // prompt text and key handling live there) and the local dev tooling.
  // Python preview images stay reachable; the scripts do not need to be.
  const top = relParts[1] || '';
  if (top === 'server' || top === '_tools') {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('not found');
  }

  try {
    const s = await stat(real);
    if (!s.isFile()) { res.writeHead(404); return res.end('not found'); }
    const data = await readFile(real);
    res.writeHead(200, {
      'content-type': MIME[extname(real).toLowerCase()] || 'application/octet-stream',
      'content-length': data.length,
      'cache-control': rel.startsWith('/assets/') ? 'public, max-age=600' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
  }
}

/* ---------------------------------------------------------------- server --- */

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  /* CORS is granted to localhost origins only.

     The page normally talks to its own origin, so it needs no CORS header at
     all. The allowance exists for development (index.html opened from another
     local static server) — but a blanket `*` would let any website the user
     happens to visit POST to http://127.0.0.1:8787/api/letter and spend their
     key. Restricting the echo to local origins keeps the convenience and
     closes that hole. */
  const origin = req.headers.origin;
  if (origin && LOCAL_ORIGIN.test(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'origin');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  }
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  try {
    if (p === '/api/health') {
      return json(res, 200, {
        ok: true,
        letter: Boolean(KEY), potion: Boolean(KEY),
        model: MODEL,
        // never the key itself — only whether it is present
      });
    }
    if (p === '/api/letter' && req.method === 'POST') return await apiLetter(req, res);
    if (p === '/api/potion' && req.method === 'POST') return await apiPotion(req, res);
    if (p.startsWith('/api/')) return json(res, 404, { ok: false, error: 'no such endpoint' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return await serveStatic(req, res, p);
  } catch (err) {
    const status = err.code === 413 ? 413
      : err.code === 415 ? 415
        : err.code === 400 ? 400 : 500;
    const message = status === 413 ? 'body too large'
      : status === 415 ? 'content-type must be application/json'
        : status === 400 ? 'bad request' : 'internal';
    // log the shape of the failure, never the payload or the key
    console.error('[p18]', p, err.code || err.message);
    if (!res.headersSent) json(res, status, { ok: false, error: message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  const where = `http://${HOST}:${PORT}`;
  console.log(`Project18 · ${where}`);
  console.log(`  letter : ${KEY ? 'DeepSeek online' : 'OFFLINE — set DEEPSEEK_API_KEY in .env'}`);
  console.log(`  potion : ${KEY ? 'DeepSeek online' : 'OFFLINE'}`);
  console.log(`  model  : ${MODEL}`);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`port ${PORT} is already in use — set PORT in .env`);
    process.exit(1);
  }
  throw e;
});
