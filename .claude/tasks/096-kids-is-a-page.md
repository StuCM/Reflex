---
id: 096
slug: kids-is-a-page
status: approved
branch: crew/096-kids-is-a-page
model: sonnet
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/core/config.ts
  - src/data/kids.ts
  - types/plex.d.ts
  - test/kids.test.ts
  - test/page.test.ts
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

# Kids is a page from config

## Goal
Kids is a `PageDef` with `filter: 'kids'` and a Continue watching row cut to kids' titles; `loadKids` goes.

## Why now
Stuart, 2026-11-30: "kids keep continue watching"; one page component.

## Existing work
After 094 and 095. Base `feat/v2`.

## Background (scout)
- `loadKids` (browse.ts:1144): Continue watching from `kidsWatching` (:1126, library-title regex or the
  `kids.held` set); TMDB rows from `kidsCategories` wait in `waiting[]` until `kids.held()` lands; `keepHeld`
  (:1083) filters later pages (`walkPaged` :1087). Entered from `router.register`, `openKids` (yellow, :1135) and
  `activate` (:635).

## Approach
1. `src/pages/kids.json` through `loadPage`; `filter: 'kids'` handled by the page loader (rows wait for the held index as today; the
   upcoming row does not).
2. Continue watching as `{from: 'deck', cut: 'all'}` with the kids filter.
3. All three entry points open the page.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Kids builds from config with its Continue watching and filtered rows; every existing Kids smoke step passes (smoke).
- [ ] the gate passes (`crew gate .claude/tasks/096-kids-is-a-page.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
