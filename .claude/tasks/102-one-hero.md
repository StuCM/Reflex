---
id: 102
slug: one-hero
status: approved
branch: crew/102-one-hero
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/view/hero.ts
  - src/view/masthead.ts
  - src/rules/hero.ts
  - src/core/pagedefs.ts
  - src/screen/page.ts
  - src/screen/browse.ts
  - src/data/art.ts
  - src/view/hud.ts
  - src/view/rail.ts
  - index.html
  - css/hero.css
  - css/browse.css
  - css/v2.css
  - test/hero.test.ts
  - dev/smoke.js
  - dev/smoke/browse.js
  - dev/smoke/deck.js
  - dev/smoke/detail.js
  - dev/smoke/devices.js
  - dev/smoke/discovery.js
  - dev/smoke/link.js
  - dev/smoke/movies.js
  - dev/smoke/player.js
  - dev/smoke/recaps.js
  - dev/smoke/search.js
  - dev/smoke/sections.js
  - dev/smoke/shell.js
  - dev/smoke/show.js
---

# One hero component with a picture cache, on Home first

## Goal
One hero component draws eyebrow, title, service, meta, chips and synopsis in a `look` (home, board; film and series
follow in 105/106). After the focus rests it preloads the pictures of the neighbouring tiles whose TMDB art is already
held, so the next step usually finds its picture loaded. Home and Movies/TV use it.

## Why now
Stuart, 2026-12-01: "one hero component especially if this helps performance"; "Hero - This should contain a cache
so that images are drawn quicker". `docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01. Problem 4: three hero implementations.

## Existing work
After 094 (look comes from the page def) and 101 (`heroMeta`). Base `feat/v2`.

## Background
- masthead `boardMeta`/`paintFacts` (masthead.ts:106, :134-148); hero picture `paintArt` with two fixed layers
  `#hero-art-a/-b` (index.html), `heroHold()` 150 ms rest (hud.ts), 093's `#browse.moving` fade.
- B8 rules measured 2026-11-30: no per-key network or layer churn; the picture's own layers cost ~20 ms a frame
  while moving (093 hides them), so the cache must hold decoded `Image` objects, not extra DOM layers.

## Approach
1. `src/view/hero.ts`: `hero.show(item, look)`, the DOM built once, CSS by component in `css/hero.css`
   (`.hero--home`, `.hero--board`) replacing `#masthead.board`/`#browse.dense` branches.
2. No cache class: Chromium 53 cannot hold a decoded picture (`onload` means fetched; `decode()` is Chrome 64) and
   the browser's memory cache already makes a return free (`masthead.ts:56` early return, :79-82 preload). Instead,
   after rest, preload the previous and next tiles' hero pictures **only when `art` already holds them** — never a
   TMDB lookup for a neighbour (that is the per-rest cost 099 removed).
3. Home's Combo hero values and Movies/TV board values stay exactly as merged (079, Combo scout values).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] Home and Movies/TV draw through `view/hero.ts`; board and Combo values unchanged (existing smoke).
- [ ] After a rest, a held neighbour's picture is already in the network log when the focus moves to it, and an unheld neighbour causes no TMDB request (smoke, network collector; this step fails on feat/v2 today).
- [ ] the gate passes (`crew gate .claude/tasks/102-one-hero.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
