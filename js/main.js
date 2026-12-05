/* main.js — bootstraps the experience: engine, audio, scene manager, chapters. */
import { Engine, Pointer } from './core/engine.js';
import { AudioEngine } from './core/audio-engine.js';
import { SceneManager } from './core/scene-manager.js';
import { qs, el, wait } from './core/utils.js';
import { CHAPTERS } from './data/content.js';
import { profile } from './data/profile.js';

import { FractalChapter } from './chapters/ch1-fractal.js';
import { TerminalChapter } from './chapters/ch2-terminal.js';
import { MinistryChapter } from './chapters/ch3-ministry.js';
import { MagicChapter } from './chapters/ch4-magic.js';
import { FinaleChapter } from './chapters/ch5-finale.js';

/* fill the boot screen from the profile, so the title, the "EST." line and the
   document footer all follow the configured age instead of the original 18 */
{
  const est = qs('#boot-est');
  const title = qs('#boot-title');
  if (est) est.textContent = `EST. ${profile.birthParts.year} · VERSION ${profile.age}.0`;
  if (title) title.innerHTML = `PROJECT <span>${profile.age}.0</span>`;
  document.title = `PROJECT ${profile.age}.0 · A Personal Digital Experience`;
}

const stage = qs('#stage');
const engine = new Engine();
const pointer = new Pointer();
engine.add((dt) => pointer.update(dt));
engine.start();

const audio = new AudioEngine();
const sm = new SceneManager(engine, audio);

const CHAPTER_CLASSES = {
  fractal: FractalChapter,
  terminal: TerminalChapter,
  ministry: MinistryChapter,
  magic: MagicChapter,
  finale: FinaleChapter,
};

for (const meta of CHAPTERS) {
  const C = CHAPTER_CLASSES[meta.id];
  const ch = new C({ ...meta, engine, audio, pointer });
  ch.build();
  stage.appendChild(ch.el);
  sm.register(ch);
}

/* ---- chrome ---- */
qs('#sound-toggle').addEventListener('click', () => {
  const m = audio.toggleMute();
  if (!m) audio.sfx('tick');
});
qs('#skip').addEventListener('click', () => {
  const cur = sm.current;
  if (cur) { audio.sfx('click'); sm.next(); }
});

/* progress reflects chapter position + intra-chapter via sm.setProgress */
sm.onChange = (ch, i) => {
  document.body.dataset.chapter = ch.id;
  audio.setMood(ch.mood || ch.id, { fade: 4.5 });
};

/* ---- boot ---- */
let started = false;
async function begin() {
  if (started) return;
  started = true;
  /* Audio is best-effort: if the context cannot be created or unlocked (a
     browser that denies autoplay, a headless run), the show still has to
     start. A stalled resume() must not hold the boot sequence hostage. */
  try {
    audio.sfx('chime');
    await Promise.race([audio.init(), wait(2000)]);
    await audio.resume();
    audio.setMood('boot', { fade: 2 });
  } catch (e) {
    console.warn('[audio] unavailable:', e?.message || e);
  }
  const boot = qs('#boot');
  boot.classList.add('gone');
  await wait(900);
  await sm.startNow(0);
  /* preload the rest of the image set in the background */
  setTimeout(() => { document.body.classList.add('preloaded'); }, 1500);
}
qs('#begin').addEventListener('click', begin);

/* keyboard: space/enter starts; arrows skip */
addEventListener('keydown', (e) => {
  if (!started && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); begin(); return; }
  if (started && (e.key === 'ArrowRight' || e.key === 'PageDown')) { if (sm.current) sm.next(); }
  if (e.key === 'm' || e.key === 'M') audio.toggleMute();
});

/* debug: ?debug=1 shows chapter jump buttons; ?chapter=x skips straight there */
const params = new URLSearchParams(location.search);
if (params.get('debug')) {
  document.body.classList.add('debug');
  const dbg = qs('#debug');
  CHAPTERS.forEach((c) => {
    const b = el('button', '', `${c.num} ${c.id}`);
    b.onclick = () => { if (!started) { started = true; qs('#boot').classList.add('instant'); audio.init(); } sm.jumpTo(c.id); };
    dbg.appendChild(b);
  });
}
if (params.get('chapter')) {
  const id = params.get('chapter');
  requestAnimationFrame(() => {
    started = true;
    qs('#boot').classList.add('instant');
    document.body.classList.add('started');
    audio.init().catch(() => {}).finally(() => { sm.jumpTo(id); audio.resume(); });
  });
}

/* expose for debugging in console */
window.__P18 = { engine, audio, sm, pointer, CHAPTERS };
