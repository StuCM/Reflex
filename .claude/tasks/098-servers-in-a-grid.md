---
id: 098
slug: servers-in-a-grid
status: approved
branch: crew/098-servers-in-a-grid
model: sonnet
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/browse.ts
  - src/screen/nav.ts
  - src/screen/grids.ts
  - src/app.ts
  - src/core/ui.ts
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/view/menubar.ts
  - src/view/sidebar.ts
  - src/view/grid.ts
  - src/core/config.ts
  - index.html
  - css/v2.css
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

# Servers opens a grid of servers, then each server's libraries, then that library's rows

## Goal
The Servers tile opens a grid of servers; OK on one shows its top-level libraries (Movies, TV Shows, whatever that
server has) as a grid; OK on a library opens a page of that library's own rows (its hubs and categories, as today's
library pages).

## Why now
Stuart, 2026-11-30: "These go into the server menu and that should take you to a grid view where you can pick the
server and then that will take you to options for movies tv shows, whatever top level the server has and then when
you are in that it gives you the rows".

## Existing work
After 103 (the navigation stack: grids and their pages are pushed commands, Back pops) and 094 and 097 (the grid view). Base `feat/v2`.

## Background (scout)
- Library pages today: `lib${i}` keys (browse.ts:169), `hasAll` + `allRow` (:769), `primeTotals` (:797),
  `noteCategories` (:699) for the sidebar's row jumps; reached from `activate` (:609-695). Servers come from
  `src/data/servers.ts`; each library is a section per server (`sectionHubs`).
- The Servers tile currently opens the v1 sidebar (081).

## Approach
1. Reuse 097's `src/screen/grids.ts` screen. Servers tile → grid of servers (name; a picture if one exists, else a glass card) → grid of that server's
   libraries → a `PageDef` built at runtime for the library (`hubs: 'all'` plus the All row) through `loadPage`.
2. The sidebar is no longer how libraries are reached from the menu; keep it for Settings until Settings has a
   page.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Last loader
With Servers on `loadPage`, no browse loader other than `loadPage`/`rowFetch` remains (search keeps its own module) — check it in review.

## Definition of done
- [ ] Servers → server → library → that library's rows, and Back steps out each level (smoke, positive counts).
- [ ] the gate passes (`crew gate .claude/tasks/098-servers-in-a-grid.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
