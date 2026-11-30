---
id: 094
slug: one-page-component
status: approved
branch: crew/094-one-page-component
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/core/config.ts
  - src/rules/rows.ts
  - src/view/rail.ts
  - src/view/masthead.ts
  - src/data/discovery.ts
  - types/plex.d.ts
  - css/browse.css
  - css/v2.css
  - eslint.config.mjs
  - test/rows.test.ts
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

# One page component: a page is config, and Movies and TV are the first two

## Goal
A browse page is a plain-data definition — title, look, hero, rows — and one loader and one renderer build any of
them. Movies and TV move onto it with no visible change except that they stop repainting on every key.

## Why now
Stuart, 2026-11-30: "is the architecture wrong for this. Every page is the same. We should have one page built
and then we just send different config to build the different pages ... call a page tell it title is Movie, display 6
rows, these are the lists or calls you should make for those rows"; "Lets simplify the app into core reusable
components"; later he wants pages user-configurable ("move stuff round add rows etc. Not for now but this is good set
up") — so a page definition is plain data, never code. Measured on the B8, 2026-11-30: Home row 1 31–34 ms a frame, Movies row 1 54–84 ms, Movies
rastering ~800 tiles per 8 keys — the same app drawing rows two ways.

## Existing work
Base `feat/v2`. Starts after 088–092 merge (shared files: `discovery.ts`, `types/plex.d.ts`, `eslint.config.mjs`, `css/v2.css`, every smoke file) and after 099 (the measured per-key fix). 095–098 build on it.

## Background (scout, 2026-11-30)
- One row model already (`ListRow`/`PagedRow`/`MergeRow`, `src/rules/rows.ts:8-60`) and one renderer
  (`rail.render`, `src/view/rail.ts:376`). What diverges is loading and page state: `src/screen/browse.ts` holds six
  loaders (`loadView` :899, `loadPageRows` :994 → `pages.loadPageRows` pages.ts:222, `loadKids` :1144,
  `loadDiscover` :1260, `loadCollection` :1048, `runSearch` :1321), a `mode`/`viewKey` pair, and three stores
  (`pages.keep/recall`, `cached.rows`, module globals :77-117).
- Rendering branches on one boolean, `board = viewKey === 'movies' || 'tv'` (browse.ts:188): `.dense`
  (:190), `rail.render(rows, rowIndex, board)` (row height 351/418, drop, pitch per row at rail.ts:291 — RANKED 366,
  BOARD 216, HOME 202), `masthead.render` reading `#rows.board` (masthead.ts:107).
- Half the config exists: `settings.pageRows` and `kidsCategories` (`config.ts:12-13, 95-150`) are lists of
  `DiscoveryCategory` (types/plex.d.ts:282).
- `isDeckRow` and `placeDeck`/`landDeck` find deck rows **by title** (pages.ts:136) — key them by source instead.
- `cached.rows` is keyed by section title and dropped by title in `dropFromDeck` (browse.ts:494); deck.js:975-981
  asserts it.

## The shape (data only — a page must be describable as JSON)
```ts
interface PageDef { id: string; title: string; look: 'board' | 'home' | 'kids'; hero: { dense: boolean };
  rows: RowDef[] }
interface RowDef { title: string; sub?: string; source: RowSource; tile: 'poster' | 'ranked' | 'wide';
  limit?: number }
type RowSource =
  | { from: 'tmdb'; category: DiscoveryCategory }
  | { from: 'deck'; cut: 'films' | 'episodes' | 'all' }
  | { from: 'hubs'; hub: 'recentlyAdded' | 'all' }
  | { from: 'collection'; key: string };
```
Page definitions live in `config.ts` as data (`pages.movies`, `pages.tv`). Filters (Kids) are named, not functions:
`filter?: 'kids'`.

## Approach
1. `src/screen/page.ts` (new): `loadPage(def)` resolves each row's source (TMDB through `discovery.load`, deck
   through `fetchDeck`/`splitDeck`, hubs through `sectionHubs`), lands rows in definition order without moving the
   focus (today's `landDeck` rule), snapshots with `pages.keep`. `browse.ts` routes Movies and TV to it and drops
   `loadPageRows`; keep it net-zero or smaller (it is at its 1548-line limit).
2. `look` and `hero.dense` replace the `board` boolean: `rail.render` and `masthead.render` take the page's look;
   nothing derives it from `viewKey`.
3. Deck rows found by `source.from === 'deck'`, not by title.
4. No visible or per-key change: 099 owns rendering cost. Keep every Movies/TV board value as merged (078, 079,
   085).
5. Unit: `test/page.test.ts` — a definition resolves its rows in order; deck rows found by source; a row whose source
   fails is omitted, the rest land. Smoke: Movies and TV unchanged (their existing steps pass as they are).

## Out of scope
- Home, Kids, Collections, Servers (095–098). User-editable pages (later; this task only keeps defs as data).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Movies and TV are built from `PageDef` data by one loader; `board` no longer exists as a derived flag (code + unit).
- [ ] Every existing Movies/TV smoke step passes unchanged (positive control that nothing moved).
- [ ] the gate passes (`crew gate .claude/tasks/094-one-page-component.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
