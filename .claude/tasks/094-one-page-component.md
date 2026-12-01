---
id: 094
slug: one-page-component
status: draft
branch: crew/094-one-page-component
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/pages/movies.json
  - src/pages/tv.json
  - src/core/pagedefs.ts
  - src/screen/page.ts
  - src/data/rowsources.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/app.ts
  - src/core/config.ts
  - src/rules/rows.ts
  - src/view/rail.ts
  - src/view/masthead.ts
  - src/data/discovery.ts
  - src/data/cached.ts
  - types/plex.d.ts
  - tsconfig.json
  - css/browse.css
  - css/v2.css
  - eslint.config.mjs
  - test/rows.test.ts
  - test/page.test.ts
  - test/pagedefs.test.ts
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

# One page component: pages are JSON, rows have ids, one rowFetch, and Movies and TV are the first two

## Goal
A browse page is a JSON file — title, look, hero, rows — read through one module, and one loader turns it into a
page object. Every row has a stable id, and every row's content comes through one function, `rowFetch(source)`.
Movies and TV move onto it, and on a cold start they draw their saved rows first with nothing popping in.

## Why now
Stuart, 2026-11-30: "We should have one page built and then we just send different config to build the different
pages"; 2026-12-01: page configs as "JSON per page"; row sources — "there should be one function that allows
different calls passing through. They are doing the same thing just calling different titles"; cold start — "causes
a delay and a pop of the titles which is not ideal". Later pages become user-configurable (not now), so a page
definition is data only. `docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01.

## Existing work
After 100 and 101. Base `feat/v2`. Supersedes the earlier 094 draft.

## Background (review)
- Six loaders in browse.ts (`loadView` :899, `loadPageRows` :994 → `pages.loadPageRows` pages.ts:222, `loadKids`,
  `loadDiscover`, `loadCollection`, `runSearch`); page state is browse module globals (:82-118) plus
  `pages.keep/recall` snapshots keyed by `snapshotKey()` (:725).
- `board = viewKey === 'movies'||'tv'` (browse.ts:188) drives `.dense`, `rail.render(..., board)` and is read by
  `masthead` (:95-97) and `app.ts:456` (yellow).
- Rows are found by title: `isDeckRow` (pages.ts:136), `placeDeck` (:155-163), `refreshed` (:60), focus restore
  `heldTitle` (browse.ts:977), `cached.rows` keyed by section title (:931), sidebar categories (:701).
- Movies/TV skip the cold-cache paint (browse.ts:1000) and never write `cached.rows`.
- `tsconfig.json` has no `resolveJsonModule`; Vite imports JSON natively.

## The shape
`src/pages/<id>.json`, one per page, e.g.
```json
{ "id": "movies", "title": "Movies", "look": "board",
  "rows": [ { "id": "trending", "title": "Trending this week", "sub": "Updated daily",
              "source": { "from": "tmdb", "kind": "discover", "params": { "with_watch_providers": "8|9|350|337" } },
              "tile": "poster" } ] }
```
`src/core/pagedefs.ts`: the `PageDef`/`RowDef`/`RowSource` types, a small validator, `pageDef(id)` and
`menuPages()` — the one seam a user override plugs into later (not built now).

## Approach
1. Enable `resolveJsonModule`; write `movies.json` and `tv.json` from today's `settings.pageRows`; `pagedefs.ts`
   validates each def at load (unit tested: a bad def is reported, not crashed on).
2. `src/data/rowsources.ts`: `rowFetch(source, ctx)` — the one entry point; it dispatches on `source.from`
   (tmdb, deck, hubs, collection, all, search) to private calls. No other row-loading path.
3. `src/screen/page.ts`: `loadPage(def) → PageState {def, rows, rowIndex, loadedAt, generation}`; lands rows in
   definition order without moving the focus; snapshots and `cached.rows` keyed by page id + row id.
4. Rows carry `data-row="<id>"`; deck rows, `refreshed`, focus restore and the sidebar use the id.
5. `look` from the def replaces the `board` flag everywhere, including `app.ts:456`.
6. Cold start: Movies/TV write their rows to `cached.rows` and paint them first; every row and the hero keep their
   size while placeholders, so nothing pops (smoke: no layout shift of row labels between first paint and settled).
7. Smoke: Movies and TV unchanged; new steps select rows by `data-row`, not position.

## Out of scope
- Home, Kids, Collections, Servers (095–098). The hero component (102). User overrides (later).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] Movies and TV come from `src/pages/*.json` through `loadPage`; one `rowFetch`; no `board` flag remains (code + unit).
- [ ] Rows have stable ids used for cache, refresh, focus and the DOM (`data-row`) (smoke).
- [ ] Cold start paints saved rows with no label/title shift (smoke, page-side).
- [ ] Every existing Movies/TV smoke step passes.
- [ ] the gate passes (`crew gate .claude/tasks/094-one-page-component.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
