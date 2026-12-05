# Security Review

Audit performed before preparing this project for public release. It records what was found, what was fixed, what was verified, and what remains open. Everything below was checked against the working tree at the time of writing; the checks are reproducible with the commands noted.

## Summary

| Area | Status |
|------|--------|
| API key in working tree | Clean — only in `.env`, which is git-ignored |
| API key in shipped files | None — only `.env.example` with a placeholder |
| Server-side key exposure to browser | None — key is read once in the Node process |
| `.env` served over HTTP | **Was exposed; fixed** (now 404) |
| CORS policy | **Was `*`; fixed** (local origins only) |
| Foreign-origin requests | Rejected with 403 before any model call |
| Request content type | `application/json` required (415) |
| HTML injection (XSS) | User-editable names escaped; `<img>` set via DOM |
| Path traversal | Blocked (403/404) |
| Symlink escape | **Was exploitable; fixed** (realpath check, 403) |
| Personal data in shipped files | Removed — replaced with placeholders |

## 1. API key handling

- **Storage.** The DeepSeek key lives only in `project18/.env`, which is listed in `.gitignore`. It is never written into source, HTML, or a build artifact.
- **Tracked files.** Only `.env.example` (with the placeholder `your_deepseek_api_key_here`) is tracked; scanning the shipped tree for a key literal returns nothing.
- **Process.** `server/server.js` reads the key once at startup from `process.env` and holds it in a module constant. Every outbound call uses `Authorization: Bearer <key>` server-side.
- **Client exposure.** The browser never receives the key. `/api/health` returns `{ ok, letter: boolean, potion: boolean, model }` — presence, never value. `grep -rI 'sk-' --exclude=.env .` finds nothing in the served tree.
- **Logging.** Upstream failures log `[p18] <path> <code>` only. Response bodies and headers are not logged.
- **Error responses.** Endpoints return generic messages (`unknown character`, `empty message`, `internal`); they do not echo upstream error text.

## 2. Static file server (the serious finding)

**Finding.** The original `serveStatic` joined the request path onto the root without rejecting dotfiles. `GET /.env` returned **HTTP 200 with the API key**. The same applied to `/.git/`, exposing full repository history.

**Fix.** `serveStatic` now:

1. Decodes the path in a `try/catch` (malformed encoding → 400).
2. Resolves `normalize(join(ROOT, rel))` and rejects anything not starting with `ROOT + sep` (traversal → 403).
3. **Resolves the file with `realpath()` and re-checks it against the real project root**, so a symlink inside the tree cannot point outside it (symlink escape → 403). The dotfile and `server/` checks below then run against the resolved target, so a link cannot smuggle `.env` or the server source out either.
4. Rejects any path whose segments begin with `.` (`.env`, `.git`, `.gitignore` → 404).
5. Rejects the top-level `server/` and `_tools/` directories, so the prompts and server source are not downloadable.

**Verification** (server on a test port):

```
/.env               404      /server/server.js     404
/.git/config        404      /server/prompts.js    404
/.gitignore         404      /_tools/shot.mjs      404
/%2e%2e/.env        404      /..%2f.env            403
```

