# v2 architecture review, 2026-11-30

Read-only review of `feat/v2` at 2286e17, asked for by Stuart before the page-component
work (tasks 094–098): "I feel like we need to go over and plan architecture in case any bad
decisions have been made on structure". Line numbers are from that tree. Not yet discussed
or approved — this is the input to that conversation.

## The structure as it is

- **Layers** (`eslint.config.mjs` LAYERS :22-29): `core/` (config, ui, panel), `rules/` (meant
  to be pure), `api/`, `data/` (state), `view/` (draws), `screen/` (owns state).
  One global `max-lines` of 1548 (`.oxlintrc.json:81`): `browse.ts` 1547, `player.ts` 1546,
  `detail.ts` 1155, `showpage.ts` 1082.
- **Layering debt** (`eslint.config.mjs:35-51`, `docs/layering-debt.md`), 11 entries: five
  `api/plex/*` → `data/servers`; `rules/rows.ts` → `data/merge` (rules impure); `view/rail` and
  `view/masthead` → `api` only for the pure `library.tmdbId`; `view/sidebar` → screen labels;
  `data/devices` → `view/dom`.
- **browse.ts owns every browse page**: ~20 module globals (:82-118: `viewKey`, `mode`, rows,
  rowIndex, deckItems, picking, searchQuery, savedRows…); six loaders (`loadView` :899,
  `loadPageRows` :994, `loadCollection` :1048, `loadKids` :1144, `loadDiscover` :1260,
  `runSearch` :1321); deck select/clear (:347-600); the sidebar dispatcher (:609-695); search
  (:1294-1395); the film hold menu (:1411); `setWatched` (:1453); its own key chain (:1487).
- `pages.ts`: snapshot map `kept` (:27, 2 min), deck fetch/prefetch/merge, `placeDeck`,
  Movies/TV `loadPageRows`. `router.ts`: hard-coded tab `IDS` (:6). `detail.ts`, `showpage.ts`:
  self-contained screens with their own hero, zones, menus and watched logic. `app.ts`: boot,
  every `open*` with a `back` closure (:41-245), recap overlay, key routing.
- **State**: browse globals; `pages.kept` keyed by `snapshotKey()` (browse.ts:725, from
  mode + viewKey + collectionTitle); `pages.prefetched`; IndexedDB `cached.*` (cached.ts:69-86 —
  `rows:` keyed by section title, `art`, `meta`, `people`, `recaps`, `tmdb2`, `col`, `franchise`,
  `disc`, `kids`…); `router.entries`; art/discovery caches; `categoryOf`, `keepHeld` in browse.
- **Keys**: `app.onKey` (app.ts:423) → player → recap → HUD → two yellow special cases (one
  reads the DOM class `#rows.board`, :456; one fakes up to four BACK presses, :463) →
  dispatch by `view()` (:474). keyUp goes to showpage and browse whatever is showing
  (:508-509). Back is per-screen closures; there is no navigation stack.

## Structural problems, worst first

1. **browse.ts is a god module at its line limit.** Every one of 094–098 lists it and must stay
   net-zero, so tasks shave lines instead of moving responsibilities out. Search, deck select
   and the sidebar dispatcher share its globals (`picking` gates up/down at :1510, :1517).
2. **Page state is module globals, not an object.** Only one page can be live, so
   page → grid → library page → title has nowhere to keep the page behind the grid.
3. **Rows are identified by title**: `isDeckRow` (pages.ts:136), `placeDeck` (:155-163),
   `refreshed` (:60), focus restore `heldTitle` (browse.ts:977), `cached.rows` (:931), sidebar
   categories (:701), smoke `cachedRows('Home')` (dev/smoke/deck.js:202). User-renamed or
   duplicate rows would break all of these.
4. **Three hero implementations** (a fourth planned in 095): masthead `boardMeta`/`paintFacts`
   (masthead.ts:106, :134-148), detail `metaLine`/`eyebrow`/service (detail.ts:780, :753,
   :724-728), showpage `paintHero` (showpage.ts:195-217). The meta line is built three ways;
   runtime is "1h 05m" (masthead.ts:101) vs "1h 5m" (detail.ts:785). The board look is read
   from a DOM class (masthead.ts:95-97).
5. **Mark watched three times**: browse.ts:1453, detail.ts:567, showpage.ts:858 — different copy
   sources and toasts; only browse drops the item from the deck.
6. **A hidden router**: `pageId()` (browse.ts:287), `viewSection()` (:173), `hasAll` (:171),
   `board` (:188), `rail.render(..., board)` (rail.ts:377-380), app.ts:456. Tabs are a TypeScript
   const, not config.
7. **No navigation stack**: back closures rebuilt per open (app.ts:83-120, :210-245), and the
   message key guesses the screen to return to (:525-528). Grids → page → title → Back (097/098)
   would each hand-roll this.
8. **Per-screen overlay chains** around the shared `view/menu.ts` (browse :1489-1491,
   detail :1095-1098, showpage zones :107).
