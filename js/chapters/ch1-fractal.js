/* ch1-fractal.js — CHAPTER 01 · THE FRACTAL UNIVERSE
   WebGL Mandelbrot on the GPU (complex-plane iteration, smooth iteration
   count → gradient palette). The camera dives along a hand-picked coordinate
   path to the 18th magnification, freezes, then thousands of particles
   assemble the number 18 over the Draco starfield. */
import { Chapter } from '../core/chapter.js';
import { Particle, ParticleField, ambient } from '../core/particles.js';
import { sampleLines } from '../core/text-sampler.js';
import { el, clamp, lerp, rand, ease, TAU } from '../core/utils.js';
import { CH1, PROFILE } from '../data/content.js';

const VERT = `attribute vec2 aPos; void main(){ gl_Position = vec4(aPos,0.,1.); }`;

const FRAG = `
precision highp float;
uniform vec2  uRes;
uniform float uScale;        // half-height in complex units
uniform float uCX, uCY;      // center, hi part
uniform float uCXlo, uCYlo;  // center, lo residual (hi+lo ≈ 48-bit)
uniform float uMaxIter;
uniform float uTime;
uniform float uPalette;      // palette rotation
uniform float uGlow;
/* Always 1.0. It is an opaque multiplier inside the Dekker split: with a
   literal 4097.0 the ANGLE/D3D compiler sees t - (t - a) as a and folds
   the whole split away. Verified by reading back (ah == a): it returns 1
   in a pure-constant shader and 0 once one operand comes from a uniform.
   The uniform makes the algebra unprovable at compile time. */
uniform float uOne;

/* --- double-single arithmetic ---

   WebGL 1 has no doubles: every value is carried as a (hi, lo) float pair,
   which emulates ~48 bits of mantissa.

   Every routine here has to be an *error-free* transformation, or the dive
   dies. The first version of this shader computed hi = a.x*b.x and threw
   away the rounding error of that single product, and its add let the low
   word drop out of the sum. Each slip is ~ulp(1) ≈ 6e-8; the orbit map is
   chaotic, so after a few hundred iterations the accumulated error swamps the
   pixel offset (~1e-9 at the bottom of the dive). The orbit then never
   escapes, every pixel takes the interior colour, and the frame goes black —
   that is the "sometimes there is no picture" the chapter was showing.
   Checked against float64 on the same waypoints: with the naive multiply the
   deepest frames escape 0% of sampled pixels; with the two-product below they
   match float64 escape counts exactly, frame for frame.

   two_sum  — Knuth's error-free sum. Written as "select the larger operand,
              then subtract", NOT in the textbook v = s - a form: the compiler
              recognises that shape and reassociates it to zero. Measured on
              this machine: textbook Knuth returns e = 0 for (1, 1e-8) while
              this form returns 1e-8, in both WebGL1 and WebGL2.
   two_prod — Dekker/Veltkamp. Each operand is split into 12+12 bit halves
              with 4097 = 2^12+1 (the split constant for a 24-bit mantissa);
              the rounding error of the product then comes out exactly.
              The 4097.0 is multiplied by uOne so the split cannot be folded.

   With both in place the shader's escape map matches a float64 computation
   pixel for pixel at the deepest waypoint (26.3% escaped on both, 200x120). */
vec2 two_sum(float a, float b){
  float s = a + b;
  bool  o = abs(a) >= abs(b);
  float x = o ? a : b, y = o ? b : a;
  return vec2(s, (x - s) + y);
}
vec2 two_prod(float a, float b){
  float p = a * b;
  float t = a * 4097.0 * uOne;
  float ah = t - (t - a), al = a - ah;
  t = b * 4097.0 * uOne;
  float bh = t - (t - b), bl = b - bh;
  float e = ((ah * bh - p) + ah * bl + al * bh) + al * bl;
  return vec2(p, e);
}
vec2 ds_add(vec2 a, vec2 b){
  vec2 s = two_sum(a.x, b.x);
  return two_sum(s.x, (s.y + a.y) + b.y);
}
vec2 ds_sub(vec2 a, vec2 b){ return ds_add(a, -b); }   // negates both words
vec2 ds_mul(vec2 a, vec2 b){
  vec2 p = two_prod(a.x, b.x);
  float lo = ((p.y + a.x * b.y) + a.y * b.x) + a.y * b.y;
  return two_sum(p.x, lo);
}
/* (scalar, scalar) → ds, exactly. The pixel offset must not be rounded to a
   single float before it meets the centre. */
vec2 ds_scale(float a, float b){ return two_prod(a, b); }

/* seamless five-stop palette: night → violet → teal → gold → night */
vec3 ramp(float x){
  x = fract(x);
  vec3 c0 = vec3(0.020,0.034,0.100);
  vec3 c1 = vec3(0.200,0.080,0.430);
  vec3 c2 = vec3(0.070,0.500,0.660);
  vec3 c3 = vec3(0.980,0.700,0.260);
  vec3 c4 = vec3(0.020,0.034,0.100);
  if (x < 0.25) return mix(c0, c1, x/0.25);
  if (x < 0.50) return mix(c1, c2, (x-0.25)/0.25);
  if (x < 0.75) return mix(c2, c3, (x-0.50)/0.25);
  return mix(c3, c4, (x-0.75)/0.25);
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*uRes) / uRes.y;

  /* c = center + uv * scale. The product uv*scale is carried as an exact
     two-float pair (ds_scale), not rounded to a single float first: at the
     bottom of the dive the offset is ~1e-9 and ulp(1) is ~6e-8, so rounding
     it before the add would wipe it out entirely. */
  vec2 c_r = ds_add(vec2(uCX, uCXlo), ds_scale(uv.x, uScale));
  vec2 c_i = ds_add(vec2(uCY, uCYlo), ds_scale(uv.y, uScale));

  vec2 zr = vec2(0.0), zi = vec2(0.0);
  float iter = 0.0;
  float escaped = 0.0;

  for (int i = 0; i < 900; i++){
    if (iter >= uMaxIter) break;
    vec2 zr2 = ds_mul(zr, zr);
    vec2 zi2 = ds_mul(zi, zi);
    if (zr2.x + zi2.x > 64.0){ escaped = 1.0; break; }   // bailout r=8
    vec2 zrzi = ds_mul(zr, zi);
    zi = ds_add(ds_add(zrzi, zrzi), c_i);
    zr = ds_add(ds_sub(zr2, zi2), c_r);
    iter += 1.0;
  }

  /* Set interior: not pure black. The deep dive spends long stretches inside
     the set, and a flat black field reads as a broken canvas. A faint navy
     floor with a barely-visible contour keeps the frame alive. */
  vec3 col = vec3(0.016, 0.022, 0.052);
  /* The interior is the largest single region in several frames of the dive,
     and at a flat 0.05 luminance it reads as a hole in the picture rather than
     as the inside of the set. A slow drift over the complex plane gives it
     depth without competing with the escaped boundary: broad, low-contrast
     waves, no visible edge. */
  col += 0.072 * vec3(0.50, 0.85, 1.30)
       * (0.5 + 0.5 * sin(uv.x * 7.0 + uv.y * 5.0 + uTime * 0.10))
       * (0.5 + 0.5 * sin(uv.y * 9.0 - uTime * 0.07));
  if (escaped > 0.5){
    float m2 = zr.x*zr.x + zi.x*zi.x;
    float sm = iter + 1.0 - log2(max(0.5*log2(max(m2, 1.0001)), 1e-6));
    float x  = log2(1.0 + sm) * 0.30 + uPalette;
    col = ramp(x);
    /* thin luminous rim where the escape count drops off steeply */
    float rim = smoothstep(0.55, 0.0, fract(x*2.0)) * 0.10 * uGlow;
    col += rim * vec3(1.0, 0.86, 0.55);
    /* pull a little saturation back out: at depth the escape counts cluster
       and the whole frame collapses to one muddy colour */
    col = mix(vec3(dot(col, vec3(.333))), col, 1.18);
    col *= 0.62 + 0.38 * clamp(sm / (uMaxIter * 0.35), 0.0, 1.0);
  }

  /* Vignette, normalised by the frame's aspect. uv is height-normalised, so
     on a wide screen the sides reach |uv.x| ~ 0.8 and a circular falloff
     crushes them to black. Dividing x by the aspect keeps the falloff an
     ellipse that follows the frame instead of a circle that eats the rim. */
  vec2 q = vec2(uv.x * (uRes.y / uRes.x) * 0.92, uv.y);
  float d = length(q);
  col *= 1.02 - smoothstep(0.58, 1.02, d) * 0.40;

  gl_FragColor = vec4(col, 1.0);
}`;

