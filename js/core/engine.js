/* engine.js — shared RAF loop, layered canvases, DPR-aware sizing.
   Every chapter registers draw/update callbacks; the engine drives them
   while the chapter is active. Global alpha (used by transitions) is
   exposed so canvas content can fade with the DOM.

   Canvas layers: created inside a chapter element via eng.createLayer(). */
export class Engine {
  constructor() {
    this.layers = new Set();
    this.tasks = new Set();
    this.last = performance.now();
    this.time = 0;
    this.fps = 60;
    this._acc = 0; this._frames = 0;
    this._raf = null;
    this._onResize = [];
    window.addEventListener('resize', () => { this._resizeAll(); this._onResize.forEach(f => f()); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this._resizeAll());
  }

  /** create a full-bleed canvas layer under `parent` element.
      `gl: true` leaves the context unclaimed so the chapter can create WebGL.
      `budget` caps the backing-store pixel count: a shader that runs 1000
      iterations per pixel must not be handed a 7-megapixel HiDPI canvas,
      or one frame can stall the GPU long enough for the driver to reset it. */
  createLayer(parent, { alpha = false, z = 0, gl = false, budget = 0, scale = 1 } = {}) {
    const c = document.createElement('canvas');
    c.style.position = 'absolute';
    c.style.inset = '0';
    c.style.width = '100%';
    c.style.height = '100%';
    c.style.zIndex = String(z);
    c.style.pointerEvents = 'none';
    parent.appendChild(c);
    const layer = {
      canvas: c,
      ctx: gl ? null : c.getContext('2d', { alpha }),
      w: 0, h: 0, dpr: 0,
      /* runtime resolution multiplier, independent of the device DPR. A shader
         whose cost is iterations × pixels can drop this while it is expensive
         and raise it back once it is cheap — the CSS box never changes, so
         nothing reflows. */
      _scale: scale,
      resize: () => {
        let dpr = Math.min(window.devicePixelRatio || 1, 2) * layer._scale;
        const r = c.getBoundingClientRect();
        const w = Math.max(1, Math.round(r.width));
        const h = Math.max(1, Math.round(r.height));
        if (budget) dpr = Math.min(dpr, Math.sqrt(budget / Math.max(1, w * h)));
        // skip when nothing changed — resizing a canvas wipes it
        if (w === layer.w && h === layer.h && dpr === layer.dpr) return;
        layer.w = w; layer.h = h; layer.dpr = dpr;
        c.width = Math.max(1, Math.round(w * dpr));
        c.height = Math.max(1, Math.round(h * dpr));
        layer.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      },
      /** change the render resolution at runtime (1 = native, .5 = half-res) */
      setScale: (s) => {
        const v = Math.max(.15, Math.min(2, s));
        if (Math.abs(v - layer._scale) < 1e-3) return false;
        layer._scale = v;
        layer.resize();
        return true;
      },
      clear: () => layer.ctx?.clearRect(0, 0, layer.w, layer.h),
      destroy: () => { lay._ro?.disconnect(); c.remove(); this.layers.delete(layer); },
    };
    // chapters build their canvases BEFORE the element is attached to the DOM,
    // so the first getBoundingClientRect() is 0×0. The ResizeObserver picks up
    // the real size the moment the element is laid out.
    const lay = layer;
    if (typeof ResizeObserver !== 'undefined') {
      lay._ro = new ResizeObserver(() => {
        const before = layer.w * 10000 + layer.h;
        layer.resize();
        if (layer.w * 10000 + layer.h !== before) this._onResize.forEach(f => { try { f(); } catch (e) { console.error(e); } });
      });
      lay._ro.observe(c);
    }
    layer.resize();
    this.layers.add(layer);
    return layer;
  }

  _resizeAll() { this.layers.forEach(l => l.resize()); }

  onResize(fn) { this._onResize.push(fn); }

  /** register a per-frame task: fn(dt, t) */
  add(fn) { this.tasks.add(fn); return () => this.tasks.delete(fn); }
  remove(fn) { this.tasks.delete(fn); }

  start() {
    if (this._raf != null) return;
    this.last = performance.now();
    const loop = (now) => {
      const dt = Math.min(50, now - this.last) / 1000;
      this.last = now;
      this.time += dt;
      this._acc += dt; this._frames++;
      if (this._acc >= .5) { this.fps = this._frames / this._acc; this._acc = 0; this._frames = 0; }
      for (const fn of [...this.tasks]) {
        try { fn(dt, this.time); } catch (e) { console.error(e); this.tasks.delete(fn); }
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  stop() { if (this._raf) cancelAnimationFrame(this._raf); this._raf = null; }
}

/** Global pointer tracker (normalised -1..1), used by parallax + finale interaction */
export class Pointer {
  constructor() {
    this.x = 0; this.y = 0;
    this.tx = 0; this.ty = 0;
    this.down = false;
    this.downTime = 0;
    const upd = (cx, cy) => {
      this.tx = (cx / innerWidth) * 2 - 1;
      this.ty = (cy / innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', e => upd(e.clientX, e.clientY), { passive: true });
    window.addEventListener('pointerdown', e => { this.down = true; this.downTime = performance.now(); upd(e.clientX, e.clientY); }, { passive: true });
    window.addEventListener('pointerup', () => { this.down = false; }, { passive: true });
    window.addEventListener('touchmove', e => { if (e.touches[0]) upd(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  }
  update(dt) {
    const k = 1 - Math.pow(.001, dt);
    this.x += (this.tx - this.x) * k * .9;
    this.y += (this.ty - this.y) * k * .9;
  }
}

/** Resize-aware, DPR-aware text-mask sampler used by particle text effects.
    Returns array of {x,y} points in canvas CSS px. */
export function sampleTextMask(text, opts = {}) {
  const {
    font = '700 200px Cinzel, serif',
    letterSpacing = 0,
    step = 4,
    width = 1200,
    height = 400,
    lines = null,
    maxWidth = null,
  } = opts;
  const off = document.createElement('canvas');
  off.width = width; off.height = height;
  const g = off.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font;
  // letterSpacing is supported in modern Chromium
  if (letterSpacing && 'letterSpacing' in g) g.letterSpacing = letterSpacing + 'px';

  if (lines) {
    const lh = height / lines.length;
    lines.forEach((ln, i) => {
      const size = ln.size || opts.fontSize;
      if (size) g.font = font.replace(/\d+px/, size + 'px');
      g.fillText(ln.text, width / 2, lh * i + lh / 2);
    });
  } else {
    g.fillText(text, width / 2, height / 2);
  }
  const data = g.getImageData(0, 0, width, height).data;
  const pts = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (data[(y * width + x) * 4 + 3] > 128) pts.push({ x, y });
    }
  }
  return pts;
}

/** Measure the black bounding box of sampled points (crop empty margins). */
export function bbox(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
