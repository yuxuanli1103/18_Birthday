# Validation Results

What was actually run, and what it showed. Anything not tested is listed as untested rather than assumed to pass.

## Environment

- WSL2 Ubuntu, Node v24.21.0, Windows Edge (headless) for browser checks.
- Test server on port 8899 (online) and 8900 (clean copy, offline).
- The origin-gate / content-type / XSS / disclosure checks in §3–3b were re-run on port 8799 (no key) and 8798, driving headless Windows Chrome over CDP.
- The §06 potion screenshot was re-captured on port 8801 (no key) with the template profile, headless Windows Chrome over CDP.
- Port 8787 was occupied by an unrelated process on this machine, so it was not used for testing.

## 1. Server startup

| Check | Result |
|-------|--------|
| Starts with a key | `letter : DeepSeek online` / `potion : DeepSeek online` |
| Starts without a key (clean copy) | `letter : OFFLINE — set DEEPSEEK_API_KEY in .env` / `potion : OFFLINE` |
| `/api/health` with key | `{"ok":true,"letter":true,"potion":true,"model":"deepseek-chat"}` |
| `/api/health` without key | `{"ok":true,"letter":false,"potion":false,"model":"deepseek-chat"}` |
| Health never returns the key | Confirmed — only booleans and model name |

## 2. Static serving and guards

| Request | Status |
|---------|--------|
| `/` | 200 |
| `/index.html`, `/config.html` | 200 |
| `/js/main.js`, `/js/data/profile.js` | 200 |
| `/css/main.css`, `/assets/fonts/fonts.css` | 200 |
| `/docs/screenshots/01-boot.jpg` | 200 |
| `/.env` | 404 |
| `/.git/config` | 404 |
| `/.gitignore` | 404 |
| `/server/server.js`, `/server/prompts.js` | 404 |
| `/_tools/shot.mjs` | 404 |
| `/%2e%2e/.env` | 404 |
| `/..%2f.env` | 403 |
| symlink → `/etc/passwd` | 403 |
| symlink → `/etc/hostname` | 403 |
| symlink → `/tmp/secret.txt` | 403 |
| symlink → `./.env` | 404 |
| symlink → `./index.html` (inside tree) | 200 (not over-blocked) |

## 3. CORS, origin gate and request shape

| Request | Result |
|---------|--------|
| `Origin: http://localhost:3000` | `access-control-allow-origin: http://localhost:3000`, `vary: origin`, request processed |
| `Origin: https://evil.example` | **403 `{"ok":false,"error":"forbidden origin"}`** — rejected before any model call (no ACAO header either) |
| `OPTIONS /api/letter` (local origin) | 204 with ACAO |
| `Content-Type: text/plain` | **415 `content-type must be application/json`** |
| `Content-Type: application/json; charset=utf-8` | accepted (200) |
| body `[1,2]` | **400 `bad request`** (must be an object) |
| body `{oops` | **400 `bad request`** (malformed JSON) |
| body over 64 KB | 413 |
| no `Origin` (same machine / `curl`) | allowed — only browsers send `Origin` cross-site |

All status codes above were confirmed against a live server on port 8799, with no key configured (so a permitted request returns `source: "offline"`).

## 3a. HTML injection (XSS) — live browser check

A profile was seeded in `localStorage` with every editable text field set to `<b>X</b><img src=x onerror="window.__XSS=1">`, then each affected chapter was loaded in headless Chrome (CDP) and the rendered DOM inspected:

| Chapter | Element | Result |
|---------|---------|--------|
| 03 | certificate name line | renders as literal text: `certBold: 0`, `certImg: 0`, `window.__XSS: 0` |
| 04 | letter salutation | `Dear <b>X</b><img,` as text — `saluteBold: 0`, `saluteImg: 0`, `window.__XSS: 0` |
| 05 | final-frame closing line | literal text — `frameBold: 0`, `frameImg: 0`, `window.__XSS: 0` |

