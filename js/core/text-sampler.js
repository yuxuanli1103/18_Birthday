/* text-sampler.js — render text to an offscreen mask, sample interior pixels,
   and feed the points to the shared Particle class so letters are made of
   thousands of living code characters (never a font drawn straight to screen). */
import { Particle, ParticleField } from './particles.js';

/** sample target points for one or more lines (each line may have its own font).
    A line may also carry its own `step` (and `dot`), because one global spacing
    cannot serve both a 165px Chinese line and a 41px English coda: the coarse
    grid that gives the former solid strokes samples the latter below the width
    of its own stems. Points carry `li`, the line index, so the caller can look
    those per-line overrides back up. */
export function sampleLines(lines, {
  width, height, step = 5, fontFamily = '"Cinzel", serif',
  weight = 700, align = 'center', baseline = 'middle',
} = {}) {
  const off = document.createElement('canvas');
  off.width = width; off.height = height;
  const g = off.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, width, height);
  g.textAlign = align;
  g.textBaseline = baseline;
  const cx = align === 'center' ? width / 2 : align === 'left' ? 40 : width - 40;

  // compute total block height for vertical centring
  const metrics = lines.map(l => {
    g.font = `${l.weight || weight} ${l.size}px ${l.family || fontFamily}`;
    if ('letterSpacing' in g) g.letterSpacing = (l.tracking || 0) + 'px';
    const m = g.measureText(l.text);
    return { ...l, asc: m.actualBoundingBoxAscent || l.size, desc: m.actualBoundingBoxDescent || 0, h: l.size * (l.lineHeight || 1.18) };
  });
  const total = metrics.reduce((s, m) => s + m.h, 0);
  let y = height / 2 - total / 2;

  const pts = [];
  metrics.forEach((m, li) => {
    const s = m.step ?? step;
    const top = Math.max(0, Math.floor(y));
    const bottom = Math.min(height, Math.ceil(y + m.h));
    if (bottom > top) {
      /* each line is rasterised on its own so it can be sampled on its own
         grid; a shared pass would force one spacing on all of them */
      g.clearRect(0, 0, width, height);
      g.fillStyle = '#fff';
      g.font = `${m.weight || weight} ${m.size}px ${m.family || fontFamily}`;
      if ('letterSpacing' in g) g.letterSpacing = (m.tracking || 0) + 'px';
      g.fillText(m.text, cx + (m.offsetX || 0), y + m.h / 2);

      const data = g.getImageData(0, top, width, bottom - top).data;
      const rows = bottom - top;
      for (let yy = 0; yy < rows; yy += s) {
        for (let xx = 0; xx < width; xx += s) {
          if (data[(yy * width + xx) * 4 + 3] > 120) pts.push({ x: xx, y: yy + top, li });
        }
      }
    }
    y += m.h;
  });
  return pts;
}

/** convert points into glyph particles that fly to their target.
    chars: string pool; colors: array or fn(i)→color */
export function glyphParticlesFromPoints(points, {
  field, cx, cy, spreadX, spreadY, chars = '01{}[]<>/ABCDEF',
  colors = ['#7ef7b0'], font = n => `${n}px monospace`,
  size = () => 11, alpha = .9, ease = 3.4, glow = 7,
  entry = 'edges', extra = null,
} = {}) {
  const out = [];
  for (const pt of points) {
    let sx, sy;
    if (entry === 'edges') {
      const edge = (Math.random() * 4) | 0;
      if (edge === 0) { sx = rand(-spreadX, spreadX); sy = cy - spreadY; }
      else if (edge === 1) { sx = rand(-spreadX, spreadX); sy = cy + spreadY; }
      else if (edge === 2) { sx = cx - spreadX; sy = rand(-spreadY, spreadY); }
      else { sx = cx + spreadX; sy = rand(-spreadY, spreadY); }
    } else { sx = rand(-spreadX, spreadX); sy = rand(-spreadY, spreadY); }
    const col = typeof colors === 'function' ? colors(out.length) : colors[(Math.random() * colors.length) | 0];
    const p = field.push(new Particle(sx, sy, {
      tx: pt.x, ty: pt.y, mode: 'seek', ease: ease * rand(.8, 1.25),
      drag: .08, size: size(pt), color: col, alpha, life: 1, decay: 0,
      char: chars[(Math.random() * chars.length) | 0], font: font(size(pt)), glow,
      rot: 0, spin: 0,
    }));
    if (p) out.push(p);
  }
  return out;
}

/** update glyph strings occasionally so the "18"/text keeps shimmering */
export function scrambleGlyphs(list, chars, dt, rate = 6) {
  // rate = fraction of particles re-rolled per second
  const n = Math.min(list.length, Math.ceil(list.length * rate * dt));
  for (let i = 0; i < n; i++) {
    const p = list[(Math.random() * list.length) | 0];
    p.char = chars[(Math.random() * chars.length) | 0];
  }
}

const rand = (a, b) => a + Math.random() * (b - a);

/** Convenience: full pipeline text → particles inside a field. */
export function textToParticles(text, field, opts = {}) {
  const {
    width = 1400, height = 400, step, size, fontFamily, weight,
    chars, colors, letterSpacing = 0, lineHeight = 1.15,
    cx = width / 2, cy = height / 2, spreadX = width, spreadY = height,
    ease, glow, entry, trackingTweak = 0, ...rest
  } = opts;
  const lines = (Array.isArray(text) ? text : [{ text }]).map(l => typeof l === 'string'
    ? { text: l, size, family: fontFamily, weight, tracking: letterSpacing, lineHeight }
    : { lineHeight, weight, family: fontFamily, tracking: letterSpacing, ...l });
  const points = sampleLines(lines, { width, height, step: step ?? Math.max(4, (size || 180) / 26), fontFamily, weight });
  return glyphParticlesFromPoints(points, { field, cx, cy, spreadX, spreadY, chars, colors, ease, glow, entry, ...rest });
}
