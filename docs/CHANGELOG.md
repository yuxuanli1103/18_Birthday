# Change Log

What changed in preparing this project for public release, and what did not.

## Scope

The goal was to turn a personal birthday gift into a clean, documented, reproducible open-source project **without changing the experience**. The five-chapter flow, the visual style, the timing and the design intent are unchanged. What changed is security, portability, documentation, and the removal of personal content.

## Security fixes

1. **`/.env` was downloadable.** `GET /.env` returned HTTP 200 with the API key. The static server now denies dotfiles, `server/`, and `_tools/`, and rejects path traversal. Verified: all return 404/403.
2. **Symlink escape.** A symlink inside the tree (`link -> /etc/passwd`) was served with the target's contents. The static server now resolves each request with `realpath()` and rejects anything outside the project root (403), then re-runs the dotfile/`server/` checks against the resolved path. Verified: outside links 403, `.env` link 404, a link to a real site file still 200.
3. **CORS was `*`.** Any website could drive the local API. Now only localhost/127.0.0.1/[::1] origins are echoed, with `Vary: Origin`.
4. **Foreign origins are rejected, not just un-echoed.** A non-loopback `Origin` now gets 403 `forbidden origin` before any parsing or model call — a missing ACAO header does not stop a non-browser client from POSTing, so the gate is enforced server-side. Requests with no `Origin` (same machine / `curl`) are still allowed.
5. **Content type enforced.** Both POST endpoints require `application/json` (415 otherwise) and reject non-object bodies (400), closing the "simple request" path that skips CORS preflight.
6. **HTML injection (XSS).** User-editable profile fields (name, Chinese name, wizarding name, closing line) are now escaped wherever they are interpolated into HTML — the chapter-3 certificate name, chapter-4 salutation and "brewed for" line, and the chapter-5 final-frame lines. The chapter-3 portrait is built with `createElement('img')` and DOM properties instead of an `<img>` string.
7. **Request hardening.** 64 KB body cap, JSON parse errors return 400, upstream calls have an `AbortController` timeout, and error logs never include the key or payload.
8. **Data disclosure.** Chapter 4 now states, beside both submit buttons (EN + 中文), which fields online mode sends to the provider; both READMEs carry the same table. `docs/security.md` was updated to describe the origin gate, content-type/body checks and the XSS escaping.

## Generalisation (personal → template)

- **All personal fields replaced with placeholders.** Name, Chinese name, wizarding name, birth date, house, wand, patronus, portrait and closing line now default to neutral values in `js/data/profile.js`. No real person is named anywhere in the served tree.
- **New configuration page** (`config.html`, `js/config.js`): name, birth date, house (four options), wand (curated wood/core/length/flexibility), patronus (four forms), portrait (local, downscaled to ≤720 px JPEG), and a closing line. Stored in `localStorage` under `p18.profile.v1`; RESET restores the template. Links to <https://www.harrypotter.com> as a suggestion.
- **Age is derived from the birth date**, so every chapter adapts to any age. `content.js` was rewritten as templates over the derived profile.
- **Portrait is local-only.** Downscaled on a canvas and stored as a data URL; never uploaded.
- **Placeholder portrait** added (`assets/img/portrait-placeholder.svg`).
- **Unused original artwork moved** to `assets/_unused/` (git-ignored), not deleted: 14 files, ~3.3 MB.

## Documentation

- **`README.md`** — new English portfolio README (this release's main deliverable): demo (real screenshots, explicit note that no hosted demo or video exists), features, verified technical stack, AI integration (architecture, prompt engineering, structured JSON, temperature, validation, fallbacks), architecture with Mermaid diagrams, design philosophy, verified getting-started, project structure, development notes, future improvements, license.
- **`README.zh-CN.md`** — the original Chinese README, kept (renamed from `README.md`), with the real name removed.
- **`docs/architecture.md`** — runtime model, chapter contract, scene manager, engine, particles, audio, personalisation flow, server, LLM endpoints, failure modes, trade-offs.
- **`docs/design.md`** — concept, visual system, typography, motion and pacing, chapter-by-chapter rationale, personalisation layer, deliberate omissions.
- **`docs/security.md`** — this release's security audit.
- **`CONTRIBUTING.md`**, **`.github/ISSUE_TEMPLATE/`** (bug, feature), **`.github/PULL_REQUEST_TEMPLATE.md`**.
- **`LICENSE`** — MIT.

## Configuration and tooling

- **`.env.example`** — documents `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `HOST`, `PORT`, `AI_TIMEOUT_MS`; contains no real values.
- **`.gitignore`** — covers `.env`, `.env.*`, `node_modules/`, Python caches, OS files, `_tools/`, `python/frames/`, `assets/_unused/`.
- **`package.json`** — added `license: "MIT"`; `start`/`dev` unchanged (`node server/server.js`).
- **`start.bat`** — de-hardcoded: derives the WSL path from the file location, honours `P18_DISTRO`/`P18_WSL_DIR`, polls `/api/health` before opening the browser.

## Validation performed

See [`docs/validation.md`](validation.md) for the full results. In brief:

- Server starts in online mode with a key and offline mode without one.
- Static files served; dotfiles, `server/`, `_tools/`, traversal and symlink escapes blocked.
- CORS verified for local and external origins, and preflight; a foreign origin now returns 403, a non-JSON content type 415, a non-object body 400.
- XSS payloads (`<b>x</b><img src=x onerror=…>`) injected into every editable profile field render literally in chapters 3, 4 and 5; no node is created and no handler fires.
- The outgoing online-mode request was captured from the running page: it contains only the five allow-listed profile fields plus the message/wish — no portrait, no birth date.
- Live AI: letter returned a 114-character Chinese reply from the `dumbledore` persona; potion returned a complete 10-key object.
- Offline: both endpoints return `source: "offline"` with real fallback content; the page still serves 200.
- Personalisation: a test profile injected into `localStorage` was correctly derived in a real browser (age 19 from a 2007-03-14 birth date; `THE LAST PAGE OF EIGHTEEN`, `PROJECT 19.0 · FINAL FRAME`, `NINETEEN · 19 YEARS OF ITERATIONS`).
- Screenshots captured from the running project. The chapter-4 potion shot (§06) was re-captured from the shipped template profile, because the earlier capture carried a real name in the potion's message line.

## Not changed

- The five chapters, their timing, and their visual design.
- The zero-build, zero-dependency architecture.
- The AI prompt content and persona catalogue (only the profile clause was made neutral).
- The Python Mandelbrot companion.
- No dependency or framework was introduced.

## Open items

1. **No automated tests.** Validation was manual.
2. **No hosted demo or video.** None exists; none was fabricated.
3. **Minor:** `_tools/shot.mjs` (git-ignored) has a Windows-specific output directory and is not part of the shipped tree.
