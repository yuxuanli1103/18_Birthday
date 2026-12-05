## What this changes

A short description of the change and the problem it solves.

## Why

Link the issue this addresses, if any.

## How I verified it

- [ ] `npm start` serves the site at `http://127.0.0.1:8787`
- [ ] Clicked through all five chapters (`?debug=1`)
- [ ] AI chapters work both online and offline (fallbacks still run)
- [ ] No `.env`, real keys, or personal data in the diff (`git status` checked)

## Notes

Anything you could not test, or any trade-off the reviewer should know about.

## Checklist

- [ ] No new runtime dependencies or build step
- [ ] Copy lives in `js/data/content.js`, prompts in `server/prompts.js`
- [ ] The visual style and chapter flow are preserved
- [ ] Contributed under the MIT License
