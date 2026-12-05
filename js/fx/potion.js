/* potion.js — the cauldron and the vial, both drawn frame by frame.
   Nothing here is a picture of a potion: the liquid is a sine-summed surface,
   the bubbles have buoyancy, the glow is the liquid's own colour. The model
   only supplies a primary colour and an effect family; everything the eye
   sees is generated from those two facts. */

import { TAU, rand, clamp, lerp, pick } from '../core/utils.js';

const hex2rgb = (h) => {
  h = String(h || '#d9a441').replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbs = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** the whitelisted effect families, as particle recipes */
export const EFFECTS = {
  golden_particles: { glyphs: ['✦', '·', '✧'], rise: 26, speed: 18, size: [1, 2.6], sway: 24, color: '#ffe9b0' },
  silver_mist: { glyphs: ['·', '˙', '˚'], rise: 14, speed: 9, size: [1.2, 3.4], sway: 30, color: '#e8f4ff' },
  blue_ember: { glyphs: ['·', '✦'], rise: 34, speed: 22, size: [.8, 2.2], sway: 18, color: '#9fd7ff' },
  violet_sparks: { glyphs: ['✦', '✧', '+'], rise: 40, speed: 30, size: [.8, 2.4], sway: 34, color: '#c9a0ff' },
  green_drift: { glyphs: ['·', '❧', '˙'], rise: 12, speed: 8, size: [1.2, 3], sway: 26, color: '#9ff0c0' },
  rose_glow: { glyphs: ['·', '✿', '✧'], rise: 20, speed: 14, size: [1, 2.8], sway: 22, color: '#f2b5d4' },
  starlight: { glyphs: ['✧', '✦', '·'], rise: 44, speed: 34, size: [.7, 2], sway: 40, color: '#fff6dd' },
  prism_shimmer: { glyphs: ['◇', '✦', '·'], rise: 30, speed: 24, size: [.8, 2.2], sway: 20, color: '#c0e8e4' },
};

/** The pyre under the cauldron. Three nested tongues of flame, each a sine
    stack, lit by the potion's own secondary colour at the root. */
function drawFire(c, g, t, heat, c2) {
  const baseX = g.cx, baseY = g.cy + g.depth * 1.02;
  const w = g.rx * 1.5;
  c.save();
  c.globalCompositeOperation = 'lighter';

  const glow = c.createRadialGradient(baseX, baseY, 2, baseX, baseY, w * .9);
  glow.addColorStop(0, rgbs(mixc(c2, [255, 190, 90], .55), .30 * heat));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow;
  c.beginPath(); c.ellipse(baseX, baseY, w * .9, g.depth * .55, 0, 0, TAU); c.fill();

  const layers = [
    { s: 1.00, a: .30, col: [255, 96, 24], h: g.depth * .52 },
    { s: .70, a: .40, col: [255, 158, 46], h: g.depth * .40 },
    { s: .40, a: .55, col: [255, 226, 140], h: g.depth * .26 },
  ];
  for (const L of layers) {
    const N = 30;
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const x = baseX - (w * .5 * L.s) + u * w * L.s;
      const edge = Math.sin(u * Math.PI);
      const flick = .72 + .28 * Math.sin(t * (7.4 + L.s * 3) + u * 9.2)
        + .14 * Math.sin(t * 13.1 - u * 4.4);
      const y = baseY - L.h * L.s * edge * flick;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.lineTo(baseX + w * .5 * L.s, baseY + 4);
    c.lineTo(baseX - w * .5 * L.s, baseY + 4);
    c.closePath();
    c.fillStyle = rgbs(L.col, L.a * heat);
    c.fill();
  }

  // a few sparks off the top
  for (let i = 0; i < 14; i++) {
    const ph = t * (1.1 + (i % 4) * .27) + i * 1.9;
    const x = baseX + Math.sin(ph * 1.7 + i) * w * .34;
    const y = baseY - ((t * (30 + i * 7) + i * 23) % (g.depth * .8));
    const a = heat * (.18 + .5 * Math.abs(Math.sin(ph)));
    c.fillStyle = rgbs(mixc([255, 190, 90], c2, .3), a);
    c.beginPath(); c.arc(x, y, 1 + (i % 3) * .6, 0, TAU); c.fill();
  }
  c.restore();
}

/* ------------------------------------------------------------- cauldron --- */

export class Cauldron {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1;
    this.level = .30;                // 0..1 how full, animated during brewing
    this.c1 = hex2rgb('#1c3a72');
    this.c2 = hex2rgb('#d9a441');
    this.t = 0;
    this.heat = 0;                   // 0..1 fire on
    this.glow = 0;                   // 0..1 magical pulse
    this.runes = 0;                  // 0..1 ancient script visibility
    this.bubbles = [];
    this.sparks = [];
    this.effect = 'golden_particles';
    this._surf = [];
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width || 600));
    const h = Math.max(1, Math.round(r.height || 420));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.W && h === this.H && dpr === this.dpr) return;
    this.W = w; this.H = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  geometry() {
    const W = this.W, H = this.H;
    return {
      cx: W / 2,
      cy: H * .60,
      rx: Math.min(W * .34, H * .50),
      ry: Math.min(W * .095, H * .145),
      depth: Math.min(H * .40, W * .30),
    };
  }

  setPotion({ color, secondaryColor, visualEffect }) {
    this.c1 = hex2rgb(color);
    this.c2 = hex2rgb(secondaryColor || color);
    this.effect = visualEffect || 'golden_particles';
  }

  /** where ingredients should appear to land (CSS px inside this canvas) */
  mouth() {
    const g = this.geometry();
    return { x: g.cx, y: g.cy - g.ry * .25 };
  }

  update(dt) {
    this.t += dt;
    const g = this.geometry();
    const e = EFFECTS[this.effect] || EFFECTS.golden_particles;
    const surfaceY = g.cy + (1 - this.level) * g.depth * .74;
    const sry = g.ry * (.58 + .42 * this.level);

    // bubbles: buoyant, wobbling, born at the bottom of the liquid
    const birth = this.heat * (this.glow > .5 ? 2.4 : 1.1) * dt * 26;
    if (Math.random() < birth) {
      const a = rand(0, TAU), rr = rand(0, .82);
      this.bubbles.push({
        x: g.cx + Math.cos(a) * g.rx * rr,
        y: surfaceY + rand(.1, .8) * g.depth * .55,
        r: rand(1.1, 4.2),
        vy: rand(-26, -9) * (.4 + this.heat),
        wob: rand(0, TAU),
        life: 1,
      });
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt;
      b.wob += dt * 3.2;
      b.x += Math.sin(b.wob) * 10 * dt;
      b.life -= dt * .55;
      if (b.life <= 0 || b.y < surfaceY - 4) this.bubbles.splice(i, 1);
    }

    // ambient magic flakes above the surface
    const n = this.glow * 46 * dt + (this.heat * 8 * dt);
    for (let k = 0; k < n; k++) {
      this.sparks.push({
        x: g.cx + rand(-g.rx * .8, g.rx * .8),
        y: surfaceY - rand(0, 12),
        vx: rand(-7, 7), vy: rand(-e.rise, -e.rise * .35),
        life: 1, decay: rand(.4, .95),
        size: rand(e.size[0], e.size[1]),
        ch: Math.random() < .55 ? pick(e.glyphs) : null,
        sway: rand(0, TAU),
      });
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.sway += dt * 2.4;
      s.x += (s.vx + Math.sin(s.sway) * e.sway * .35) * dt;
      s.y += s.vy * dt;
      s.vy *= .992;
      s.life -= s.decay * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
  }

  draw() {
    const g = this.geometry();
    const c = this.ctx;
    const W = this.W, H = this.H;
    if (!W) return;
    c.clearRect(0, 0, W, H);

    const surfaceY = g.cy + (1 - this.level) * g.depth * .74;
    const sry = g.ry * (.58 + .42 * this.level);
    // the liquid's light, painted behind the iron so the glow spills over the rim
    const lg = c.createRadialGradient(g.cx, surfaceY, 4, g.cx, surfaceY, g.rx * 2.1);
    lg.addColorStop(0, rgbs(mixc(this.c1, this.c2, .35 + .3 * this.glow), .32 + .46 * this.glow));
    lg.addColorStop(.45, rgbs(this.c1, .13 + .22 * this.glow));
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = lg;
    c.fillRect(0, 0, W, H);

    // ---- the fire beneath the bowl ----
    if (this.heat > .02) drawFire(c, g, this.t, this.heat, this.c2);

    // ---- bowl silhouette ----
    const bowl = new Path2D();
    bowl.moveTo(g.cx - g.rx, g.cy);
    bowl.bezierCurveTo(g.cx - g.rx * .99, g.cy + g.depth * .62,
      g.cx - g.rx * .55, g.cy + g.depth, g.cx, g.cy + g.depth);
    bowl.bezierCurveTo(g.cx + g.rx * .55, g.cy + g.depth,
      g.cx + g.rx * .99, g.cy + g.depth * .62, g.cx + g.rx, g.cy);
    bowl.closePath();

    const iron = c.createLinearGradient(g.cx - g.rx, 0, g.cx + g.rx, 0);
    iron.addColorStop(0, '#0b0d12');
    iron.addColorStop(.22, '#242a33');
    iron.addColorStop(.5, '#383f4a');
    iron.addColorStop(.78, '#1b2028');
    iron.addColorStop(1, '#08090d');
    c.fillStyle = iron;
    c.fill(bowl);

    // ---- liquid, clipped to the bowl ----
    c.save();
    c.clip(bowl);
    const liqTop = surfaceY;
    const lg2 = c.createLinearGradient(0, liqTop, 0, g.cy + g.depth);
    lg2.addColorStop(0, rgbs(mixc(this.c1, this.c2, .30), .96));
    lg2.addColorStop(.45, rgbs(this.c1, .92));
    lg2.addColorStop(1, rgbs(mixc(this.c1, [8, 10, 18], .55), .97));
    c.fillStyle = lg2;
    c.fillRect(g.cx - g.rx, liqTop, g.rx * 2, g.depth + 20);

    // caustic ribbons inside the liquid
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const ph = this.t * (.30 + i * .11) + i * 1.7;
      const y = liqTop + 10 + i * (g.depth * .16) + Math.sin(ph) * 5;
      const rg = c.createLinearGradient(g.cx - g.rx, y, g.cx + g.rx, y);
      rg.addColorStop(0, 'rgba(0,0,0,0)');
      rg.addColorStop(.5, rgbs(this.c2, .10 + .14 * this.glow));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg;
      c.fillRect(g.cx - g.rx, y, g.rx * 2, 3 + i * 2);
    }
    c.globalCompositeOperation = 'source-over';

    // bubbles
    for (const b of this.bubbles) {
      c.globalAlpha = clamp(b.life) * .85;
      c.strokeStyle = rgbs(mixc(this.c2, [255, 255, 255], .35), .8);
      c.lineWidth = .9;
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.stroke();
      c.fillStyle = rgbs(this.c2, .22);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();

    // ---- rim: a thick ellipse with a lit inner edge ----
    c.lineWidth = 7;
    c.strokeStyle = '#2a303a';
    c.beginPath(); c.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, TAU); c.stroke();
    c.lineWidth = 2.2;
    c.strokeStyle = 'rgba(190,205,222,.34)';
    c.beginPath(); c.ellipse(g.cx, g.cy - 1.4, g.rx - 1.2, g.ry - 1.2, 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
    c.lineWidth = 1.1;
    c.strokeStyle = 'rgba(0,0,0,.55)';
    c.beginPath(); c.ellipse(g.cx, g.cy + 2.2, g.rx - 2, g.ry - 2, 0, Math.PI * .04, Math.PI * .96); c.stroke();

    // ---- the surface: sine-summed, brighter than the iron ----
    const N = 56;
    const surf = c.createLinearGradient(g.cx, surfaceY - sry, g.cx, surfaceY + sry);
    surf.addColorStop(0, rgbs(mixc(this.c2, [255, 255, 255], .30), .78));
    surf.addColorStop(.42, rgbs(this.c2, .62));
    surf.addColorStop(1, rgbs(mixc(this.c1, this.c2, .5), .82));
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const x = g.cx - g.rx + u * g.rx * 2;
      const edge = Math.sin(u * Math.PI);
      const y = surfaceY
        + Math.sin(this.t * 2.1 + u * 7.5) * 2.6 * edge
        + Math.sin(this.t * 3.3 - u * 12.0) * 1.5 * edge;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.ellipse(g.cx, surfaceY + sry * .16, g.rx - 3, sry * .84, 0, Math.PI, 0, true);
    c.closePath();
    c.fillStyle = surf;
    c.fill();

    // surface glints
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const ph = this.t * (.6 + i * .17);
      const gx = g.cx + Math.sin(ph + i * 2.1) * g.rx * .62;
      const gy = surfaceY + Math.cos(ph * .8 + i) * sry * .30;
      const rr = 6 + 10 * (.5 + .5 * Math.sin(ph * 1.7));
      const gg = c.createRadialGradient(gx, gy, 0, gx, gy, rr);
      gg.addColorStop(0, rgbs(mixc(this.c2, [255, 255, 255], .6), .34 + .3 * this.glow));
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gg;
      c.beginPath(); c.arc(gx, gy, rr, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';

    // ---- sparks & glyphs rising out of the mouth ----
    const e = EFFECTS[this.effect] || EFFECTS.golden_particles;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const s of this.sparks) {
      c.globalAlpha = clamp(s.life) * .9;
      c.fillStyle = e.color;
      if (s.ch) {
        c.font = `${s.size * 7 + 6}px "Cinzel", serif`;
        c.fillText(s.ch, s.x, s.y);
      } else {
        c.beginPath(); c.arc(s.x, s.y, s.size * .7, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;

    // ---- runes orbiting the rim ----
    if (this.runes > .01) {
      const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒ';
      c.save();
      c.globalAlpha = this.runes * .8;
      c.fillStyle = rgbs(mixc(this.c2, [255, 255, 255], .5), .9);
      c.font = `15px ${'"IM Fell English", serif'}`;
      const count = 18;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + this.t * .16;
        const x = g.cx + Math.cos(a) * (g.rx + 16);
        const y = g.cy + Math.sin(a) * (g.ry + 8) - 14 - Math.sin(a * 2 + this.t) * 4;
        if (Math.sin(a) > .2) continue;      // behind the cauldron = hidden
        c.fillText(glyphs[i % glyphs.length], x, y);
      }
      c.restore();
    }
  }
}

/* ----------------------------------------------------------------- vial --- */

export class Vial {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1;
    this.c1 = hex2rgb('#d9a441');
    this.c2 = hex2rgb('#f4d98b');
    this.t = 0;
    this.fill = .0;              // 0..1 liquid rising into the bottle
    this.glow = 0;
    this.effect = 'golden_particles';
    this.motes = [];
    this.bubbles = [];
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width || 320));
    const h = Math.max(1, Math.round(r.height || 460));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.W && h === this.H && dpr === this.dpr) return;
    this.W = w; this.H = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setPotion({ color, secondaryColor, visualEffect }) {
    this.c1 = hex2rgb(color);
    this.c2 = hex2rgb(secondaryColor || color);
    this.effect = visualEffect || 'golden_particles';
  }

  update(dt) {
    this.t += dt;
    const W = this.W, H = this.H;
    if (!W) return;
    const body = this.body();
    const e = EFFECTS[this.effect] || EFFECTS.golden_particles;

    // bubbles inside the liquid
    if (this.fill > .05 && Math.random() < dt * 26 * this.glow) {
      this.bubbles.push({
        x: body.x + rand(body.w * .16, body.w * .84),
        y: body.y + body.h * rand(.7, .95),
        r: rand(1, 3.4), vy: rand(-24, -8), life: 1, wob: rand(0, TAU),
      });
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt; b.wob += dt * 3; b.x += Math.sin(b.wob) * 8 * dt;
      b.life -= dt * .4;
      if (b.life <= 0 || b.y < body.y + body.h * .16) this.bubbles.splice(i, 1);
    }

    // motes escaping the cork
    if (this.glow > .15 && Math.random() < dt * 30 * this.glow) {
      this.motes.push({
        x: W / 2 + rand(-W * .16, W * .16),
        y: body.y - rand(0, 16),
        vx: rand(-14, 14), vy: rand(-e.rise * .8, -e.rise * .2),
        life: 1, decay: rand(.35, .8), size: rand(e.size[0], e.size[1]),
        ch: Math.random() < .5 ? pick(e.glyphs) : null, sway: rand(0, TAU),
      });
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.sway += dt * 2.2;
      m.x += (m.vx + Math.sin(m.sway) * 10) * dt;
      m.y += m.vy * dt; m.vy *= .994;
      m.life -= m.decay * dt;
      if (m.life <= 0) this.motes.splice(i, 1);
    }
  }

  /** bottle interior in CSS px — the liquid lives here */
  body() {
    const W = this.W, H = this.H;
    const w = Math.min(W * .46, H * .30);
    const h = Math.min(H * .46, W * .62);
    return { x: W / 2 - w / 2, y: H * .50 - h * .10, w, h };
  }

  draw() {
    const c = this.ctx, W = this.W, H = this.H;
    if (!W) return;
    c.clearRect(0, 0, W, H);
    const b = this.body();
    const cx = W / 2;
    const neckW = b.w * .34;
    const neckTop = b.y - b.h * .52;

    // ---- outer halo ----
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(cx, b.y + b.h * .42, 4, cx, b.y + b.h * .42, Math.max(b.w, b.h) * .95);
    halo.addColorStop(0, rgbs(mixc(this.c1, this.c2, .4), .34 * this.glow));
    halo.addColorStop(.4, rgbs(this.c1, .16 * this.glow));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';

    // ---- glass silhouette ----
    const glass = new Path2D();
    const r = b.w * .34;
    glass.moveTo(cx - neckW / 2, neckTop);
    glass.lineTo(cx - neckW / 2, b.y - r * .55);
    glass.bezierCurveTo(cx - neckW / 2, b.y - r * .1, b.x, b.y - r * .2, b.x, b.y + r);
    glass.lineTo(b.x, b.y + b.h - r);
    glass.bezierCurveTo(b.x, b.y + b.h, b.x + r * .4, b.y + b.h, b.x + r, b.y + b.h);
    glass.lineTo(b.x + b.w - r, b.y + b.h);
    glass.bezierCurveTo(b.x + b.w, b.y + b.h, b.x + b.w, b.y + b.h, b.x + b.w, b.y + b.h - r);
    glass.lineTo(b.x + b.w, b.y + r);
    glass.bezierCurveTo(b.x + b.w, b.y - r * .2, cx + neckW / 2, b.y - r * .1, cx + neckW / 2, b.y - r * .55);
    glass.lineTo(cx + neckW / 2, neckTop);
    glass.closePath();

    const glassG = c.createLinearGradient(b.x, 0, b.x + b.w, 0);
    glassG.addColorStop(0, 'rgba(150,190,215,.16)');
    glassG.addColorStop(.18, 'rgba(220,240,255,.07)');
    glassG.addColorStop(.5, 'rgba(255,255,255,.03)');
    glassG.addColorStop(.84, 'rgba(200,225,245,.10)');
    glassG.addColorStop(1, 'rgba(90,120,145,.20)');
    c.fillStyle = glassG;
    c.fill(glass);

    // ---- liquid ----
    const surfY = b.y + b.h - (b.h - b.h * .18) * this.fill;
    c.save();
    c.clip(glass);
    if (this.fill > .01) {
      const lg = c.createLinearGradient(0, surfY, 0, b.y + b.h);
      lg.addColorStop(0, rgbs(mixc(this.c1, this.c2, .55), .95));
      lg.addColorStop(.35, rgbs(this.c1, .93));
      lg.addColorStop(1, rgbs(mixc(this.c1, [6, 8, 16], .5), .96));
      c.fillStyle = lg;
      c.fillRect(b.x - 4, surfY, b.w + 8, b.h);
      // surface
      c.beginPath();
      c.ellipse(cx, surfY, b.w * .5 - 1, Math.max(3, b.w * .06), 0, 0, TAU);
      c.fillStyle = rgbs(mixc(this.c2, [255, 255, 255], .25), .85);
      c.fill();
      // bubbles
      for (const bb of this.bubbles) {
        c.globalAlpha = clamp(bb.life) * .8;
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = .8;
        c.beginPath(); c.arc(bb.x, bb.y, bb.r, 0, TAU); c.stroke();
      }
      c.globalAlpha = 1;
    }
    c.restore();

    // ---- glass highlights ----
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(210,235,255,.42)';
    c.stroke(glass);
    c.beginPath();
    c.moveTo(b.x + b.w * .16, b.y + b.h * .26);
    c.lineTo(b.x + b.w * .16, b.y + b.h * .78);
    c.strokeStyle = 'rgba(255,255,255,.32)';
    c.lineWidth = 2.4;
    c.stroke();
    c.beginPath();
    c.moveTo(cx - neckW / 2 + 2, neckTop + 4);
    c.lineTo(cx - neckW / 2 + 2, b.y - 12);
    c.strokeStyle = 'rgba(255,255,255,.28)';
    c.lineWidth = 1.6;
    c.stroke();

    // ---- cork ----
    c.fillStyle = '#6b4a2a';
    c.beginPath();
    c.roundRect(cx - neckW * .58, neckTop - 16, neckW * 1.16, 20, 3);
    c.fill();
    c.fillStyle = '#8a6338';
    c.beginPath();
    c.roundRect(cx - neckW * .58, neckTop - 16, neckW * 1.16, 5, 2);
    c.fill();

    // ---- escaping motes ----
    const e = EFFECTS[this.effect] || EFFECTS.golden_particles;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const m of this.motes) {
      c.globalAlpha = clamp(m.life) * .9;
      c.fillStyle = e.color;
      if (m.ch) {
        c.font = `${m.size * 6 + 6}px "Cinzel", serif`;
        c.fillText(m.ch, m.x, m.y);
      } else {
        c.beginPath(); c.arc(m.x, m.y, m.size * .8, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
}
