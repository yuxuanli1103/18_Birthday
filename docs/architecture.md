# Architecture

This document describes how Project18 is built: the runtime model, the scene machine, the rendering layers, the personalisation data flow, and the two LLM endpoints. It is written against the source as it stands; where a claim is about behaviour that cannot be exercised without an API key, that is stated.

- [1. Runtime model](#1-runtime-model)
- [2. File layout and responsibilities](#2-file-layout-and-responsibilities)
- [3. The chapter contract](#3-the-chapter-contract)
- [4. Scene manager](#4-scene-manager)
- [5. Rendering engine](#5-rendering-engine)
- [6. Particles and text sampling](#6-particles-and-text-sampling)
- [7. Audio](#7-audio)
- [8. Personalisation data flow](#8-personalisation-data-flow)
- [9. The server](#9-the-server)
- [10. LLM endpoints](#10-llm-endpoints)
- [11. Failure modes and fallbacks](#11-failure-modes-and-fallbacks)
- [12. Constraints and trade-offs](#12-constraints-and-trade-offs)

---

## 1. Runtime model

There are two processes and no build step.

```
┌───────────────────────────────┐        ┌──────────────────────────────┐
│ Browser                       │        │ Node ≥ 18 (server/server.js) │
│                               │        │                              │
│ index.html → js/main.js       │  HTTP  │ static files from project/   │
│   native ES modules           │ <────> │ /api/letter  ──┐             │
│   Canvas 2D + WebGL 1         │        │ /api/potion  ──┤             │
│   Web Audio                   │        │ /api/health    │             │
│   localStorage (profile)      │        │                ▼             │
└───────────────────────────────┘        │   DeepSeek /chat/completions │
                                         └──────────────────────────────┘
```

- The browser loads `index.html`, which references `js/main.js` as `<script type="module">`. Everything else is imported from there via relative specifiers. There is no bundler: the browser resolves the module graph itself, which is why the page must be served over HTTP (native modules are blocked under `file://`).
- The server is a single dependency-free `node:http` process. It serves the project directory as static files and implements three JSON endpoints. It is the only holder of the API key.
- State that survives a reload lives in `localStorage` under one key, `p18.profile.v1`. There is no server-side session, database, or cookie.

Node and browser never share code. `js/` and `server/` are separate module trees; the only contract between them is the JSON shape of `/api/letter` and `/api/potion`.

## 2. File layout and responsibilities

```
index.html            stage DOM: boot screen, chrome, #transition, #debug
config.html           personalisation form (local only)
js/main.js            composition root: builds Engine, AudioEngine, SceneManager,
                      registers the five chapters, wires keyboard + query params
js/core/
  chapter.js          abstract base: layer(), frame(), preload(), build/enter/leave
  scene-manager.js    one-chapter-at-a-time state machine, veil, progress bar
  engine.js           single RAF loop; createLayer(); DPR + pixel budget; sampleTextMask()
  timeline.js         cancellable clock: wait/tween/loop, cancel() on leave
  particles.js        Particle (critically-damped spring) + ParticleField
  text-sampler.js     renders text to an offscreen canvas, samples opaque pixels
  moebius.js          parametric Möbius strip → points
  audio-engine.js     Web Audio synthesis; nine mood profiles
  utils.js            easing, colour, clamp, math
js/data/
  content.js          all copy, as templates over profile.age / prevAge
  profile.js          defaults, sanitizeRaw, derive, load/save, singleton `profile`
js/chapters/          ch1-fractal, ch2-terminal, ch3-ministry, ch4-magic, ch5-finale
js/fx/                crest, ink, patronus, potion, archive, emblem (DOM/SVG/canvas effects)
js/config.js          configuration page controller (imports profile.js)
css/                  main.css (tokens) + per-chapter stylesheets + config.css
server/
  server.js           static server, routing, .env loader, two AI handlers
  prompts.js          PERSONAS, letterSystem(), potionSystem(), describeProfile()
  nlp.js              LEXICON, analyse(), contextLine()
python/mandelbrot.py  standalone NumPy/Pillow Mandelbrot (not loaded by the page)
```

Two rules keep this readable:

1. **Copy is data, not markup.** Chapters never contain user-facing strings; they read from `content.js`, which itself is templated over the derived profile. Changing the age changes every chapter without touching a chapter file.
2. **Personalisation is one module.** `profile.js` is the only place that knows how a name, date or portrait becomes an age, a house colour, a document number. Chapters consume the derived singleton; they never parse raw input.

## 3. The chapter contract

`js/core/chapter.js` defines the lifecycle every scene implements.

```js
export class Chapter {
  constructor(app, opts = {}) { this.app = app; this.opts = opts; this.layers = []; }
  layer(opts)        { /* create + register a canvas layer via the Engine */ }
  frame(fn)          { /* register a per-frame callback */ }
  async preload()    {}   // optional: fonts, masks, textures
  build()            {}   // create DOM + layers; called once
  async enter(tl, sm) {}  // choreography; tl is this chapter's cancellable Timeline
  leave()            {}   // remove engine tasks, clear timers, release listeners
}
```

- `build()` runs once, before the chapter is shown. It creates the DOM and layers. Expensive geometry (Mandelbrot waypoints, particle targets) is computed here.
- `enter(timeline, sceneManager)` runs the choreography. The `timeline` belongs to the chapter and is cancelled by the manager when the chapter leaves, so a chapter can `await` freely without leaking a running clock. `sceneManager` is passed so the chapter can request the next chapter or advance progress.
- `leave()` must be idempotent and complete: stop per-frame callbacks, clear timeouts, drop references. The manager calls it exactly once per visit.

Chapters may take over the inter-chapter veil themselves (for example, chapter 4 fades to black before its final act); `veilOn`/`veilOff` are idempotent so whichever party acts first wins.

## 4. Scene manager

`js/core/scene-manager.js` is a small state machine over an ordered list of chapters.

```js
class SceneManager {
  register(chapter)         // append in order
  async startNow(index)     // build + enter a specific chapter (used by ?chapter=)
  async next()              // leave current, veil, build/enter the next
  async jumpTo(id)          // by chapter id, with veil
  async advance()           // progress-driven advance used by chapters
  setProgress(p)            // 0..1, drives the chrome progress bar
  veilOn() / veilOff()      // idempotent full-screen fade
}
```

Key behaviours:

- **One active chapter.** `next()` awaits `leave()` on the current chapter before building the next, so two scenes never render into the same layers.
- **Timeline ownership.** Each `enter()` receives a fresh `Timeline`. On leave the manager calls `timeline.cancel()`, which rejects any pending `wait`/`tween` and stops `loop` callbacks. This is the single mechanism that prevents "ghost" timers continuing after a skip.
- **Idempotent veil.** `veilOn`/`veilOff` check current opacity before transitioning, so a chapter that fades out and the manager that also fades out do not double-fade.
- **Progress.** The manager reports a fractional progress for the chrome bar; chapters call `setProgress` as they cross beats.

The boot screen and the per-chapter keyboard shortcuts live in `main.js`, not the manager: the manager knows nothing about DOM input.

## 5. Rendering engine

`js/core/engine.js` owns exactly one `requestAnimationFrame` loop for the whole app.

- **Layers.** `createLayer({ alpha, z, gl, budget, scale })` creates a `<canvas>` positioned by CSS and returns a handle. Canvas 2D and WebGL layers coexist; the fractal is a WebGL layer, everything else is 2D.
- **DPR.** Each layer is sized to `min(devicePixelRatio, 2)`. The cap exists because a 3× phone DPR would quadruple fragment work for no visible gain.
- **Pixel budget.** A layer may declare `budget` (max pixels). If `cssWidth × cssHeight × dpr²` exceeds it, the layer is downscaled internally and upscaled by CSS. The fractal uses this to stay under the Windows TDR watchdog threshold (~2.6 MP for the deep-zoom layer).
- **Per-frame callbacks.** `frame(fn)` registers a callback invoked with `(dt, t)`; callbacks are keyed per chapter so `leave()` can drop them in bulk.
- **`sampleTextMask(text, opts)`.** Renders text to an offscreen canvas at a target size, reads `getImageData`, and returns the opaque pixel coordinates as an array of `{x, y}`. This is the bridge from typography to particles (chapter 1's "18", chapter 5's HAPPY BIRTHDAY and the final numeral).
- **`bbox()`.** Returns the measured bounding box of a string for layout decisions made in code (not CSS).

The engine never draws scene content itself; it schedules and sizes. All drawing is chapter code.

## 6. Particles and text sampling

`js/core/particles.js` exposes one `Particle` and one `ParticleField`, used by every scene that has moving points.

- A `Particle` holds position, velocity, target, and a few visual attributes. Motion toward `target` is a **critically damped spring**: acceleration `= ω²(target − x) − 2ω·v`. With damping exactly `2ω` it settles without overshoot, which is why text assembled from particles does not jitter at rest.
- A `ParticleField` owns a pooled array and draws it to a 2D context. Adding/removing particles reuses slots; fields are sized once (chapter 5 uses 18,000) and reconfigured rather than reallocated.
- **Text → particles.** `sampleTextMask` yields points in canvas space; the field assigns each particle the nearest free point (or a random subset) as its target. When the target set changes (a new word), targets are reassigned and the spring does the transition.

The same primitive drives chapter 1's assembled age, chapter 2's Möbius braid, chapter 3's gold dust and living portrait, chapter 4's potion vapour, and chapter 5's rain, fireworks and typography. This is a deliberate consolidation: one spring, one pool, one draw path.

## 7. Audio

`js/core/audio-engine.js` synthesises every sound with the Web Audio API — there are no audio files.

- A single `AudioContext` is created on the first user gesture (the BEGIN click), because browsers refuse to start audio otherwise. `main.js` races audio init against a 2-second timeout so a blocked context never delays the show.
- **Mood profiles.** Nine named moods (`boot`, `fractal`, `terminal`, `moebius`, `ministry`, `archive`, `potion`, `finale`, `epilogue`) set oscillator types, filter cutoffs, and rhythmic parameters. Chapters call `audio.setMood(name)` at transitions.
- Sounds are short, procedural cues (a rising sweep, a paper rustle, a wax-seal thud) plus a low ambient bed. The mute toggle suspends the context.

Audio is best-effort throughout: no scene depends on a sound having played.

## 8. Personalisation data flow

```mermaid
flowchart TD
    CFG[config.html + js/config.js] -->|saveRaw| LS[(localStorage<br/>p18.profile.v1)]
    LS -->|loadRaw| RAW[raw object]
    RAW --> SAN[sanitizeRaw<br/>clamp · whitelist · trim]
    SAN --> DER[derive<br/>age · words · documentNo · wand.text]
    DER --> PROF[profile singleton]
    PROF --> CONTENT[content.js templates]
    PROF --> CH[chapters]
    CONTENT --> CH
    PHOTO[user photo] -->|canvas 720px JPEG| CFG
```

- **Defaults.** `defaultRaw()` returns a complete placeholder profile: `name: 'Your Name'`, `nameCn: '你的名字'`, `magicName: 'Your Wizarding Name'`, house `slytherin`, a placeholder wand and patronus, `magicWords: '一朝梦醒，我已名满天下。'`, and the silhouette portrait. Nothing in the source identifies a real person.
- **Sanitisation.** `sanitizeRaw()` clamps every field: strings are trimmed and length-limited, keys are checked against whitelists (house, patronus, wand wood/core/length/flexibility), numbers are clamped. Unknown keys fall back to the default. This is what makes a corrupted or hand-edited `localStorage` harmless.
- **Derivation.** `derive()` computes `age` and `prevAge` from `birthDate`, the words for both (`ageWord`, `prevAgeWord`, English and Chinese), `documentNo` (a deterministic id), `house` colours, `wand.text`, and the issue date. `content.js` templates read these, so one date change propagates to every chapter.
- **Portrait.** `js/config.js` reads the chosen file into a canvas, downscales so the longest side is ≤ 720 px, and stores a JPEG data URL plus a `portraitPos` (x/y/scale for cropping). It is never uploaded.
- **Consumption.** Chapters import the `profile` singleton and read fields at build time. `promptProfile(p)` returns only `{ name, nameCn, magicName, house, age }` — the exact subset sent to the server.

Because `profile` is a module-level singleton, `config.js` writes to `localStorage` and then reloads `index.html`; it does not mutate the running singleton (which would require every chapter to re-derive). The reload is the contract.

## 9. The server

`server/server.js` is a single file with three concerns.

### Static serving

- Requests are mapped to the project root: `normalize(join(ROOT, rel))`, then rejected unless the resolved path `startsWith(ROOT + sep)`. This blocks `../` traversal after URL-decoding (decoding errors return 400, traversal returns 403).
- **Dotfiles are denied** (`.env`, `.git`, `.gitignore`): any path segment beginning with `.` returns 404. The top-level `server/` and `_tools/` directories are also denied, so the prompts and the source of the server are not downloadable.
- A small MIME map covers HTML, JS, CSS, JSON, SVG, JPG/PNG, WOFF2. Unknown types are served as `application/octet-stream`.
- `/` resolves to `index.html`.

### Request handling

- `body(req, 64 * 1024)` reads the request body with a hard 64 KB cap; oversized or malformed JSON returns 400.
- CORS: the `Access-Control-Allow-Origin` header echoes the request origin **only if it matches** `localhost`, `127.0.0.1` or `[::1]` (with optional port); otherwise no ACAO header is sent. `Vary: Origin` is always set. `OPTIONS` returns 204. This means a random website cannot drive the local server.
- Errors are logged as `[p18] <path> <code>` — never with the body or the key.

### Configuration

- A 15-line `loadDotEnv()` parses `.env` into `process.env` (it does not override variables already set in the real environment). No dependency.
- The key is read once at startup. The startup banner prints only `online` / `OFFLINE`.
- `EADDRINUSE` exits with code 1 and a clear message.

## 10. LLM endpoints

Both endpoints share the same skeleton: validate → clean → build prompt → call with timeout → validate/normalise → fall back on failure. Both always return HTTP 200 with a `source` field, so the client never has to treat an AI failure as a page failure.

### `POST /api/letter`

Request: `{ character, message, profile? }`.

1. **Validate.** `character` must be one of the eight ids in `PERSONAS`; otherwise 400. `message` is trimmed and length-capped.
2. **Clean.** `cleanProfile()` clamps the profile fields; control characters are stripped so the reader's text cannot inject prompt structure.
3. **Analyse.** `nlp.analyse(message)` produces a shallow `{ sentiment, topics, intensity, note }`, passed to the model as tone-only context via `contextLine()`.
4. **Compose.** `letterSystem(profile)` produces the base system prompt: role, context (turning `n`, one final sentence at `n−1`), eight rules, and the profile clause. The handler appends the chosen persona's style block (`persona.style`) and passes the reader's message as the user turn.
5. **Call.** `chat()` posts to `${BASE_URL}/chat/completions` with `temperature: 1.05`, `max_tokens: 700`, `Bearer ${API_KEY}`, wrapped in an `AbortController` with `AI_TIMEOUT_MS`.
6. **Validate language.** `mostlyChinese(text)` compares CJK count against Latin (weighted ×1/3). A failure triggers one retry; a second failure falls back.
7. **Tidy.** `tidyLetter()` removes a leading "here is…", Markdown, an invented salutation or signature, and stray quotes.
8. **Respond.** `{ ok, source: 'deepseek', text, persona, analysis }`, or `{ ok, source: 'offline', text, persona }` on any failure.

### `POST /api/potion`

Request: `{ wish, profile? }`.

1. **Validate.** `wish` trimmed and capped; empty returns 400.
2. **Compose.** `potionSystem()` gives the model a creative brief plus a strict ten-key JSON contract, with colours and effects drawn from enumerated whitelists and ingredient symbolism written as one self-contained clause.
3. **Call.** `chat()` with `temperature: 1.15`, `max_tokens: 1100`, and `response_format: { type: 'json_object' }`.
4. **Extract.** `extractJson()` strips a Markdown fence, tries the whole string, then the substring from first `{` to last `}`.
5. **Normalise.** `normalisePotion()` coerces every field into the drawable shape: unknown colours/effects snap to an allowed value, strings are clamped, and fewer than three valid ingredients triggers a full fallback.
6. **Respond.** `{ ok: true, source: 'deepseek', potion }`, or `{ ok: true, source: 'offline', potion: fallbackPotion(wish) }` (deterministic, same wish → same bottle).

### Prompts

`server/prompts.js` holds:

- `PERSONAS` — eight characters, each with `id`, display names, house, accent colour, and a `style` paragraph.
- `letterSystem(profile)` / `potionSystem(profile)` — build the system strings, including the profile clause from `describeProfile()`. The letter handler appends `persona.style` for the selected character.
- `describeProfile(p)` — renders the neutral template profile as one clause; its examples are placeholders, never a real person.
- `ageWord(n)` — English word for an age.
- `POTION_FALLBACK` — the offline potion ("Aurelia Fortuna").

Prompts live server-side on purpose: the frontend has no reason to know how characters are instructed, and keeping them off the client avoids shipping a reusable jailbreak.

## 11. Failure modes and fallbacks

| Failure | Detection | Result |
|---------|-----------|--------|
| No `DEEPSEEK_API_KEY` | startup | both endpoints `source: 'offline'`; banner says OFFLINE |
| Upstream timeout | `AbortController` | caught → offline fallback |
| Upstream non-2xx / network error | `fetch` rejection | caught → offline fallback |
| Letter not in Chinese | `mostlyChinese` | one retry, then offline letter |
| Potion not valid JSON | `extractJson` returns null | `fallbackPotion` |
| Potion missing/short ingredients | `normalisePotion` | `fallbackPotion` |
| Unknown colour/effect | whitelist snap | field corrected, potion kept |
| WebGL unavailable | context creation fails | chapter 1 uses its 2D renderer |
| WebGL context lost | `webglcontextlost` | restore handler re-uploads resources |
| Audio blocked | init timeout | silent show continues |
| Corrupt `localStorage` | `sanitizeRaw` | fields revert to defaults |
| Malformed request body | size/parse check | HTTP 400 |
| Path traversal / dotfile | resolve + prefix check | HTTP 403 / 404 |

The design principle: **the ritual always completes.** AI failure degrades content quality, never the flow. The offline letter is a real Chinese letter (not an error message) and the offline potion is a complete, drawable potion.

## 12. Constraints and trade-offs

- **No build step** buys trivial reproducibility (clone and run) and costs bundle-free module loading (many small requests) and no transpilation. For a portfolio piece meant to be read, the trade is worth it; every file in `js/` is the code that runs.
- **One global RAF** simplifies scheduling and DPR handling but means a slow chapter can affect frame pacing globally. Pixel budgets and per-chapter `dt` clamp this.
- **A module singleton for the profile** keeps chapter code clean but forces a reload after configuration. The alternative (event-driven re-derive) would thread a dependency through every chapter for a rare event.
- **Server-side prompts** prevent client leakage but mean the persona catalogue is not editable without touching the server. That is acceptable: the personas are part of the work, not user configuration.
- **Two hard-coded providers** (DeepSeek's chat-completions shape) rather than a provider abstraction. The brief asked for no unnecessary abstraction; an OpenAI-compatible base URL covers the realistic cases.
- **No automated tests.** Validation for this release was manual and is recorded in the change log. This is the largest gap for a public release.
