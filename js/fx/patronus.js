/* patronus.js — the Patronus is a Chinese dragon, built as a point cloud rather
   than an image: silver-blue mist first, then every particle finds its place on
   the silhouette. Silhouettes read better than filled shapes for a Patronus —
   the films draw them as light, not as fur — so most points sit along the
   spine, the limbs and the head, with a thin interior wash.

   Everything is authored in a normalised 0..1 box (y down) so the caller can
   scale it to any viewport. */

import { TAU, rand, lerp, clamp } from '../core/utils.js';

/* Catmull-Rom through control points, returning a dense polyline. */
function spline(ctrl, steps = 24, closed = false) {
  const p = closed ? [ctrl[ctrl.length - 1], ...ctrl, ctrl[0], ctrl[1]] : [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  const out = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push({
        x: .5 * ((2 * b.x) + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3),
        y: .5 * ((2 * b.y) + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3),
      });
    }
  }
  out.push({ ...p[p.length - 2] });
  return out;
}

/* a stroked curve with a soft cross-section: width at t=0..1 */
function stroke(ctrl, { width = .004, steps = 20, count = 200, taper = null, weight = 1, closed = false } = {}) {
  const line = spline(ctrl, steps, closed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1) * (line.length - 1);
    const k = Math.floor(u), f = u - k;
    const a = line[Math.min(k, line.length - 1)], b = line[Math.min(k + 1, line.length - 1)];
    const x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const t = count === 1 ? 0 : i / (count - 1);
    const w = taper ? width * taper(t) : width;
    // a few points across the stroke, biased to the edges so the outline stays
    // crisp even when the interior is sparse
    const spread = rand(-1, 1);
    const off = Math.sign(spread) * Math.pow(Math.abs(spread), .55) * w;
    out.push({ x: x + nx * off, y: y + ny * off, w: weight * (1 - .35 * Math.abs(spread)) });
  }
  return out;
}

/* fill between two offset curves (a ribbon) */
function ribbon(ctrl, { width = .02, steps = 26, count = 900, taper = null, weight = 1 } = {}) {
  const line = spline(ctrl, steps);
  const out = [];
  for (let i = 0; i < count; i++) {
    const u = Math.random() * (line.length - 1);
    const k = Math.floor(u), f = u - k;
    const a = line[k], b = line[Math.min(k + 1, line.length - 1)];
    const x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const t = k / (line.length - 1);
    const w = taper ? width * taper(t) : width;
    const s = (Math.random() + Math.random() - 1) * .82;
    out.push({ x: x + nx * s * w, y: y + ny * s * w, w: weight * (.4 + .6 * (1 - Math.abs(s))) });
  }
  return out;
}

const taperBoth = (a = .3, b = .5) => t => Math.sin(Math.PI * clamp(t)) ** .5 * lerp(1, .28, Math.max(0, (t - (1 - b)) / b)) * lerp(1, .55, Math.max(0, (a - t) / a));

/* ------------------------------------------------------------------ dragon */
/* A Chinese dragon: serpentine, no wings, four clawed limbs, antler horns,
   long whiskers, a dorsal mane of flame-like spikes. */
