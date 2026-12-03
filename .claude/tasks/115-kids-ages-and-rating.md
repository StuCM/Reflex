---
id: 115
slug: kids-ages-and-rating
status: approved
branch: crew/115-kids-ages-and-rating
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/core/config.ts
  - src/rules/ratings.ts
  - src/data/discovery.ts
  - src/data/kids.ts
  - src/data/kidssettings.ts
  - test/tmdb.test.ts
  - test/rating.test.ts
  - dev/mock-tmdb.js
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

# Kids honours its ages and highest-rating settings

## Goal
The Kids rows use the "Highest rating" setting (U, PG, 12A, 15, 18 — UK) instead of the constant `PG`, and the ages
choice narrows the TMDB rows; TV rows rely on TMDB's Kids genre (10762) for now.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions" (2026-12-03). Scout report recorded in the session; boards `designs/v2/Kids*.dc.html`, approved by Stuart 2026-11-16 ("I'm happy with the kids page"). Decision: TV shows use the Kids genre for now; a per-title certificate check would cost a request per
show.

## Existing work
After 113. Base `feat/v2`.

## Background
- `PG_CEILING` in `src/core/config.ts` feeds `certification.lte` (GB) on film discovers; `src/rules/ratings.ts` maps US
  plus numbers today.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Changing Highest rating changes the films' certification ceiling in the requests (unit + smoke).
- [ ] the gate passes (`crew gate .claude/tasks/115-kids-ages-and-rating.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
