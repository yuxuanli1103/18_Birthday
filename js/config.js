/* config.js — the personalisation page.

   It is a plain form over `js/data/profile.js`: the same module the five
   chapters read. Nothing is sent anywhere. Saving writes one localStorage key
   (`p18.profile.v1`); the experience picks it up on its next load.

   The portrait is downscaled on this machine before it is stored, because
   localStorage is a few megabytes and camera photos are not. */

import {
  HOUSES, PATRONUSES, WAND_WOODS, WAND_CORES, WAND_LENGTHS, WAND_FLEXIBILITY,
  PORTRAIT_PLACEHOLDER, defaultRaw, sanitizeRaw, derive, loadRaw, saveRaw,
  clearRaw, ageOn, isoDate, parseDate,
} from './data/profile.js';
import { houseCrest } from './fx/emblem.js';
import { buildPatronus } from './fx/patronus.js';

const $ = (id) => document.getElementById(id);

/* The working copy. Edits land here; only Save persists it. */
let draft = loadRaw();
/* A portrait uploaded during this visit, kept in memory until Save. */
let pendingPortrait = null;

/* ---------------------------------------------------------------- form fill */

function fillSelect(sel, values, current) {
  sel.innerHTML = values
    .map(v => `<option value="${v.replace(/"/g, '&quot;')}"${v === current ? ' selected' : ''}>${v}</option>`)
    .join('');
}

function buildHouseOptions() {
  const grid = $('house-grid');
  grid.innerHTML = Object.values(HOUSES).map(h => `
    <label class="opt opt--house" data-key="${h.key}">
      <input type="radio" name="house" value="${h.key}">
      <span class="opt-mark">${houseCrest({ size: 64, id: 'cfg-' + h.key, house: h.key })}</span>
      <span class="opt-name">${h.name}</span>
      <span class="opt-cn">${h.cn}</span>
    </label>`).join('');
}

function buildPatronusOptions() {
  const grid = $('patronus-grid');
  grid.innerHTML = Object.values(PATRONUSES).map(p => `
    <label class="opt opt--patronus" data-key="${p.key}">
      <input type="radio" name="patronus" value="${p.key}">
      <span class="opt-mark"><canvas width="132" height="132"></canvas></span>
      <span class="opt-name">${p.en}</span>
      <span class="opt-cn">${p.name}</span>
    </label>`).join('');

  // one static point cloud per option; drawn once, no animation loop
  for (const label of grid.querySelectorAll('.opt')) {
    drawPatronusThumb(label.querySelector('canvas'), label.dataset.key);
  }
}

function drawPatronusThumb(cv, kind) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = 66, H = 66;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { pts } = buildPatronus(kind);
  const bb = pts.reduce((a, p) => ({
    x0: Math.min(a.x0, p.x), x1: Math.max(a.x1, p.x),
    y0: Math.min(a.y0, p.y), y1: Math.max(a.y1, p.y),
  }), { x0: 1, x1: 0, y0: 1, y1: 0 });
  const bw = Math.max(.001, bb.x1 - bb.x0), bh = Math.max(.001, bb.y1 - bb.y0);
  const k = Math.min(W * .86 / bw, H * .86 / bh);
  const ox = W / 2 - (bb.x0 + bb.x1) / 2 * k;
  const oy = H / 2 - (bb.y0 + bb.y1) / 2 * k;

  ctx.globalCompositeOperation = 'lighter';
  for (const p of pts) {
    ctx.globalAlpha = .10 + .34 * p.w;
    ctx.fillStyle = p.w > .8 ? '#e8f5ff' : '#bcd8f2';
    ctx.beginPath();
    ctx.arc(p.x * k + ox, p.y * k + oy, .35 + .55 * p.w, 0, Math.PI * 2);
    ctx.fill();
  }
}

function syncForm() {
  $('f-name').value = draft.name;
  $('f-nameCn').value = draft.nameCn;
  $('f-magicName').value = draft.magicName;
  $('f-birthDate').value = draft.birthDate;
  $('f-words').value = draft.magicWords;

  fillSelect($('f-wood'), WAND_WOODS, draft.wand.wood);
  fillSelect($('f-core'), WAND_CORES, draft.wand.core);
  fillSelect($('f-length'), WAND_LENGTHS, draft.wand.length);
  fillSelect($('f-flex'), WAND_FLEXIBILITY, draft.wand.flexibility);

  setRadio('house', draft.houseKey);
  setRadio('patronus', draft.patronusKey);

  $('f-px').value = draft.portraitPos.x;
  $('f-py').value = draft.portraitPos.y;
  $('f-ps').value = Math.round(draft.portraitPos.scale * 100);

  updateAgeHint();
  renderAll();
}

function setRadio(name, value) {
  const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (input) input.checked = true;
  document.querySelectorAll(`input[name="${name}"]`).forEach(i => {
    i.closest('.opt')?.classList.toggle('is-on', i.checked);
  });
}

function checkedRadio(name) {
  return document.querySelector(`input[name="${name}"]:checked`)?.value || '';
}

/* ---------------------------------------------------------------- rendering */

/** Read the form back into `draft`, keeping the portrait out of the DOM path. */
function collect() {
  draft = sanitizeRaw({
    name: $('f-name').value,
    nameCn: $('f-nameCn').value,
    magicName: $('f-magicName').value,
    birthDate: $('f-birthDate').value,
    houseKey: checkedRadio('house') || draft.houseKey,
    wand: {
      wood: $('f-wood').value,
      core: $('f-core').value,
      length: $('f-length').value,
      flexibility: $('f-flex').value,
    },
    patronusKey: checkedRadio('patronus') || draft.patronusKey,
    magicWords: $('f-words').value,
    portrait: draft.portrait,
    portraitPos: {
      x: Number($('f-px').value),
      y: Number($('f-py').value),
      scale: Number($('f-ps').value) / 100,
    },
  });
  return draft;
}

