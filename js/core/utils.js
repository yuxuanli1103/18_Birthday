/* utils.js — math, easing, colour, timing, tiny DOM helpers */
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a || 1);
export const map = (v, a, b, c, d) => lerp(c, d, clamp(invLerp(a, b, v)));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[(Math.random() * arr.length) | 0];
export const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
export const smoothstep = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smootherstep = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

export const ease = {
  linear: t => t,
  inQuad: t => t * t,
  outQuad: t => 1 - (1 - t) * (1 - t),
  inOutQuad: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  inCubic: t => t * t * t,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  outQuart: t => 1 - Math.pow(1 - t, 4),
  inOutQuart: t => t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2,
  outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
  inExpo: t => t <= 0 ? 0 : Math.pow(2, 10 * t - 10),
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (TAU / 3)) + 1,
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outSine: t => Math.sin((t * Math.PI) / 2),
};

/* ---- colour ---- */
export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function rgba(hex, a = 1) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
export function mix(hexA, hexB, t) {
  const A = hexToRgb(hexA), B = hexToRgb(hexB);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
export const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
export function hsvToRgb(h, s, v) {
  h = (h % 1 + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  let r, g, b;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    default: r = v; g = p; b = q;
  }
  return [r * 255, g * 255, b * 255];
}

/* ---- timing ---- */
export const wait = ms => new Promise(r => setTimeout(r, ms));

/** cancellable wait tied to a token object {cancelled:boolean} */
export function waitToken(ms, token) {
  return new Promise((resolve) => {
    const start = performance.now();
    const tick = () => {
      if (token.cancelled) return resolve(false);
      if (performance.now() - start >= ms) return resolve(true);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/** animate a value over time; returns promise. onUpdate(0..1) */
export function tween(ms, onUpdate, easing = ease.inOutCubic, token = null) {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now) => {
      if (token && token.cancelled) return resolve(false);
      const t = clamp((now - start) / ms);
      onUpdate(easing(t), t);
      if (t < 1) requestAnimationFrame(step); else resolve(true);
    };
    requestAnimationFrame(step);
  });
}

/* ---- DOM ---- */
export function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}
export const qs = (s, root = document) => root.querySelector(s);
export const qsa = (s, root = document) => [...root.querySelectorAll(s)];
export function on(node, type, fn, opts) { node.addEventListener(type, fn, opts); return () => node.removeEventListener(type, fn, opts); }

export function splitChars(node) {
  const text = node.textContent;
  node.textContent = '';
  const frag = document.createDocumentFragment();
  const spans = [];
  for (const ch of text) {
    if (ch === ' ') { frag.appendChild(document.createTextNode(' ')); continue; }
    const s = document.createElement('span');
    s.className = 'ch';
    s.textContent = ch;
    s.style.display = 'inline-block';
    s.style.willChange = 'transform,opacity,filter';
    frag.appendChild(s);
    spans.push(s);
  }
  node.appendChild(frag);
  return spans;
}

/* ---- images ---- */
export function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('img ' + src));
    i.src = src;
  });
}
export async function preloadImages(list) {
  const out = {};
  await Promise.all(list.map(async ([k, src]) => {
    try { out[k] = await loadImage(src); } catch (e) { out[k] = null; }
  }));
  return out;
}

/* ---- device ---- */
export const isTouch = () => matchMedia('(hover: none)').matches;
export const isMobile = () => innerWidth < 760;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function fmt(n, d = 0) { return n.toFixed(d); }