**Symlink escape (fixed).** A symlink placed in the tree — `link -> /etc/passwd`, `link -> /tmp/x`, or `link -> ./.env` — was previously served (`GET /link` → 200 with the target's contents), because `normalize()` only collapses `..` and does not follow links. `realpath()` now resolves the target and the request is rejected unless it lands inside the project:

```
/link -> /etc/passwd     403        /link -> /etc/hostname   403
/link -> /tmp/secret     403        /link -> ./.env          404
/link -> ./index.html    200  (a symlink to a real site file still works)
```

Site files (`/`, `/index.html`, `/config.html`, `/js/main.js`, `/css/main.css`, fonts, screenshots) all return 200.

## 3. CORS and cross-origin requests

**Finding.** The server sent `Access-Control-Allow-Origin: *` on API responses, so any website the user visited could POST to `http://127.0.0.1:8787` and spend the user's API quota.

**Fix.** Two layers now:

1. **Header.** The ACAO header is echoed only if the request origin matches `^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$`. Otherwise no ACAO is sent. `Vary: Origin` is always set. `OPTIONS` returns 204.
2. **Hard gate.** A `trustedOrigin()` check runs at the top of both POST handlers, *before* any parsing or model call. A request that carries a non-loopback `Origin` is answered with **403 `forbidden origin`** and never reaches the provider. This matters because CORS is a browser-side rule — a non-browser client can ignore the missing ACAO header and still POST, so the header alone does not stop the request from being processed. Requests with **no** `Origin` header (same-origin navigations, `curl` from the same machine) are allowed, since only a browser sends `Origin` cross-site.

**Verification:**

- `Origin: http://localhost:3000` → `access-control-allow-origin: http://localhost:3000`, `vary: origin`, request processed.
- `Origin: https://evil.example` → **403 `forbidden origin`**, no model call.
- `OPTIONS /api/letter` from a local origin → 204 with ACAO.

## 4. Request handling

- **Content type.** Both POST endpoints require `Content-Type: application/json` (any charset suffix accepted); anything else returns **415**. This blocks "simple" cross-origin form/text POSTs that skip a preflight.
- **Body shape.** The parsed body must be a JSON **object**; a bare array, string, number or `null` returns **400**.
- **Body size.** Requests are read with a 64 KB cap; oversized bodies return 413, malformed JSON returns 400.
- **Timeouts.** Each upstream call is wrapped in an `AbortController` with `AI_TIMEOUT_MS` (default 45 s), so a hung provider cannot hold a socket indefinitely.
- **Input clamps.** `cleanProfile()` clamps every profile field and strips control characters before interpolation into a prompt; message and wish are length-capped. This is a prompt-injection defence, not only a hygiene measure.
- **Validation.** `character` must be one of the eight known ids; `message`/`wish` must be non-empty. Unknown characters return 400.
- **Bind address.** Defaults to `127.0.0.1`. Exposing to the LAN requires an explicit `HOST=0.0.0.0`.

## 4a. HTML injection (XSS)

**Finding.** Several chapters interpolate profile fields into `innerHTML` templates. The name, Chinese name and wizarding name are user-editable (`config.html` / `localStorage`), so a value like `<img src=x onerror=…>` would execute in the page.

**Fix.** Every user-editable value interpolated into an HTML string is passed through `esc()` (HTML-entity escaping for `& < > " '`):

- **Chapter 3** — the certificate name line (`magicName · nameCn`). The portrait is no longer injected as an `<img>` string; the element is created with `document.createElement('img')` and its `src`/`alt`/`--px`/`--py`/`--ps` set via DOM properties, which cannot break out of the attribute.
- **Chapter 4** — the salutation (`Dear <first name>,`) and the "brewed exclusively for you" line (`name · magicName`).
- **Chapter 5** — the final-frame lines, including the host's own `magicWords`.

`inkWrite()` (chapter 3's typewriter) already wrote via `textContent`, and numeric fields (`age`) are safe by type. Tested by setting a profile field to `<b>x</b><img src=x onerror=alert(1)>` and confirming the characters render literally and no handler fires.

## 4b. What online mode sends

Both chapter-4 endpoints forward the reader's input plus a clamped profile to the configured provider. The fields are fixed by `promptProfile()` in `js/data/profile.js` (an explicit allow-list): `name`, `nameCn`, `magicName`, `house`, `age`. The **portrait** and the **full birth date** are never sent. The disclosure is repeated next to both submit buttons and in both READMEs. With no key configured, both endpoints answer offline and nothing leaves the machine.

## 5. Personal information

The original name, portrait and personal artwork have been replaced with placeholders. A search for the original personal identifiers (the author's English name, Chinese name and wizarding name) across the shipped files, excluding `_unused` and this document, returns nothing. The default profile in `js/data/profile.js` is the neutral template (`Your Name`, `你的名字`, etc.). The original artwork is preserved in `assets/_unused/` (git-ignored) rather than deleted. The identifiers are deliberately not reproduced in this document; the specific strings are recorded in the author's private notes.

## 6. Dependencies

There are none at runtime, frontend or backend. There is no `package-lock.json`, no `node_modules`, and therefore no supply-chain surface from npm. The only external service is the model provider, configured by the user.

## 7. What is not covered

- **The model provider's handling of prompts.** Messages and wishes are sent to the configured provider (DeepSeek by default) and are subject to that provider's policy. The README and `config.html` state what is sent; the portrait is never sent.
- **Deployment hardening.** This is a local-development server (no TLS, no rate limiting beyond timeouts and body caps, no auth). If it is ever deployed publicly, it needs a reverse proxy, TLS, and rate limiting; that is out of scope for this release.
- **Third-party hosting of `localStorage`.** The profile is stored in the browser's `localStorage` for the local origin; it is not encrypted at rest beyond the browser's own protections.
