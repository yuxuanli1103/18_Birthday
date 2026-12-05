/* timeline.js — a tiny promise-based script runner with cancellation.
   A Timeline owns a token; when skipped/destroyed every pending step
   resolves false and loops registered with .loop stop. */
import { waitToken, tween, clamp } from './utils.js';

export class Timeline {
  constructor() { this.token = { cancelled: false }; this.loops = []; this._cleanups = []; }

  get cancelled() { return this.token.cancelled; }

  cancel() {
    this.token.cancelled = true;
    this.loops.forEach(f => { f.stop = true; });
    this._cleanups.forEach(f => { try { f(); } catch (e) { } });
    this._cleanups.length = 0;
  }

  /** wait ms (cancellable). resolves true if completed, false if cancelled. */
  wait(ms) { return waitToken(ms, this.token); }

  /** tween a value; onUpdate receives eased 0..1. resolves when done. */
  tween(ms, onUpdate, easing) { return tween(ms, onUpdate, easing, this.token); }

  /** run fn after ms, cancellable */
  async delay(ms, fn) { await this.wait(ms); if (!this.token.cancelled) fn(); }

  /** register cleanup (runs on cancel) */
  onCancel(fn) { this._cleanups.push(fn); }

  /** run an async loop driven by RAF; fn(dt, elapsed) → return false to stop */
  async loop(fn) {
    const state = { stop: false };
    this.loops.push(state);
    let last = performance.now(), t0 = last;
    await new Promise((resolve) => {
      const step = (now) => {
        if (state.stop || this.token.cancelled) return resolve();
        const dt = Math.min(64, now - last) / 1000; last = now;
        let keep;
        try { keep = fn(dt, (now - t0) / 1000); } catch (e) { console.error(e); return resolve(); }
        if (keep === false) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    return !this.token.cancelled;
  }

  async run(steps) {
    for (const s of steps) { if (this.token.cancelled) return false; const ok = await s(this); if (ok === false || this.token.cancelled) return false; }
    return true;
  }
}

/** Sequence helpers used by chapters to express choreography readably. */
export const S = {
  wait: ms => tl => tl.wait(ms),
  do: fn => tl => { if (!tl.cancelled) fn(tl); },
  tween: (ms, fn, easing) => tl => tl.tween(ms, fn, easing),
  loop: fn => tl => tl.loop(fn),
  if: (cond, ...steps) => tl => cond ? tl.run(steps) : Promise.resolve(true),
  parallel: (...groups) => tl => Promise.all(groups.map(g => tl.run(g))),
};
