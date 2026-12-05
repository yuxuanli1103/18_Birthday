/* ch2-terminal.js — CHAPTER 02 · SYSTEM ANOMALY
   A terminal that does not believe in birthdays: a scrolling boot log, three
   warnings, five failed checks, the aphorisms, two searches that find nothing,
   and a TRUE/FALSE table. Then the ordered code on screen disintegrates — every
   character literally leaves its glyph — and the same letters drift back
   together into a Möbius strip whose half-twist only becomes legible as the
   band turns. */
import { Chapter } from '../core/chapter.js';
import { Particle, ParticleField } from '../core/particles.js';
import { el, clamp, lerp, rand, ease, TAU, pick } from '../core/utils.js';
import { CH2 } from '../data/content.js';

const MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

export class TerminalChapter extends Chapter {
  constructor(o) {
    super(o);
    this.mood = 'terminal';
    this.rain = new ParticleField(4200);
    this.moeb = new ParticleField(4200);
    this.rainAlpha = .55;
    this.phase = 'idle';        // idle → burst → moebius
    this.rainStopped = false;
    this.ry = 1.50;             // starts almost edge-on: a thin line, not a ring
    this.rx = -0.60;
    this.moebiusW = 0;
    this.spin = 0.03;
    this._mc = document.createElement('canvas').getContext('2d');
  }

  build() {
    this.el.classList.add('ch-terminal');

    this.rainLayer = this.layer('rain', { z: 1 });
    this.fxLayer = this.layer('fx', { z: 2, alpha: true });

    // the log is DOM text — crisp at any DPR and cheap to scroll
    this.term = el('div', 'term');
    this.term.innerHTML = '<div class="term-scroll"></div><div class="term-carets"><i></i></div>';
    this.el.appendChild(this.term);
    this.scroll = this.term.querySelector('.term-scroll');

    // the centred "system voice", used once the log clears
    this.center = el('div', 'term-center');
    this.el.appendChild(this.center);

    this.frame((dt) => this.tick(dt));

    // the canvases are still 0×0 when enter() runs (the element is attached but
    // not yet laid out), so a resize re-seeds once we know the real width —
    // otherwise the whole rain field collapses into one column at x≈0
    this.engine.onResize(() => {
      if (this.el.classList.contains('is-active') && this.phase === 'rain') this.seedRain();
    });
  }

  /* ------------------------------------------------------------ digital rain */

  seedRain() {
    const L = this.rainLayer;
    this.rain.clear();
    this.rainReady = false;
    this.rainStopped = false;
    const cell = Math.max(13, Math.round(L.w / 96));
    this.cell = cell;
    const cols = Math.ceil(L.w / cell);
    const trail = 24;
    this.rainSpan = L.h + trail * cell;
    this.rainFont = `${Math.round(cell * .92)}px ${MONO}`;
    for (let c = 0; c < cols; c++) {
      const speed = rand(55, 230);
      const phase = rand(-this.rainSpan, -20);
      for (let i = 0; i < trail; i++) {
        const p = this.rain.push(new Particle(c * cell + cell * .5, phase + i * cell, {
          size: cell * .82,
          color: i === trail - 1 ? '#c9ffe8' : i > trail - 4 ? '#7ef7b0' : '#2f9d78',
          alpha: (i / trail) * .55 + .05,
          life: 1, decay: 0,
          char: pick(CH2.giftChars),
          font: this.rainFont,
        }));
        if (p) p.rainSpeed = speed;
      }
    }
    this.rainReady = true;
    this.phase = 'rain';
  }