No `<img src="x">` node was ever created and no `onerror` handler fired. The chapter-3 portrait is created with `createElement('img')` and DOM properties, so its `src`/`alt` cannot break out of the attribute.

## 3b. Online-mode data disclosure — live check

The chapter-4 disclosure lines (`.mg-data-note`, `.mg-data-note-cn`) were confirmed to render visibly beside both submit buttons (computed style: `display: block`, 10.5 px, non-zero opacity), and the outgoing request was captured in the page. For a profile with `name`, `nameCn`, `magicName`, `house`, `age` set, the intercepted body was exactly:

```json
{"character":"albus","message":"测试一句话",
 "profile":{"name":"Ana Example","nameCn":"安娜","magicName":"A. Example",
            "house":"Gryffindor","age":18}}
```

with `Content-Type: application/json`. No portrait and no `birthDate` were present — matching the table in both READMEs. This is the request as the page actually built it, not a hand-written example.

## 4. AI endpoints — online

**Letter** (`POST /api/letter`, `character: dumbledore`):

```
source: deepseek
persona: dumbledore
len: 114
text: 十七岁最后几天的忐忑，我很熟悉——像水将开未开时壶盖的轻响。……
```

**Potion** (`POST /api/potion`):

```
source: deepseek
keys: appearance, classification, color, dedication, effects,
      ingredients, name, secondaryColor, subtitle, visualEffect
name: Animus Aperio · The Uncharted Spark
ingredients: 4
colors: #C9A0FF / #FFC961
```

Both returned HTTP 200 with `source: "deepseek"`.

**Input validation:** a request without `character` returned `400 {"ok":false,"error":"unknown character"}`, as designed.

## 5. AI endpoints — offline (clean copy, no `.env`)

| Request | Result |
|---------|--------|
| `POST /api/letter` | `source: "offline"`, 109-character Chinese letter (real content, not an error) |
| `POST /api/potion` | `source: "offline"`, complete 10-key potion |
| `GET /` | 200 |

This confirms the README's claim that the experience completes without a key.

## 6. Personalisation (real browser)

A test profile (name `Test Reader`, birth date `2007-03-14`, Ravenclaw, phoenix, Holly/Unicorn/11"/Supple) was injected into `localStorage` before page scripts ran, then the finale was loaded in headless Edge. Derived values read back from the running modules:

```
age: 19          prevAge: 18
house: Ravenclaw patronus: 凤凰
wand: Holly Wood with a Unicorn Hair core 11" and Supple flexibility
documentNo: 20070314
ch1caption: NINETEEN · 19 YEARS OF ITERATIONS
ch4title: THE LAST PAGE OF EIGHTEEN
ch4q: 马上就要是 19 岁了，18 岁的你，写一句话：
end.title: PROJECT 19.0 · FINAL FRAME
```

This proves the derivation (age, words, titles, document number) works in the browser, not only in isolation.

**Known limitation:** `finalLines()` splits the closing line at its first pause; a line shorter than 12 characters returns `[s, s]` (both lines identical) rather than failing. Observed with a 9-character test line. This is intended behaviour, not a bug.

## 7. Reproducibility

A clean copy (excluding `.env`, `.git`, `assets/_unused`, `_tools`, `node_modules`) started on port 8900 with no configuration and served the site and both offline endpoints. No `npm install` was run, because there are no dependencies.

## Not tested / not verified

- **Deployment.** No public deployment was made or tested.
- **Browsers other than Chromium/Edge.** Firefox and Safari were not exercised; the code targets standards (ES modules, WebGL 1, Web Audio) but this was not confirmed on those engines.
- **Mobile devices.** Responsive CSS exists but was not tested on physical phones.
- **GPU variance.** WebGL context loss and the CPU fallback path exist in code but were not triggered on a real failing driver.
- **Real provider failures.** Timeout, non-2xx and wrong-language retry paths were not forced against the live provider; their logic is unit-reasoned but not exercised end-to-end.
- **Automated tests.** None exist.
- **Long sessions / memory.** Not profiled.