9. **Smoke tests find things by position and title** (deck.js:274, :320, :71); rows have no
   stable `data-` id, which is why every task lists all 13 smoke files.
10. **Perf rules only partly encoded**: stylelint bans transitions on filter/box-shadow/all, smoke
    counts poster requests (browse.js:330); nothing checks per-key layer churn, `:root` writes,
    or that `browse.render()` (:186-200) does everything on every arrow.
11. **CSS keyed by page** (`#rows.board`, `#masthead.board`, `#browse.dense`; v2.css:167-331,
    browse.css:54-133): every new look adds a branch.
12. **Movies and TV skip the cold-cache paint** (browse.ts:1000) and never write `cached.rows`, so
    they are blank on a slow or offline boot, unlike Home. Unverified on the TV.

## Is 094–098 the right cut?

Right: pages as plain data, one loader, deck rows by source, reusing `rail.render` and
`view/grid.ts`, small sequential migrations.

Missing:
- `board` cannot be removed under 094 as listed: app.ts:456 reads it and `src/app.ts` is not
  in 094's files.
- `RowDef` needs a stable `id`, used for cache keys, `refreshed`, focus restore, the sidebar and
  a `data-row` attribute (so the smoke selects by id).
- `RowSource` lacks the library All/merge row (098), search results, and the new TMDB kinds 095
  needs.
- Page state should be an object (`PageState {def, rows, rowIndex, deckItems, loadedAt,
  generation}`), not browse globals.
- Grids need a navigation stack before 097.
- One shared hero (view) with a pure `heroMeta` (rules) before 095 builds a fourth.
- Page defs in their own module with `pageDef(id)` and `menuPages()` — the single seam a user
  override can plug into later — not mixed into `config.ts` (build/env settings).
- Menu tabs from `menuPages()`, not `IDS`.
- Before 094: split `browse.ts` (search and deck select out, ~400 lines of headroom).

## Target components

| Component | Responsibility | Replaces |
|---|---|---|
| `core/pagedefs.ts` | PageDef/RowDef data; `pageDef(id)`, `menuPages()`; future user-override seam | `settings.pageRows`, `kidsCategories`, `categories`; `router.IDS` |
| `screen/page.ts` | `loadPage(def) → PageState`; sources in order; snapshots by def id; row/tile keys | the six loaders, `pages.loadPageRows`, `mode`/`viewKey` |
| `data/rowsources.ts` | one resolver per source: tmdb, deck, hubs, collection, all, search | logic inside the loaders |
| `screen/nav.ts` | stack of {view, state}; push/back/top; app dispatches on top | back closures, `toBrowse`, message-key guess, fake-BACK loop |
| `view/hero.ts` + `rules/hero.ts` | one hero with a look; pure meta line, one runtime format | masthead/detail/showpage heroes |
| `data/watched.ts` | `setWatched(items, watched)` across copies, one change event | three copies |
| `screen/deckpick.ts` | deck select mode and clearing | browse.ts :347-600 |
| `screen/search.ts` | search input and results | browse.ts :1294-1395 |
| `screen/grids.ts` | grid screen over `view/grid.ts`, pushed on nav | 097/098 plan |

`rail.ts`, `grid.ts` and `menu.ts` stay: they are already the shared row, grid and modal. No
generic focus engine: a shared `{key(code): boolean, render()}` contract plus the nav stack is
enough.

## Proposed order (one task each)

- **A** Split browse.ts (deck select, search out), no behaviour change — before 094.
- **B** One `setWatched`; `tmdbId` to rules (two DEBT entries go); `rules/hero.ts` `heroMeta`
  with a unit test — before 094.
- **C** 094 amended: defs in `core/pagedefs.ts`; `RowDef.id` + `data-row`; `PageState`; cache,
  `refreshed`, focus restore, sidebar by row id; `src/app.ts` in files; Movies/TV cold-cache
  paint if wanted.
- **D** Shared `view/hero.ts`, masthead first; look from PageDef; hero CSS by component — before
  095 (absorbs its hero part).
- **E** 095 Home + Discover minus the hero; tabs from `menuPages()`.
- **F** 096 Kids, unchanged.
- **G** `screen/nav.ts` stack; keyUp only to the top screen — before 097.
- **H** 097 Collections grids on nav.
- **I** 098 Servers grids: a runtime PageDef with an `all` source; sidebar shrinks to Settings.
- **J** A per-key budget smoke step over every menu page: arrows make no requests, no `:root`
  writes, no element growth — any time after C.
- **K** detail and showpage adopt `view/hero.ts` (two tasks).
- **L** Later: search as a runtime PageDef; the user override in `pageDef()`; remaining DEBT.

## Unverified

- Whether any CSS transitions `left` or `width` (stylelint would not catch it).
- The exact meta in showpage's `seasonHero`/`episodeHero` (~:170-193).
- Whether the Movies/TV cold-boot blank shows on the TV.