  tick(dt) {
    const L = this.rainLayer;
    if (!L.w) return;
    const g = L.ctx;
    g.fillStyle = '#000';
    g.fillRect(0, 0, L.w, L.h);

    if (this.rain.items.length && !this.rainStopped) {
      for (const p of this.rain.items) {
        p.y += p.rainSpeed * dt;
        if (p.y > L.h) p.y -= this.rainSpan;
        if (Math.random() < dt * 2.4) p.char = pick(CH2.giftChars);
      }
      g.save();
      g.font = this.rainFont;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const p of this.rain.items) {
        const a = p.alpha * this.rainAlpha;
        if (a <= .008) continue;
        g.globalAlpha = a;
        g.fillStyle = p.color;
        g.fillText(p.char, p.x, p.y);
      }
      g.restore();
    }

    this.drawFx(dt);
  }

  /* ------------------------------------------------- burst → Möbius ribbon */

  drawFx(dt) {
    const L = this.fxLayer;
    const g = L.ctx;
    L.clear();
    if (!this.moeb.items.length) return;

    const moeb = this.phase === 'moebius';
    if (moeb) {
      // a slow reveal first, then a real turn
      if (this.moebiusW < 1) {
        this.moebiusW = clamp(this.moebiusW + dt / 4.2);
        this.spin = lerp(.02, .26, this.moebiusW);
      }
      this.ry += this.spin * dt;
    }

    const W = L.w, H = L.h, cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * .285;
    const ribbon = Math.min(W, H) * .105;
    const cosRy = Math.cos(this.ry), sinRy = Math.sin(this.ry);
    const cosRx = Math.cos(this.rx), sinRx = Math.sin(this.rx);
    const focal = Math.min(W, H) * 1.3;
    const mw = this.moebiusW;
    const n = Math.max(1, this.moeb.items.length);

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    let i = 0;
    for (const p of this.moeb.items) {
      let a = p.alpha;
      let size = p.size;

      if (moeb && mw > 0) {
        // u walks the loop; v spans the band (alternating faces) with a golden
        // ratio jitter so the ribbon never looks like a regular mesh
        const u = (i / n) * TAU;
        const v = ((i & 1) ? 1 : -1) * (.12 + .88 * ((i * .6180339887) % 1)) * ribbon;
        const hu = u * .5;
        const rad = R + v * Math.cos(hu);
        const x3 = rad * Math.cos(u);
        const y3 = rad * Math.sin(u);
        const z3 = v * Math.sin(hu);

        // rotate about Y, then tilt about X
        const x1 = x3 * cosRy + z3 * sinRy;
        const z1 = -x3 * sinRy + z3 * cosRy;
        const y1 = y3 * cosRx - z1 * sinRx;
        const z2 = y3 * sinRx + z1 * cosRx;

        const k = focal / (focal + z2);
        const tx = cx + x1 * k, ty = cy + y1 * k;

        // stagger the arrival so the band grows from one seam around the loop
        const blend = ease.inOutCubic(clamp(mw * 1.5 - (i / n) * .55));
        p.tx = lerp(p.bx, tx, blend);
        p.ty = lerp(p.by, ty, blend);

        // near side bright and large, far side dim and small — this depth cue
        // is what makes the twist read as three dimensions
        const d = clamp((k - .55) / .9);
        a *= (.16 + .84 * d) * (.28 + .72 * blend);
        size *= (.68 + .55 * d);
        p.depth = d;
      }

      if (a > .012) {
        g.globalAlpha = a;
        g.fillStyle = p.color;
        g.font = `${size.toFixed(1)}px ${MONO}`;
        g.fillText(p.char, p.x, p.y);
      }
      i++;
    }
    g.restore();

    this.moeb.update(dt);
  }

  /* ---------------------------------------------------------- choreography */

  async enter(tl, sm) {
    this.seedRain();
    this.rainAlpha = .5;
    this.term.classList.add('on');
    await tl.wait(520);
    if (tl.cancelled) return;

    // --- boot log -----------------------------------------------------------
    for (const line of CH2.bootLines) {
      if (tl.cancelled) return;
      this.write(line, 'dim');
      this.audio.sfx('tick', { gain: .012, hz: 2400 });
      await tl.wait(line ? 120 : 40);
    }
    await tl.wait(300);

    // --- three warnings -----------------------------------------------------
    for (let i = 0; i < CH2.warnings.length; i++) {
      if (tl.cancelled) return;
      this.write(CH2.warnings[i], i === 2 ? 'err' : 'warn');
      this.audio.sfx('tick', { gain: .045, hz: 430 - i * 40 });
      this.shake(i === 2 ? 5 : 2);
      await tl.wait(440);
    }
    await tl.wait(260);

    // --- five failed checks -------------------------------------------------
    for (const c of CH2.checks) {
      if (tl.cancelled) return;
      const node = this.write(c, 'dim');
      this.audio.sfx('tick', { gain: .012, hz: 2600 });
      await tl.wait(200);
      if (tl.cancelled) return;
      node.appendChild(el('span', 'tag-bad', 'FAIL'));
      this.audio.sfx('tick', { gain: .028, hz: 280 });
      await tl.wait(210);
    }

    // --- the fatal line -----------------------------------------------------
    await tl.wait(220);
    if (tl.cancelled) return;
    this.write(CH2.error, 'fatal');
    this.audio.sfx('boom', { gain: .28, freq: 62, dur: 1.4 });
    this.shake(14);
    this.flash();
    await tl.wait(800);

    // --- target reached -----------------------------------------------------
    for (const l of CH2.lateWarn) {
      if (tl.cancelled) return;
      this.write(l, l.startsWith('TARGET') ? 'ok' : 'warn');
      this.audio.sfx('tick', { gain: .04, hz: l.startsWith('TARGET') ? 660 : 300 });
      await tl.wait(540);
    }

    // --- clear the log; the system starts talking to itself -----------------
    await tl.wait(760);
    if (tl.cancelled) return;
    this.term.classList.add('clearing');
    await tl.wait(720);
    this.term.classList.remove('on');
    this.center.classList.add('on');
    this.audio.sfx('whoosh', { dur: 1.4, from: 900, to: 120, gain: .05 });
    await tl.wait(480);

    // --- recalculating ------------------------------------------------------
    await this.centerLine(CH2.recalc, 'calc');
    await tl.wait(760);
    if (tl.cancelled) return;
    await this.clearCenter(tl, 380);

    // --- three aphorisms, each replacing the last ---------------------------
    for (let i = 0; i < CH2.aphorisms.length; i++) {
      if (tl.cancelled) return;
      await this.centerLine(CH2.aphorisms[i], 'aphorism');
      this.audio.sfx('softchime');
      await tl.wait(1300);
      if (tl.cancelled) return;
      if (i < CH2.aphorisms.length - 1) await this.clearCenter(tl, 420);
    }

    // --- the two searches, and a definition that does not exist -------------
    await this.clearCenter(tl, 360);
    for (const s of CH2.searches) {
      if (tl.cancelled) return;
      await this.centerLine(s.q, 'search');
      await tl.wait(600);
      if (tl.cancelled) return;
      const ans = el('div', 'term-answer');
      ans.textContent = s.a;
      this.center.appendChild(ans);
      void ans.offsetWidth;
      ans.classList.add('on');
      const is404 = s.a.includes('404');
      this.audio.sfx('tick', { gain: .05, hz: is404 ? 160 : 240 });
      if (is404) { this.shake(9); this.audio.sfx('boom', { gain: .2, freq: 90, dur: 1 }); }
      await tl.wait(is404 ? 1100 : 820);
      if (tl.cancelled) return;
      await this.clearCenter(tl, 360);
    }

    // --- the truth table ----------------------------------------------------
    const table = el('div', 'term-table');
    this.center.appendChild(table);
    void table.offsetWidth;
    table.classList.add('on');
    await tl.wait(320);
    for (const [q, a] of CH2.truths) {
      if (tl.cancelled) return;
      const row = el('div', 'tr-row');
      row.innerHTML = `<span class="tr-q">${q}</span><span class="tr-a ${a.includes('TRUE') ? 'yes' : 'no'}">${a}</span>`;
      table.appendChild(row);
      void row.offsetWidth;
      row.classList.add('on');
      this.audio.sfx('tick', { gain: .026, hz: a.includes('TRUE') ? 720 : 300 });
      await tl.wait(440);
    }
    await tl.wait(620);
    if (tl.cancelled) return;
    table.classList.add('settled');
    await tl.wait(420);

    // --- conclusion ---------------------------------------------------------
    const conc = el('div', 'term-conclusion');
    conc.innerHTML = `<span class="tc-label">${CH2.conclusionLabel}</span><span class="tc-line">${CH2.conclusion}</span>`;
    this.center.appendChild(conc);
    void conc.offsetWidth;
    conc.classList.add('on');
    table.classList.add('under');
    this.audio.sfx('swell');
    await tl.wait(2400);
    if (tl.cancelled) return;

    // --- every character on screen leaves its glyph -------------------------
    const glyphs = this.captureGlyphs();
    await this.disintegrate(tl, glyphs);
    if (tl.cancelled) return;

    // --- and drifts back into something that was never a line ---------------
    await this.formMoebius(tl);
    if (tl.cancelled) return;

    this.audio.sfx('magic');
    this.audio.setMood('moebius', { fade: 5 });
    await tl.wait(5600);
    if (tl.cancelled) return;

    await sm.veilOn({ ms: 1400 });
    sm.advance();
  }

  /* --------------------------------------------------------------- DOM log */

  write(text, cls) {
    const line = el('div', 'term-line ' + (cls || ''));
    line.textContent = text;
    line.style.setProperty('--n', Math.max(1, text.length));
    this.scroll.appendChild(line);
    // an unbounded log gets slow and scrolls oddly; keep the tail only
    while (this.scroll.children.length > 26) this.scroll.firstElementChild.remove();
    void line.offsetWidth;
    line.classList.add('on');
    return line;
  }

  async centerLine(text, cls) {
    const node = el('div', 'term-big ' + (cls || ''));
    node.textContent = text;
    this.center.appendChild(node);
    void node.offsetWidth;
    node.classList.add('on');
    return node;
  }

  async clearCenter(tl, ms) {
    const nodes = [...this.center.children];
    nodes.forEach(n => n.classList.add('dim'));
    await tl.wait(ms);
    nodes.forEach(n => n.remove());
  }

  shake(px) {
    this.el.style.setProperty('--shake', px + 'px');
    this.el.classList.add('shake');
    setTimeout(() => this.el.classList.remove('shake'), 430);
  }

  flash() {
    const f = el('div', 'term-flash');
    this.el.appendChild(f);
    void f.offsetWidth;
    f.classList.add('on');
    setTimeout(() => f.remove(), 900);
  }

  /* --------------------------------------------------- glyph capture / burst */

  /** Read every visible character on screen as a particle seed.
      Uses per-character advance widths so the explosion starts exactly where
      the letters were — anything coarser and it reads as text fading out. */
  captureGlyphs() {
    const out = [];
    const mc = this._mc;
    const nodes = this.center.querySelectorAll('.term-big, .term-answer, .tc-label, .tc-line, .tr-q, .tr-a');
    const cxAll = [];
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const cs = getComputedStyle(node);
      const fs = parseFloat(cs.fontSize) || 16;
      const lh = parseFloat(cs.lineHeight) || fs * 1.35;
      const ls = parseFloat(cs.letterSpacing) || 0;
      mc.font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
      const align = cs.textAlign;
      const lines = node.textContent.split('\n');
      const blockW = r.width;
      lines.forEach((ln, li) => {
        const total = mc.measureText(ln).width + ls * Math.max(0, ln.length - 1);
        let x = align === 'center' ? r.left + (blockW - total) / 2
          : align === 'right' ? r.right - total
            : r.left;
        const y = r.top + lh * (li + .62);
        for (const ch of ln) {
          const w = mc.measureText(ch).width + ls;
          if (ch.trim()) {
            out.push({ x: x + w * .5, y, char: ch, size: fs, color: cs.color, family: cs.fontFamily });
            cxAll.push(x + w * .5, y);
          }
          x += w;
        }
      });
    }
    return out;
  }

  async disintegrate(tl, glyphs) {
    // the DOM text disappears at once; from here the letters are particles
    this.center.classList.add('disintegrating');
    this.phase = 'burst';

    const W = this.fxLayer.w, H = this.fxLayer.h;
    let bx = W / 2, by = H / 2;
    if (glyphs.length) {
      bx = glyphs.reduce((s, g) => s + g.x, 0) / glyphs.length;
      by = glyphs.reduce((s, g) => s + g.y, 0) / glyphs.length;
    }

    const spawn = (g, isReal) => {
      const a = Math.atan2(g.y - by, g.x - bx) + rand(-.9, .9);
      const s = rand(60, 520) * (isReal ? 1 : .7);
      return this.moeb.push(new Particle(g.x, g.y, {
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - rand(0, 60),
        ay: 0, drag: .62,
        size: g.size, color: g.color,
        alpha: isReal ? .95 : rand(.35, .8),
        life: 1, decay: 0,
        char: g.char, font: `${g.size.toFixed(1)}px ${g.family}`, spin: rand(-.6, .6),
      }));
    };

    for (const g of glyphs) spawn(g, true);

    // pad to a dense cloud with the junk characters the system was made of, so
    // there is enough matter to actually build a ribbon later
    const target = 2400;
    const extra = Math.max(0, target - glyphs.length);
    const fs = Math.max(9, Math.min(W, H) / 78);
    for (let k = 0; k < extra; k++) {
      // spawn within the text block's bounding box, biased to the middle
      const gx = bx + (Math.random() + Math.random() - 1) * W * .34;
      const gy = by + (Math.random() + Math.random() - 1) * H * .26;
      spawn({
        x: gx, y: gy, size: fs * rand(.8, 1.25),
        char: pick(CH2.giftChars), color: pick(['#7ef7b0', '#3fb5d6', '#cfe8ff', '#2f9d78']),
        family: MONO,
      }, false);
    }

    this.audio.sfx('crackle', { count: 30, spread: 1.1 });
    this.audio.sfx('whoosh', { dur: 1.7, from: 120, to: 3200, gain: .06 });
    this.term.classList.remove('on');

    // let them fly, and let the rain drain away behind them
    await tl.tween(1700, (e) => {
      this.rainAlpha = lerp(.5, 0, e);
      for (const p of this.moeb.items) p.alpha *= .997;
    }, ease.outQuad);
    this.rainAlpha = 0;
    this.rainStopped = true;

    // where each particle has ended up becomes its launch point for the ribbon
    for (const p of this.moeb.items) {
      p.bx = p.x; p.by = p.y;
      p.vx *= .08; p.vy *= .08;
      p.alpha = rand(.45, 1);
      p.size = rand(9, 14);
      p.color = pick(['#7ef7b0', '#3fb5d6', '#dff7ff', '#2aa2c6', '#8ce9ff']);
      p.font = `${p.size.toFixed(1)}px ${MONO}`;
    }
  }

  async formMoebius(tl) {
    this.phase = 'moebius';
    this.moebiusW = .001;
    this.spin = .02;
    this.ry = 1.46;
    this.rx = -.58;

    for (const p of this.moeb.items) {
      p.mode = 'seek';
      p.ease = rand(1.4, 2.6);
      p.drag = .22;
      p.ay = 0;
      p.spin = 0;
      p.alpha = rand(.45, 1);
    }

    this.audio.sfx('swell');
    await tl.tween(4600, (e) => {
      this.spin = lerp(.02, .26, e);
    }, ease.inOutSine);
  }
}