/* Dive path. 18 layers from the whole set (s = 1.35) down to 1.35e-9, a total
   magnification of exactly 10^9 (a constant factor of ~3.16 per layer, so each
   frame still reads as the previous one enlarged).

   The waypoints below were not hand-picked. The old path zoomed radially down
   the seahorse valley and past layer ~11 the whole viewport fell *inside* the
   set — the iteration count never escapes, every pixel takes the interior
   colour, and the screen goes black. That is a property of the path, not of the
   renderer: no affordable iteration budget fixes it.

   The path is also the reason a phone looked emptier than a desktop. The set is
   not self-similar across the *shape* of the frame: the same centre and scale
   sampled through a tall 390x844 strip covers a completely different slice of
   structure than a 1440x900 frame does, and the old track had layers where the
   narrow strip was 0-5% escaped — a flat dark field even though the renderer
   was healthy (verified: glReady true, no context loss, 28-52 ms frames). So
   rather than ship two cameras that would diverge the moment the phone is
   rotated, the track is one greedy 19-waypoint walk scored on the WORSE of a
   1440x900 and a 390x844 sample of every candidate frame.

   Scoring: fixed zoom ratio per layer (10^0.5), lateral drift of at most 0.28
   of the previous frame's width (measured in the narrower of the two frames, so
   a step never reads as a cut), plus a banded coverage term — the frame wants
   to sit on the boundary, roughly 30-62% escaped, and is penalised both when it
   sinks into the interior and when it drifts out into the flat outer field
   where every pixel escapes immediately.

   Result, per layer: escaped fraction desk 23-64%, portrait 36-68%. Every frame
   in both aspects shows boundary structure. Worst case ~510 iterations/pixel at
   the bottom of the dive, which is why the shader cap is 900 and not 1100. */