function renderAll() {
  const d = derive(draft);
  const src = draft.portrait;
  const pos = draft.portraitPos;

  // the big frame and the preview column share the same crop variables
  for (const [id, alt] of [['p-img', `Portrait of ${d.name}`], ['pv-img', '']]) {
    const img = $(id);
    img.src = src;
    if (alt) img.alt = alt;
    img.style.setProperty('--px', `${pos.x}%`);
    img.style.setProperty('--py', `${pos.y}%`);
    img.style.setProperty('--ps', String(pos.scale));
  }

  $('pv-name').textContent = d.name;
  $('pv-cn').textContent = d.nameCn && d.nameCn !== d.name ? d.nameCn : '';
  $('pv-crest').innerHTML = houseCrest({ size: 56, id: 'pv-c', house: d.houseKey });
  $('pv-house').textContent = `${d.house} · ${d.houseCn}`;
  $('pv-wand').textContent = d.wand.text;
  $('pv-patronus').textContent = d.patronusEn;
  $('pv-age').textContent = `Turning ${d.age} on the certificate date`;
  $('pv-words').textContent = draft.magicWords || '—';

  $('o-px').textContent = `${pos.x}%`;
  $('o-py').textContent = `${pos.y}%`;
  $('o-ps').textContent = `${Math.round(pos.scale * 100)}%`;
}

function markDirty(msg = 'Unsaved changes.') {
  const status = $('cfg-status');
  status.classList.remove('ok');
  status.textContent = msg;
}

function updateAgeHint() {
  const birth = parseDate($('f-birthDate').value);
  const hint = $('age-hint');
  if (!birth) { hint.textContent = ''; return; }
  const age = ageOn(isoDate(birth));
  const today = new Date();
  const next = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next < today) next.setFullYear(next.getFullYear() + 1);
  const days = Math.max(0, Math.ceil((next - today) / 86400000));
  hint.textContent = age === 0
    ? 'The certificate would read age 0 — pick an earlier year.'
    : `Today you are ${age}. The certificate is issued at that age.`;
  if (days === 0) hint.textContent = `Today is your birthday — the certificate reads ${age}.`;
}

/* ------------------------------------------------------------------ uploads */

/** Downscale to a 720 px square-ish JPEG so localStorage does not overflow. */
function readPortrait(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('not an image')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const MAX = 720;
      const k = Math.min(1, MAX / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * k));
      const h = Math.max(1, Math.round(img.height * k));
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(cv.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
    img.src = url;
  });
}

/* ------------------------------------------------------------------ wiring */

function on(id, evt, fn) { $(id).addEventListener(evt, fn); }

buildHouseOptions();
buildPatronusOptions();
syncForm();

const edited = () => { collect(); renderAll(); markDirty(); };

for (const id of ['f-name', 'f-nameCn', 'f-magicName', 'f-words']) on(id, 'input', edited);
on('f-birthDate', 'input', () => { updateAgeHint(); edited(); });

for (const id of ['f-wood', 'f-core', 'f-length', 'f-flex']) on(id, 'change', edited);

document.querySelectorAll('input[name="house"], input[name="patronus"]').forEach(input => {
  input.addEventListener('change', () => {
    setRadio(input.name, input.value);
    edited();
  });
});

for (const id of ['f-px', 'f-py', 'f-ps']) on(id, 'input', edited);

on('f-photo', 'change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    pendingPortrait = await readPortrait(file);
    draft.portrait = pendingPortrait;
    renderAll();
    markDirty('Portrait loaded — press Save to keep it.');
  } catch {
    markDirty('That file could not be read as an image.');
  }
  e.target.value = ''; // allow re-picking the same file
});

on('p-remove', 'click', () => {
  pendingPortrait = null;
  draft.portrait = PORTRAIT_PLACEHOLDER;
  draft.portraitPos = defaultRaw().portraitPos;
  $('f-px').value = draft.portraitPos.x;
  $('f-py').value = draft.portraitPos.y;
  $('f-ps').value = Math.round(draft.portraitPos.scale * 100);
  edited();
});

on('cfg-reset', 'click', () => {
  clearRaw();
  pendingPortrait = null;
  draft = defaultRaw();
  syncForm();
  $('cfg-status').textContent = 'Reset to the default template.';
});

$('cfg-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = collect();
  const saved = saveRaw(raw);
  const status = $('cfg-status');

  if (!saved) {
    // almost always the 5 MB localStorage ceiling, and almost always the photo
    status.textContent = 'Could not save — the browser storage is full. Try a smaller photo.';
    return;
  }

  // Read it back through the same path the experience uses, so a successful
  // save is a real round-trip, not just a write.
  const back = derive(loadRaw());
  if (back.name !== raw.name || back.houseKey !== raw.houseKey) {
    status.textContent = 'Saved, but reading it back gave a different value. Please try again.';
    return;
  }

  status.classList.add('ok');
  status.textContent = 'Saved. Opening the experience…';
  setTimeout(() => { location.href = 'index.html'; }, 420);
});

/* Enter in a text field should not reload the page mid-edit. */
$('cfg-form').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.type !== 'submit') {
    e.preventDefault();
  }
});

$('cfg-status').textContent = 'Editing the default template.';
