/* ch5-finale.js — CHAPTER 05 · BIRTH OF A NEW ERA
   The last act, and the only one that begins in darkness rather than light:
   the archive closes, reality reboots, and the whole screen fills with code.

   Everything after that is a single Particle class doing different jobs in
   sequence — rain, then a numeral assembled from the rain's own characters,
   then four firework physics families, then typography, then the last poem.
   No static images anywhere: the "18", the fireworks and every word after
   them are drawn per frame from sampled font masks.

   The chapter never ends by advancing; it settles. The final frame is the
   screen the visitor is meant to sit with. */
import { Chapter } from '../core/chapter.js';
import { Particle, ParticleField } from '../core/particles.js';
import { el, clamp, lerp, rand, pick, ease, TAU } from '../core/utils.js';
import { sampleLines } from '../core/text-sampler.js';
import { CH5, PROFILE } from '../data/content.js';

const MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
/* escape text that is interpolated into innerHTML. The final line is the one
   piece of this UI the visitor can edit (profile.magicWords), so it must not be
   able to inject markup. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));const DISPLAY = '"Cinzel", "Times New Roman", serif';
const SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
const CJK = '"Songti SC","SimSun","STSong","Source Han Serif SC","Noto Serif CJK SC",serif';

const GOLD = ['#fff6da', '#ffe7a8', '#ffd273', '#f6b845', '#e09b32', '#c4832a'];
const ICE = ['#ffffff', '#dff4ff', '#bfe6ff', '#9fd7ff', '#7cc4f5', '#b9c6ff'];
const VIOLET = ['#f1ebff', '#d8c9ff', '#bba4ff', '#9b7fff', '#7d5cf0', '#9fd7ff'];

const RAMP_GOLD = ['#fffdf0', '#ffeaa8', '#ffd070', '#eda43b', '#a96b22'];
const WILLOW_RAMP = ['#fffbe6', '#ffeeb4', '#ffd884', '#f0b64e', '#8c5a1c'];
const RAMP_VIOLET = ['#f7f2ff', '#dccdff', '#b9a2ff', '#8e6dff', '#5b42b8'];

export class FinaleChapter extends Chapter {
  constructor(o) {
    super(o);
    this.mood = 'finale';
    this.num = o.num;
    this.kicker = o.kicker;
    this.ps = new ParticleField(18000);
    this._rain = [];
    this._glyphs = [];
    this._timers = [];
    this._mc = document.createElement('canvas').getContext('2d');

    this.t = 0;
    this.phase = 'idle';
    this.rainMul = 1;
    this.rainDim = 0;
    this.dimA = 0;
    this.pointA = 0;
    this.scrambleRate = 1.4;

    this.cell = 14;
    this.rainFont = `12px ${MONO}`;
    this.rainPool = CH5.rainChars.split('');
    this.rainSpan = 1;
  }

  /* ------------------------------------------------------------------ build */

  build() {
    this.el.classList.add('ch-finale');

    this.fx = this.layer('fx', { z: 2, alpha: true });

    this.ui = el('div', 'fn-ui');
    this.ui.innerHTML = `
      <div class="fn-act"><b>${this.num || '05'}</b> · ${this.kicker || 'BIRTH OF A NEW ERA'}</div>

      <div class="fn-ghost" aria-hidden="true">${PROFILE.age}</div>

      <div class="fn-shutdown" aria-hidden="true">
        <div class="fn-shut-lines"></div>
      </div>

      <div class="fn-reboot" aria-hidden="true">REBOOTING <span>REALITY</span>...</div>

      <div class="fn-transition" aria-hidden="true">
        <div class="fn-tr-line">${CH5.transition[0]}</div>
        <div class="fn-tr-big">${PROFILE.prevAge} <i>&rarr;</i> ${PROFILE.age}</div>
        <div class="fn-tr-line">${CH5.transition[4]}</div>
      </div>

      <div class="fn-labels" aria-hidden="true"></div>

      <div class="fn-caption" aria-hidden="true">${CH5.happy.sub}</div>

      <div class="fn-declare" aria-hidden="true">
        <p>${CH5.declaration.second[0]}</p>
        <p>${CH5.declaration.second[1]}</p>
      </div>

      <div class="fn-final-kicker" aria-hidden="true">${CH5.finalWords.kicker}</div>

      <div class="fn-frame">
        <div class="fn-frame-kicker">${CH5.end.title}</div>
        <h1 class="fn-frame-title">HAPPY BIRTHDAY</h1>
        <div class="fn-frame-rule"><i></i><em>✦</em><i></i></div>
        <p class="fn-frame-line">${esc(CH5.end.lines[0])}</p>
        <p class="fn-frame-line">${esc(CH5.end.lines[1])}</p>
        <p class="fn-frame-cn">${esc(CH5.end.lines[2])}</p>
        <div class="fn-frame-bday">${CH5.end.bday}</div>
        <div class="fn-frame-last">${CH5.end.last}</div>
        <button class="fn-replay" type="button">${CH5.end.replay}</button>
      </div>

      <div class="fn-flash" aria-hidden="true"></div>
    `;
    this.el.appendChild(this.ui);

    this.shut = this.ui.querySelector('.fn-shutdown');
    this.shutLines = this.ui.querySelector('.fn-shut-lines');
    this.reboot = this.ui.querySelector('.fn-reboot');
    this.ghost = this.ui.querySelector('.fn-ghost');
    this.tr = this.ui.querySelector('.fn-transition');
    this.labels = this.ui.querySelector('.fn-labels');
    this.caption = this.ui.querySelector('.fn-caption');
    this.declare = this.ui.querySelector('.fn-declare');
    this.finalKicker = this.ui.querySelector('.fn-final-kicker');
    this.frameEl = this.ui.querySelector('.fn-frame');
    this.flashEl = this.ui.querySelector('.fn-flash');
    this.replayBtn = this.ui.querySelector('.fn-replay');

    this.replayBtn.addEventListener('click', () => {
      this.audio.sfx('click');
      location.reload();
    });

    this.frame((dt) => this.tick(dt));

    this.engine.onResize(() => {
      if (this.el.classList.contains('is-active') && this.phase === 'rain') this.seedRain();
    });
  }

  /* ---------------------------------------------------------------- drawing */

  tick(dt) {
    if (!this.el.classList.contains('is-active')) return;
    const L = this.fx;
    if (!L || !L.w) return;
    const g = L.ctx, W = L.w, H = L.h;
    this.t += dt;

    g.clearRect(0, 0, W, H);
    if (this.dimA > .002) {
      g.fillStyle = `rgba(0,0,0,${this.dimA})`;
      g.fillRect(0, 0, W, H);
    }

    this.drawRain(g, W, H, dt);

    /* ---- physics ---- */
    const arr = this.ps.items;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.update(dt);

      if (p.ramp && p.life > 0) {
        const idx = Math.min(p.ramp.length - 1, ((1 - p.life) * p.ramp.length) | 0);
        if (idx !== p._ri) { p._ri = idx; p.color = p.ramp[idx]; }
      }
      if (p.scramble && p.char && this.scrambleRate > 0 && Math.random() < this.scrambleRate * dt) {
        p.char = this.rainPool[(Math.random() * this.rainPool.length) | 0];
      }
      if (p.life <= 0) arr.splice(i, 1);
    }

    /* ---- code glyphs (the 18, and any character-built text) ---- */
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of arr) {
      if (p.kind !== 'glyph' || !p.char) continue;
      const a = p.alpha * (p.a0 ?? 1);
      if (a <= .01) continue;
      g.globalAlpha = Math.min(1, a);
      g.fillStyle = p.color;
      if (p.font && g.font !== p.font) g.font = p.font;
      g.fillText(p.char, p.x, p.y);
    }
    g.restore();

    /* ---- sparks / text dots, additive ---- */
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const p of arr) {
      if (p.kind !== 'spark' && p.kind !== 'dot') continue;
      const a = p.alpha * (p.a0 ?? 1);
      if (a <= .008) continue;

      if (p.trail) {
        g.globalAlpha = a * .34;
        g.strokeStyle = p.color;
        g.lineWidth = Math.max(.7, p.size * .9);
        g.beginPath();
        g.moveTo(p.x - p.vx * (p.trailLen || .05), p.y - p.vy * (p.trailLen || .05));
        g.lineTo(p.x, p.y);
        g.stroke();
      }

      // bloom first, then the core: cheaper than shadowBlur by an order of
      // magnitude and reads the same on a dark field. Text dots keep their
      // bloom tight — a wide halo would smear neighbouring samples together
      // and the letterforms would stop reading.
      g.globalAlpha = a * (p.bloom ?? .22);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.size * (p.bloomR ?? 3.2), 0, TAU);
      g.fill();

      g.globalAlpha = Math.min(1, a);
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, TAU);
      g.fill();
    }
    g.restore();

    /* ---- the single gold point, before the last words ---- */
    if (this.pointA > .004) {
      const cx = W / 2, cy = H / 2;
      const pulse = 1 + Math.sin(this.t * 1.9) * .12;
      /* a point, not a sun: a tight core with a short halo. The old radius was
         ~240px and read as a glowing ball sitting behind the poem. */
      const R = Math.min(W, H) * .006 * pulse;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, R * 7);
      grd.addColorStop(0, `rgba(255,252,240,${this.pointA})`);
      grd.addColorStop(.18, `rgba(255,238,180,${this.pointA * .85})`);
      grd.addColorStop(.42, `rgba(244,190,84,${this.pointA * .26})`);
      grd.addColorStop(1, 'rgba(244,190,84,0)');
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = grd;
      g.beginPath();
      g.arc(cx, cy, R * 7, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  drawRain(g, W, H, dt) {
    if (!this._rain.length || this.rainDim <= .002) return;
    for (const p of this._rain) {
      p.y += p.speed * this.rainMul * dt;
      if (p.y > H + 24) { p.y -= p.span; p.x = p.baseX; }
      if (Math.random() < dt * .55) p.char = this.rainPool[(Math.random() * this.rainPool.length) | 0];
    }
    g.save();
    g.font = this.rainFont;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of this._rain) {
      const a = p.alpha * this.rainDim;
      if (a <= .008) continue;
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.fillText(p.char, p.x, p.y);
    }
    g.restore();
  }

  /* ------------------------------------------------------------ rain field */

  seedRain() {
    const L = this.fx;
    if (!L || !L.w) return;
    this._rain.length = 0;

    const cell = Math.max(12, Math.round(L.w / 82));
    this.cell = cell;
    this.rainFont = `${Math.round(cell * .92)}px ${MONO}`;
    const cols = Math.ceil(L.w / cell) + 1;

    for (let c = 0; c < cols; c++) {
      // a column carries one word repeated down its own trail, so a keyword
      // becomes legible in the rain without breaking the character grid
      const word = pick(CH5.rainWords);
      const trail = 15 + ((Math.random() * 10) | 0);
      const speed = rand(65, 245);
      const span = L.h + trail * cell + 48;
      const baseX = c * cell + cell * .5;
      const tinted = Math.random() < .08;
      for (let i = 0; i < trail; i++) {
        const head = i === trail - 1;
        this._rain.push({
          x: baseX,
          baseX,
          y: rand(-L.h, L.h * .6) + i * cell,
          char: word[i % word.length],
          color: head ? (tinted ? '#ffe8ae' : '#e2fff1')
            : tinted ? (i > trail - 4 ? '#f4d98b' : '#8a6a2c')
              : i > trail - 4 ? '#7ef7b0' : '#3fae86',
          alpha: .1 + (i / trail) * .62,
          speed,
          span,
          size: cell,
        });
      }
    }
    this.phase = 'rain';
  }

  /* ---------------------------------------------------------- text sampling */

  /** measure a string at 100px, then return the size that fits it to maxW.
      `tracking` is a per-em letter-spacing ratio (as used by sampleLines). */
  fit(text, maxW, family, weight = 600, maxSize = Infinity, tracking = 0) {
    const g = this._mc;
    g.font = `${weight} 100px ${family}`;
    const w = g.measureText(text).width + tracking * 100 * Math.max(0, text.length - 1);
    return Math.min(maxSize, maxW / Math.max(1, w / 100));
  }

  /**
   * Sample a (possibly multi-line) text mask and spawn particles that fly to
   * it from outside the frame. Returns the particles so the script can later
   * scatter exactly this group.
   */
  formText({
    lines,
    family = DISPLAY,
    weight = 700,
    size,
    step = 4,
    colors = GOLD,
    chars = null,
    entry = 'edges',
    easeBase = 1.9,
    perPoint = 1,
    jitter = 1.4,
    alpha = .95,
    dot = [1.1, 2.0],
    bloomR = 2.1,
    glyphScale = .92,
    alphaJit = .22,
    dy = 0,
  }) {
    const L = this.fx;
    const W = L.w, H = L.h;

    const norm = lines.map(l => ({
      lineHeight: 1.16,
      ...l,
      size: l.size ?? size,
      family: l.family ?? family,
      weight: l.weight ?? weight,
    }));

    const pts = sampleLines(norm, {
      width: W, height: H, step,
      fontFamily: family, weight,
    });

    const out = [];
    const cx = W / 2, cy = H / 2;
    const spreadX = W * .8, spreadY = H * .8;
    const pool = chars ? [...chars] : null;

    for (const pt of pts) {
      /* per-line spacing: a line may override the global `step` (see
         sampleLines). Everything that depends on density — dot radius, jitter —
         follows the line's own spacing, not the block's. */
      const lineStep = norm[pt.li]?.step ?? step;
      const lineDot = norm[pt.li]?.dot ?? dot;
      /* The jitter is what keeps a text mask from reading as a rigid grid, but
         it must stay well under the sample spacing: once the two are
         comparable, edge samples scatter into their neighbours and the
         letterform turns into a soft cloud. */
      const jit = Math.min(jitter, lineStep * .42);

      for (let k = 0; k < perPoint; k++) {
        const tx = pt.x + rand(-jit, jit);
        const ty = pt.y + dy + rand(-jit, jit);

        let sx, sy;
        if (entry === 'bottom') {
          sx = cx + rand(-spreadX, spreadX);
          sy = cy + spreadY + rand(0, H * .35);
        } else if (entry === 'top') {
          sx = cx + rand(-spreadX, spreadX);
          sy = cy - spreadY - rand(0, H * .35);
        } else if (entry === 'orbit') {
          const a = rand(0, TAU);
          const r = Math.max(W, H) * (.58 + rand(0, .42));
          sx = cx + Math.cos(a) * r;
          sy = cy + Math.sin(a) * r * .78;
        } else if (entry === 'center') {
          sx = cx + rand(-W * .34, W * .34);
          sy = cy + rand(-H * .34, H * .34);
        } else {
          const edge = (Math.random() * 4) | 0;
          if (edge === 0) { sx = cx + rand(-spreadX, spreadX); sy = cy - spreadY - rand(0, H * .3); }
          else if (edge === 1) { sx = cx + rand(-spreadX, spreadX); sy = cy + spreadY + rand(0, H * .3); }
          else if (edge === 2) { sx = cx - spreadX - rand(0, W * .3); sy = cy + rand(-spreadY, spreadY); }
          else { sx = cx + spreadX + rand(0, W * .3); sy = cy + rand(-spreadY, spreadY); }
        }

        const col = typeof colors === 'function'
          ? colors(pt, out.length)
          : colors[(Math.random() * colors.length) | 0];
        /* dot radius scales with the sample spacing: ~0.42 of a step leaves
           visible gaps between samples, so the letterform's edge stays crisp
           instead of turning into a soft blob */
        const s = chars ? Math.max(6, lineStep * glyphScale)
          : lineStep * rand(lineDot[0], lineDot[1]);

        const p = this.ps.push(new Particle(sx, sy, {
          tx, ty, mode: 'seek',
          ease: easeBase * rand(.82, 1.2),
          drag: .06, ay: 0, ax: 0,
          size: s, color: col, alpha: 1, life: 1, decay: 0,
          char: chars ? pool[(Math.random() * pool.length) | 0] : null,
          font: chars ? `${s.toFixed(1)}px ${MONO}` : null,
        }));
        if (!p) continue;
        p.kind = chars ? 'glyph' : 'dot';
        /* a little variance in opacity keeps a glyph field from reading as a
           solid block: the mask stays legible, the surface stays alive */
        p.a0 = alpha * (chars ? rand(1 - alphaJit, 1) : 1);
        p.bloomR = bloomR;
        p.scramble = !!chars;
        out.push(p);
      }
    }
    return out;
  }

  /** throw a formed group outward; it decays into sparks on its own */
  scatter(list, {
    speed = [110, 380], decay = [.6, 1.1], ay = 55,
    drag = .3, colors = null, upward = false,
  } = {}) {
    const L = this.fx;
    const W = L.w, H = L.h;
    for (const p of list) {
      const base = Math.atan2(p.y - H / 2, p.x - W / 2) || rand(0, TAU);
      const a = base + rand(-.55, .55);
      const s = rand(speed[0], speed[1]);
      p.mode = 'free';
      p.tx = null;
      p.ty = null;
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s - (upward ? rand(20, 90) : 0);
      p.ay = ay;
      p.drag = drag;
      p.decay = rand(decay[0], decay[1]);
      p.scramble = false;
      if (colors) p.color = pick(colors);
    }
  }

  /* ------------------------------------------------------------- fireworks */

  firework(kind, x, y, opts = {}) {
    const L = this.fx;
    const W = L.w, H = L.h;
    if (!W) return;

    const spawn = (o) => {
      const px = x + (o.dx || 0);
      const py = y + (o.dy || 0);
      const p = this.ps.push(new Particle(px, py, o));
      if (!p) return null;
      p.kind = 'spark';
      p.a0 = 1;
      if (o.ramp) p.ramp = o.ramp;
      if (o.trail) { p.trail = true; p.trailLen = o.trailLen || .05; }
      return p;
    };

    const n = opts.n || 420;
    const scale = opts.scale || 1;

    /* A real shell snaps open fast, then almost stops — strong drag, not a
       slow bleed. With drag .84 the terminal radius is v/1.71, so the muzzle
       speeds below are chosen to land each shell at a visible size. */
    if (kind === 'chrysanthemum') {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-.055, .055);
        // alternating ray lengths give the chrysanthemum its spokes
        const s = rand(430, 620) * scale * (i % 4 === 0 ? 1.12 : i % 4 === 2 ? .88 : 1);
        spawn({
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          ay: 13, drag: .86, decay: rand(.13, .19),
          size: rand(1.5, 2.9), color: pick(GOLD), ramp: RAMP_GOLD,
        });
      }
    } else if (kind === 'peony') {
      // three nested shells, outermost slowest — a sphere rather than a disc
      const shells = [
        { frac: .38, lo: 560, hi: 700, size: [1.3, 2.0], dec: [.12, .17] },
        { frac: .34, lo: 360, hi: 470, size: [1.5, 2.3], dec: [.14, .19] },
        { frac: .28, lo: 170, hi: 300, size: [1.7, 2.6], dec: [.17, .23] },
      ];
      for (const sh of shells) {
        const count = Math.round(n * sh.frac);
        for (let i = 0; i < count; i++) {
          const a = rand(0, TAU);
          const s = rand(sh.lo, sh.hi) * scale;
          spawn({
            vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            ay: 9, drag: .87, decay: rand(sh.dec[0], sh.dec[1]),
            size: rand(sh.size[0], sh.size[1]), color: pick(VIOLET), ramp: RAMP_VIOLET,
          });
        }
      }
    } else if (kind === 'willow') {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        // wider speed spread than the other shells: the willow's strands
        // arrive at different times and that is what makes it look like hair
        const s = rand(300, 700) * scale;
        spawn({
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - rand(0, 60),
          // willow keeps its velocity much longer, then hangs and droops
          ay: 92, drag: .46, decay: rand(.075, .115),
          size: rand(1.3, 2.4), color: pick(GOLD), ramp: WILLOW_RAMP,
          trail: true, trailLen: .055,
        });
      }
    } else if (kind === 'celebration') {
      const bursts = opts.bursts || 5;
      for (let b = 0; b < bursts; b++) {
        const bx = rand(-W * .22, W * .22);
        const by = rand(-H * .13, H * .13);
        const hue = rand(0, 360);
        for (let i = 0; i < 96; i++) {
          const a = rand(0, TAU);
          const s = rand(380, 560) * scale;
          spawn({
            dx: bx, dy: by,
            vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            ay: 15, drag: .84, decay: rand(.16, .24),
            size: rand(1.4, 2.6),
            color: `hsl(${hue + rand(-24, 24)},92%,${rand(58, 80)}%)`,
          });
        }
      }
    }
  }

  /* ------------------------------------------------------------------- DOM */

  reset() {
    this.clearTimers();
    this._glyphs = [];
    this._rain.length = 0;
    this.ps.clear();
    this.shutLines.innerHTML = '';
    this.labels.innerHTML = '';
    this.shut.classList.remove('on', 'closing');
    this.reboot.classList.remove('on', 'gone');
    this.ghost.classList.remove('on');
    this.tr.classList.remove('on', 'out');
    this.caption.classList.remove('on');
    this.declare.classList.remove('on');
    this.finalKicker.classList.remove('on');
    this.frameEl.classList.remove('on');
    this.caption.style.top = '';
    this.finalKicker.style.top = '';
    this.t = 0;
    this.phase = 'idle';
    this.rainMul = 1;
    this.rainDim = 0;
    this.dimA = 0;
    this.pointA = 0;
    this.scrambleRate = 1.4;
  }

  clearTimers() {
    this._timers.forEach(id => clearInterval(id));
    this._timers = [];
  }

  async leave(ms) {
    this.clearTimers();
    this._rain.length = 0;
    this._glyphs = [];
    this.ps.clear();
    this.frameEl.classList.remove('on');
    await super.leave(ms);
  }

  writeLine(text, cls = '') {
    const n = el('div', 'fn-shut-line ' + cls);
    n.textContent = text;
    this.shutLines.appendChild(n);
    void n.offsetWidth;
    n.classList.add('on');
    return n;
  }

  tabLabel(name) {
    const n = el('div', 'fn-lab');
    n.textContent = name;
    this.labels.appendChild(n);
    void n.offsetWidth;
    n.classList.add('on');
    this._timers.push(setTimeout(() => n.classList.remove('on'), 2500));
    this._timers.push(setTimeout(() => n.remove(), 3400));
  }

  flashNow() {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
  }

  async loadFonts(tl) {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load(`700 100px ${DISPLAY}`),
          document.fonts.load(`600 100px ${SERIF}`),
          document.fonts.load(`500 100px ${CJK}`),
        ]),
        new Promise(r => setTimeout(r, 2200)),
      ]);
    } catch (e) { /* the fallbacks are close enough */ }
  }

  /* ------------------------------------------------------------ choreography */

  async enter(tl, sm) {
    /* CH4 lowers a black veil and advances without lifting it. */
    await sm.veilOff(1100);
    if (tl.cancelled) return;

    this.reset();
    this.audio.setMood('finale', { fade: 3.5 });
    await this.loadFonts(tl);
    if (tl.cancelled) return;
    await tl.wait(260);

    /* ================= I · closing the archive ========================== */
    this.shut.classList.add('on');
    await tl.wait(460);
    for (const line of CH5.shutdown) {
      if (tl.cancelled) return;
      this.writeLine(line);
      this.audio.sfx('tick', { gain: .02, hz: 2100 });
      await tl.wait(700);
    }
    await tl.wait(820);
    if (tl.cancelled) return;
    this.audio.sfx('tick', { gain: .03, hz: 680 });

    /* ================= II · reboot ====================================== */
    this.shut.classList.add('closing');
    await tl.wait(620);
    this.shut.classList.remove('on');

    this.reboot.classList.add('on');
    this.audio.sfx('swell');
    await tl.wait(1500);
    if (tl.cancelled) return;

    this.flashNow();
    this.reboot.classList.remove('on');
    this.reboot.classList.add('gone');
    this.seedRain();
    this.rainDim = 0;
    this.rainMul = 1;
    await tl.tween(700, (e) => { this.rainDim = e; }, ease.outQuad);
    this.audio.sfx('whoosh', { dur: 2, from: 140, to: 2800, gain: .06 });
    await tl.wait(3800);
    if (tl.cancelled) return;

    /* ================= III · the rain slows, a shape waits behind it ===== */
    this.ghost.classList.add('on');
    await tl.tween(2600, (e) => {
      this.rainMul = lerp(1, .05, e);
      this.rainDim = lerp(1, .3, e);
    }, ease.inOutSine);
    await tl.wait(420);
    if (tl.cancelled) return;

    /* ================= IV · 18, made of the rain's own characters ======== */
    const L = this.fx;
    const W = L.w, H = L.h;
    const s18 = Math.min(W * .66, H * .62);
    /* ~72 samples across the numeral's height: dense enough for the bowl of
       the 8 to read, sparse enough that neighbouring glyphs never merge */
    const step = clamp(Math.round(s18 / 72), 5, 9);

    this.ghost.classList.remove('on');
    this.scrambleRate = 2.2;
    const eighteen = this.formText({
      lines: [{ text: String(PROFILE.age), size: s18, family: DISPLAY, weight: 700, tracking: s18 * .015, lineHeight: 1 }],
      step,
      chars: CH5.rainChars,
      colors: ['#7ef7b0', '#7ef7b0', '#a8ffd2', '#3fb5d6', '#dff7ff', '#f4d98b'],
      entry: 'edges',
      easeBase: 2.0,
      perPoint: 1,
      jitter: 1.6,
      alpha: .96,
      glyphScale: .86,
    });
    this._glyphs = eighteen;

    this.audio.sfx('magic');
    await tl.tween(3200, (e) => { this.rainDim = lerp(.3, .045, e); }, ease.inOutSine);
    if (tl.cancelled) return;
    this.scrambleRate = .7;

    /* the numeral holds — two full seconds, as if the system is checking it */
    await tl.wait(1900);
    if (tl.cancelled) return;

    /* ================= V · age transition ================================ */
    this.tr.classList.add('on');
    this.audio.sfx('softchime');
    await tl.wait(1200);
    if (tl.cancelled) return;
    this.audio.sfx('swell');
    await tl.wait(1800);
    if (tl.cancelled) return;
    this.tr.classList.add('out');
    await tl.wait(520);
    if (tl.cancelled) return;

    /* ================= VI · the great explosion ========================== */
    this.flashNow();
    this.audio.sfx('boom', { gain: .6, freq: 44, dur: 2.8 });
    this.audio.sfx('crackle', { count: 36, spread: 1.1 });
    this.scatter(eighteen, { speed: [320, 1150], ay: 105, decay: [.5, .9], colors: GOLD });
    this._glyphs = [];
    await tl.wait(820);
    if (tl.cancelled) return;
    this.ps.clear();
    this.ghost.classList.remove('on');

    /* ================= VII · four fireworks ============================== */
    const launch = (kind, x, y, o = {}) => {
      this.firework(kind, x, y, o);
      this.audio.sfx('boom', { gain: .34, freq: kind === 'peony' ? 58 : 66, dur: 1.9 });
      this.audio.sfx('crackle', { count: 18, spread: 1.3 });
    };

    /* 01 · chrysanthemum — gold, radial, slow fall */
    this.tabLabel(CH5.fireworks[0].name);
    launch('chrysanthemum', W * .5, H * .30);
    launch('chrysanthemum', W * .5, H * .30, { n: 200, scale: .62 });
    await tl.wait(3000);
    if (tl.cancelled) return;

    /* 02 · peony — blue-violet, layered sphere */
    this.tabLabel(CH5.fireworks[1].name);
    launch('peony', W * .30, H * .30);
    await tl.wait(900);
    if (tl.cancelled) return;
    launch('peony', W * .70, H * .34, { n: 300, scale: .78 });
    await tl.wait(2500);
    if (tl.cancelled) return;

    /* 03 · golden willow — meteor tails, very slow fall */
    this.tabLabel(CH5.fireworks[2].name);
    launch('willow', W * .42, H * .27);
    await tl.wait(1000);
    if (tl.cancelled) return;
    launch('willow', W * .63, H * .29, { n: 260, scale: .85 });
    await tl.wait(2800);
    if (tl.cancelled) return;

    /* 04 · celebration — the whole sky at once */
    this.tabLabel(CH5.fireworks[3].name);
    launch('celebration', W * .5, H * .33, { bursts: 6 });
    await tl.wait(700);
    if (tl.cancelled) return;
    this.audio.sfx('swell');
    await tl.wait(1900);
    if (tl.cancelled) return;

    /* ================= VIII · HAPPY BIRTHDAY, formed by particles ======== */
    const hbSize = this.fit('BIRTHDAY', W * .84, DISPLAY, 700, H * .24);
    const hb = this.formText({
      lines: CH5.happy.lines.map(t => ({
        text: t, size: hbSize, family: DISPLAY, weight: 700,
        tracking: hbSize * .055, lineHeight: 1.06,
      })),
      step: clamp(Math.round(hbSize / 62), 2, 4),
      colors: (pt) => {
        const t = (pt.y - H * .3) / (H * .5);
        const roll = Math.random();
        if (t < .34) return roll < .55 ? pick(GOLD) : pick(VIOLET);
        if (t > .72) return roll < .55 ? pick(ICE) : pick(GOLD);
        return roll < .4 ? pick(GOLD) : roll < .75 ? pick(VIOLET) : pick(ICE);
      },
      entry: 'edges',
      /* ω here is the spring frequency: settling takes ≈ 4/ω seconds. At 1.6
         the cloud was still ~45px off after 3.5s and got scattered mid-flight,
         so the words only ever read as a smear. 4.2 lands them in ~1.2s and
         then holds dead still for the rest of the act. */
      easeBase: 4.2,
      jitter: 2.3,
      dot: [.34, .52],
      alpha: .96,
    });
    this._glyphs = hb;

    const blockH = CH5.happy.lines.length * hbSize * 1.06;
    this.caption.style.top = `${Math.min(H - 40, H / 2 + blockH / 2 + hbSize * .42)}px`;

    this.audio.sfx('softchime');
    await tl.wait(800);
    if (tl.cancelled) return;
    this.caption.classList.add('on');

    /* a few small fireworks keep going around the words — but only while the
       words are on screen. Left running, these little shells orbit the rest of
       the act as rings of dots and eat the last poem. */
    const sparkle = setInterval(() => {
      if (tl.cancelled || !this._glyphs.length) return;
      const x = rand(W * .08, W * .92);
      const y = rand(H * .12, H * .42);
      if (this.ps.length < 7000) this.firework('chrysanthemum', x, y, { n: 80, scale: .36 });
    }, 2600);
    this._timers.push(sparkle);

    await tl.wait(3600);
    if (tl.cancelled) return;
    clearInterval(sparkle);

    /* ================= IX · the declaration ============================== */
    this.caption.classList.remove('on');
    this.scatter(hb, { speed: [50, 190], ay: 18, decay: [.5, .9] });
    this._glyphs = [];
    await tl.wait(1100);
    if (tl.cancelled) return;

    const d1Size = this.fit(CH5.declaration.first[1], W * .72, SERIF, 600, H * .08);
    const decl = this.formText({
      lines: CH5.declaration.first.map(t => ({
        text: t, size: d1Size, family: SERIF, weight: 600,
        tracking: d1Size * .035, lineHeight: 1.55,
      })),
      step: clamp(Math.round(d1Size / 16), 2, 4),
      colors: ICE,
      entry: 'edges',
      /* the spring has to be done before the hold expires, otherwise the line is
         only ever a cloud that gets scattered mid-flight */
      easeBase: 2.1,
      jitter: 1.6,
      dot: [.30, .46],
      dy: -H * .02,
    });
    this._glyphs = decl;
    await tl.wait(3300);
    if (tl.cancelled) return;

    this.scatter(decl, { speed: [40, 150], ay: 30, decay: [.7, 1.1] });
    this._glyphs = [];
    await tl.wait(800);
    if (tl.cancelled) return;

    /* the second pair is DOM type: a slower, lower, warmer register than the
       particle line above it — it floats up out of the dark */
    this.declare.classList.add('on');
    this.audio.sfx('softchime');
    await tl.wait(3600);
    if (tl.cancelled) return;
    this.declare.classList.remove('on');
    await tl.wait(700);
    if (tl.cancelled) return;

    /* ================= X · Still becoming. =============================== */
    const sSize = this.fit(CH5.declaration.last, W * .62, DISPLAY, 700, H * .13);
    const still = this.formText({
      lines: [{
        text: CH5.declaration.last, size: sSize, family: DISPLAY, weight: 700,
        tracking: sSize * .05, lineHeight: 1,
      }],
      step: clamp(Math.round(sSize / 26), 3, 5),
      colors: GOLD,
      entry: 'edges',
      easeBase: 1.8,
      jitter: 1.8,
      dot: [.34, .50],
      dy: 0,
    });
    this._glyphs = still;
    this.audio.sfx('softchime');
    await tl.wait(5200);
    if (tl.cancelled) return;

    /* ================= XI · THE FINAL WORDS ============================== */
    this.scatter(still, { speed: [30, 120], ay: -8, decay: [.5, .9], upward: true });
    this._glyphs = [];
    await tl.wait(1200);
    if (tl.cancelled) return;

    await tl.tween(2200, (e) => { this.dimA = e * .82; }, ease.inOutSine);
    if (tl.cancelled) return;

    this.pointA = 0;
    await tl.tween(1400, (e) => { this.pointA = e; }, ease.outQuad);
    this.audio.sfx('softchime');
    await tl.wait(1700);
    if (tl.cancelled) return;

    const cjkSize = this.fit(CH5.finalWords.cn[1], W * .8, CJK, 500, H * .2);
    const enSize = this.fit(CH5.finalWords.en, W * .74, SERIF, 600, H * .045);

    /* the kicker sits clear above the first glyph row; at cjkSize*.95 it landed
       inside the 一朝梦醒 band and read as debris in the middle of the line */
    this.finalKicker.style.top = `${H / 2 - cjkSize * 1.62}px`;
    this.finalKicker.classList.add('on');

    const poem = this.formText({
      lines: [
        { text: CH5.finalWords.cn[0], size: cjkSize, family: CJK, weight: 500, tracking: cjkSize * .03, lineHeight: 1.3 },
        { text: CH5.finalWords.cn[1], size: cjkSize, family: CJK, weight: 500, tracking: cjkSize * .03, lineHeight: 1.3 },
        { text: CH5.finalWords.en, size: enSize, family: SERIF, weight: 600, tracking: enSize * .1, lineHeight: 2.1,
          /* the coda is ~4x smaller than the Chinese above it. On the block's
             own 4px grid its serif stems are only one sample wide, so the line
             dissolved into speckle; a 2px grid with fatter dots keeps the
             capitals connected without touching the CJK lines. */
          step: clamp(Math.round(enSize / 20), 2, 3), dot: [.55, .78] },
      ],
      step: clamp(Math.round(cjkSize / 30), 3, 4),
      colors: GOLD,
      entry: 'orbit',
      easeBase: 1.9,
      jitter: 1.5,
      dot: [.34, .54],
      dy: H * .015,
    });
    this._glyphs = poem;

    await tl.tween(2200, (e) => { this.pointA = lerp(1, .18, e); }, ease.inOutSine);
    this.audio.sfx('magic');
    await tl.wait(6600);
    if (tl.cancelled) return;

    /* ================= XII · epilogue ==================================== */
    this.audio.setMood('epilogue', { fade: 6 });

    for (const p of poem) {
      p.mode = 'free';
      p.tx = null; p.ty = null;
      p.vx = rand(-14, 14);
      p.vy = rand(-70, -26);
      p.ay = -5;
      p.drag = .42;
      p.decay = rand(.16, .28);
    }
    this._glyphs = [];
    this.finalKicker.classList.remove('on');

    await tl.wait(1100);
    if (tl.cancelled) return;
    await tl.tween(1800, (e) => { this.pointA = lerp(.18, 0, e); }, ease.inOutSine);

    this.frameEl.classList.add('on');
    this.audio.sfx('chime');
    sm.setProgress(1);
  }
}