export function buildDragon() {
  const pts = [];

  // ---- body: a serpentine spine that rises and dips twice
  const spine = [
    { x: .035, y: .70 }, { x: .10, y: .60 }, { x: .17, y: .52 }, { x: .245, y: .55 },
    { x: .315, y: .665 }, { x: .39, y: .70 }, { x: .465, y: .635 }, { x: .525, y: .525 },
    { x: .60, y: .47 }, { x: .675, y: .475 }, { x: .735, y: .53 }, { x: .775, y: .60 },
  ];
  const bodyR = taperBoth();
  pts.push(...ribbon(spine, { width: .052, count: 1500, taper: t => lerp(.22, 1, Math.sin(Math.PI * Math.min(1, t * 1.08)) ** .7), weight: .82 }));
  // bright spine line: this is what the eye traces first
  pts.push(...stroke(spine, { width: .0035, count: 520, weight: 1 }));

  // ---- head: jaw, snout, brow
  const head = [
    { x: .752, y: .548 }, { x: .795, y: .528 }, { x: .835, y: .512 }, { x: .868, y: .516 },
    { x: .885, y: .535 }, { x: .868, y: .552 }, { x: .832, y: .558 }, { x: .795, y: .566 }, { x: .762, y: .585 },
  ];
  pts.push(...ribbon(head, { width: .026, count: 520, taper: () => .68, weight: .95 }));
  pts.push(...stroke(head, { width: .003, count: 300, weight: 1 }));
  // open jaw
  pts.push(...stroke([
    { x: .868, y: .535 }, { x: .905, y: .543 }, { x: .928, y: .560 }, { x: .912, y: .576 }, { x: .880, y: .575 },
  ], { width: .004, count: 120, weight: .95 }));
  // teeth: a couple of bright specks along the jaw
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    pts.push({ x: lerp(.878, .918, t) + rand(-.004, .004), y: lerp(.545, .566, t), w: 1 });
  }
  // eye: a small dense ring, the one place the mist is almost solid
  const eye = { x: .842, y: .533 };
  for (let i = 0; i < 46; i++) {
    const a = rand(0, TAU), r = rand(0, .0065);
    pts.push({ x: eye.x + Math.cos(a) * r, y: eye.y + Math.sin(a) * r * .8, w: 1 });
  }

  // ---- antler horns, swept back over the neck
  pts.push(...stroke([
    { x: .818, y: .512 }, { x: .800, y: .478 }, { x: .782, y: .448 }, { x: .752, y: .430 },
  ], { width: .0035, taper: t => lerp(.5, 1, t), count: 150, weight: .92 }));
  pts.push(...stroke([
    { x: .786, y: .452 }, { x: .806, y: .432 }, { x: .832, y: .424 },
  ], { width: .0028, taper: t => lerp(.6, 1, t), count: 80, weight: .82 }));
  pts.push(...stroke([
    { x: .757, y: .432 }, { x: .762, y: .408 }, { x: .782, y: .393 },
  ], { width: .0026, taper: t => lerp(.6, 1, t), count: 70, weight: .8 }));

  // ---- whiskers: two long ribbons that trail forward
  pts.push(...stroke([
    { x: .880, y: .552 }, { x: .940, y: .575 }, { x: .978, y: .640 }, { x: .952, y: .700 }, { x: .900, y: .712 },
  ], { width: .0035, taper: t => lerp(1, .25, t), count: 260, weight: .9 }));
  pts.push(...stroke([
    { x: .874, y: .566 }, { x: .925, y: .612 }, { x: .948, y: .672 }, { x: .912, y: .706 },
  ], { width: .0028, taper: t => lerp(1, .25, t), count: 200, weight: .82 }));

  // ---- dorsal mane: flame-like spikes along the top of the spine
  const maneLine = spline(spine, 22);
  for (let i = 6; i < maneLine.length - 8; i++) {
    if (i % 3) continue;
    const a = maneLine[i], b = maneLine[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = dy / len, ny = -dx / len;              // up-ish normal
    if (ny > 0) { nx = -nx; ny = -ny; }
    const h = .030 + Math.sin(i * .7) * .012;
    const tipX = a.x + nx * h + dx / len * h * .5 * Math.sin(i * .9);
    const tipY = a.y + ny * h + dy / len * h * .5 * Math.sin(i * .9);
    pts.push(...stroke([
      { x: a.x - nx * .012, y: a.y - ny * .012 }, { x: a.x + nx * h * .55, y: a.y + ny * h * .55 }, { x: tipX, y: tipY },
    ], { width: .0038, taper: t => lerp(1, .05, t), count: 46, weight: .7 }));
  }

  // ---- four limbs, each with three claw strokes
  const limb = (hip, knee, ankle, dir) => {
    pts.push(...stroke([hip, knee, ankle], { width: .011, taper: t => lerp(1, .55, t), count: 140, weight: .88 }));
    const toes = [-.34, 0, .34];
    for (const a of toes) {
      const ang = dir + a;
      pts.push(...stroke([
        ankle,
        { x: ankle.x + Math.cos(ang) * .032, y: ankle.y + Math.sin(ang) * .032 },
        { x: ankle.x + Math.cos(ang + .5 * dir) * .050, y: ankle.y + Math.sin(ang + .5 * dir) * .050 },
      ], { width: .0032, taper: t => lerp(1, .1, t), count: 54, weight: .78 }));
    }
  };
  limb({ x: .30, y: .645 }, { x: .272, y: .720 }, { x: .285, y: .792 }, 1.15);
  limb({ x: .44, y: .640 }, { x: .455, y: .726 }, { x: .432, y: .800 }, 1.85);
  limb({ x: .615, y: .500 }, { x: .600, y: .428 }, { x: .622, y: .362 }, -1.20);
  limb({ x: .716, y: .505 }, { x: .742, y: .436 }, { x: .728, y: .372 }, -1.95);

  // ---- tail: a long tapering flourish
  pts.push(...stroke([
    { x: .06, y: .712 }, { x: .022, y: .760 }, { x: .010, y: .820 }, { x: .034, y: .868 }, { x: .078, y: .880 },
  ], { width: .012, taper: t => lerp(1, .12, t), count: 240, weight: .85 }));
  pts.push(...stroke([
    { x: .012, y: .800 }, { x: .046, y: .842 }, { x: .104, y: .858 },
  ], { width: .0026, taper: t => lerp(1, .2, t), count: 90, weight: .6 }));

  // ---- an interior wash, sparse and dim, so the shape reads as mist not line
  for (let i = 0; i < 520; i++) {
    const u = Math.random() * (spine.length - 1.001);
    const k = Math.floor(u), f = u - k;
    const a = spine[k], b = spine[k + 1];
    const x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f);
    const ang = rand(0, TAU), r = Math.sqrt(Math.random()) * .030;
    pts.push({ x: x + Math.cos(ang) * r, y: y + Math.sin(ang) * r, w: rand(.18, .38) });
  }

  return pts;
}

