---
id: 110
slug: kids-rows-stop-vanishing
status: approved
branch: crew/110-kids-rows-stop-vanishing
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/data/kids.ts
  - src/api/plex/library.ts
  - src/data/discovery.ts
  - src/screen/browse.ts
  - src/screen/pages.ts
  - src/screen/page.ts
  - dev/mock-plex.js
  - test/kids.test.ts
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

# Kids rows stop vanishing: a failed index says so, and a row with nothing held on page 1 keeps looking

## Goal
On the TV most Kids categories disappeared. After this, a failed or empty kids index is treated as failed and says so on
screen, and a row whose first page of TMDB titles holds nothing the servers have keeps paging until it finds some (or
runs out) instead of being dropped.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions" (2026-12-03). Scout report recorded in the session; boards `designs/v2/Kids*.dc.html`, approved by Stuart 2026-11-16 ("I'm happy with the kids page").

## Existing work
After 096 (Kids is a page through `loadPage`). Base `feat/v2`.

## Background (scout, 2026-12-03)
- Cause A: `sections()`/`genres()` in `src/api/plex/library.ts:32-90` end in `.catch(() => [])`, so a failed or timed-out
  call reads as "no kids libraries"; `build` returns no keys, `rebuild` does not cache it, `held()` resolves an empty
  `Set`; the Kids loader treats that as success and every waiting row filters to nothing — dropped silently. The smoke
  (`dev/smoke/browse.js` ~1310, "a failing index leaves New and coming reachable") asserts that behaviour. TV page
  timeouts (20 s, `library.ts:71`) over a remote server make it likely.
- Cause B: `publish` (`discovery.ts` ~160) and the held-wait path skip a row with zero entries, so `walkPaged` never
  reaches pages 2+ ("Classics from the 90s: nothing to show").
- Cause C: a partial index (one library failed) is used but not cached (`kids.ts:84`) and rebuilt on every open.

## Approach
1. The index distinguishes failed from empty: a section/genre call that errors makes the build `failed` (no silent
   `[]`); an empty set from a successful build is still empty. On failure Kids shows "Couldn't check what the servers
   have — showing everything" and does not filter (rows render unfiltered, as today's upcoming row does).
2. A row whose page 1 has no held title but which has more pages stays registered and pages on until it has held titles
   or no pages remain; only then is it dropped. Bound it (at most 3 extra pages per row per open).
3. A partial index is kept for the session and re-asked for the failed library only.
4. Unit: failed vs empty; the paging rule; partial reuse. Smoke: replace the "failing index" step with "a failing index
   says so and shows the rows"; add "a row with nothing held on page 1 fills from page 2" (mock: a category whose page 1
   is all unheld).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] A failed index shows the message and the rows; an empty one filters (unit + smoke).
- [ ] A row with nothing held on page 1 appears with held titles from later pages (smoke, with the mock case).
- [ ] the gate passes (`crew gate .claude/tasks/110-kids-rows-stop-vanishing.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
