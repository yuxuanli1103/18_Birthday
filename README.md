# Project18 — A Magical Coming-of-Age Experience Powered by LLMs

> A five-chapter interactive ritual — fractal, terminal, Ministry of Magic, a letter from an AI wizard, and a fireworks finale — built with zero frameworks, zero build step, and a server-side LLM that never sees the browser's credentials.

[中文说明](README.zh-CN.md) · [Architecture](docs/architecture.md) · [Design notes](docs/design.md) · [License](LICENSE)

---

## Demo

There is no hosted public demo and no recorded video — the experience is designed to run locally with your own API key, and the author has not published a deployment or a recording. The images below are **real screenshots captured from the running project** (headless Edge, 1280 px wide; the stage captures are 1280×800 and the taller personalisation page is 1280×978), not mock-ups or generated art.

| | |
|---|---|
| ![Boot screen](docs/screenshots/01-boot.jpg) | ![Chapter 1 — Mandelbrot dive](docs/screenshots/02-ch1-fractal.jpg) |
| **Boot** — the title screen, personalised from your date of birth | **01 · Infinite Descent** — an 18-level WebGL Mandelbrot zoom |
| ![Chapter 2 — terminal](docs/screenshots/03-ch2-terminal.jpg) | ![Chapter 3 — Ministry record](docs/screenshots/04-ch3-record.jpg) |
| **02 · System Anomaly** — a terminal that fails to compute adulthood | **03 · Ministry of Magic** — the personal magical record |
| ![Chapter 4 — AI letter](docs/screenshots/05-ch4-letter.jpg) | ![Chapter 4 — AI potion](docs/screenshots/06-ch4-potion.jpg) |
| **04 · The Art of Magic** — a letter written by an AI wizard | **04 · The Art of Magic** — a potion brewed from your wish |
| ![Chapter 5 — finale](docs/screenshots/07-ch5-finale.jpg) | ![Personalisation page](docs/screenshots/08-personalise.jpg) |
| **05 · Birth of a New Era** — code rain, fireworks, particle typography | **Personalise** — the local configuration page |

