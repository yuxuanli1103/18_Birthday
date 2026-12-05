/* ch3-ministry.js — CHAPTER 03 · THE MINISTRY OF MAGIC
   The Möbius band from CH2 is still turning when this chapter opens: the same
   letters, the same half-twist, now cooling from green code into blue and then
   into gold. Something the system cannot classify is leaking through it. The
   band lets go of its letters, the letters become dust, the dust becomes a
   parchment, and the parchment turns out to be a contract — written by an
   invisible quill, signed by a signature that flies in, and sealed with wax
   that drips onto the page from above it.

   The document is one continuous sheet, not a slideshow of cards: sections are
   separated by rules and ornaments the way a real illuminated certificate
   separates its clauses. */
import { Chapter } from '../core/chapter.js';
import { Particle, ParticleField } from '../core/particles.js';
import { MoebiusRing } from '../core/moebius.js';
import { el, clamp, lerp, rand, ease, TAU, pick } from '../core/utils.js';
import { CH3, PROFILE } from '../data/content.js';
import { ministryCrest, waxSeal } from '../fx/crest.js';
import { houseCrest, elderWand } from '../fx/emblem.js';
import { inkWrite, livingPortrait } from '../fx/ink.js';
import { buildPatronus } from '../fx/patronus.js';

const MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/* the band's palette across the chapter */
const CODE_HEX = ['#5aa9d6', '#7fc4e8', '#9fd7ff', '#4f8fbf', '#cfe9ff'];
const GOLD_HEX = ['#f4d98b', '#e2b45c', '#d9a441', '#ffefc0', '#c99a3e'];
const SCRIPT_HEX = ['#ffeec4', '#ffe6ab', '#f8dda0', '#fff6dc'];
const CODE_CHARS = ['0', '1', '{', '}', '[', ']', '<', '>', '/', '·', '×', '∴', '01', '10', '11'];
const RUNES = [...'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟⲀⲂⲄⲆⲈⲊⲌⲎⲐⲒⲔⲖⲘⲚⲜⲞⲢⲤⲦⲨⲰⲬⲮ'];

const CORNER = (cls) => `<svg class="doc-corner ${cls}" viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="1">
  <path d="M4 4 H30 M4 4 V30" stroke-width="1.6"/>
  <path d="M10 10 H24 M10 10 V24" stroke-width=".7" opacity=".7"/>
  <path d="M4 40 C 18 40 40 18 40 4" stroke-width=".6" opacity=".5"/>
  <path d="M30 4 C 34 12 40 12 44 8 C 40 16 34 18 30 14" stroke-width=".9" opacity=".8"/>
  <circle cx="15" cy="15" r="1.6" fill="currentColor" stroke="none"/>
  <path d="M36 36 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z" fill="currentColor" stroke="none" opacity=".55"/>
</svg>`;

const RULE = `<div class="doc-sep"><i></i><em>✦</em><i></i></div>`;