const LAYERS = 18;   // depth of the dive; the numeral itself comes from PROFILE.age
const S0 = 1.35;                       // opening scale — whole set in view
const S1 = 1.35e-9;                    // last layer — 10^9 total magnification
/* { cx, cy, s, it } — it is the iteration budget for that layer. */
const WAYPOINTS = [
  { cx: -0.662000000000000, cy: 0, s: 1.350000e+00, it: 240 },
  { cx: -0.739730088706769, cy: -0.171001851772540, s: 4.269075e-01, it: 258 },
  { cx: -0.725827841158311, cy: -0.179318552626928, s: 1.350000e-01, it: 276 },
  { cx: -0.726106021165141, cy: -0.191268724838398, s: 4.269075e-02, it: 293 },
  { cx: -0.726106021165141, cy: -0.191268724838398, s: 1.350000e-02, it: 311 },
  { cx: -0.724616260917306, cy: -0.191646315097767, s: 4.269075e-03, it: 329 },
  { cx: -0.724152471541336, cy: -0.192017442319535, s: 1.350000e-03, it: 347 },
  { cx: -0.724076471662146, cy: -0.192056352708419, s: 4.269075e-04, it: 364 },
  { cx: -0.724085902528119, cy: -0.192031053325680, s: 1.350000e-04, it: 382 },
  { cx: -0.724083983416127, cy: -0.192026303482612, s: 4.269075e-05, it: 400 },
  { cx: -0.724083983416127, cy: -0.192026303482612, s: 1.350000e-05, it: 418 },
  { cx: -0.724085453992887, cy: -0.192025856980663, s: 4.269075e-06, it: 436 },
  { cx: -0.724085560556483, cy: -0.192025382807487, s: 1.350000e-06, it: 453 },
  { cx: -0.724085407774936, cy: -0.192025366152196, s: 4.269075e-07, it: 471 },
  { cx: -0.724085407774936, cy: -0.192025366152196, s: 1.350000e-07, it: 489 },
  { cx: -0.724085405593969, cy: -0.192025347495310, s: 4.269075e-08, it: 507 },
  { cx: -0.724085406696489, cy: -0.192025352228602, s: 1.350000e-08, it: 524 },
  { cx: -0.724085407210936, cy: -0.192025353676809, s: 4.269075e-09, it: 542 },
  { cx: -0.724085407548546, cy: -0.192025354026402, s: 1.350000e-09, it: 560 },
];
/* CPU mirror of the shader palette (same five stops, same easing), used only
   when WebGL is unavailable. Returns 0..1 RGB. */
function fallbackRamp(x) {
  x = x - Math.floor(x);
  const c = [
    [0.020, 0.034, 0.100], [0.200, 0.080, 0.430], [0.070, 0.500, 0.660],
    [0.980, 0.700, 0.260], [0.020, 0.034, 0.100],
  ];
  const i = Math.min(3, Math.floor(x * 4)), f = x * 4 - i;
  return c[i].map((v, k) => v + (c[i + 1][k] - v) * f);
}
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const PATH = WAYPOINTS;                // 19 points: layer i ends at PATH[i]

export class FractalChapter extends Chapter {
  constructor(o) {
    super(o); this.mood = 'fractal';
    this.gl = null; this.glReady = false; this._glLost = false;
    this.fbOn = false; this.fb = { img: null, w: 0, h: 0, ctx2: null, data: null, last: 0 };
    this.cam = { ...PATH[0] };
  }

  build() {
    this.el.classList.add('ch-fractal');
    // DOM overlay: title, depth meter, freeze captions
    this.ui = el('div', 'fractal-ui');
    this.ui.innerHTML = `
      <div class="fr-title">
        <span class="kicker">CHAPTER 01 · INFINITE DESCENT</span>
        <h2>${CH1.title}</h2>
        <p class="fr-eq">${CH1.subtitle}</p>
        <p class="fr-cn">${CH1.hint}</p>
      </div>
      <div class="fr-depth">
        <div class="fr-depth-label">MAGNIFICATION</div>
        <div class="fr-depth-val">1×</div>
        <div class="fr-depth-bar"><i></i></div>
        <div class="fr-layer">MANDELBROT SET</div>
      </div>`;
    this.el.appendChild(this.ui);
    this.depthVal = this.ui.querySelector('.fr-depth-val');
    this.depthBar = this.ui.querySelector('.fr-depth-bar i');
    this.layerName = this.ui.querySelector('.fr-layer');

    // starfield backdrop (behind the fractal, revealed during the freeze)
    this.starLayer = this.layer('stars', { z: 1 });
    /* The shader runs up to 900 iterations per pixel on a ds (hi/lo) path.
       At 2× DPR on a 1700px-wide window that is ~7 megapixels of that loop —
       one frame can hold the GPU long enough for Windows' TDR watchdog to
       reset the driver, which is exactly the "sometimes there is no picture".
       Cap the backing store at ~2.6 MP: still crisp, far below the cliff. */
    this.glLayer = this.layer('gl', { z: 2, gl: true, budget: 2.6e6 });
    /* A plain 2D canvas sits in the same stacking position, hidden, and takes
       over if the GPU path is unavailable or dies. It is deliberately below
       the overlay layer so the particle "18" still lands on top of it. */
    this.fbLayer = this.layer('glfb', { z: 2, budget: 1.4e6 });
    this.fbLayer.canvas.style.visibility = 'hidden';
    // the overlay must be transparent: an opaque canvas here would clear to
    // black every frame and hide both layers underneath it
    this.fxLayer = this.layer('fx', { z: 3, alpha: true });
    this.initGL();

    // star field particles for the freeze
    this.stars = new ParticleField(1800);
    this.glyphs = new ParticleField(16000);
    this.ambient = new ParticleField(120);
    this.spawnedStars = false;
    this.seedStars();

    this.resizeStars = () => this.seedStars();
    this.engine.onResize(this.resizeStars);
  }

