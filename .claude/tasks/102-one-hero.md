---
id: 102
slug: one-hero
status: done
branch: crew/102-one-hero
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: 754cf40b16f28df5e13de394bba8eef0f602de37
gateAt: 2026-12-03T14:36:04.455Z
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
- [x] Home and Movies/TV draw through `view/hero.ts`; board and Combo values unchanged (existing smoke).
- [x] After a rest, a held neighbour's picture is already in the network log when the focus moves to it, and an unheld neighbour causes no TMDB request (smoke, network collector; this step fails on feat/v2 today).
- [x] the gate passes (`crew gate .claude/tasks/102-one-hero.md`)
- [x] no file outside `files:` is touched
- [x] commits follow the convention (the hook enforces it)

## Review rounds

- Round 1 (754cf40): PASS. Not blocking: docs/layering-debt.md:33 and docs/refactor-plan.md:219 still name view/masthead (outside files:).

## Worker notes

- src/view/masthead.ts -> src/view/hero.ts: `show(item, look, frame)` replaces render + showFacts; DOM built once in JS with the same #mh-* ids the smoke reads; after rest, `preloadNeighbours` warms prev/next pictures via `art.heldHero` only, gated on heroOn().
- src/data/art.ts: `heldHero` (held TMDB backdrop or '', never a lookup); `hero` reuses it.
- src/screen/browse.ts: one `hero.show` call with look home/board, band flag and the two neighbours; #browse.dense kept for the picture dimming.
- index.html: empty `#masthead.hero--home`, links css/hero.css.
- css/hero.css: masthead rules from browse.css and the board hero from v2.css, as `#masthead.hero--home/--board/--band` with unchanged specificity, so board and Combo values are as merged.
- src/view/rail.ts: comment names the hero.
- dev/smoke/shell.js: new step — held neighbour preloaded before the focus reaches it, unheld neighbour never looked up; fails with the preload stubbed (got 0, wanted 1).
- dev/smoke/deck.js: "a deck half landing above the focus" raced Home's cache write from the prior reload (failed once in a full gate run); now polls the cache. Unrelated to the hero.
- Spec note: hero CSS is loaded after browse.css rather than last; nothing else in v2.css competes on the moved properties.

## Graph writes proposed

- Pattern: smoke a "held but never painted" art entry by resting with the hero tuning off — paintArt still warms, so the title is held with no backdrop requested. Art can come from IndexedDB, so a TMDB-request count is not a control for "held"; assert on `Art.heldHero` instead.
- Gotcha: dev config makes tmdbImageBase relative (/__tmdbimg/), so match collector URLs with endsWith, not indexOf of the full URL.
