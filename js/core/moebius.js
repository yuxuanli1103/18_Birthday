/* moebius.js — the shared Möbius-band geometry.
   CH2 grows the band out of a character explosion; CH3 re-enters with the same
   band already turning, gone gold at the edges. Keeping the parametric surface
   in one place means the two chapters are literally the same object, not two
   look-alikes.

   The surface is the standard half-twisted strip:
      u ∈ [0, 2π)  walks the loop
      v ∈ [-w, +w] spans the band, rotated by u/2 — that half-turn is the twist
   Each particle is placed at (u, v), rotated about Y then tilted about X, and
   projected with a simple perspective divide. `depth` is handed back so the
   caller can fade and scale the far side; without that cue the twist reads as
   a flat ring seen at an angle. */
import { TAU, clamp, lerp, ease } from './utils.js';

export class MoebiusRing {
  constructor({
    radius = .285,        // × min(W,H)
    ribbon = .105,        // half-width of the band, × min(W,H)
    focal = 1.3,          // × min(W,H) — camera distance
    ry = 1.50,            // yaw: starts nearly edge-on, a line not a ring
    rx = -.60,            // pitch: a slight tilt so the seam is not horizontal
    revealTime = 4.2,     // seconds for the band to assemble
  } = {}) {
    this.radius = radius;
    this.ribbon = ribbon;
    this.focal = focal;
    this.ry = ry;
    this.rx = rx;
    this.spin = .02;
    this.reveal = 0;
    this.revealTime = revealTime;
    this.assembled = false;
  }

  /** freeze the band fully formed at the current orientation (CH3 re-entry) */
  assemble() {
    this.reveal = 1;
    this.assembled = true;
  }

  tick(dt, { advance = true } = {}) {
    if (this.reveal < 1) {
      this.reveal = clamp(this.reveal + dt / this.revealTime);
      this.spin = lerp(.02, this.spin > .02 ? this.spin : .26, this.reveal);
      if (this.reveal >= 1) this.assembled = true;
    }
    if (advance) this.ry += this.spin * dt;
  }

  /** place every particle's target on the band.
      items must expose bx/by (the point they fly in from) and are given
      tx/ty (target), depth (0..1, near=1) and blend (0..1, how far along the
      assemb'ly they are). */
  layout(items, W, H, { edge = 0 } = {}) {
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * this.radius;
    const ribbon = Math.min(W, H) * this.ribbon;
    const focal = Math.min(W, H) * this.focal;
    const cosRy = Math.cos(this.ry), sinRy = Math.sin(this.ry);
    const cosRx = Math.cos(this.rx), sinRx = Math.sin(this.rx);
    const mw = this.reveal;
    const n = Math.max(1, items.length);

    let i = 0;
    for (const p of items) {
      const u = (i / n) * TAU;
      // alternate faces, golden-ratio jitter across the width: a regular mesh
      // looks like a woven basket, not a band of loose letters.
      // `edge` pushes the sample out to the rim of the band — CH3's ancient
      // script is written along the edge, not across the face.
      const g = (i * .6180339887) % 1;
      const across = lerp(.12 + .88 * g, .55 + .45 * g, edge);
      const v = ((i & 1) ? 1 : -1) * across * ribbon;
      const hu = u * .5;
      const rad = R + v * Math.cos(hu);
      const x3 = rad * Math.cos(u);
      const y3 = rad * Math.sin(u);
      const z3 = v * Math.sin(hu);

      const x1 = x3 * cosRy + z3 * sinRy;
      const z1 = -x3 * sinRy + z3 * cosRy;
      const y1 = y3 * cosRx - z1 * sinRx;
      const z2 = y3 * sinRx + z1 * cosRx;

      const k = focal / (focal + z2);
      // stagger the arrival so the band grows from one seam around the loop
      const blend = ease.inOutCubic(clamp(mw * 1.5 - (i / n) * .55));
      p.tx = lerp(p.bx, cx + x1 * k, blend);
      p.ty = lerp(p.by, cy + y1 * k, blend);
      p.depth = clamp((k - .55) / .9);
      p.blend = blend;
      p.projK = k;
      i++;
    }
  }

  /** brightness multiplier for a particle that sits on the band */
  static shade(p) {
    return (.16 + .84 * p.depth) * (.28 + .72 * p.blend);
  }
}