  initGL() {
    const canvas = this.glLayer.canvas;
    /* A context can be dropped at any time — a GPU reset, a driver update, a
       background tab reclaimed by the OS. Without handlers the canvas keeps
       its last (or a garbled) frame forever and the dive just stops. Take over
       the default behaviour, rebuild everything on restore, and fall back to
       the CPU renderer if it never comes back. */
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();          // required, or the context is never restorable
      this.glReady = false;
      this._glLost = true;
      // the context is gone; whatever is on the canvas is a stale frame
      this._showFallback();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this._glLost = false;
      this._rebuildGL();
      if (this.glReady) this._hideFallback();
    });
    this._rebuildGL();
    /* getContext can return null (blocklisted GPU, a headless/software path,
       or the browser's context-count limit — every chapter here keeps its
       canvases alive for the whole session). Never leave an opaque canvas
       over the starfield: retire it and paint the CPU version instead. */
    if (!this.glReady) this._showFallback();
    /* A backgrounded tab has its GPU work deprioritised and, on some
       machines, its context silently reclaimed. When the page comes back,
       the chapter's own frame loop redraws — but only if leave() has not
       torn that loop down, so nothing extra is needed here beyond ensuring
       the fade state is not stale. */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (this.fbOn) this._watchGL();
    });
  }

  /* Both the WebGL canvas and the fallback canvas are driven every frame.
     If the context dies, comes back, or never arrives, `drawGL` switches to
     the CPU renderer without the rest of the chapter noticing. */
  _showFallback() {
    if (this.fbOn) return;
    this.fbOn = true;
    // retire the dead WebGL canvas; it would otherwise sit opaque on top
    this.glLayer.canvas.style.visibility = 'hidden';
    this.fbLayer.canvas.style.visibility = '';
    this.fbLayer.resize();
  }

  _hideFallback() {
    this.fbOn = false;
    this.fbLayer.canvas.style.visibility = 'hidden';
    this.glLayer.canvas.style.visibility = '';
    // the restored context painted nothing yet; match the current fade state
    this.glLayer.canvas.style.opacity = String(this.fbFade ?? 1);
  }

  _watchGL() {
    /* Called while the CPU path is showing. Some drivers drop the context
       without firing `webglcontextlost`; polling `isContextLost()` catches
       those. A failed `getContext` / compile is retried, but only every few
       seconds — a permanently blocked GPU must not be recompiled every frame. */
    if (this.gl && this.gl.isContextLost?.()) {
      this.glReady = false;
      this._glLost = true;
    }
    if (this.glReady || this._glLost) return;
    const now = performance.now();
    if (now < (this._glRetryAt || 0)) return;
    this._glRetryAt = now + 2500;
    this._rebuildGL();
    if (this.glReady) this._hideFallback();
  }

  _rebuildGL() {
    if (!this.glLayer) return;
    const canvas = this.glLayer.canvas;
    let gl;
    try {
      gl = canvas.getContext('webgl', {
        antialias: false, alpha: false, preserveDrawingBuffer: true,
        // default power preference: 'high-performance' on a hybrid laptop wakes
        // the dGPU, and switching GPUs mid-page is itself a context reset
        powerPreference: 'default', failIfMajorPerformanceCaveat: false,
      });
    } catch (e) { gl = null; }
    if (!gl) { this.glReady = false; return; }
    this.gl = gl;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('[ch1] shader:', gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { this.glReady = false; return; }
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('[ch1] link:', gl.getProgramInfoLog(p)); this.glReady = false; return; }
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    ['uRes', 'uScale', 'uCX', 'uCY', 'uCXlo', 'uCYlo', 'uMaxIter', 'uTime', 'uPalette', 'uGlow', 'uOne']
      .forEach(n => this.u[n] = gl.getUniformLocation(p, n));
    this.glReady = true;
    this._glLost = false;
  }

  /* ------------------------------------------------------------------------
     Adaptive render resolution.

     Cost per frame is iterations × pixels. The dive goes from 240 iterations
     at layer 0 to 560 at layer 18, and the escape-time loop is the expensive
     branch — on a 1080p window a deep frame measured ~470 ms with peaks past
     2.5 s. Windows' TDR watchdog resets a GPU that has been busy for ~2 s, so
     the context was being killed mid-dive and the chapter went black. The
     CPU fallback catches that now, but the right fix is not to trip it: drop
     the backing store while a frame is expensive and restore it when it is
     cheap again. The CSS box is unchanged, so there is no reflow and the
     zoom still looks continuous — only the sampling density moves.
     ---------------------------------------------------------------------- */
  _autoRes() {
    const now = performance.now();
    if (this._lastDrawAt != null) {
      const ms = now - this._lastDrawAt;
      // ignore tab switches / debugger pauses, which are not frame cost
      if (ms < 1500) this._frameMs = this._frameMs == null ? ms : this._frameMs * .8 + ms * .2;
    }
    this._lastDrawAt = now;
    if (now - (this._resAt ?? 0) < 900 || this._frameMs == null) return;
    this._resAt = now;

    /* Frame cost is proportional to pixels, i.e. to scale². Solving for the
       scale that lands on TARGET ms converges in one step, which matters: the
       dive only lasts ~30 s and a slow controller never catches up.

       Two bands, not one, or the controller hunts: a single threshold makes
       every cheap frame scale up, the next frame gets expensive, it scales
       back down, and the picture visibly pulses. Scaling up needs the frame
       to be comfortably inside budget; scaling down is immediate. */
    const TARGET = 55, UP_AT = TARGET * .55, DOWN_AT = TARGET * 1.6;
    /* Floor at .35: below that the upscale is visibly blocky on a 1080p
       window, and a slightly slower frame is a much better trade than a
       picture that looks like a mistake. 0.35 of 1080p at 560 iterations
       measured ~120 ms — well inside the TDR limit. */
    const FLOOR = .35;
    const ms = this._frameMs;
    const cur = this.resScale ?? 1;
    let s = cur;
    if (ms > DOWN_AT) s = cur * Math.sqrt(TARGET / ms);
    else if (ms < UP_AT) s = Math.min(1, cur * 1.12);
    s = Math.max(FLOOR, Math.min(1, s));
    if (Math.abs(s - cur) < .03) return;
    this.resScale = s;
    if (this.glLayer.setScale(s)) this._frameMs = null;
  }

  drawGL(dt = 0) {
    // detect a silently-dropped context (no event fired) before trusting it
    if (this.glReady && this.gl?.isContextLost?.()) {
      this.glReady = false; this._glLost = true;
      this._showFallback();
    }
    if (this.glReady && this.gl && !this._glLost) {
      const gl = this.gl, L = this.glLayer;
      L.resize();                 // picks up a runtime setScale
      this._autoRes();
      gl.viewport(0, 0, L.canvas.width, L.canvas.height);
      // split the centre into a float32 hi part + residual: hi+lo ≈ 48-bit
      const hiX = Math.fround(this.cam.cx), hiY = Math.fround(this.cam.cy);
      gl.uniform2f(this.u.uRes, L.canvas.width, L.canvas.height);
      gl.uniform1f(this.u.uScale, this.cam.s);
      gl.uniform1f(this.u.uCX, hiX);
      gl.uniform1f(this.u.uCY, hiY);
      gl.uniform1f(this.u.uCXlo, Math.fround(this.cam.cx - hiX));
      gl.uniform1f(this.u.uCYlo, Math.fround(this.cam.cy - hiY));
      gl.uniform1f(this.u.uMaxIter, this.maxIter ?? 240);
      gl.uniform1f(this.u.uTime, this.engine.time);
      gl.uniform1f(this.u.uPalette, this.palette ?? 0);
      gl.uniform1f(this.u.uGlow, this.glow ?? 0.42);
      gl.uniform1f(this.u.uOne, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    this.drawGLFallback(dt);
    this._watchGL();
  }

  /* ---- CPU fallback -------------------------------------------------------
     Same maths as the shader, on a coarse grid. float64 loses the centre by
     about 1e-11, so past that depth the zoom is clamped and only the palette
     keeps drifting. The point is that the screen never goes black: a coarse
     Mandelbrot is still a picture. */
  drawGLFallback(dt = 0) {
    const L = this.fbLayer, g = L.ctx;
    if (!g || L.w < 2 || L.h < 2) return;
    /* This path is a safety net, not the show: ~150 columns at 10 fps, with
       the result upscaled. Coarse but unmistakably alive, and the main thread
       keeps enough headroom for the DOM choreography. */
    const fb = this.fb;
    const now = performance.now();
    if (now - (fb.last || 0) < 100) return;
    fb.last = now;
    const step = Math.max(2, Math.ceil(L.w / 150));
    const cols = Math.max(2, Math.ceil(L.w / step));
    const rows = Math.max(2, Math.ceil(L.h / step));
    if (fb.w !== cols || fb.h !== rows || !fb.img) {
      const img = g.createImageData(cols, rows);
      fb.img = img; fb.w = cols; fb.h = rows; fb.data = img.data; fb.last = 0;
    }
    // clamp the zoom to what a double can still resolve: degrade, don't noise
    const scale = Math.max(this.cam.s, 6e-10);
    /* Keep a margin over the deepest layer's 560: the CPU path must see the
       same escape behaviour as the shader, or it renders the last frames black
       even though the GPU path is fine. Measured cost at 620 on the coarse
       grid below is ~13 ms, i.e. well inside this path's 10 fps budget. */
    const maxIter = Math.min(620, Math.round(this.maxIter ?? 240));
    const a = L.w / L.h;
    const pal = this.palette ?? 0, glow = this.glow ?? .42;
    const d = fb.data;
    for (let j = 0; j < rows; j++) {
      const y = (0.5 - (j + 0.5) / rows) * 2 * scale;         // canvas y is down
      for (let i = 0; i < cols; i++) {
        const x = (((i + 0.5) / cols) - 0.5) * 2 * scale * a;
        const cr = this.cam.cx + x, ci = this.cam.cy + y;
        let zr = 0, zi = 0, k = 0, m2 = 0;
        while (k < maxIter) {
          const zr2 = zr * zr, zi2 = zi * zi;
          if (zr2 + zi2 > 64) break;
          zi = 2 * zr * zi + ci;
          zr = zr2 - zi2 + cr;
          m2 = zr * zr + zi * zi;
          k++;
        }
        /* shader uv convention: height-normalised, origin at the centre */
        const ux = ((i + 0.5) / cols - 0.5) * a, uy = 0.5 - (j + 0.5) / rows;
        let r, gg, b;
        if (k >= maxIter) {
          // same interior haze as the shader: an interior of flat RGB(10,13,30)
          // reads as a dead area on the frames where the set fills the frame
          const hz = 0.072 * 255
            * (0.5 + 0.5 * Math.sin(ux * 7 + uy * 5 + this.engine.time * 0.10))
            * (0.5 + 0.5 * Math.sin(uy * 9 - this.engine.time * 0.07));
          r = 10 + hz * 0.50; gg = 13 + hz * 0.85; b = 30 + hz * 1.30;
        }
        else {
          const sm = k + 1 - Math.log2(Math.max(0.5 * Math.log2(Math.max(m2, 1.0001)), 1e-6));
          const px = Math.log2(1 + sm) * 0.30 + pal;
          const c = fallbackRamp(px);
          const rim = Math.max(0, 1 - (px * 2) % 1) * 0.10 * glow;
          const f = 100 * (0.62 + 0.38 * Math.min(1, sm / (maxIter * .35)));
          r = (c[0] + rim) * f; gg = (c[1] + rim * .86) * f; b = (c[2] + rim * .55) * f;
        }
        // same aspect-aware vignette as the shader; the frame-fitted ellipse
        // means q.x = (uv.x / aspect) * 0.92, q.y = uv.y
        const qx = (ux / Math.max(1, a)) * 0.92, qy = uy;
        const vd = Math.sqrt(qx * qx + qy * qy);
        const v = 1.02 - 0.40 * smooth(0.58, 1.02, vd);
        const o = (j * cols + i) * 4;
        d[o] = Math.min(255, r * v); d[o + 1] = Math.min(255, gg * v);
        d[o + 2] = Math.min(255, b * v); d[o + 3] = 255;
      }
    }
    /* `d` already IS fb.img.data (see the createImageData branch above, which
       caches img.data into fb.data). Assigning it back was throwing
       "Cannot assign to read only property 'data' of object '#<ImageData>'"
       every single frame, so the fallback never painted and a lost GPU context
       left a permanently black chapter. */
    fb.ctx2 = fb.ctx2 || document.createElement('canvas').getContext('2d');
    const off = fb.ctx2.canvas;
    if (off.width !== cols || off.height !== rows) { off.width = cols; off.height = rows; }
    fb.ctx2.putImageData(fb.img, 0, 0);
    // the freeze fade is applied via canvas.style.opacity, shared with the
    // WebGL path — don't fade twice here
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = true;
    g.drawImage(off, 0, 0, L.w, L.h);
  }

  seedStars() {
    const L = this.starLayer;
    this.stars.clear();
    // Draco hangs over the deep point: a long winding tail from the upper left
    // down towards the lower right, tilted like the northern sky in November.
    const R = Math.min(L.w, L.h);
    const draco = [
      [-0.03, 0.10], [0.06, 0.15], [0.14, 0.10], [0.21, 0.17], [0.30, 0.14],
      [0.37, 0.22], [0.44, 0.28], [0.50, 0.37], [0.55, 0.46], [0.60, 0.55],
      [0.65, 0.63], [0.72, 0.69], [0.80, 0.73], [0.88, 0.79], [0.95, 0.88],
    ].map(([x, y]) => ({ x: L.w * x, y: L.h * (0.06 + y * 0.9) }));

    const n = 3400;
    for (let i = 0; i < n; i++) {
      const x = rand(0, L.w), y = rand(0, L.h);
      // dense band along the Draco tail, thinner elsewhere
      const density = 0.3 + 0.7 * Math.pow(1 - x / L.w, 1.4);
      if (Math.random() > density) continue;
      const mag = Math.random();
      this.stars.push(new Particle(x, y, {
        // keep every star at least a pixel wide or they never register
        size: mag > .975 ? rand(2.0, 3.1) : mag > .82 ? rand(1.1, 1.9) : rand(.7, 1.1),
        color: mag > .975 ? '#dfeaff' : mag > .9 ? '#ffe9c0' : '#e8eefc',
        alpha: rand(.35, 1), life: 1, decay: 0, glow: mag > .95 ? 10 : 0,
        mode: 'twinkle', extra: { phase: Math.random() * TAU, speed: rand(.4, 1.8) },
      }));
    }
    // the constellation's own stars sit on top, brighter and steadier
    this.constellation = [];
    for (let i = 0; i < draco.length; i++) {
      const d = draco[i];
      const mag = i === 4 || i === 5 || i === 8 ? 1 : rand(.55, .9);   // Eltanin / Rastaban / Thuban
      this.constellation.push({ ...d, mag });
      this.stars.push(new Particle(d.x + rand(-4, 4), d.y + rand(-4, 4), {
        size: 1.6 + mag * 2.4, color: '#eaf2ff', alpha: .72 + .28 * mag, life: 1, decay: 0,
        mode: 'twinkle', extra: { phase: Math.random() * TAU, speed: rand(.25, .7) },
      }));
    }
    this.draco = draco;
    this.flares = [];
    for (let i = 0; i < 7; i++) this.flares.push({ x: rand(0, L.w), y: rand(0, L.h), s: rand(.6, 1.3), t: Math.random() * 10 });
  }

  drawStars(dt) {
    const L = this.starLayer, g = L.ctx, a0 = this.starAlpha ?? 1;
    L.clear();
    if (a0 <= .002) return;
    g.save();
    g.globalAlpha = a0;
    g.fillStyle = '#03040d';
    g.fillRect(0, 0, L.w, L.h);
    // nebula wash: diagonal milky band
    const grad = g.createLinearGradient(0, L.h, L.w, 0);
    grad.addColorStop(0, 'rgba(40,60,120,0.0)');
    grad.addColorStop(.35, 'rgba(60,80,150,0.20)');
    grad.addColorStop(.55, 'rgba(120,110,170,0.11)');
    grad.addColorStop(1, 'rgba(30,40,90,0.0)');
    g.fillStyle = grad; g.fillRect(0, 0, L.w, L.h);

    // faint Draco outline — never named, just there if you look
    if (this.draco) {
      g.strokeStyle = 'rgba(150,185,255,0.10)';
      g.lineWidth = .7;
      g.beginPath();
      this.draco.forEach((d, i) => i ? g.lineTo(d.x, d.y) : g.moveTo(d.x, d.y));
      g.stroke();
    }

    for (const p of this.stars.items) {
      const tw = .65 + .35 * Math.sin(this.engine.time * p.extra.speed + p.extra.phase);
      const a = p.alpha * tw;
      if (a <= .02) continue;
      g.globalAlpha = a;
      g.fillStyle = p.color;
      if (p.size > 1.6) {
        // soft halo without shadowBlur (3.4k shadows is far too slow) — a
        // radial falloff, not a flat disc, or the star reads as a grey blob
        const r = p.size * 3.6;
        const rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        rg.addColorStop(0, p.color);
        rg.addColorStop(.18, p.color);
        rg.addColorStop(1, 'rgba(6,10,26,0)');
        g.globalAlpha = a * .5;
        g.fillStyle = rg;
        g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.globalAlpha = a * .95;
        g.beginPath(); g.arc(p.x, p.y, p.size * .55, 0, TAU); g.fill();
        // diffraction spikes, fading outwards
        const sp = g.createLinearGradient(p.x - p.size * 4.2, p.y, p.x + p.size * 4.2, p.y);
        sp.addColorStop(0, 'rgba(180,205,255,0)');
        sp.addColorStop(.5, 'rgba(220,235,255,.55)');
        sp.addColorStop(1, 'rgba(180,205,255,0)');
        g.fillStyle = sp; g.globalAlpha = a * .7;
        g.fillRect(p.x - p.size * 4.2, p.y - .5, p.size * 8.4, 1);
        const sp2 = g.createLinearGradient(p.x, p.y - p.size * 4.2, p.x, p.y + p.size * 4.2);
        sp2.addColorStop(0, 'rgba(180,205,255,0)');
        sp2.addColorStop(.5, 'rgba(220,235,255,.55)');
        sp2.addColorStop(1, 'rgba(180,205,255,0)');
        g.fillStyle = sp2;
        g.fillRect(p.x - .5, p.y - p.size * 4.2, 1, p.size * 8.4);
      } else {
        g.fillRect(p.x, p.y, p.size, p.size);
      }
    }
    g.restore();
  }

  async enter(tl, sm) {
    /* Re-entry (debug jump, replay) must not inherit the freeze fade: the last
       run left the WebGL canvas at opacity 0 and the glyph field populated. */
    this.glLayer.canvas.style.opacity = '1';
    this.glLayer.canvas.style.visibility = this.fbOn ? 'hidden' : '';
    this.fbLayer.canvas.style.opacity = '1';
    this.fbFade = 1;
    this.glyphList = null; this.glyphTime = 0;
    this.glyphs.clear();
    this.fxLayer.clear();
    this.paletteDrift = true;
    this.palette = 0; this.glow = .55; this.maxIter = 220;
    this.resScale = 1; this._frameMs = null; this._lastDrawAt = null; this._resAt = 0;
    this.glLayer?.setScale(1);
    this.starAlpha = 0;
    this.cam = { ...PATH[0] };
    this.drawStars(0);
    this.drawGL(0);

    // frame loop: fractal + twinkling backdrop + glyph overlay. Every task
    // registered with frame() survives leave()/re-entry only by being
    // re-registered, so this loop is created fresh on each enter.
    this.frame((dt) => {
      if (this.paletteDrift !== false) this.palette = (this.palette + dt * 0.010) % 1;
      this.drawGL(dt);      // internally falls back to the CPU path
      this.drawStars(dt);
      this.drawFx(dt);
    });

    // --- 1. title in ---
    this.ui.classList.add('show-title');
    await tl.wait(3600);
    if (tl.cancelled) return;

    // --- 2. the dive: 18 magnification layers ---
    this.ui.classList.add('show-depth');
    const names = CH1.layers;
    for (let i = 1; i <= LAYERS; i++) {
      if (tl.cancelled) return;
      const from = { ...this.cam };
      const to = PATH[i];
      // each layer takes a little less time, then the last ones slow to savour it
      const dur = i === 1 ? 2600 : lerp(1750, 950, (i - 1) / LAYERS) * (i > 15 ? 1.3 : 1);
      this.maxIter = PATH[i].it;
      await tl.tween(dur, (e) => {
        this.cam.cx = lerp(from.cx, to.cx, e);
        this.cam.cy = lerp(from.cy, to.cy, e);
        this.cam.s = Math.exp(lerp(Math.log(from.s), Math.log(to.s), e));
        this.updateDepthUI(i - 1 + e);
      }, i === 1 ? ease.inOutSine : ease.inOutCubic);
      this.audio.sfx('tick', { gain: .1 + i * .008, hz: 880 + i * 26 });
      this.layerName.textContent = names[Math.min(names.length - 1, Math.floor(i / 2.6))];
    }

    // --- 3. freeze exactly at layer 18 ---
    this.layerName.textContent = names[names.length - 1];
    this.depthBar.parentElement.classList.add('hot');
    this.ui.classList.add('frozen');
    this.audio.sfx('softchime');
    this.audio.sfx('sealthud', { gain: .25 });
    this.paletteDrift = false;
    this.glow = 1.25;
    await tl.wait(900);
    if (tl.cancelled) return;

    // the fractal dissolves into the starfield behind it
    await tl.tween(2600, (e) => {
      this.glLayer.canvas.style.opacity = String(1 - e);
      this.fbLayer.canvas.style.opacity = String(1 - e);
      this.fbFade = 1 - e;
      this.starAlpha = e;
    }, ease.inOutCubic);
    if (tl.cancelled) return;

    // freeze captions stack in
    const caps = el('div', 'fr-freeze');
    caps.innerHTML = CH1.freeze.map((c, i) => `<span style="--i:${i}">${c}</span>`).join('');
    this.ui.appendChild(caps);
    await tl.wait(420);
    caps.classList.add('on');
    await tl.wait(2000);
    if (tl.cancelled) return;

    // --- 4. thousands of particles assemble "18" over the starfield ---
    await this.spawnEighteen(tl);
    await tl.wait(1800);
    this.ui.classList.add('eighteen');     // mute the surrounding UI
    const sign = el('div', 'fr-sign');
    sign.innerHTML = `<b>${PROFILE.age}</b><i>一束数学的光，正在向无穷深处坠落</i>`;
    this.ui.appendChild(sign);
    await tl.wait(700);
    sign.classList.add('on');
    await tl.wait(4600);
    if (tl.cancelled) return;

    // --- 5. hand over to chapter 2: code swallows the screen ---
    await this.fadeToTerminal(tl, sm);
  }

  updateDepthUI(layer) {
    const e = clamp(layer / LAYERS);
    const mag = Math.pow(S0 / S1, e);      // 1× … 1e9×
    const ex = e * 9;
    this.depthVal.textContent = mag < 10 ? mag.toFixed(1) + '×'
      : ex < 4 ? Math.round(mag).toLocaleString() + '×'
        : '10' + String(Math.round(ex)).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]) + '×';
    this.depthBar.style.width = (e * 100).toFixed(1) + '%';
    if (layer >= LAYERS - 2) this.depthBar.parentElement.classList.add('hot');
  }

  async spawnEighteen(tl) {
    const L = this.fxLayer;
    const W = L.w, H = L.h;
    // a dense mask: ~4px spacing keeps the counters of the "8" open so the
    // shape still reads after the glyphs land on it
    const pts = sampleLines([{ text: CH1.particles.headline, size: Math.min(W, H) * .60, family: '"Cinzel", serif', weight: 700, tracking: -6 }],
      { width: W, height: H, step: 4 });

    const chars = '0123456789';
    this.glyphs.clear();
    const charsList = [];
    const cx = W / 2, cy = H / 2;
    for (const pt of pts) {
      // start from a wide ring around the screen
      const a = Math.atan2(pt.y - cy, pt.x - cx) + rand(-.5, .5);
      const r = Math.max(W, H) * rand(.55, 1.0);
      const sx = cx + Math.cos(a) * r, sy = cy + Math.sin(a) * r * .75;
      const col = Math.random() < .22 ? '#f4d98b' : Math.random() < .5 ? '#cfe4ff' : '#9fd7ff';
      // glyphs must stay a little narrower than the 4px sample spacing, or the
      // digits bleed into each other and the shape reads as noise
      const size = rand(5, 8);
      const p = this.glyphs.push(new Particle(sx, sy, {
        tx: pt.x, ty: pt.y, mode: 'seek', ease: rand(4.6, 7.2),
        size, color: col, alpha: rand(.5, .9), life: 1, decay: 0,
        char: chars[(Math.random() * chars.length) | 0], font: `${size.toFixed(1)}px "Cinzel", monospace`, glow: 4,
      }));
      if (p) charsList.push(p);
      if (this.glyphs.length % 210 === 0) {
        // yield to keep the freeze frame responsive
        await new Promise(r => requestAnimationFrame(r));
        if (tl.cancelled) return;
      }
    }
    this.glyphList = charsList;
    this.glyphTime = 0;
  }

  drawFx(dt) {
    const L = this.fxLayer, g = L.ctx;
    L.clear();
    if (!this.glyphList) return;
    this.glyphTime += dt;
    // scramble glyphs early, settle to shimmering later
    const settle = clamp((this.glyphTime - 2.4) / 1.4);
    const reroll = lerp(1.6, 0.06, settle);
    const n = Math.ceil(this.glyphList.length * reroll * dt);
    for (let i = 0; i < n; i++) {
      const p = this.glyphList[(Math.random() * this.glyphList.length) | 0];
      p.char = p.char === '1' ? '8' : p.char === '8' ? '1' : String((Math.random() * 10) | 0);
    }
    this.glyphs.update(dt);

    // bloom pass — cheap halo instead of per-glyph shadowBlur (5k shadows
    // drops the frame rate to ~20 fps; two lighter passes look the same)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '9px "Cinzel", monospace';
    for (const p of this.glyphs.items) {
      if (!p.alive) continue;
      const tw = .82 + .18 * Math.sin(this.glyphTime * 2.1 + p.x * .01);
      g.globalAlpha = p.alpha * tw * .34;
      g.fillStyle = p.color;
      g.fillText(p.char, p.x, p.y);
    }
    g.restore();
    this.glyphs.draw(g, { glow: false });
  }

  async fadeToTerminal(tl, sm) {
    // a rising wall of code swallows the screen, then cut to CH2
    const L = this.fxLayer, g = L.ctx;
    this.codeWall = { y: L.h + 60, rows: [] };
    for (let i = 0; i < 40; i++) this.codeWall.rows.push({ x: (i / 40) * L.w + rand(-8, 8), speed: rand(900, 2200), t: 0 });
    this.frame((dt) => { });
    await tl.tween(1500, (e) => {
      const L = this.fxLayer, g = L.ctx;
      const h = L.h * e;
      const gr = g.createLinearGradient(0, L.h - h, 0, L.h);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(.4, 'rgba(2,14,6,0.9)');
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = gr;
      g.fillRect(0, L.h - h, L.w, h);
    }, ease.inQuad);
    this.audio.sfx('whoosh', { dur: 1.2, from: 300, to: 60 });
    await sm.veilOn({ ms: 420 });
    sm.advance();
  }

  async leave(ms) {
    await super.leave(ms);
    /* Put the visuals back to a clean slate. enter() does this too, but a
       chapter can be re-entered from the debug menu at any point, and the
       freeze tween may have left the fractals at opacity 0 and the "18"
       particles frozen mid-flight. */
    this.glLayer.canvas.style.opacity = '1';
    this.fbLayer.canvas.style.opacity = '1';
    this.fbFade = 1;
    this.ui.classList.remove('show-title', 'show-depth', 'eighteen', 'frozen');
    this.glyphList = null; this.glyphTime = 0;
    this.glyphs.clear();
    this.fxLayer.clear();
  }
}