To run it yourself, see [Getting Started](#getting-started).

---

## Introduction

Project18 began as a birthday gift: one continuous, five-act digital ritual rather than five separate pages. Each act is a different medium — a GPU fractal dive, a system terminal that panics, a Ministry parchment certificate, an interactive correspondence, and a particle finale — joined by a single timeline and a shared soundtrack synthesised live in the browser.

The project has since been generalised into a **reusable template**. Nothing in the source identifies a particular person: every name, portrait, house, wand and patronus is a placeholder, and a local configuration page lets anyone fill them in for themselves. Two of the five chapters are **generative**: the final letter and the lucky potion are written at runtime by an LLM, shaped by the reader's own words and profile.

The design constraint throughout is **zero build**. There is no bundler, no framework, no `node_modules`. The browser loads native ES modules directly; the server is a single dependency-free Node process that serves the files and proxies the two AI calls.

---

## Features

### The six scenes

The experience is five chapters plus a boot sequence. (The brief calls them "six scenes" counting the title screen.)

| # | Scene | What happens |
|---|-------|--------------|
| — | **Boot** | Title, `EST. <year> · VERSION <age>.0`, sound check, and a link to personalise. Starts on a click because browsers require a user gesture before audio can play. |
| 01 | **The Fractal Universe** | A Mandelbrot set zoomed through 18 levels of magnification by a WebGL fragment shader. It freezes, the palette drains, and 16,000 particles assemble the reader's age. |
| 02 | **System Anomaly** | A full-screen terminal boots a "temporal core", fails five self-checks, throws `ERROR: Previous version is no longer supported`, and concludes *adulthood is not a final state*. The screen fills with code, which then braids into a Möbius strip. |
| 03 | **The Ministry of Magic** | Gold dust, parchment, the Ministry crest. An "unidentified energy" defeats the system's decoder, and a Certificate of Magical Adulthood is issued — with a personal record showing your portrait, house, wand and patronus. |
| 04 | **The Art of Magic** | Two acts. First you write one last sentence as your previous age; an AI wizard (one of eight) answers it. Then you state a wish and an AI alchemist brews a one-of-a-kind potion, rendered as an animated bottle. |
| 05 | **Birth of a New Era** | Shutdown logs, then a code rain that resolves into the numeral, four firework families, particle typography, and the final poem. It does not advance — it settles. |

### Customisation

- **Everything personal is a placeholder by default** — name, Chinese name, wizarding name, birth date, house, wand, patronus, portrait, and a closing line.
- **A local configuration page** (`config.html`) collects all of it with a live preview. Four houses only; wand from curated wood/core/length/flexibility lists; four patronus forms (dragon, stag, phoenix, wolf).
- **Portrait handling is local.** The image is resized on a canvas to at most 720 px and stored as a JPEG data URL in `localStorage`. It is never uploaded.
- **Age is derived, not typed.** The birth date produces the age, the previous age, the words for both ("EIGHTEEN", "SEVENTEEN"), and the document number, so the same experience works for any age.
- **Reset returns to the placeholder template** with one button.

### AI features

- **Eight personas** — Dumbledore, Voldemort, Snape, Draco, Harry, Cho, Scorpius, Albus — each with a distinct system prompt. The character is chosen deterministically from a hash of the reader's sentence, so reloading never swaps the author mid-letter.
- **Personalised letter** — 100–180 Chinese characters, body only (the interface adds the greeting and signature), addressed by the reader's name at most once.
- **Personalised potion** — strict 10-key JSON: name, subtitle, classification, two colours from a 14-colour whitelist, one of 8 particle effects, appearance, 3–6 ingredients with symbolism, 3–4 effects, and a dedication.
- **Graceful degradation** — if the key is missing, the network is down, or the model returns the wrong language or unparseable JSON, both endpoints fall back to deterministic offline content. The experience never stalls.

### Engineering

- **Zero dependencies** — no runtime packages, frontend or backend.
- **Zero build** — no transpiler, bundler, or minifier.
- **Server-side keys** — the DeepSeek key lives only in the Node process; it is never sent to the browser.
- **One shared particle system** — text sampling, fireworks, dust and the Möbius strip all use the same `Particle` class with a critically-damped spring.
- **Fully synthesised audio** — every sound is generated with the Web Audio API; there are no audio files.
- **Graceful fallbacks** — a 2D CPU renderer takes over if WebGL is unavailable; audio is best-effort; the finale completes even with no network.

---

## Technical Stack

Only technologies that actually appear in the source are listed.

| Layer | Technology | Notes |
|-------|-----------|-------|
| Rendering | **Canvas 2D** | Most scenes: particles, ink, parchment, rain, fireworks |
| Rendering | **WebGL 1** (fragment shader) | Chapter 1's Mandelbrot dive, with hi/lo double-single arithmetic |
| Language | **Vanilla JavaScript**, native ES modules | No TypeScript, no framework |
| Styling | **Plain CSS** | CSS custom properties as a design system; per-chapter stylesheets |
| Audio | **Web Audio API** | Procedural synthesis; nine mood profiles |
| Backend | **Node.js ≥ 18**, `node:http` | Static file server + two JSON endpoints |
| AI | **DeepSeek** (`/chat/completions`, OpenAI-compatible) | Server-side only; any compatible endpoint can be configured |
| Companion | **Python 3 + NumPy + Pillow** | Optional, standalone: the same Mandelbrot, rendered to PNG/GIF |
| Fonts | **Cinzel, Cormorant Garamond, IM Fell English, Great Vibes** | Self-hosted `.woff2`, served locally |

There is no database, no session store, no analytics, and no third-party script.

---

## AI Integration

### Architecture

The browser never holds an API key. It calls two endpoints on the same Node process that serves the page; that process holds the key in its environment and talks to the model provider.

```mermaid
flowchart LR
    subgraph Browser
        UI[Chapter 04 UI]
        P[profile.js<br/>name · age · house]
        P -- "promptProfile()" --> UI
    end

    subgraph "Node server (server/server.js)"
        R[/api/letter · /api/potion/]
        PR[prompts.js<br/>personas + system prompts]
        NLP[nlp.js<br/>shallow sentiment]
        NORM[validate · normalise · fallback]
    end

    subgraph "DeepSeek API"
        M[(chat/completions)]
    end

    UI -- "POST {character, message, profile}" --> R
    R --> PR
    R --> NLP
    R -- "Bearer $DEEPSEEK_API_KEY" --> M
    M -- "text / JSON" --> R
    R --> NORM
    NORM -- "{source, text | potion}" --> UI
```

The key is read once at startup from the process environment (`.env` is parsed by a 15-line function with no dependency). `/api/health` reports only **whether** a key is present, never the key itself.

### Prompt engineering

Two system prompts live in `server/prompts.js`, kept server-side so the frontend never needs to know how the characters are instructed.

- **The letter prompt** fixes the role (portray the selected character), the context (the reader is about to turn *n* and has written one final sentence at *n−1*), and eight rules — respond to the actual emotions, no generic birthday greeting, do not invent shared memories, 100–180 Chinese characters, end on one memorable sentence. It then appends a per-character **style** block (Voldemort is cold and transactional; Snape corrects imprecision; Dumbledore uses domestic metaphors).
- **The potion prompt** is a creative brief plus a strict output contract: exactly ten keys, colours and effects drawn from enumerated whitelists, ingredient symbolism written as one self-contained Chinese clause (because the archive prints it on a single line), 3–4 effects, a dedication of 20–42 characters.
- **Profile awareness** — `describeProfile()` turns the reader's profile into one clause ("Your Name (你的名字), whose wizarding name is …, of Ravenclaw house"). The example in the source is the neutral template, so no real name appears anywhere.
- **Auxiliary reading** — `server/nlp.js` runs a shallow, lexicon-based sentiment and topic read *before* the call and passes it as tone-only context, explicitly labelled "do not mention it, do not infer anything not stated". It is not a classifier and does not replace the model's judgement.

### Personalised text

The letter is generated from two inputs: the reader's own sentence (primary) and a clamped profile (`name`, `nameCn`, `magicName`, `house`, `age` — the portrait is never sent). The reader's sentence is the only thing that carries meaning; the profile only affects address and framing.

### What leaves the browser in online mode

If you run the server with an API key, the two chapter-4 endpoints send the following fields to the configured provider (DeepSeek by default):

| Endpoint | Sent | Never sent |
|---|---|---|
| `POST /api/letter` | your sentence, `name`, `nameCn`, `magicName`, `house`, `age` | portrait image, full birth date |
| `POST /api/potion` | your wish, `name`, `nameCn`, `magicName`, `house`, `age` | portrait image, full birth date |

These are exactly the fields `promptProfile()` in `js/data/profile.js` returns — it builds the outgoing profile from an explicit allow-list, so anything else stored in `localStorage` stays local. The same note appears in Chinese and English next to each submit button in chapter 4. **Without an API key, nothing is sent anywhere**: both endpoints answer from the offline generator and the page never contacts a network service.

### Structured JSON

The potion uses `response_format: { type: "json_object" }`. Because a model can still wrap or spoil JSON, the server does not trust the response:

1. **`extractJson()`** — strips a Markdown fence, then tries the whole string, then the substring between the first `{` and last `}`.
2. **`normalisePotion()`** — coerces every field into the shape the frontend draws. Unknown colours and effects are snapped to an allowed value rather than rejected; strings are clamped to length; if fewer than three valid ingredients survive, the whole potion falls back to a known-good default.
3. **`fallbackPotion()`** — a deterministic offline potion (same wish → same bottle) for when there is no model at all.

### Temperature per task

| Task | Temperature | Max tokens | JSON mode |
|------|-------------|-----------|-----------|
| Letter | `1.05` | 700 | no |
| Potion | `1.15` | 1100 | yes |

The potion runs hotter because it is an invention task; the letter runs slightly cooler because it is a response and must stay on-topic.

### Parsing, validation and error handling

- **Language guard** — the letter is Chinese by design. `mostlyChinese()` counts CJK against Latin (Latin weighted at a third, since a Chinese character carries roughly three times the meaning). A reply that fails is retried once; a second failure falls back to an offline letter rather than handing the reader a page they cannot read.
- **`tidyLetter()`** — strips a leading "here is…", Markdown headings, bold markers, a leading salutation or character name, and a trailing signature the model invented (the interface adds both).
- **Origin gate** — a request whose `Origin` header is present but not a localhost/loopback origin is rejected with 403 *before* any model call, so another site cannot drive your key.
- **Content type** — both endpoints require `Content-Type: application/json` (415 otherwise) and reject non-object bodies (400).
- **Body limit** — request bodies are capped at 64 KB; malformed JSON returns 400.
- **Timeouts** — every upstream call is wrapped in an `AbortController` with `AI_TIMEOUT_MS` (default 45 s).
- **No leakage** — upstream errors are logged as `[p18] <path> <code>`, never with the payload or the key. Both endpoints return HTTP 200 with `source: "offline"` on failure, so the client can always continue.

---

## Architecture

### Component structure

```mermaid
flowchart TD
    HTML[index.html] --> MAIN[js/main.js]
    MAIN --> ENG[core/engine.js<br/>RAF · layered canvases · DPR]
    MAIN --> AUD[core/audio-engine.js<br/>Web Audio synthesis]
    MAIN --> SM[core/scene-manager.js<br/>state machine · veil · progress]
    MAIN --> DATA[data/content.js<br/>all copy]
    MAIN --> PROF[data/profile.js<br/>personalisation singleton]

    SM --> C1[chapters/ch1-fractal]
    SM --> C2[chapters/ch2-terminal]
    SM --> C3[chapters/ch3-ministry]
    SM --> C4[chapters/ch4-magic]
    SM --> C5[chapters/ch5-finale]

    C1 & C2 & C3 & C4 & C5 --> BASE[core/chapter.js<br/>build / enter / leave]
    C1 & C2 & C3 & C4 & C5 --> TL[core/timeline.js<br/>cancellable]
    C1 & C3 & C5 --> PART[core/particles.js]
    C5 --> TS[core/text-sampler.js]
    C3 --> MOEB[core/moebius.js]
    C3 & C4 & C5 --> FX[fx/*.js<br/>crest · ink · patronus · potion · archive]
    DATA --> PROF
```

- **`Chapter`** is an abstract base: `build()` creates DOM and canvas layers, `enter(timeline, manager)` is the choreography, `leave()` tears down engine tasks. Every chapter owns its own cancellable `Timeline`.
- **`SceneManager`** is the state machine. It runs one chapter at a time, cancels the previous timeline, and manages the inter-chapter veil (idempotently — a chapter may lift the veil itself, and whichever happens first wins).
- **`Engine`** owns a single `requestAnimationFrame` loop and a set of layered canvases, each DPR-aware and optionally capped to a pixel budget (so a 900-iteration shader is never handed a 7-megapixel HiDPI surface).
- **`profile.js`** is the single source of personalisation: it merges `localStorage` over the placeholder defaults, derives the age and every dependent string, and exposes a mutable `profile` singleton that the chapters read at build time.

### Scene flow

```mermaid
stateDiagram-v2
    [*] --> Boot
    Boot --> Fractal: click BEGIN
    Fractal --> Terminal: zoom ends · veil
    Terminal --> Ministry: Möbius beat
    Ministry --> Magic: certificate sealed · gold veil
    Magic --> Finale: potion archived · black veil
    Finale --> Finale: settles (replay button)
    Fractal --> Terminal: SKIP
    Terminal --> Ministry: SKIP
    Ministry --> Magic: SKIP
    Magic --> Finale: SKIP
```

`?chapter=fractal|terminal|ministry|magic|finale` jumps straight to a scene; `?debug=1` shows jump buttons.

### LLM call path

```mermaid
sequenceDiagram
    participant U as Reader
    participant C4 as Chapter 04
    participant S as Node server
    participant D as DeepSeek

    U->>C4: writes a sentence, clicks SEAL
    C4->>C4: pickCharacter(hash of sentence)
    C4->>S: POST /api/letter {character, message, profile}
    S->>S: cleanProfile() · analyse()
    S->>D: chat/completions (system + persona + message)
    D-->>S: Chinese letter
    S->>S: mostlyChinese() · tidyLetter()
    S-->>C4: {source:"deepseek", text, persona}
    C4->>C4: inkWrite() — the letter is written, not printed

    U->>C4: states a wish, clicks LIGHT THE FIRE
    C4->>S: POST /api/potion {wish, profile}
    S->>D: chat/completions (json_object)
    D-->>S: JSON
    S->>S: extractJson() · normalisePotion()
    S-->>C4: {potion}
    C4->>C4: cauldron → vial → archive card
```

### Data flow

```mermaid
flowchart LR
    CFG[config.html] -- save --> LS[(localStorage<br/>p18.profile.v1)]
    LS -- load --> PROF[profile.js<br/>sanitize + derive]
    PROF --> CONTENT[content.js<br/>templates]
    PROF --> CH1 & CH3 & CH4 & CH5
    PROF -- "name/age/house only" --> SRV[server]
    PHOTO[photo file] -- canvas downscale --> LS
    SRV -- "letter · potion" --> CH4
```

Personal data never leaves the browser except the five fields the server needs to address the letter: `name`, `nameCn`, `magicName`, `house`, `age`. The portrait is deliberately excluded.

---

## Design Philosophy

- **One ritual, not five pages.** The chapters are acts in a single performance. The transitions are part of the work: a veil, a colour, a held beat.
- **Show, then explain.** The experience earns its meaning through pacing and texture before any copy does. A screen of failing self-checks says "growing up is not a bug fix" more economically than a paragraph could.
- **The machine tries, and fails, to describe a person.** The Ministry cannot decode the "unidentified energy"; the terminal cannot find the definition of adulthood. The AI chapters are the counterpoint: what the systems cannot formalise, a letter and a potion can approach.
- **No static art in the finale.** The numeral, the fireworks and every word are drawn per frame from sampled font masks and particle physics — nothing is a pre-rendered image.
- **Restraint over spectacle.** Gold is used sparingly; the palette is void black, indigo, aged gold and parchment. The typography does most of the work.
- **The default is a template.** The experience is complete without a single personal detail, and becomes specific only when someone fills it in.

More detail — colour system, typography, motion, the reasoning behind each chapter — is in [`docs/design.md`](docs/design.md). The technical structure is in [`docs/architecture.md`](docs/architecture.md).

---

## Getting Started

### Requirements

- **Node.js ≥ 18** (tested on Node 24). No `npm install` is needed — there are no dependencies.
- A modern browser with WebGL 1 (Chrome, Edge, Firefox, Safari).
- **Optional:** a DeepSeek API key for the AI chapters. Without one, the experience still runs end-to-end using offline fallbacks.
- **Optional:** Python 3 with NumPy and Pillow, only for the standalone Mandelbrot companion.

### Install and configure

```bash
git clone <your-fork-url> project18
cd project18

cp .env.example .env
# edit .env and set DEEPSEEK_API_KEY=sk-...
```

The `.env` file is git-ignored. If you skip this step the server starts in offline mode and says so on the console.

### Run

```bash
npm start
# → http://127.0.0.1:8787
```

`npm start` and `npm run dev` both run `node server/server.js`. The server logs which mode it is in:

```
Project18 · http://127.0.0.1:8787
  letter : DeepSeek online
  potion : DeepSeek online
  model  : deepseek-chat
```

**On Windows**, `start.bat` starts the server inside WSL and opens the browser. It derives the WSL path from where the file lives, so nothing is hard-coded; set `P18_DISTRO` to choose a distro or `P18_WSL_DIR` if the project is not visible in WSL at the same path.

> **Do not open `index.html` directly from the filesystem.** The page is native ES modules, which browsers block under `file://`; and the AI chapters need the backend. You will see the boot screen but `main.js` will never run. Always go through `npm start`.

### Build

There is no build step. The files served are the files in the repository.

### Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `DEEPSEEK_API_KEY` | — | Required for the AI chapters. Server-side only. |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | Point at any OpenAI-compatible endpoint. |
| `DEEPSEEK_MODEL` | `deepseek-chat` | Model name sent to the provider. |
| `HOST` | `127.0.0.1` | Bind address. `0.0.0.0` exposes it to your LAN. |
| `PORT` | `8787` | HTTP port. |
| `AI_TIMEOUT_MS` | `45000` | Upper bound on one upstream call. |

### Using your own provider

The server speaks the OpenAI chat-completions shape. To use a different provider, set `DEEPSEEK_BASE_URL` to its base URL and `DEEPSEEK_MODEL` to the model id; keep the `Bearer` key in `DEEPSEEK_API_KEY`. The two prompts assume a model that follows Chinese instructions and honours `response_format: {type:"json_object"}`; if yours does not, the potion falls back to its normaliser and the letter to the offline pool.

### Personalise it

Open <http://127.0.0.1:8787/config.html> (or click **PERSONALISE THIS EXPERIENCE** on the boot screen). Set your name, birth date, house, wand, patronus, portrait and closing line, then save. Values are stored in `localStorage` under `p18.profile.v1` on your machine only. **RESET** restores the placeholder template.

---

## Project Structure

```
project18/
├── index.html              Entry point — boot screen + stage
├── config.html             Local personalisation form
├── css/
│   ├── main.css            Design tokens, boot, chrome, transitions
│   ├── ch1.css … ch5.css   Per-chapter styles
│   └── config.css          Configuration page
├── js/
│   ├── main.js             Wiring: engine, audio, scene manager, chapters
│   ├── config.js           Configuration form logic (local only)
│   ├── core/
│   │   ├── chapter.js      Chapter base class (build / enter / leave)
│   │   ├── scene-manager.js  Chapter state machine, veil, progress
│   │   ├── engine.js       RAF loop, layered DPR-aware canvases
│   │   ├── timeline.js     Cancellable time axis
│   │   ├── particles.js    Shared Particle / ParticleField
│   │   ├── text-sampler.js Text → particle coordinates
│   │   ├── moebius.js      Möbius strip geometry
│   │   ├── audio-engine.js Web Audio synthesis
│   │   └── utils.js        Easing, colour, math helpers
│   ├── data/
│   │   ├── content.js      All copy, per chapter
│   │   └── profile.js      Personalisation: defaults, derive, storage
│   ├── chapters/           ch1-fractal … ch5-finale
│   └── fx/                 crest, ink, patronus, potion, archive, emblem
├── server/
│   ├── server.js           Static server + /api/letter + /api/potion
│   ├── prompts.js          Personas, system prompts, potion schema
│   ├── nlp.js              Shallow sentiment as tone-only context
│   └── run.sh              WSL launcher (loads nvm, then node)
├── python/
│   ├── mandelbrot.py       Standalone NumPy Mandelbrot → PNG/GIF
│   └── preview*.png        Reference frames
├── assets/
│   ├── fonts/              Self-hosted woff2 subsets
│   ├── img/                Portrait placeholder
│   └── _unused/            Original artwork, kept but not shipped
├── docs/
│   ├── architecture.md     Technical architecture
│   ├── design.md           Design notes
│   ├── security.md         Security review
│   ├── validation.md       Validation results
│   ├── CHANGELOG.md        What changed for this release
│   └── screenshots/        Real captures used in this README
├── .env.example            Configuration template (no secrets)
├── .gitignore
├── LICENSE                 MIT
└── package.json
```

---

## Development Notes

- **The AI key was never committed.** Only `.env.example` is tracked; the real `.env` is ignored. See the security notes below.
- **The shipped profile is a placeholder.** All names, the portrait and the artwork are neutral defaults; artwork that is not used was moved to `assets/_unused/` (git-ignored) rather than deleted.
- **WebGL first, CPU second.** Chapter 1 carries a 2D fallback renderer and handles context loss and restoration, because a shader this heavy can lose its context on some drivers.
- **Pixel budgets.** The fractal layer is capped at ~2.6 MP so one frame cannot hold the GPU long enough for the Windows TDR watchdog to reset the driver.
- **Audio is best-effort.** The boot sequence races audio initialisation against a 2-second timeout, so a denied or stalled `AudioContext` never blocks the show.
- **Screenshots** in `docs/screenshots/` were captured with a small CDP script driving headless Edge against the real server; they are not composites. They were taken with the shipped template profile, so the only name on screen is the placeholder.
- **The Chinese README** (`README.zh-CN.md`) predates the English one and is kept for readers who want the original, more detailed build notes.

### Security notes

- **Server-side keys only.** The browser never receives the API key; `/api/health` reports presence, not value.
- **Dotfiles are never served.** `GET /.env` returns 404, as do `/.git` and other dotfiles; `server/` and `_tools/` are also denied. Path traversal is blocked by resolving the request against the project root and rejecting anything outside it.
- **CORS is local-only.** Cross-origin requests are granted only to `localhost` / `127.0.0.1` / `[::1]` origins, so a random website cannot POST to your local server and spend your key.
- **Body limits and timeouts.** 64 KB per request; 45 s per upstream call.
- **No silent exfiltration.** The portrait and the full profile stay in the browser; only the five fields needed to address a letter are sent, to the provider you configured.

---

## Future Improvements

- **A recorded demo.** The project has no video; a short screen recording would make the first impression stronger than stills.
- **Mobile polish.** Responsive fallbacks exist for portrait phones and short landscape windows, but touch interactions (especially the text entry in chapter 4) could be tuned further.
- **More patronus forms.** The point-cloud geometry for dragon, stag, phoenix and wolf is hand-authored; adding forms means authoring new point sets.
- **Localisation.** The copy is bilingual by design (English ritual language, Chinese body text). A fully localised build would need per-language content files.
- **Streaming letters.** The letter currently arrives whole and is then written out with an ink effect; streaming the tokens into the ink writer would hide latency on slow connections.
- **Tests.** There is no automated test suite. The manual validation performed for this release is described in the change log.

---

## License

[MIT](LICENSE) © 2026 Project18 contributors.

This is a fan work inspired by the Harry Potter universe. It is not affiliated with or endorsed by J.K. Rowling, Warner Bros., or the Ministry of Magic. Character names are used as cultural references within an original, non-commercial interactive experience.
