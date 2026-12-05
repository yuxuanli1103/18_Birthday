# Contributing to Project18

Thanks for your interest. This is a small, deliberately dependency-free project; the contribution process is correspondingly light.

## Before you start

- **Read the docs.** [`README.md`](README.md) for the tour, [`docs/architecture.md`](docs/architecture.md) for how the code fits together, [`docs/design.md`](docs/design.md) for the design intent. Many "bugs" are intentional design choices.
- **Keep the constraints.** No bundler, no framework, no runtime dependencies (frontend or backend), no build step. The project runs by cloning and starting the server. A pull request that adds `node_modules` to the runtime will be declined regardless of quality.
- **Preserve the experience.** The five-chapter flow, the visual style, and the personalisation model are the work. Changes that simplify the engineering without changing the experience are welcome; changes that flatten the design are not.

## Reporting a bug

Open an issue using the bug template and include:

- What you did, what you expected, what happened.
- Browser and OS.
- Whether the server was in online or offline mode (the startup banner says which).
- Console output, if any. **Do not paste your `.env` or API key.**

## Proposing a feature

Open an issue using the feature template first, describing the problem and the proposed change. For anything that touches the chapter flow or the visual system, discuss it before writing code — the design is intentional and small.

## Sending a pull request

1. Fork, branch from `main`, make your change.
2. Keep commits focused and messages descriptive.
3. Verify the project still runs:
   ```bash
   cp .env.example .env   # if you have not already
   npm start              # http://127.0.0.1:8787
   ```
   Click through all five chapters with `?debug=1`, and confirm both AI chapters behave with and without a key (offline fallbacks must still work).
4. Describe what changed and why, and note anything you could not test.
5. Do not commit `.env`, real keys, or personal data. `.gitignore` covers `.env`; check `git status` before committing.

## Code style

There is no linter and no formatter config; match the surrounding code.

- Two-space indent, semicolons, single quotes in JS.
- Comments explain *why*, not *what*.
- User-facing copy belongs in `js/data/content.js`, not in chapter code.
- Personal fields belong in `js/data/profile.js`; chapters read the derived `profile` singleton.
- Server prompts belong in `server/prompts.js`; keep them off the client.

## Security

- Never commit credentials. The API key is server-side only; the browser must never receive it.
- The static server denies dotfiles, `server/`, and `_tools/`. If you add a sensitive path, extend the deny list in `server/server.js`.
- CORS is local-only by design. Do not widen it to `*`.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
