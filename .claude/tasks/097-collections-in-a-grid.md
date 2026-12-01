---
id: 097
slug: collections-in-a-grid
status: approved
branch: crew/097-collections-in-a-grid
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
  - src/screen/pages.ts
  - src/screen/router.ts
  - src/view/grid.ts
  - src/view/sidebar.ts
  - index.html
  - css/v2.css
  - src/seam.ts
  - types/seam.d.ts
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

# Collections open as a grid of collections, then a grid of their titles

## Goal
The Collections tab opens a grid of the collections; OK on one opens a grid of its titles; OK on a title opens its
page. Back steps out one level.

## Why now
Stuart, 2026-11-30: "Collections stay as they are until we work on the new collections, only change is to put the
collections in a grid view you click on and then another grid view of the movies instead of the rows".

## Existing work
After 103 (the navigation stack: grids and their pages are pushed commands, Back pops) and 094. Base `feat/v2`.

## Background (scout)
- Today the tab opens only `collectionEntries()[0]` (browse.ts:315-321) as one `merge` row (`loadCollection`
  :1048); the rest via the sidebar (sidebar.ts:73-90). Collections come from `router.listCollections`
  (router.ts:60-84, `MIN_COLLECTION` 5), cached daily.
- `src/view/grid.ts` (`grid(...)`, from 074) is the pooled poster grid with an `absent` flag — the one grid
  component; reuse it for both levels.

## Approach
1. A grid screen in a new `src/screen/grids.ts` (keys routed from `src/app.ts:478-493`, a view in `src/core/ui.ts` if needed — `browse.ts` is at its line limit; `grid.ts` has no key handling today, only `src/seam.ts` imports it), reusable by 098, over `grid.ts`: tiles with a picture and a name; the collection level
   uses the first poster of each collection.
2. Collections tab → grid of collections → grid of titles (paged as the merge row is today) → title page.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] The tab opens the collections grid, OK opens a titles grid, Back steps back a level (smoke, positive counts).
- [ ] the gate passes (`crew gate .claude/tasks/097-collections-in-a-grid.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