/* --------------------------------------------------------------- colour --- */
const toRgb = (h) => {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class MinistryChapter extends Chapter {
  constructor(o) {
    super(o);
    this.mood = 'moebius';
    this.ring = new MoebiusRing({ radius: .285, ribbon: .105, focal: 1.3, ry: 1.50, rx: -.60 });
    this.ring.assemble();
    this.field = new ParticleField(4200);
    this.band = [];              // letters of the code, in loop order
    this.runes = [];             // the older script, on the rim
    this.mode = 'ring';          // ring → dust → mist → gone
    this.goldT = 0;
    this.mistT = 0;
    this.alphaMul = 1;
    this.goldKey = -1;
    this._inkStop = null;
    this._portraitStop = null;
    this._patronusStop = null;
  }

  /* ------------------------------------------------------------------ build */

  build() {
    this.el.classList.add('ch-ministry');

    this.bgLayer = this.layer('bg', { z: 1 });
    this.fxLayer = this.layer('fx', { z: 2, alpha: true });

    this.intro = el('div', 'mo-intro');
    this.energy = el('div', 'mo-energy');
    this.intro.appendChild(this.energy);
    this.el.appendChild(this.intro);

    this.spark = el('div', 'mo-spark');
    this.el.appendChild(this.spark);

    /* --- the document ---------------------------------------------------- */
    this.stage = el('div', 'mo-stage');
    this.scroll = el('div', 'mo-scroll');
    this.wrap = el('div', 'parch-wrap');
    this.roll = el('div', 'parch-roll');
    this.sheet = el('div', 'parchment');
    this.sheet.innerHTML = `
      <div class="parch-sheen"></div>
      <div class="doc-frame">
        ${CORNER('tl')}${CORNER('tr')}${CORNER('bl')}${CORNER('br')}
      </div>
      <div class="doc-masthead">
        <span class="mo-crest">${ministryCrest({ size: 92, stroke: 'currentColor' })}</span>
        <div class="doc-eyebrow">${CH3.ministry}</div>
        <h1 class="doc-h1">MINISTRY OF MAGIC</h1>
        <div class="doc-h1 cn">魔法部 · 官方正式文书</div>
        <div class="doc-rule"><i></i><em>OFFICIAL CORRESPONDENCE</em><i></i></div>
      </div>
      <div class="doc-body"></div>
    `;
    this.wrap.appendChild(this.roll);
    this.wrap.appendChild(this.sheet);
    this.scroll.appendChild(this.wrap);
    this.stage.appendChild(this.scroll);
    this.el.appendChild(this.stage);
    this.body = this.sheet.querySelector('.doc-body');

    this.frame(dt => this.tick(dt));

    this.engine.onResize(() => {
      if (!this.el.classList.contains('is-active')) return;
      if (this.mode === 'ring' && this.band.length) this.place(this.band, this.fxLayer.w, this.fxLayer.h);
    });

    // detect a reader who has taken over the scrollbar, so the document stops
    // gently dragging them down. A smooth programmatic scroll emits a burst of
    // scroll events, so ignore everything inside the window we started it.
    this.scroll.addEventListener('scroll', () => {
      if (performance.now() < (this._progUntil || 0)) return;
      if (this.stage.classList.contains('live')) this._userScrolled = true;
    }, { passive: true });
  }

  /* ---------------------------------------------------------- the band ---- */

  seedRing() {
    const W = this.fxLayer.w || innerWidth;
    const H = this.fxLayer.h || innerHeight;
    this.field.clear();
    this.band = [];
    this.runes = [];

    /* The ribbon is a *surface*, not an orbit. `u` walks the loop; `v` spans the
       width, and the half-turn is applied to v — which is what makes the band
       one-sided rather than a ring of letters. Building it this way means the
       glyphs actually cover the strip, so at depth it reads as woven text. */
    const n = 2400;
    this.cell = Math.max(8, Math.min(W, H) / 96);
    const font = `${this.cell.toFixed(1)}px ${MONO}`;

    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = Math.min(W, H) * rand(.16, .46);
      const p = new Particle(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * .62, {
        size: this.cell,
        color: pick(CODE_HEX),
        alpha: rand(.5, 1),
        life: 1, decay: 0,
        char: pick(CODE_CHARS),
        font,
        mode: 'seek', ease: rand(2.4, 4.0), drag: .12,
      });
      // fractional lattice over (u, v): many rows across the width, so the
      // strip fills in instead of showing a single dotted line
      const u = ((i % 240) / 240) * TAU;
      const row = ((i / 240) | 0) / 10;              // 10 rows across
      p.u = u + rand(-.004, .004);
      p.v = (row * 2 - .92) + rand(-.045, .045);
      p.face = (i & 1) ? 1 : -1;
      p.idx = i;
      p.c0 = toRgb(p.color);
      p.c1 = toRgb(pick(GOLD_HEX));
      p.gold = 0;
      p.bandMember = true;
      p.depth = 1;
      this.band.push(p);
      this.field.push(p);
    }

    /* The ancient script: the rim of a Möbius band is one closed curve twice as
       long as the loop, so these walk u over two full turns and flip sides at
       the halfway point — literally along the edge. */
    const rn = 620;
    for (let i = 0; i < rn; i++) {
      const s = i / rn;
      const p = new Particle(0, 0, {
        size: rand(.85, 1.15) * this.cell * 1.35,
        color: pick(SCRIPT_HEX),
        alpha: 0,
        life: 1, decay: 0,
        char: pick(RUNES),
        font: `${(this.cell * 1.35).toFixed(1)}px ${MONO}`,
        mode: 'seek', ease: rand(2.2, 3.4),
      });
      p.u = s * TAU * 2;
      p.v = s < .5 ? 1 : -1;
      p.edge = true;
      p.runed = true;
      p.wake = 0;
      p.depth = .7;
      this.runes.push(p);
      this.field.push(p);
    }

    this.place(this.band, W, H);
    this.placeRuned(W, H);
    // snap: no fly-in, the band already exists
    for (const p of this.field.items) { p.x = p.tx; p.y = p.ty; p.vx = 0; p.vy = 0; }
  }

  /** project one point of the band's parametric surface to the screen */
  project(u, v, W, H, out) {
    const R = Math.min(W, H) * this.ring.radius;
    const ribbon = Math.min(W, H) * this.ring.ribbon;
    const focal = Math.min(W, H) * this.ring.focal;
    const hu = u * .5;
    const rv = v * ribbon;
    // distance from the axis before the twist
    const rad = R + rv * Math.cos(hu);
    const x3 = rad * Math.cos(u);
    const y3 = rad * Math.sin(u);
    const z3 = rv * Math.sin(hu);

    const cosRy = Math.cos(this.ring.ry), sinRy = Math.sin(this.ring.ry);
    const cosRx = Math.cos(this.ring.rx), sinRx = Math.sin(this.ring.rx);
    const x1 = x3 * cosRy + z3 * sinRy;
    const z1 = -x3 * sinRy + z3 * cosRy;
    const y1 = y3 * cosRx - z1 * sinRx;
    const z2 = y3 * sinRx + z1 * cosRx;

    const k = focal / (focal + z2);
    out.x = W / 2 + x1 * k;
    out.y = H / 2 + y1 * k;
    out.k = k;
    out.depth = clamp((k - this.kMin) / (this.kMax - this.kMin));
    return out;
  }

  place(items, W, H) {
    if (!W || !H) return;
    // the projection's depth range depends on the camera; measure it so the
    // near/far shading brackets the actual band instead of a guessed constant
    const focal = Math.min(W, H) * this.ring.focal;
    const R = Math.min(W, H) * this.ring.radius;
    this.kMin = focal / (focal + R * .62);
    this.kMax = focal / (focal - R * .62);
    const o = { x: 0, y: 0, k: 1, depth: .5 };
    for (const p of items) {
      this.project(p.u, p.v, W, H, o);
      p.tx = o.x;
      p.ty = o.y;
      p.depth = o.depth;
      p.scale = .74 + .42 * p.depth;
    }
  }

  /** the script is pinned to the rim, but projects with the same surface maths */
  placeRuned(W, H) {
    this.place(this.runes, W, H);
  }

  tick(dt) {
    const L = this.fxLayer;
    if (!L.w) return;
    this.ring.tick(dt);
    const W = L.w, H = L.h, cx = W / 2, cy = H / 2;

    /* background: the void, warming as the gold takes over */
    const bg = this.bgLayer.ctx;
    const warm = this.goldT;
    const grd = bg.createRadialGradient(cx, cy * .94, 0, cx, cy, Math.max(W, H) * .74);
    grd.addColorStop(0, `rgb(${(18 + 44 * warm) | 0},${(16 + 32 * warm) | 0},${(28 + 10 * warm) | 0})`);
    grd.addColorStop(.6, `rgb(${(7 + 13 * warm) | 0},${(7 + 10 * warm) | 0},${(13 + 4 * warm) | 0})`);
    grd.addColorStop(1, '#030305');
    bg.fillStyle = grd;
    bg.fillRect(0, 0, W, H);

    const g = L.ctx;
    L.clear();
    if (!this.field.items.length) return;

    if (this.mode === 'ring') {
      this.place(this.band, W, H);
      this.placeRuned(W, H);
    }

    // rebuild the gold blends only when the tint actually moves
    const key = Math.round(this.goldT * 24);
    if (key !== this.goldKey) {
      this.goldKey = key;
      const kt = key / 24;
      for (const p of this.band) {
        // a wave of gold rolls around the loop instead of a flat tint
        const ang = (p.idx / 2400) * TAU;
        const wave = .5 + .5 * Math.sin(ang * 2 - kt * 9);
        const amt = clamp(kt * (.45 + .85 * wave));
        p.gold = amt;
        p._cs = css(mixRgb(p.c0, p.c1, amt));
      }
    }

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const alphaMul = this.alphaMul * (1 - this.mistT);

    for (const p of this.field.items) {
      if (p.runed) {
        const a = p.wake * (.42 + .58 * p.depth);
        if (a < .012) continue;
        g.globalAlpha = clamp(a * alphaMul);
        g.fillStyle = p.color;
        g.font = `${(p.size * p.scale).toFixed(1)}px ${MONO}`;
        g.fillText(p.char, p.x, p.y);
        continue;
      }
      const a = p.alpha * (.22 + .78 * p.depth) * alphaMul;
      if (a < .012) continue;
      g.globalAlpha = clamp(a);
      g.fillStyle = p._cs || p.color;
      // sparks and bursts live in the same field but have no glyph; drawing
      // them as text would paint the string "null" across the page
      if (!p.char) {
        const s = Math.max(1, p.size * .5);
        g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.fill();
        continue;
      }
      g.font = `${(p.size * p.scale).toFixed(1)}px ${MONO}`;
      g.fillText(p.char, p.x, p.y);
    }
    g.restore();

    this.field.update(dt);
  }

  /* ------------------------------------------------------------------ enter */

  async enter(tl, sm) {
    this.seedRing();
    this.mode = 'ring';
    this.goldT = 0;
    this.goldKey = -1;
    this.mistT = 0;
    this.alphaMul = 1;
    this.ring.spin = .26;
    this._userScrolled = false;
    this.scroll.scrollTop = 0;
    /* the fade-out at the end of the Möbius beat writes an inline opacity onto
       the energy block, which outranks `.on`. Replaying the chapter would
       otherwise start with the whole warning sequence invisible. */
    this.energy.style.opacity = '';
    this.audio.setMood('moebius', { fade: 2 });
    await tl.wait(240);
    if (tl.cancelled) return;

    /* ============ 1 · the band slows and cools from green into blue ======= */
    this.band.forEach((p) => { p.color = pick(CODE_HEX); p.c0 = toRgb(p.color); });
    await tl.tween(4200, (e) => { this.ring.spin = lerp(.26, .06, e); }, ease.inOutSine);
    if (tl.cancelled) return;

    /* ============ 2 · the older script surfaces on the rim ================ */
    await tl.tween(3600, (e) => {
      for (const p of this.runes) p.wake = clamp(e * 1.5 - rand(0, .4));
    }, ease.outQuad);
    if (tl.cancelled) return;
    this.audio.sfx('magic');
    await tl.wait(600);
    if (tl.cancelled) return;

    /* ============ 3 · gold ================================================= */
    await tl.tween(4600, (e) => { this.goldT = e; }, ease.inOutSine);
    if (tl.cancelled) return;
    this.audio.sfx('softchime');
    await tl.wait(700);
    if (tl.cancelled) return;

    /* ============ 4 · the system tries, and cannot, explain it ============ */
    this.intro.classList.add('on');
    this.energy.classList.add('on');
    this.energy.innerHTML = '';
    for (const line of CH3.energy.lines) {
      const row = el('div', 'mo-line' + (line.startsWith('WARNING') ? ' mo-warn' : ''), line || '&nbsp;');
      this.energy.appendChild(row);
      void row.offsetWidth;
      row.classList.add('on');
      this.audio.sfx('tick', { gain: .03, hz: line.startsWith('WARNING') ? 330 : 2100 });
      await tl.wait(line ? 310 : 150);
      if (tl.cancelled) return;
    }

    await tl.wait(540);
    if (tl.cancelled) return;
    this.energy.appendChild(el('div', 'mo-line mo-faint', CH3.energy.attempt));
    this.audio.sfx('tick', { gain: .05, hz: 900 });
    // the band stutters as the decode fails
    this.ring.spin = .06;
    await tl.wait(1150);
    if (tl.cancelled) return;

    CH3.energy.error.split('\n').forEach((line, i) => {
      const row = el('div', 'mo-line mo-err', line);
      this.energy.appendChild(row);
      if (i === 0) this.audio.sfx('boom', { gain: .16, freq: 80, dur: 1.2 });
    });
    void this.energy.offsetWidth;
    [...this.energy.querySelectorAll('.mo-err')].forEach(n => n.classList.add('on'));
    this.shake(6);
    this.audio.sfx('crackle', { count: 16, spread: .5 });

    // the reading cannot be held: a little gold dust shakes off the band
    this.dustPuff(90);
    await tl.wait(1100);
    if (tl.cancelled) return;

    const inv = el('div', 'mo-line mo-invite', CH3.energy.invite);
    this.energy.appendChild(inv);
    void inv.offsetWidth;
    inv.classList.add('on');
    this.audio.sfx('softchime');
    this.audio.sfx('swell');
    await tl.wait(2600);
    if (tl.cancelled) return;

    /* ============ 5 · the centre opens; code becomes dust ================= */
    this.spark.classList.add('on');
    this.audio.sfx('whoosh', { dur: 2.8, from: 240, to: 3400, gain: .07 });
    await tl.wait(1500);
    if (tl.cancelled) return;

    this.release();
    await tl.tween(2600, (e) => {
      this.goldT = 1;
      this.energy.style.opacity = String(clamp(1 - e * 1.2));
    }, ease.inOutCubic);
    this.intro.classList.remove('on');
    this.mode = 'mist';
    await tl.tween(1500, (e) => { this.mistT = e; }, ease.outQuad);
    if (tl.cancelled) return;
    this.mode = 'gone';
    this.field.clear();
    this.spark.classList.remove('on');
    this.alphaMul = 1;
    this.mistT = 0;

    /* ============ 6 · the scroll is pulled open by an unseen hand ========= */
    this.audio.setMood('ministry', { fade: 4 });
    this.stage.classList.add('on');
    this.audio.sfx('page');
    this.audio.sfx('whoosh', { dur: 2.2, from: 420, to: 170, gain: .05 });

    void this.sheet.offsetWidth;
    const sheetH = this.sheet.offsetHeight;
    this.wrap.style.setProperty('--unroll', '0');
    this.roll.style.top = '0px';
    await tl.tween(3600, (e) => {
      const u = ease.inOutCubic(e);
      this.wrap.style.setProperty('--unroll', u.toFixed(4));
      this.roll.style.top = (u * sheetH).toFixed(1) + 'px';
      this.roll.style.opacity = String(clamp(1 - (u - .86) / .14));
    }, ease.linear);
    this.roll.style.opacity = '0';
    this.audio.sfx('page');
    if (tl.cancelled) return;

    /* ============ 7 · crest, then title =================================== */
    await this.masthead(tl);
    if (tl.cancelled) return;

    /* ============ 8 · the document ======================================== */
    this._inkStop = this.audio.inkLoop();
    try {
      await this.writeLetter(tl);
      // from here the reader may scroll on their own
      this.stage.classList.add('live');
      if (tl.cancelled) return;
      await this.writeCertificate(tl);
      if (tl.cancelled) return;
      await this.writeRecord(tl);
      if (tl.cancelled) return;
      await this.writePrivileges(tl);
      if (tl.cancelled) return;
      await this.writeNotice(tl);
      if (tl.cancelled) return;
      await this.signAndSeal(tl);
    } finally {
      this._inkStop?.(); this._inkStop = null;
    }
    if (tl.cancelled) return;

    /* ============ 9 · sealed ============================================== */
    const fin = el('div', 'doc-final');
    fin.innerHTML = `<div class="l1">${CH3.sealed[0]}</div><div class="l2">${CH3.sealed[1]}</div>`;
    this.body.appendChild(fin);
    this.audio.sfx('softchime');
    this.goto(fin);
    void fin.offsetWidth;
    fin.classList.add('on');
    await tl.wait(5600);
    if (tl.cancelled) return;

    this.audio.sfx('swell');
    await sm.veilOn({ color: 'gold', ms: 1600 });
    sm.advance();
  }

  /* ------------------------------------------------------------- masthead */

  async masthead(tl) {
    const crest = this.sheet.querySelector('.mo-crest');
    crest.style.opacity = '0';
    crest.style.transform = 'translateY(10px) scale(.94)';
    crest.style.transition = 'opacity 1.4s var(--ease-out), transform 1.4s var(--ease-out)';
    void crest.offsetWidth;
    crest.style.opacity = '1';
    crest.style.transform = 'none';

    const paths = crest.querySelectorAll('path, circle');
    paths.forEach((p) => {
      let len = 400;
      try { len = p.getTotalLength(); } catch (e) { }
      p.style.strokeDasharray = String(len);
      p.style.strokeDashoffset = String(len);
      p.style.transition = 'stroke-dashoffset 1.9s cubic-bezier(.22,1,.36,1)';
    });
    await tl.wait(120);
    paths.forEach(p => { p.style.strokeDashoffset = '0'; });
    this.audio.sfx('magic');
    await tl.wait(1600);
    if (tl.cancelled) return;

    const eb = this.sheet.querySelector('.doc-eyebrow');
    const h1 = this.sheet.querySelector('.doc-h1:not(.cn)');
    const cn = this.sheet.querySelector('.doc-h1.cn');
    const rule = this.sheet.querySelector('.doc-rule');
    for (const [node, d] of [[eb, 0], [h1, 200], [cn, 360], [rule, 520]]) {
      node.style.opacity = '0';
      node.style.transform = 'translateY(8px)';
      node.style.transition = `opacity 1.1s var(--ease-out) ${d}ms, transform 1.1s var(--ease-out) ${d}ms`;
    }
    void this.sheet.offsetWidth;
    for (const node of [eb, h1, cn, rule]) { node.style.opacity = '1'; node.style.transform = 'none'; }
    this.audio.sfx('page');
    await tl.wait(1600);
  }

  /* --------------------------------------------------------------- letter */

  async writeLetter(tl) {
    const host = el('div', 'doc-letter');
    this.body.appendChild(host);
    await inkWrite(tl, host, CH3.letter.p1, { cps: 24, className: 'lead' });
    await inkWrite(tl, host, '\n' + CH3.letter.salutation, { cps: 22, delay: 380, className: 'doc-salute' });
    await inkWrite(tl, host, '\n' + CH3.letter.p2, { cps: 24, delay: 560 });
    await inkWrite(tl, host, '\n' + CH3.letter.p3, { cps: 22, delay: 460 });
    await tl.wait(900);
    this.audio.sfx('softchime');
  }

  /* ---------------------------------------------------------- certificate */

  async writeCertificate(tl) {
    const c = CH3.certificate;
    this.body.insertAdjacentHTML('beforeend', RULE);

    const sec = el('section', 'cert');
    sec.innerHTML = `
      <div class="cert-dept">${c.dept}</div>
      <div class="cert-title">${c.title}</div>
      <div class="cert-title-cn">${c.titleCn}</div>
      <div class="cert-sub">${c.subtitle}</div>
      <p class="cert-certify">${c.certify}</p>
      <div class="cert-name"><span class="ink-name"></span><span class="cn">${esc(PROFILE.magicName)} · ${esc(PROFILE.nameCn)}</span></div>
      <p class="cert-age">${c.reached1} <b>${c.reachedEm}</b></p>
      <p class="cert-body"></p>
      <div class="cert-table">
        <span class="k">${c.prev[0]}</span><span class="v minor">${c.prev[1]}</span>
        <span class="k">${c.curr[0]}</span><span class="v adult">${c.curr[1]}</span>
        <span class="k">${c.status[0]}</span><span class="v adult">${c.status[1]}</span>
      </div>
      <div class="cert-meta">
        <div><span>DATE OF ISSUE</span><span>${PROFILE.issueDateText}</span></div>
        <div class="cert-seal-slot">${ministryCrest({ size: 76, stroke: 'rgba(122,40,30,.5)' })}</div>
        <div><span>DOCUMENT No.</span><span>${PROFILE.documentNo}</span></div>
      </div>
    `;
    this.body.appendChild(sec);
    this.goto(sec);
    await tl.wait(600);
    if (tl.cancelled) return;

    // the name is the largest thing on the page and it is written in a hand
    // that is not the Ministry's
    await inkWrite(tl, sec.querySelector('.ink-name'), PROFILE.name, { cps: 10 });
    this.audio.sfx('softchime');
    await tl.wait(700);
    if (tl.cancelled) return;

    await inkWrite(tl, sec.querySelector('.cert-body'), c.body, { cps: 34 });
    await tl.wait(280);
    if (tl.cancelled) return;

    // each classification lands like a stamp, left column then value
    const cells = [...sec.querySelectorAll('.cert-table > *')];
    cells.forEach(n => { n.style.opacity = '0'; n.style.transform = 'translateY(6px)'; n.style.transition = 'opacity .65s var(--ease-out), transform .65s var(--ease-out)'; });
    void sec.offsetWidth;
    for (const [i, n] of cells.entries()) {
      n.style.opacity = '1'; n.style.transform = 'none';
      if (i % 2 === 0) this.audio.sfx('tick', { gain: .028, hz: 760 });
      await tl.wait(i % 2 === 0 ? 150 : 60);
      if (tl.cancelled) return;
    }
    this.audio.sfx('tick', { gain: .05, hz: 520 });
    await tl.wait(900);
  }

  /* ------------------------------------------------------ personal record */

  async writeRecord(tl) {
    const r = CH3.record;
    this.body.insertAdjacentHTML('beforeend', RULE);

    const sec = el('section', 'rec-section');
    sec.innerHTML = `
      <div class="rec-head">
        <div class="doc-eyebrow">${r.kicker}</div>
        <h2 class="doc-h1">${r.title}</h2>
        <div class="doc-h1 cn">${r.titleCn}</div>
        <p class="rec-intro">${r.intro}</p>
      </div>
      <div class="rec-list"></div>
    `;
    this.body.appendChild(sec);
    const list = sec.querySelector('.rec-list');
    this.goto(sec.querySelector('.rec-head'));
    await tl.wait(700);
    if (tl.cancelled) return;

    /* every entry arrives its own way: this is the whole point of the section */
    for (const e of r.entries) {
      if (tl.cancelled) return;
      const row = el('div', 'rec');
      row.innerHTML = `<div class="rec-key">${e.key.toUpperCase()}</div>`;
      const right = el('div', 'rec-right');
      row.appendChild(right);
      list.appendChild(row);

      if (e.type === 'portrait') {
        const art = el('div', 'rec-portrait');
        const pos = PROFILE.portraitPos || { x: 52, y: 42, scale: 1.12 };
        // The name and the portrait URL are user-editable. Build the <img> with
        // properties rather than an innerHTML string: a name containing a quote
        // or angle bracket must not be able to break out of the attribute or
        // the tag. (src is already constrained to data:/assets/ by sanitizeRaw.)
        const img = document.createElement('img');
        img.src = PROFILE.portrait;
        img.alt = `Portrait of ${PROFILE.name}`;
        img.style.setProperty('--px', `${pos.x}%`);
        img.style.setProperty('--py', `${pos.y}%`);
        img.style.setProperty('--ps', String(pos.scale));
        art.appendChild(img);
        art.appendChild(el('div', 'pq'));
        right.appendChild(art);
        right.appendChild(this.value(PROFILE.name, PROFILE.nameCn, PROFILE.magicName));
        this.goto(row);
        // let the page come to rest before the frame develops: a photograph
        // that appears while the sheet is still sliding reads as a bug.
        await tl.wait(900);
        art.classList.add('on');
        this.audio.sfx('softchime');
        const start = () => { this._portraitStop = livingPortrait(img, { amount: 1 }); };
        if (img.complete) start(); else img.addEventListener('load', start, { once: true });
        await tl.wait(1100);
        right.querySelector('.rec-val').classList.add('on');
        await tl.wait(1500);

      } else if (e.type === 'house') {
        const art = el('div', 'rec-art');
        art.innerHTML = houseCrest({ size: 120, id: 'hc3', house: PROFILE.houseKey });
        right.appendChild(art);
        right.appendChild(this.value(PROFILE.house, PROFILE.houseCn, PROFILE.houseMotto));
        this.goto(row);
        await tl.wait(380);
        // the crest rises out of the paper, drawn before it is named
        art.style.opacity = '0';
        art.style.transform = 'translateY(20px)';
        art.style.transition = 'opacity 1.1s var(--ease-out), transform 1.9s cubic-bezier(.2,1.35,.4,1)';
        void art.offsetWidth;
        art.classList.add('reveal');
        art.style.opacity = '1';
        art.style.transform = 'none';
        this.audio.sfx('magic');
        await tl.wait(2100);
        right.querySelector('.rec-val').classList.add('on');
        this.audio.sfx('softchime');
        await tl.wait(1200);

      } else if (e.type === 'wand') {
        const art = el('div', 'rec-wand');
        art.innerHTML = elderWand({ width: 320, id: 'ew3' });
        right.appendChild(art);
        // the ingredients only — the prose already names wood, core, length
        right.appendChild(this.value(PROFILE.wand.wood, `${PROFILE.wand.core} · ${PROFILE.wand.length} · ${PROFILE.wand.flexibility}`, 'Owned since 11 · still answers'));
        this.goto(row);
        await tl.wait(300);
        this.trailSparks(art);
        art.classList.add('on');
        this.audio.sfx('whoosh', { dur: 1.9, from: 150, to: 2300, gain: .05 });
        await tl.wait(2100);
        right.querySelector('.rec-val').classList.add('on');
        await tl.wait(1100);

      } else if (e.type === 'patronus') {
        const art = el('div', 'rec-patronus');
        const cv = document.createElement('canvas');
        art.appendChild(cv);
        right.appendChild(art);
        right.appendChild(this.value(PROFILE.patronusEn, PROFILE.patronus, 'Expecto Patronum · cast in silver light'));
        this.goto(row);
        await tl.wait(420);
        this.startPatronus(cv);
        this.audio.sfx('magic');
        this.audio.sfx('swell');
        await tl.wait(4200);
        right.querySelector('.rec-val').classList.add('on');
        await tl.wait(1300);

      } else {
        right.appendChild(this.value(PROFILE.school, '霍格沃茨魔法学校', 'Founded c. 990 A.D.'));
        this.goto(row);
        await tl.wait(560);
        right.querySelector('.rec-val').classList.add('on');
        this.audio.sfx('tick', { gain: .03, hz: 640 });
        await tl.wait(900);
      }
    }
  }

  value(main, cn, sub) {
    const v = el('div', 'rec-val');
    v.innerHTML = `${esc(main)}<span class="cn">${esc(cn)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}`;
    return v;
  }

  /* ---------------------------------------------------------- privileges */

  async writePrivileges(tl) {
    const p = CH3.privileges;
    this.body.insertAdjacentHTML('beforeend', RULE);
    const sec = el('section', 'priv-section');
    sec.innerHTML = `
      <div class="rec-head">
        <div class="doc-eyebrow">${p.kicker}</div>
        <h2 class="doc-h1 cn">${p.title}</h2>
      </div>
      <p class="priv-intro">${p.intro.replace(/\n/g, '<br>')}</p>
      <div class="priv-list">
        ${p.items.map(it => `
          <div class="priv${it.emphasis ? ' emphasis' : ''}">
            <div class="priv-num">${it.num}</div>
            <div>
              <div class="priv-name">${it.name}</div>
              <div class="priv-lines">${it.lines.join('<br>')}</div>
            </div>
          </div>`).join('')}
      </div>
    `;
    this.body.appendChild(sec);
    this.goto(sec);
    await tl.wait(480);

    const rows = [...sec.querySelectorAll('.priv')];
    rows.forEach(n => { n.style.opacity = '0'; n.style.transform = 'translateX(-10px)'; n.style.transition = 'opacity 1s var(--ease-out), transform 1s var(--ease-out)'; });
    void sec.offsetWidth;
    for (const [i, n] of rows.entries()) {
      if (tl.cancelled) return;
      n.style.opacity = '1';
      n.style.transform = 'none';
      this.audio.sfx('tick', { gain: i === rows.length - 1 ? .05 : .026, hz: i === rows.length - 1 ? 430 : 860 });
      if (i === rows.length - 1) this.audio.sfx('swell');
      await tl.wait(i === rows.length - 1 ? 1500 : 720);
    }
    await tl.wait(600);
  }

  /* -------------------------------------------------------------- notice */

  async writeNotice(tl) {
    const d = CH3.disclaimer;
    const sec = el('section', 'notice');
    sec.innerHTML = `
      <div class="notice-title">${d.title}</div>
      <div class="notice-sub">${d.sub}</div>
      <p class="notice-intro">${d.intro}</p>
      <ol>${d.items.map(i => `<li>${i}</li>`).join('')}</ol>
    `;
    this.body.appendChild(sec);
    this.goto(sec);
    await tl.wait(480);
    const items = [...sec.querySelectorAll('li')];
    items.forEach(n => { n.style.opacity = '0'; n.style.transition = 'opacity .9s var(--ease-out)'; });
    void sec.offsetWidth;
    for (const li of items) {
      if (tl.cancelled) return;
      li.style.opacity = '1';
      this.audio.sfx('tick', { gain: .02, hz: 1400 });
      await tl.wait(300);
    }
    await tl.wait(560);
  }

  /* ------------------------------------------------------ signature + seal */

  async signAndSeal(tl) {
    const a = CH3.auth;
    this.body.insertAdjacentHTML('beforeend', RULE);
    const sec = el('section', 'auth');
    sec.innerHTML = `
      <div class="auth-left">
        <div class="auth-issued">${a.issuedBy}</div>
        <div class="auth-ministry">${a.ministry}</div>
        <div class="auth-dept">${a.dept}</div>
        <div class="auth-sig"><span class="auth-sign"></span></div>
        <div class="auth-sig-label">${a.signature}</div>
        <div class="auth-meta">
          <div>${a.date}<b>${PROFILE.issueDateText}</b></div>
          <div>${a.docStatus}<b>${a.valid}</b></div>
          <div>${a.docNo}<b>${PROFILE.documentNo}</b></div>
        </div>
      </div>
      <div class="seal-slot"><div class="seal-drip"></div>${waxSeal({ size: 132 })}</div>
    `;
    this.body.appendChild(sec);
    this.goto(sec);
    await tl.wait(900);
    if (tl.cancelled) return;

    const fontReady = document.fonts?.load?.('400 40px "Great Vibes"').catch(() => { });
    const quill = el('div', 'quill');
    quill.innerHTML = `<svg viewBox="0 0 60 120" fill="none" aria-hidden="true">
      <path d="M30 6 C 46 26 52 54 46 78 C 42 94 34 104 30 112 C 26 104 18 94 14 78 C 8 54 14 26 30 6 Z" fill="#efe4c8" stroke="#8a6a3a" stroke-width=".8"/>
      <path d="M30 8 L30 108" stroke="#b09a6c" stroke-width=".5"/>
      <path d="M30 20 l10 -6 M30 32 l12 -7 M30 44 l11 -6 M30 56 l9 -5 M30 68 l7 -4" stroke="#c8b58e" stroke-width=".4" opacity=".8"/>
      <path d="M30 108 L30 118" stroke="#3a2a16" stroke-width="1.6"/>
    </svg>`;
    sec.querySelector('.auth-sig').appendChild(quill);
    void quill.offsetWidth;
    quill.classList.add('on');
    this.audio.sfx('whoosh', { dur: 1.1, from: 3200, to: 900, gain: .03 });
    await tl.wait(650);
    quill.classList.add('writing');
    await fontReady;
    await inkWrite(tl, sec.querySelector('.auth-sign'), a.signatureValue, { cps: 9 });
    quill.classList.remove('writing');
    quill.style.opacity = '0';
    this.audio.sfx('tick', { gain: .045, hz: 700 });
    await tl.wait(750);
    if (tl.cancelled) return;

    /* the wax comes from above the page, not out of it */
    const slot = sec.querySelector('.seal-slot');
    const drip = sec.querySelector('.seal-drip');
    this.goto(slot);
    await tl.wait(520);
    this.audio.sfx('tick', { gain: .028, hz: 240 });
    await tl.tween(620, (e) => {
      drip.style.height = (ease.inQuad(e) * 150).toFixed(0) + 'px';
    }, ease.linear);
    if (tl.cancelled) return;
    drip.style.height = '0';
    slot.classList.add('stamped');
    this.audio.sfx('sealthud');
    this.shake(10);
    this.audio.sfx('crackle', { count: 12, spread: .4 });
    this.sealBurst(slot);

    // the sheet remembers it was just sealed
    this.sheet.style.transition = 'box-shadow 2.4s var(--ease-out), filter 2.4s var(--ease-out)';
    this.sheet.style.boxShadow = '0 40px 90px rgba(0,0,0,.6), 0 0 70px rgba(226,180,92,.3), inset 0 0 0 1px rgba(120,86,38,.22)';
    this.sheet.style.filter = 'brightness(1.045)';
    setTimeout(() => { this.sheet.style.filter = 'brightness(1)'; }, 1500);
    await tl.wait(2200);
  }

  /* --------------------------------------------------------------- effects */

  release() {
    this.mode = 'dust';
    for (const p of this.field.items) {
      const a = rand(0, TAU), s = rand(20, 150) * (p.runed ? .5 : 1);
      p.mode = 'free';
      p.tx = null;
      p.depth = 1;
      p.scale = 1;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s - rand(10, 50);
      p.ay = rand(-8, 14);
      p.drag = .45;
      p.alpha = rand(.35, .95);
      p.size *= rand(.85, 1.2);
    }
  }

  dustPuff(n) {
    const W = this.fxLayer.w, H = this.fxLayer.h, cx = W / 2, cy = H / 2;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = Math.min(W, H) * rand(.26, .31);
      this.field.push(new Particle(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .8, {
        vx: Math.cos(a) * rand(40, 210), vy: Math.sin(a) * rand(40, 210),
        ay: 24, drag: .5, size: rand(6, 12),
        color: pick(GOLD_HEX), alpha: rand(.4, 1),
        life: 1, decay: rand(.2, .45),
        char: pick(['✦', '·', '∗']), font: `${rand(7, 13).toFixed(0)}px ${MONO}`,
      }));
    }
  }

  sealBurst(slot) {
    const r = slot.getBoundingClientRect();
    const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    for (let i = 0; i < 70; i++) {
      const a = rand(0, TAU);
      this.field.push(new Particle(ox, oy, {
        vx: Math.cos(a) * rand(30, 210), vy: Math.sin(a) * rand(30, 210),
        ay: 170, drag: .35, size: rand(1.2, 3.2),
        color: pick(['#d9a441', '#f4d98b', '#a3251a', '#efe0be']),
        alpha: rand(.4, 1), life: 1, decay: rand(.6, 1.2), glow: 8,
      }));
    }
  }

  trailSparks(art) {
    const r = art.getBoundingClientRect();
    const y = r.top + r.height / 2;
    for (let i = 0; i < 110; i++) {
      this.field.push(new Particle(r.left - rand(0, r.width * .2), y + rand(-10, 10), {
        vx: rand(-20, 40), vy: rand(-26, 12), ay: rand(-6, 18), drag: .5,
        size: rand(1, 2.6), color: pick(GOLD_HEX), alpha: rand(.3, .95),
        life: 1, decay: rand(1, 2.4), glow: 6,
      }));
    }
  }

  /** the Patronus: silver-white mist, then the animal condenses out of it */
  startPatronus(cv) {
    const { pts, eye: eyeN } = buildPatronus(PROFILE.patronusKey);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const ctx = cv.getContext('2d');
    let W = 1, H = 1, raf = null, alive = true;
    const t0 = performance.now();

    const state = pts.map((p) => ({
      nx: p.x, ny: p.y, w: p.w,
      x: 0, y: 0, tx: 0, ty: 0,
      d: rand(0, 1),
    }));

    // where the dragon's eye lands — the one point that resolves fully
    let eye = { x: 0, y: 0 };

    // the authored box is wider and lower than the canvas; measure it once and
    // fit on the true bounds so whiskers and tail are not sliced off
    const bb = pts.reduce((a, p) => ({
      x0: Math.min(a.x0, p.x), x1: Math.max(a.x1, p.x),
      y0: Math.min(a.y0, p.y), y1: Math.max(a.y1, p.y),
    }), { x0: 1, x1: 0, y0: 1, y1: 0 });
    const bw = Math.max(.001, bb.x1 - bb.x0), bh = Math.max(.001, bb.y1 - bb.y0);
    const bcx = (bb.x0 + bb.x1) / 2, bcy = (bb.y0 + bb.y1) / 2;

    const resize = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // one uniform scale on both axes, or the dragon arrives fattened;
      // centred on the measured bounds so nothing is cropped
      const k = Math.min(W * .92 / bw, H * .92 / bh);
      const ox = W / 2 - bcx * k, oy = H / 2 - bcy * k;
      state.forEach((st) => { st.tx = st.nx * k + ox; st.ty = st.ny * k + oy; });
      eye = { x: eyeN.x * k + ox, y: eyeN.y * k + oy };
      if (state.every(st => !st.init)) {
        state.forEach((st) => {
          const a = rand(0, TAU), rr = rand(.15, 1);
          st.x = W / 2 + Math.cos(a) * rr * W * .5;
          st.y = H / 2 + Math.sin(a) * rr * H * .5;
          st.init = true;
        });
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);

    const step = (now) => {
      if (!alive) return;
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);

      const halo = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * .56);
      halo.addColorStop(0, `rgba(176,216,255,${(.10 * clamp(t / 2)).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(176,216,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of state) {
        const k = clamp((t - .5 - s.d * 2.1) / 2.6);
        const e = ease.outCubic(k);
        const drift = 1 - e;
        const wob = t * .5 + s.d * 9;
        const mx = W / 2 + Math.cos(wob + s.d * 6) * W * .42 * drift;
        const my = H / 2 + Math.sin(wob * 1.3 + s.d * 4) * H * .3 * drift;
        s.x += (mx - s.x) * .05 * (drift * 40 * .016 + (e > .98 ? 0 : .3));
        s.y += (my - s.y) * .05 * (drift * 40 * .016 + (e > .98 ? 0 : .3));
        // once settled, the whole figure breathes along the spine
        const breath = e >= 1 ? Math.sin(t * 1.0 + s.nx * 15) * .7 : 0;
        const x = lerp(s.x, s.tx, e);
        const y = lerp(s.y, s.ty, e) + breath * e;
        ctx.globalAlpha = clamp((.14 + .52 * e) * s.w * (1 - drift * .45));
        ctx.fillStyle = e > .82 ? '#f4fbff' : e > .5 ? '#dcf0ff' : '#b6d4f0';
        const sz = (.55 + 1.15 * s.w) * (1 + .25 * e);
        ctx.beginPath();
        ctx.arc(x, y, sz * .5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      const ke = clamp((t - 2.4) / 1.6);
      if (ke > 0 && eye.x) {
        ctx.globalAlpha = ke * .95;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(eye.x, eye.y, 1.8, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    this._patronusStop = () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); };
  }

  /* --------------------------------------------------------------- helpers */

  /** bring a node into view unless the reader has taken over */
  goto(node) {
    if (!node || this._userScrolled) return;
    const sr = this.scroll.getBoundingClientRect();
    const nr = node.getBoundingClientRect();
    const top = this.scroll.scrollTop + (nr.top - sr.top) - Math.min(80, sr.height * .18);
    this._progUntil = performance.now() + 1100;
    this.scroll.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  shake(px) {
    this.el.style.setProperty('--shake', px + 'px');
    this.el.classList.add('shake');
    setTimeout(() => this.el.classList.remove('shake'), 420);
  }

  async leave(ms) {
    this._inkStop?.(); this._inkStop = null;
    this._portraitStop?.(); this._portraitStop = null;
    this._patronusStop?.(); this._patronusStop = null;
    this.field.clear();
    this.band = []; this.runes = [];
    this.mode = 'gone';
    this.scroll.scrollTop = 0;
    this.stage.classList.remove('on', 'live');
    this.wrap.style.setProperty('--unroll', '0');
    this.intro.classList.remove('on');
    this.energy.style.opacity = '';
    this.spark.classList.remove('on');
    await super.leave(ms);
  }
}

/* ---------------------------------------------------------------- helpers */

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