/* ------------------------------------------------------------------- stag */
/* A stag in profile, facing left: antlers are most of the silhouette, so they
   get the densest strokes. */
export function buildStag() {
  const pts = [];

  // body: one ribbon along the back, then the belly line
  pts.push(...ribbon([
    { x: .775, y: .515 }, { x: .690, y: .495 }, { x: .590, y: .500 },
    { x: .490, y: .515 }, { x: .420, y: .530 },
  ], { width: .072, count: 1100, taper: t => lerp(.55, 1, Math.sin(Math.PI * Math.min(1, t * 1.05)) ** .6), weight: .8 }));
  pts.push(...stroke([
    { x: .780, y: .470 }, { x: .680, y: .452 }, { x: .560, y: .452 }, { x: .455, y: .470 }, { x: .410, y: .492 },
  ], { width: .0035, count: 360, weight: 1 }));
  pts.push(...stroke([
    { x: .430, y: .610 }, { x: .530, y: .635 }, { x: .650, y: .620 }, { x: .740, y: .575 },
  ], { width: .0032, count: 280, weight: .92 }));

  // neck and head
  pts.push(...stroke([
    { x: .425, y: .500 }, { x: .390, y: .440 }, { x: .355, y: .375 }, { x: .325, y: .330 },
  ], { width: .028, taper: t => lerp(1, .6, t), count: 220, weight: .9 }));
  pts.push(...stroke([
    { x: .335, y: .318 }, { x: .300, y: .305 }, { x: .262, y: .310 }, { x: .232, y: .325 },
  ], { width: .020, taper: t => lerp(1, .55, t), count: 160, weight: .92 }));
  pts.push(...stroke([
    { x: .236, y: .330 }, { x: .210, y: .345 }, { x: .196, y: .358 },
  ], { width: .010, taper: t => lerp(1, .4, t), count: 90, weight: .85 }));
  // ears
  pts.push(...stroke([{ x: .318, y: .306 }, { x: .330, y: .282 }, { x: .352, y: .300 }], { width: .006, count: 60, weight: .8 }));
  pts.push(...stroke([{ x: .300, y: .300 }, { x: .286, y: .276 }, { x: .310, y: .288 }], { width: .005, count: 50, weight: .75 }));

  // antlers: two beams with tines, the tallest thing on the figure
  pts.push(...stroke([
    { x: .322, y: .292 }, { x: .330, y: .235 }, { x: .352, y: .185 }, { x: .392, y: .145 }, { x: .442, y: .128 },
  ], { width: .0045, taper: t => lerp(1, .35, t), count: 240, weight: .95 }));
  pts.push(...stroke([{ x: .335, y: .228 }, { x: .302, y: .196 }, { x: .292, y: .160 }], { width: .0035, taper: t => lerp(1, .3, t), count: 100, weight: .88 }));
  pts.push(...stroke([{ x: .352, y: .185 }, { x: .322, y: .150 }, { x: .330, y: .116 }], { width: .0033, taper: t => lerp(1, .3, t), count: 90, weight: .86 }));
  pts.push(...stroke([{ x: .392, y: .145 }, { x: .382, y: .104 }, { x: .404, y: .076 }], { width: .0032, taper: t => lerp(1, .3, t), count: 90, weight: .86 }));
  pts.push(...stroke([{ x: .300, y: .294 }, { x: .288, y: .250 }, { x: .262, y: .222 }], { width: .0035, taper: t => lerp(1, .3, t), count: 100, weight: .88 }));
  pts.push(...stroke([{ x: .288, y: .250 }, { x: .252, y: .240 }], { width: .0028, count: 50, weight: .8 }));

  // four legs
  const leg = (x0, y0, x1, y1, x2, y2, w = .008) => {
    pts.push(...stroke([{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x2, y: y2 }], { width: w, taper: t => lerp(1, .45, t), count: 130, weight: .86 }));
  };
  leg(.445, .585, .438, .720, .432, .862);
  leg(.478, .600, .486, .735, .480, .868);
  leg(.680, .590, .694, .725, .700, .858);
  leg(.712, .580, .736, .715, .748, .852);

  // short tail
  pts.push(...stroke([{ x: .782, y: .505 }, { x: .820, y: .480 }, { x: .850, y: .462 }], { width: .006, taper: t => lerp(1, .25, t), count: 70, weight: .78 }));

  // sparse interior so it reads as mist, not wireframe
  for (let i = 0; i < 380; i++) {
    const x = rand(.42, .78), y = rand(.47, .63);
    if (((x - .60) / .19) ** 2 + ((y - .55) / .085) ** 2 > 1) continue;
    pts.push({ x, y, w: rand(.16, .34) });
  }

  return { pts, eye: { x: .268, y: .318 } };
}

