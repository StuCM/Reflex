---
id: 094
slug: one-page-component
status: done
branch: crew/094-one-page-component
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: d7424aa06d7c9b2ca0e9e411c87fe1cbdf9a9386
gateAt: 2026-12-01T12:00:09.589Z
---

# One page component: pages are JSON, one rowFetch, and Movies and TV are the first two

## Goal
A browse page is a JSON file — title, look, hero, rows — read through one module, and one loader turns it into a
page object. Every row's content comes through one function, `rowFetch(source)`. Movies and TV move onto it.
Row ids (107) and the cold-start paint (108) are their own tasks.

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
2. `src/data/rowsources.ts`: `rowFetch(source, ctx)` — the one entry point; it dispatches on `source.from` to
   private calls. Only the sources Movies and TV use are built here (tmdb, deck, hubs); 095–098 each add theirs when
   they first use it, and 098 removes the last other loader.
3. `src/screen/page.ts`: `loadPage(def) → PageState {def, rows, rowIndex, loadedAt, generation}`; lands rows in
   definition order without moving the focus; snapshots and `cached.rows` keyed by page id + row id.
5. `look` from the def replaces the `board` flag everywhere, including `app.ts:456`.
7. Smoke: Movies and TV unchanged. Also tighten the runtime checks left weak by 101: `dev/smoke/browse.js:817` and `dev/smoke/show.js:2042` accept "1h 5m"; require `\d+h \d\dm` on a mock title an hour or longer, with a negative `\dh \dm` check.

## Out of scope
- Home, Kids, Collections, Servers (095–098). Row ids (107). Cold start (108). The hero (102). User overrides (later).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] Movies and TV come from `src/pages/*.json` through `loadPage` and `rowFetch`; no `board` flag remains (code + unit).
- [ ] Every existing Movies/TV smoke step passes.
- [ ] the gate passes (`crew gate .claude/tasks/094-one-page-component.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

- Round 1 (d7424aa): **PASS**. Reviewer accepted the judgement calls in Worker notes (no hubs source, `definition` naming, mode-aware `look()`, `from tmdb` debug line, the unread `page:<id>` cache write for 108). Advice not taken: `indexOf` vs `includes` in pagedefs.ts, cosmetic.

## Worker notes

- `src/pages/movies.json`, `tv.json` — today's `settings.pageRows`, row for row; TV's "Your next episodes" is a `deck` row after Top 10, where it used to land.
- `src/core/pagedefs.ts` — types, `validate`, `pageDefinition(id)`, `menuPages()`. Named `pageDefinition`/`PageDefinition`/`definition` rather than `def`: `unicorn/name-replacements` in `lint:names` rejects `def` and `ctx`.
- `src/data/rowsources.ts` — `rowFetch(source, context)`, sources `tmdb` (incl. because) and `deck`. `splitDeck` moved here from `screen/pages.ts` (data could not import screen). **No `hubs` source**: Movies and TV do not use one, and the spec says build only what they use; 095 (Home) adds it.
- `src/screen/page.ts` — `loadPage` → `PageState` (extends the snapshot `Page` with `definition` and `generation`), `rowOf`, `pagers`, `rowsKey`. `cached.rows` written as `page:<id>` with `{id, title, items}` per row; nothing reads it yet (108).
- `src/data/discovery.ts` — the ordered in-flight pool extracted as `inOrder`, used by `load` and `loadPage`.
- `src/screen/browse.ts` — `openPage` replaces `loadPageRows`; `look()` replaces the `board` flag; `categoryOf` gone, every paged row walks through `pagers`; movies/tv router entries come from `menuPages()`; `dropFromDeck` also drops the page caches.
- `src/screen/pages.ts` — `loadPageRows`, `seedFrom`, `NEXT_EPISODES` removed. `src/core/config.ts` — `pageRows`, `SERVICE_IDS` removed.
- `src/view/rail.ts`, `masthead.ts`, `src/app.ts` — take or ask for the `Look`; the masthead no longer reads `#rows.board` from the DOM. `look()` also checks `mode === 'library'`: the old flag was mode-blind, so Kids opened from Movies drew as a board.
- `dev/smoke/browse.js`, `show.js` — run time must be `\d+h \d\dm`, plus a negative `\dh \dm`.
- Tests: `test/pagedefs.test.ts` (defs load, bad row/page reported), `test/page.test.ts` (definition order under out-of-order arrival, stale page lands nothing, with a control).

## Graph writes proposed

- Pattern: `unicorn/name-replacements` in `npm run lint:names` rejects `def`, `ctx` (and `PageDef`), so a spec's `def`/`ctx` names become `definition`/`context` in code.
- Pattern: the movies smoke waits on the debug line `<row title>: N from <source>` (src/screen/page.ts); renaming that line breaks `landed()` in dev/smoke/movies.js.
