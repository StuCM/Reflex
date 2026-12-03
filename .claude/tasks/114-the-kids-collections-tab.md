---
id: 114
slug: the-kids-collections-tab
status: approved
branch: crew/114-the-kids-collections-tab
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/api/tmdb.ts
  - src/data/kids.ts
  - src/data/kidssettings.ts
  - src/data/cached.ts
  - src/data/discovery.ts
  - src/view/kids.ts
  - src/view/grid.ts
  - src/screen/grids.ts
  - src/screen/browse.ts
  - css/kids.css
  - types/plex.d.ts
  - dev/mock-tmdb.js
  - test/tmdb.test.ts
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

# The Kids Collections tab: TMDB lists as a grid of tiles, each opening its titles

## Goal
The Kids Collections tab is the KidsLists board: the lists from Kids settings as 320×190 tiles (five a row, count pill,
Fredoka name), each opening its titles in the shared grid view. A tile shows the TMDB list's own count and first poster;
whether the servers hold its titles is checked only when you rest on a tile.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decision: tiles from the TMDB list's count and first poster,
server check on rest.

## Existing work
After 097 (the grid screen and view), 112 and 113 (lists in Kids settings). Base `feat/v2`.

## Board values
Grid at x96 y312, 1760 wide; tiles 320×190 radius 28, margin 0 32px 40px 0 (5 per row); bottom gradient 60%; name
Fredoka 32/600 at left 24 bottom 20, wrapping (not truncated); count pill top-left 24/20, 34 high radius 17,
rgba(10,8,24,.45), Inter 20/600; focused ring as cards.

## Approach
1. `tmdb.list(id)` (TMDB v3 `/list/{id}`), cached daily; mock endpoint.
2. Tiles from settings' lists that are on, in order; OK opens the list's titles through 097's grid screen.
3. On rest, resolve the focused list's held count against the servers (cached), fading a tile whose list has none.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] The tab matches KidsLists; OK opens a list's titles; no server request until a tile is rested on (smoke, with control).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/114-the-kids-collections-tab.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
