/* ink.js — the writing engine for the Ministry documents.
   Text does not "fade in": each character starts as a wet blot — blurred,
   translucent, slightly larger — and contracts to a sharp glyph as the ink
   soaks into the parchment. A few characters in every paragraph take longer to
   dry and keep a faint halo, which is what real iron-gall ink does at the ends
   of strokes.

   All timing is driven by one cancellable Timeline so SKIP never leaves
   half-written text behind. */

import { el, rand, clamp } from '../core/utils.js';

/** Split text into per-character spans, keeping words unbreakable.
    Returns the span array in reading order (newlines become <br>). */
export function splitInk(text) {
  const wrap = el('span', 'ink-text');
  const spans = [];
  for (const ch of text) {
    if (ch === '\n') { wrap.appendChild(document.createElement('br')); continue; }
    if (ch === ' ') {
      const s = el('span', 'ink-c ink-space');
      s.textContent = ' ';
      wrap.appendChild(s);
      continue;
    }
    const s = el('span', 'ink-c');
    s.textContent = ch;
    s.style.setProperty('--blot', rand(.55, 1).toFixed(2));
    if (Math.random() < .13) s.classList.add('ink-wet');     // dries slower
    wrap.appendChild(s);
    spans.push(s);
  }
  return { wrap, spans };
}

/**
 * Write text into `host` character by character.
 *   opts.cps      characters per second (default 26)
 *   opts.delay    ms before the first character
 *   opts.className extra class on the wrapper
 *   opts.keeps    leave the block in place after writing (default true)
 */
export async function inkWrite(tl, host, text, {
  cps = 26, delay = 0, className = '', onChar = null, jitter = .55,
} = {}) {
  await tl.wait(delay);
  if (tl.cancelled) return null;

  const { wrap, spans } = splitInk(text);
  if (className) wrap.classList.add(...className.split(' '));
  host.appendChild(wrap);
  void wrap.offsetWidth;

  const step = 1000 / Math.max(1, cps);
  for (let i = 0; i < spans.length; i++) {
    if (tl.cancelled) return wrap;
    const s = spans[i];
    s.classList.add('on');
    onChar?.(s, i);
    // a quill stutters: every so often it pauses on a letter
    const pause = Math.random() < .07 ? rand(2.2, 4.4) : 1;
    await tl.wait(step * rand(1 - jitter * .35, 1 + jitter) * pause);
  }
  // the whole block finishes drying together
  wrap.classList.add('dried');
  await tl.wait(180);
  return wrap;
}

/** Write several paragraphs, one after another, with the ink drying between. */
export async function inkParagraphs(tl, host, items, opts = {}) {
  const {
    cps = 26, between = 420, dryMs = 500, tag = 'p', baseClass = '', delay = 0,
  } = opts;
  await tl.wait(delay);
  const out = [];
  for (const item of items) {
    if (tl.cancelled) return out;
    const p = el(tag, 'ink-para ' + baseClass + (item.className ? ' ' + item.className : ''));
    host.appendChild(p);
    const w = await inkWrite(tl, p, item.text, {
      cps: item.cps ?? cps, delay: 0, onChar: item.onChar,
    });
    if (w && item.dry !== false) {
      // this is the beat where the page is visibly still wet
      await tl.wait(dryMs);
      w.classList.add('dried');
    }
    out.push(p);
    if (tl.cancelled) return out;
    await tl.wait(between);
  }
  return out;
}

/** A single line that bleeds in as a whole (headers, stamps, small caps). */
export function inkBlock(text, { className = '', tag = 'div' } = {}) {
  const n = el(tag, 'ink-block ' + className, text);
  return n;
}

/** The living portrait: a slow, breathing drift so the picture is never quite
    still. Returns a cleanup function. */
export function livingPortrait(img, { amount = 1 } = {}) {
  let t = rand(0, 100), raf = null, alive = true;
  const step = () => {
    if (!alive) return;
    t += .004 * amount;
    const x = Math.sin(t * 1.7) * 1.6 * amount;
    const y = Math.cos(t * 1.1) * 1.2 * amount;
    const s = 1 + Math.sin(t * .8) * .006 * amount;
    const r = Math.sin(t * .53) * .35 * amount;
    img.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(4)}) rotate(${r.toFixed(3)}deg)`;
    // a breath in the light, not just the body
    img.style.filter = `brightness(${(1 + Math.sin(t * .9) * .035).toFixed(3)}) contrast(1.02)`;
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => { alive = false; cancelAnimationFrame(raf); };
}
