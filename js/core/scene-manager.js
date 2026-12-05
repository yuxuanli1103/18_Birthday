/* scene-manager.js — chapter state machine + transitions + progress + debug jumps.
   One chapter visible at a time; entering a chapter runs its async `enter(tl, sm)`
   script; leaving cancels the timeline and fades the chapter out. */
import { qs, wait } from './utils.js';
import { Timeline } from './timeline.js';

export class SceneManager {
  constructor(engine, audio) {
    this.engine = engine;
    this.audio = audio;
    this.chapters = [];
    this.index = -1;
    this.veil = qs('#transition');
    this.progress = qs('#progress');
    this.busy = false;
    this.started = false;
    this.onChange = null;
    this._veilUp = false;
    this._veilFade = null;
  }

  register(chapter) { this.chapters.push(chapter); return this; }
  get current() { return this.chapters[this.index] || null; }

  /** fade veil to opaque */
  async veilOn({ color = 'black', ms = 700 } = {}) {
    this._veilUp = true;
    this.veil.className = '';
    if (color === 'gold') this.veil.classList.add('gold');
    if (color === 'white') this.veil.classList.add('white');
    this.veil.style.transitionDuration = ms + 'ms';
    void this.veil.offsetWidth;
    this.veil.classList.add('on');
    await wait(ms);
  }
  /** lift the veil. Idempotent: a chapter that also lifts it on entry (CH4,
      CH5 do) must not restart the fade when the manager already started it —
      it just waits for the fade that is already running. */
  async veilOff(ms = 900) {
    if (this._veilUp === false) { await this._veilFade; return; }
    this._veilUp = false;
    this.veil.style.transitionDuration = ms + 'ms';
    this.veil.classList.remove('on');
    this._veilFade = wait(ms);
    await this._veilFade;
  }

  setProgress(p) { this.progress.style.setProperty('--p', (p * 100).toFixed(1) + '%'); }

  async startNow(i = 0) {
    if (this.busy) return;
    this.started = true;
    document.body.classList.add('started');
    this.index = i - 1;
    await this.next();
  }

  async next(opts = {}) {
    if (this.busy) return;
    this.busy = true;
    const from = this.current;
    if (from) {
      from.timeline?.cancel();
      from.el.classList.remove('is-active');
      from.el.classList.add('is-leaving');
      const leaving = from.el;
      setTimeout(() => leaving.classList.remove('is-leaving'), (opts.instant ? 0 : 650) + 60);
      try { await from.leave?.(opts.instant ? 0 : 650); } catch (e) { console.warn(e); }
    }
    this.index++;
    if (this.index >= this.chapters.length) { this.busy = false; return; }
    const ch = this.chapters[this.index];
    this.setProgress(this.index / this.chapters.length);
    document.body.className = document.body.className.replace(/chapter-\S+/g, '').replace(/\s+/g, ' ').trim();
    document.body.classList.add('chapter-' + ch.id, 'started');
    ch.el.classList.add('is-active');
    ch.timeline = new Timeline();
    this.busy = false;
    this.onChange?.(ch, this.index);
    /* A chapter that ends on a black veil (CH1, CH2) is followed by one that
       cannot lift it itself — lifting is the manager's job so no chapter has
       to remember. Chapters that deliberately open on a coloured veil (CH3's
       gold, CH4's black) call veilOff() themselves; the call is idempotent,
       so whichever comes first wins and the fade never restarts. */
    this._veilFade = this.veilOff(opts.instant ? 0 : 900);
    (ch.enter?.(ch.timeline, this) || Promise.resolve()).catch(e => console.error('[' + ch.id + ']', e));
  }

  /** jump directly to a chapter id (debug / menu). Does not re-run earlier chapters. */
  jumpTo(id) {
    const i = this.chapters.findIndex(c => c.id === id);
    if (i < 0) return;
    this.chapters.forEach(c => { c.timeline?.cancel(); c.el.classList.remove('is-active', 'is-leaving'); });
    this.index = i - 1;
    this.busy = false;
    this.next({ instant: true });
  }

  advance() { return this.next(); }
}
