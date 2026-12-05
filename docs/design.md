# Design Notes

This document explains the *why* behind the experience: the concept, the visual system, the pacing, and the reasoning behind each chapter. It is written for someone reading the project as a piece of design work, not only as code.

- [1. Concept](#1-concept)
- [2. The visual system](#2-the-visual-system)
- [3. Typography](#3-typography)
- [4. Motion and pacing](#4-motion-and-pacing)
- [5. Chapter by chapter](#5-chapter-by-chapter)
- [6. The personalisation layer](#6-the-personalisation-layer)
- [7. What was deliberately not done](#7-what-was-deliberately-not-done)

---

## 1. Concept

The experience is a **coming-of-age ritual told in five acts**, framed as a system observing a person who is about to change versions.

The organising metaphor is a software release. A birthday is a version bump: `17.0 → 18.0`. The experience takes that literally. A terminal boots a "temporal core", runs self-checks, and fails them — because growing up does not pass unit tests. The Ministry of Magic issues a certificate the way a government issues an ID. The finale prints shutdown logs, then reboots reality.

Around that skeleton sit two counter-arguments:

- **The system cannot describe a person.** The Ministry detects an "unidentified energy" and cannot decode it. The terminal searches for the definition of adulthood and returns 404. What is not machine-readable is precisely what matters.
- **Magic can approach it.** The two AI chapters are the answer to the machine's failure: a letter from a wizard, and a potion brewed from a wish. These are generative, personal, and deliberately imprecise.

So the arc is: **the machine tries to formalise a life and fails; a letter and a potion succeed at what formalisation cannot.** That is the emotional thesis, and every chapter serves it.

## 2. The visual system

The palette is built from a small set of tokens in `css/main.css` and used with restraint.

| Token | Value | Role |
|-------|-------|------|
| `--void` | `#04050a` | The base black; almost everything sits on it |
| `--ink` | `#080a12` | Slightly raised surfaces |
| `--indigo` | `#101a3a` | Depth, the "space" behind the fractal |
| `--gold` | `#d9a441` | The single accent: authority, magic, warmth |
| `--gold-2` | `#f4d98b` | Highlights, seals, particle light |
| `--parch` | `#efe0be` | Parchment for Ministry documents |
| `--brown` | — | Aged ink on parchment |
| `--crimson` | — | Voldemort's accent, warnings |
| `--green` | `#7ef7b0` | Terminal text |
| `--ice` | `#9fd7ff` | Cold light, code rain |

Principles:

- **Gold is scarce.** It appears as authority (the Ministry crest, the seal), as magic (particle light), and as the finale's fireworks. Making it common would make it meaningless. Most of the screen is black or indigo.
- **Two materials.** The "digital" chapters (1, 2, 5) are black, green, ice and gold; the "institutional" chapter (3) is parchment and brown; chapter 4 bridges them (a dark workroom with gold light). The contrast between cold system and warm parchment is part of the argument.
- **Light is additive.** Particles are drawn with additive blending on black, so overlapping points brighten rather than occlude. This gives the dust and fireworks their glow without post-processing.
- **No photographic assets in motion.** The finale, the fractal and the typography are drawn every frame. The only image the experience accepts is the reader's own portrait, and only in chapter 3.

## 3. Typography

Four families, each with a job:

| Family | Use |
|--------|-----|
| **Cinzel** | Ritual headings, numerals, the Ministry's voice — an engraved serif |
| **Cormorant Garamond** | Body text on parchment and in the letter — a humanist serif |
| **IM Fell English** | Old-document texture: the certificate, the seal, marginalia |
| **Great Vibes** | The signature and the most personal lines |

Rules:

- **English is the ritual language**; Chinese is the language of the personal. Titles and system messages are English; the letter, the wish and the final poem are Chinese. This bilingual split is intentional: the institution speaks in official English, the person speaks in Chinese.
- **Case is meaning.** System output is uppercase and monospaced in feel (`ADULTHOOD IS NOT A FINAL STATE.`); the personal is lowercase and script. A change of case is a change of speaker.
- **Serif, not sans.** There is almost no sans-serif in the experience. Sans reads as "interface"; serif reads as "document", and this is a ritual of documents.
- **Letter-spacing on headings.** Ritual titles are tracked wide (`0.2–0.4em`) to slow reading down.

All fonts are self-hosted `.woff2` subsets under `assets/fonts/`, loaded through `fonts.css`. Nothing is fetched from a font CDN.

## 4. Motion and pacing

The experience is paced like a short film, not a website.

- **Holds.** After each major reveal the scene holds still — often two to three seconds — before advancing. The stillness is the point: it lets a sentence land.
- **One motion vocabulary.** Almost every moving thing is a particle on a critically damped spring. Text assembles by particles flying to sampled glyph points; fireworks are particles with gravity; dust drifts on a slow spring. Because everything shares one motion model, the whole piece feels like one material.
- **Transitions are veils.** Chapters are joined by a full-screen fade to a colour (black, indigo, gold) rather than a slide or a cut. A veil can be lifted by the chapter or the manager; it is idempotent so the two never fight.
- **Nothing is instantaneous.** Even a "seal" has a press, a pause, and a settle. Instant state changes would read as a web app; eased ones read as a performance.
- **The finale does not advance.** The last chapter ends on a still frame with a replay button. It settles instead of looping or auto-continuing — an ending, not a carousel.

Timing is authored in `js/data` and the chapters, using the shared cancellable `Timeline`. A skipped chapter cancels its timeline, so the pacing is never left half-played.

## 5. Chapter by chapter

### Boot

A black screen with a title, `EST. <year> · VERSION <age>.0`, a sound check, and a link to personalise. It exists because browsers require a user gesture before audio can start, and because a title screen gives the experience a frame. It is filled from the profile, so the very first frame is already personal.

### 01 · The Fractal Universe

A Mandelbrot set, zoomed through 18 levels toward the origin. The mathematics is real (a WebGL fragment shader with hi/lo double-single arithmetic for precision); the poetry is that infinite detail exists inside a finite boundary — a metaphor for a person. The zoom freezes, the palette drains to grey, and 16,000 particles assemble the reader's age. The scene says: *you are a point of infinite depth.*

The 18 levels are not decorative: they correspond to the age in the default template, and the assembled numeral is the age, so the metaphor is literal for whoever runs it.

### 02 · System Anomaly

A full-screen terminal boots a "temporal core", emits warnings, fails five self-checks, and throws `ERROR: Previous version is no longer supported`. It then searches for the definition of adulthood and returns `404: Definition not found`, and lists truths and falsehoods (`Responsibility? TRUE`, `Certainty? FALSE`). The conclusion is `ADULTHOOD IS NOT A FINAL STATE.`

Then the screen fills with characters and the 0/1 stream braids into a Möbius strip — a surface with one side and one edge. The line "it was never a line" is the thesis: growing up is not linear. This chapter is where the system's failure becomes explicit, setting up the two AI chapters as the alternative.

### 03 · The Ministry of Magic

Gold dust, parchment, the Ministry crest (an inline SVG: shield, hourglass, stars). The system detects an "unidentified energy" it cannot decode — the person. A Certificate of Magical Adulthood is issued, followed by a **personal magical record**: portrait, house, wand, patronus, school. The record is a "living portrait" — the reader's own photo, treated with an ink/breathing effect.

The chapter ends with a contract and a wax seal. The formality is the joke and the comfort: institutions will try to classify you, and the document is beautiful, and it still cannot hold you. The fourth privilege granted is "the right to remain undefined" — the chapter's own quiet refusal of its formality.

### 04 · The Art of Magic

Two acts, and the heart of the piece.

**Part I.** The reader writes one final sentence as their previous age. The sentence is hashed to select one of eight characters (Dumbledore, Voldemort, Snape, Draco, Harry, Cho, Scorpius, Albus), so the author is chosen deterministically — reloading never changes who answers. The model writes a 100–180 character Chinese reply, and it is **written** onto the page with an ink effect rather than printed. The interface supplies the greeting and signature; the model supplies only the body, so the letter reads as a real reply.

**Part II.** The reader states a wish. An AI alchemist brews a one-of-a-kind potion: a name, a classification, two colours, a particle effect, ingredients with symbolism, effects, and a dedication. It is rendered as an animated bottle and archived on a Ministry card. The potion is generated as strict JSON and normalised, so a malformed model response still yields a drawable potion.

Why two acts: the letter is a **response** (someone answers you), the potion is an **invention** (something is made for you). Together they cover what the machine could not: being addressed, and being given something new.

### 05 · Birth of a New Era

Shutdown logs (`CLOSING MAGICAL ARCHIVE`, `ALL RECORDS PRESERVED`), then `REBOOTING REALITY`, then a code rain that runs backward and resolves into the numeral. Four firework families (chrysanthemum, peony, golden willow, celebration) fire over a particle typography `HAPPY BIRTHDAY`. Then the final poem, the reader's own closing line, and `NOT AN ENDING. A BEGINNING.` with a replay button.

The chapter deliberately does not advance. The system has finished its ritual; the person is left with a still frame. It is the only chapter that ends in stillness rather than motion, because the point is arrival, not continuation.

## 6. The personalisation layer

The experience is a template by design. The original gift was for one person; the public version is for anyone.

- **Every personal field is a placeholder.** Name, Chinese name, wizarding name, birth date, house, wand, patronus, portrait, closing line. The default profile is complete and neutral, so the experience runs end-to-end before anyone configures anything.
- **Configuration is local and explicit.** `config.html` is a plain form with a live preview. It stores to `localStorage` only. There is no account, no upload, no analytics. The footer states plainly that the API key lives on the server and is never involved on this page.
- **The portrait is processed in the browser.** It is downscaled on a canvas and stored as a JPEG data URL. It never leaves the machine. This is a privacy decision, not only a technical one: a birthday photo is personal.
- **Age is derived, not entered.** The birth date produces the age and every dependent string, so the same build works for any age and the "version bump" metaphor holds for anyone.
- **Houses are four, not more.** The house list is deliberately the canonical four, each with its colour; the wand and patronus lists are curated rather than free-text, so the record always looks authoritative. The configuration page links to <https://www.harrypotter.com> as a suggestion for readers who want to look up their own house or patronus.
- **Reset is one button** and returns the placeholder template, so a shared machine is never left with someone's details.

The line between "personal" and "generated" is explicit in the UI: the reader writes the sentence and the wish; the AI writes the letter and the potion; the Ministry writes the certificate. Each voice is labelled.

## 7. What was deliberately not done

- **No framework, no build.** The piece is meant to be read as source. A bundler would hide the craft; a framework would obscure the canvas work.
- **No stock imagery or generated art in the experience.** Every visual is drawn from code or from the reader's own photo. This keeps the piece honest and keeps it light.
- **No dark-pattern engagement.** There is no autoplay loop, no "share to unlock", no forced sign-up. The experience ends; the reader can replay or leave.
- **No fake demo.** The project ships without a hosted demo or video rather than fabricate one. The screenshots are real captures.
- **No over-engineering.** No plugin system, no provider abstraction layer, no config schema beyond what the two endpoints need. The brief asked for a clean, credible project, not a platform.
- **No erasure of the original.** The original artwork was moved to `assets/_unused/` rather than deleted, and the original Chinese README is kept as `README.zh-CN.md`, so the gift this grew from is still present in the repository.
