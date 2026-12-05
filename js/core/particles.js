/* particles.js — the single unified particle system.
   The document explicitly asks for one Particle class reused by every effect:
   Möbius shell, Patronus mist, code rain, fireworks, text assembly.
   Fields are plain numbers so thousands of particles stay cheap. */
import { TAU, rand, clamp, lerp } from './utils.js';

export class Particle {
  constructor(x = 0, y = 0, opts = {}) {
    this.x = x; this.y = y;
    this.vx = opts.vx ?? 0;
    this.vy = opts.vy ?? 0;
    this.ax = opts.ax ?? 0;
    this.ay = opts.ay ?? 0.12;
    this.color = opts.color ?? '#ffffff';
    this.alpha = opts.alpha ?? 1;
    this.life = opts.life ?? 1;         // 0..1 remaining
    this.decay = opts.decay ?? 0;       // life lost per second
    this.size = opts.size ?? 2;
    this.drag = opts.drag ?? 0;         // 0..1 velocity retention per second
    this.glow = opts.glow ?? 0;
    this.char = opts.char ?? null;
    this.font = opts.font ?? '12px monospace';
    this.rot = opts.rot ?? 0;
    this.spin = opts.spin ?? 0;
    // target-seeking (text assembly)
    this.tx = opts.tx ?? null;
    this.ty = opts.ty ?? null;
    this.seek = opts.seek ?? 0;         // 0..1 attraction strength
    this.ease = opts.ease ?? 5.5;       // spring-ish factor
    this.mode = opts.mode ?? 'free';
    this.extra = opts.extra ?? null;
  }

  update(dt) {
    if (this.mode === 'seek' && this.tx != null) {
      // critically-damped spring: settles instead of orbiting the target.
      // w = ease (angular frequency); damping = 2w is the no-overshoot case.
      const w = this.ease, step = dt > .05 ? .05 : dt;
      this.vx += ((this.tx - this.x) * w * w - 2 * w * this.vx) * step;
      this.vy += ((this.ty - this.y) * w * w - 2 * w * this.vy) * step;
    }
    this.vx += this.ax * dt;
    this.vy += this.ay * dt;
    if (this.drag) {
      const d = Math.pow(1 - this.drag, dt);
      this.vx *= d; this.vy *= d;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.rot += this.spin * dt;
    if (this.decay) {
      this.life -= this.decay * dt;
      this.alpha = clamp(this.life);
    }
  }

  get alive() { return this.life > 0; }
}

/** A pool/collection with helper behaviours used across chapters. */
export class ParticleField {
  constructor(cap = 6000) {
    this.items = [];
    this.cap = cap;
    this.born = 0;
  }
  get length() { return this.items.length; }
  clear() { this.items.length = 0; }
  push(p) { if (this.items.length < this.cap) { this.items.push(p); return p; } return null; }

  update(dt) {
    const arr = this.items;
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      p.update(dt);
      if (p.life > 0) arr[w++] = p;
    }
    arr.length = w;
  }

  draw(ctx, { glow = false } = {}) {
    // batch by alpha bucket to reduce state changes
    ctx.save();
    for (const p of this.items) {
      if (p.alpha <= .004) continue;
      ctx.globalAlpha = p.alpha;
      if (p.char) {
        ctx.fillStyle = p.color;
        ctx.font = p.font;
        if (p.rot) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillText(p.char, 0, 0); ctx.restore(); }
        else ctx.fillText(p.char, p.x, p.y);
      } else {
        if (glow && p.glow) { ctx.shadowBlur = p.glow; ctx.shadowColor = p.color; }
        ctx.fillStyle = p.color;
        const s = p.size;
        if (s <= 1.4) { ctx.fillRect(p.x, p.y, s, s); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, s * .5, 0, TAU); ctx.fill(); }
        if (glow && p.glow) ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
  }
}

/* ---------- designers ---------- */

/** spawn `n` particles across the viewport for ambient drift */
export function ambient(field, w, h, n = 80, opts = {}) {
  for (let i = 0; i < n; i++) field.push(new Particle(rand(0, w), rand(0, h), {
    vx: rand(-6, 6), vy: rand(-14, -2), ax: 0, ay: 0,
    size: rand(.5, 1.9), color: opts.color || '#e8dcc0',
    alpha: rand(.15, .7), life: 1, decay: rand(.01, .05),
    glow: opts.glow ?? 6,
  }));
}

/** burst of particles from a point */
export function burst(field, x, y, n, opts = {}) {
  const { speed = 180, spread = TAU, dir = 0, ...rest } = opts;
  for (let i = 0; i < n; i++) {
    const a = dir + rand(-spread / 2, spread / 2);
    const s = speed * rand(.25, 1);
    field.push(new Particle(x, y, {
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      ax: 0, ay: rest.ay ?? 40,
      size: rand(.6, 2.4), color: rest.color || '#f4d98b',
      life: 1, decay: rand(.35, .9), drag: .25, glow: rest.glow ?? 8,
      ...rest,
    }));
  }
}

/** ring of particles (used for shockwaves / seals) */
export function ring(field, x, y, r, n, opts = {}) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (opts.jitter ? rand(-.05, .05) : 0);
    const rr = r * (opts.spread ? rand(.94, 1.06) : 1);
    field.push(new Particle(x + Math.cos(a) * rr, y + Math.sin(a) * rr, {
      vx: Math.cos(a) * (opts.speed ?? 30), vy: Math.sin(a) * (opts.speed ?? 30),
      ay: 0, size: opts.size ?? 1.4, color: opts.color || '#f4d98b',
      life: 1, decay: opts.decay ?? .5, glow: opts.glow ?? 10,
    }));
  }
}