/* ---------------------------------------------------------------- phoenix */
/* A phoenix front-on, wings raised, tail falling. Everything is symmetric
   about x = .5 except the beak, which turns the figure slightly. */
export function buildPhoenix() {
  const pts = [];

  // body
  pts.push(...ribbon([
    { x: .500, y: .445 }, { x: .497, y: .530 }, { x: .500, y: .620 }, { x: .505, y: .700 },
  ], { width: .055, count: 700, taper: t => lerp(.55, 1, Math.sin(Math.PI * Math.min(1, t * 1.1)) ** .5), weight: .82 }));
  pts.push(...stroke([
    { x: .500, y: .430 }, { x: .500, y: .540 }, { x: .500, y: .660 }, { x: .505, y: .740 },
  ], { width: .003, count: 260, weight: 1 }));

  // head + beak + crest
  const hx = .500, hy = .360;
  for (let i = 0; i < 120; i++) {
    const a = rand(0, TAU), r = rand(0, .030);
    pts.push({ x: hx + Math.cos(a) * r, y: hy + Math.sin(a) * r * 1.1, w: .9 });
  }
  pts.push(...stroke([{ x: hx + .026, y: hy }, { x: hx + .058, y: hy + .012 }, { x: hx + .070, y: hy + .026 }], { width: .009, taper: t => lerp(1, .2, t), count: 70, weight: .95 }));
  pts.push(...stroke([{ x: hx - .004, y: hy - .026 }, { x: hx - .012, y: hy - .062 }, { x: hx + .006, y: hy - .088 }], { width: .004, taper: t => lerp(1, .2, t), count: 60, weight: .85 }));
  pts.push(...stroke([{ x: hx + .010, y: hy - .026 }, { x: hx + .024, y: hy - .058 }, { x: hx + .044, y: hy - .078 }], { width: .0035, taper: t => lerp(1, .2, t), count: 55, weight: .82 }));

  // wings: an upper arc and a fan of primaries, mirrored
  const wing = (dir) => {
    const S = (x, y) => ({ x: .5 + dir * x, y });
    // leading edge
    pts.push(...stroke([
      S(.028, .470), S(.060, .390), S(.130, .320), S(.230, .270), S(.340, .240), S(.430, .228),
    ], { width: .010, taper: t => lerp(1, .4, t), count: 300, weight: .92 }));
    // primaries: long feathers fanning down-out
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const root = { x: .5 + dir * lerp(.115, .400, t), y: lerp(.300, .232, t) };
      const tip = { x: .5 + dir * lerp(.070, .470, t) + dir * .015, y: lerp(.560, .330, t) };
      const mid = { x: (root.x + tip.x) / 2 + dir * .012, y: (root.y + tip.y) / 2 + .03 };
      pts.push(...stroke([root, mid, tip], { width: .0045, taper: u => lerp(1, .15, u), count: 110, weight: .8 }));
    }
    // secondary wash
    for (let i = 0; i < 220; i++) {
      const u = Math.random(), v = Math.random();
      const x = .5 + dir * lerp(.08, .42, u) * (1 - .25 * v);
      const y = lerp(.250, .520, v) + u * .02;
      pts.push({ x, y, w: rand(.16, .34) });
    }
  };
  wing(-1); wing(1);

  // tail: three long falling plumes
  const plume = (dx, len) => {
    pts.push(...stroke([
      { x: .5 + dx * .2, y: .700 }, { x: .5 + dx, y: .780 }, { x: .5 + dx * 1.25, y: .880 }, { x: .5 + dx * 1.1, y: len },
    ], { width: .006, taper: t => lerp(1, .1, t), count: 200, weight: .85 }));
  };
  plume(-.075, .965); plume(.0, .985); plume(.075, .965);

  // interior wash
  for (let i = 0; i < 300; i++) {
    const x = rand(.455, .545), y = rand(.430, .710);
    pts.push({ x, y, w: rand(.16, .32) });
  }

  return { pts, eye: { x: .520, y: .352 } };
}

/* ------------------------------------------------------------------- wolf */
/* A wolf in profile, facing left, low and forward — the stance of a runner. */
export function buildWolf() {
  const pts = [];

  // body
  pts.push(...ribbon([
    { x: .795, y: .545 }, { x: .700, y: .525 }, { x: .590, y: .528 }, { x: .480, y: .545 }, { x: .410, y: .560 },
  ], { width: .058, count: 900, taper: t => lerp(.5, 1, Math.sin(Math.PI * Math.min(1, t * 1.06)) ** .6), weight: .82 }));
  pts.push(...stroke([
    { x: .800, y: .505 }, { x: .690, y: .490 }, { x: .570, y: .495 }, { x: .450, y: .515 }, { x: .405, y: .535 },
  ], { width: .0034, count: 300, weight: 1 }));
  pts.push(...stroke([
    { x: .425, y: .625 }, { x: .520, y: .648 }, { x: .640, y: .640 }, { x: .760, y: .600 },
  ], { width: .0032, count: 250, weight: .9 }));

  // neck and head
  pts.push(...stroke([
    { x: .420, y: .545 }, { x: .390, y: .470 }, { x: .352, y: .412 }, { x: .322, y: .388 },
  ], { width: .026, taper: t => lerp(1, .72, t), count: 200, weight: .9 }));
  pts.push(...stroke([
    { x: .330, y: .380 }, { x: .296, y: .372 }, { x: .258, y: .386 }, { x: .222, y: .404 }, { x: .190, y: .418 },
  ], { width: .019, taper: t => lerp(1, .4, t), count: 180, weight: .92 }));
  // muzzle line + jaw
  pts.push(...stroke([{ x: .196, y: .430 }, { x: .228, y: .438 }, { x: .272, y: .428 }], { width: .005, count: 80, weight: .85 }));
  // ears
  pts.push(...stroke([{ x: .330, y: .376 }, { x: .338, y: .332 }, { x: .360, y: .366 }], { width: .007, count: 70, weight: .86 }));
  pts.push(...stroke([{ x: .306, y: .376 }, { x: .300, y: .336 }, { x: .322, y: .362 }], { width: .006, count: 60, weight: .82 }));

  // legs: forelegs forward, hind legs gathering
  const leg = (x0, y0, x1, y1, x2, y2, w = .0085) => {
    pts.push(...stroke([{ x: x0, y: y0 }, { x: x1, y: y1 }, { x: x2, y: y2 }], { width: w, taper: t => lerp(1, .5, t), count: 130, weight: .86 }));
  };
  leg(.445, .600, .432, .725, .425, .858);
  leg(.480, .615, .492, .740, .488, .868);
  leg(.665, .605, .650, .730, .642, .860);
  leg(.710, .595, .730, .715, .742, .852);
  // paws
  for (const [x, y] of [[.425, .862], [.488, .872], [.642, .864], [.742, .856]]) {
    pts.push(...stroke([{ x: x - .016, y: y + .004 }, { x, y }, { x: x + .020, y: y + .002 }], { width: .004, count: 34, weight: .8 }));
  }

  // tail: heavy, sweeping up and back
  pts.push(...ribbon([
    { x: .790, y: .520 }, { x: .840, y: .500 }, { x: .880, y: .462 }, { x: .905, y: .418 },
  ], { width: .028, count: 320, taper: t => lerp(1, .35, t), weight: .78 }));

  // ruff at the chest
  for (let i = 0; i < 90; i++) {
    const t = Math.random();
    pts.push({ x: .418 + rand(-.012, .012) - t * .01, y: lerp(.500, .610, t) + rand(-.008, .008), w: rand(.3, .7) });
  }

  // interior wash
  for (let i = 0; i < 340; i++) {
    const x = rand(.42, .79), y = rand(.505, .615);
    if (((x - .60) / .18) ** 2 + ((y - .555) / .055) ** 2 > 1) continue;
    pts.push({ x, y, w: rand(.16, .34) });
  }

  return { pts, eye: { x: .252, y: .398 } };
}

/** The Patronus builder for a profile's chosen animal. Each returns
    { pts, eye } — the eye is the one point the mist resolves fully. */
export function buildPatronus(kind = 'dragon') {
  switch (kind) {
    case 'stag': return buildStag();
    case 'phoenix': return buildPhoenix();
    case 'wolf': return buildWolf();
    case 'dragon':
    default: return { pts: buildDragon(), eye: { x: .842, y: .533 } };
  }
}

/** Fit a normalised point set into a viewport box, returning screen points. */
export function fitPoints(pts, { cx, cy, w, h, scale = 1 }) {
  // authored box is wider than tall (roughly 1 × .55), centred at (.47,.62)
  const sx = w * scale, sy = h * scale;
  const ox = .47, oy = .62;
  return pts.map(p => ({ x: cx + (p.x - ox) * sx, y: cy + (p.y - oy) * sy, w: p.w }));
}
