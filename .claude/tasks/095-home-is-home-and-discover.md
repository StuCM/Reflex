---
id: 095
slug: home-is-home-and-discover
status: approved
branch: crew/095-home-is-home-and-discover
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/page.ts
  - src/api/plex/library.ts
  - src/app.ts
  - test/pagedefs.test.ts
  - src/api/youtube.ts
  - src/pages/home.json
  - src/core/pagedefs.ts
  - src/data/rowsources.ts
  - src/view/hero.ts
  - css/hero.css
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/screen/router.ts
  - src/view/menubar.ts
  - src/view/sidebar.ts
  - src/view/rail.ts
  - src/core/config.ts
  - src/data/discovery.ts
  - src/data/art.ts
  - src/api/tmdb.ts
  - types/plex.d.ts
  - index.html
  - css/browse.css
  - css/v2.css
  - dev/mock-tmdb.js
  - test/tmdb.test.ts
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

# Home is Home and Discover in one page, built from config

## Goal
Home is one page defined in config: Continue watching, Your next episodes, Top 10 today, New trailers (16:9),
In cinemas now, trending rows, and Recently added from the servers at the bottom — with the search bar on top. The
Discover page and its menu tab go.

## Why now
Stuart, 2026-11-30: "home and discovery should just be one page"; "lets put the top 10 below the continue
watching"; "Keep recently added at the bottom and thats it"; trailers and In cinemas now "keep that in the home for
now to test how it feels".

## Existing work
After 094, 102 (the hero) and 088 (shared `art.ts`, `tmdb.ts`, `mock-tmdb.js`, `types/plex.d.ts`). Base `feat/v2`. Replaces stub 082.

## Background (scouts, 2026-11-30)
- Home today: `loadView('home')` (browse.ts:899): deck via `fetchDeck`/`landDeck`, then `sectionHubs` folded by
  `mergeHubs` (pages.ts:73), cached in `cached.rows['Home']`. Discover: `loadDiscover` (:1260) with
  `settings.categories` and `deckSeeds()`.
- Neither "In cinemas now" (TMDB `/movie/now_playing`, region GB) nor trailers (TMDB `/movie/{id}/videos`) is a
  TMDB kind yet; `art.facts.videos` (087) holds a title's YouTube trailers.
- The rail has one tile size (176×264, rail.ts:44-45); the pool is 4 rows × 12 tiles — a `wide` tile must reuse the
  pool, not add elements.
- `IDS` (router.ts:6), `menubar.ts:12`, `pageId()` (browse.ts:287) and the sidebar's 'Discovery' entry
  (sidebar.ts:70-76) change together.
- Home's hero is the Combo board's (Home scout): left 96, top 390, width 1200; eyebrow 24px/600 3px accent;
  title Space Grotesk 700 112px lh 1 -1px uppercase mt 10; meta 28px .78 mt 14; chips "OK Resume" (1px .5 border,
  radius 10, padding 3px 14px, 24px/600) and a 22px #F5C84C dot "Add to list"; synopsis 30px/1.4 width 780. Rest
  tile 176×264 radius 14, stride 202, focus 210×315 bottom-aligned with the push; tile title inside the poster
  Space Grotesk 700 uppercase 2px, 18px (22 focused), left 14 bottom 16; progress 6px white on .3.
- Discover board (`Discover.dc.html`): search bar on top; "New trailers" 30px/700 with 560×315 cards (date
  caption, play button, duration chip); "In cinemas now" 30px/700, posters.

## Board values
From Combo.dc.html (hero, rows) and Discover.dc.html (search bar, New trailers, In cinemas now) — worker measures
each by rect and lists them here before building.

## Differs from board, because
- Rows below the tray (Top 10, New trailers, In cinemas now, trending, Recently added) — Stuart's order; Combo draws
  one tray.
- The hero stays full height on every row — Stuart, 2026-11-30.

## Approach
0. Home is `src/pages/home.json` through `loadPage`; New trailers and In cinemas now are `rowFetch` sources; the menu tabs come from `menuPages()` (not `router.IDS`). The Combo hero is 102's `home` look — not built here.
1. `pages.home` in config: Continue watching (deck films), Your next episodes (deck episodes), Top 10 today
   (ranked), New trailers (`tile: 'wide'`, TMDB upcoming/now playing with a trailer), In cinemas now (TMDB
   now_playing GB), the trending rows Discover had, Recently added (`hubs: recentlyAdded`) last. Nothing else from
   the servers.
2. The search bar as a header slot on Home (opens today's search on OK; system keyboard). Up from the first row
   still opens the menu.
3. `tile: 'wide'` in the rail: 560×315 cards from the same pool; OK plays the trailer (the existing trailer path).
4. Remove the Discover page, its tab and the sidebar entry; the tab bar and menu drop Discover.
5. Mock and smoke: rewrite `dev/smoke/discovery.js` around Home's rows; Home steps in shell/deck assert the new
   order; positive counts.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Home shows its rows in Stuart's order, from config, with the Combo hero (smoke, board values).
- [ ] New trailers are 16:9 cards from the shared pool and play on OK; In cinemas now lists GB now-playing films (smoke).
- [ ] Discover is gone from the menu, tab bar and sidebar (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/095-home-is-home-and-discover.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

- Orchestrator, after block: files gaps fixed (src/pages/home.json, core/pagedefs.ts, data/rowsources.ts, view/hero.ts, css/hero.css added; view/masthead.ts gone). browse.ts is ~1216 lines now, not at the limit. "The trending rows Discover had" = the two `kind: 'trending'` rows (films and shows). Search-bar focus — Stuart, 2026-12-03 ("happy with the suggestions"): the bar is a focus stop. Up from the first row moves focus to the search bar; OK opens search (system keyboard, today's search view); Up again from the bar opens the menu; Down returns to the first row. Board values from Discover.dc.html for the bar.

- Orchestrator, after second block: `src/app.ts` (onTrailer → openRecap passed to browse.init) and `src/api/plex/library.ts` (keep `hubIdentifier` on PlexHub so Recently added is matched by id, not title) added to `files:`. Accepted: the tab bar keeps Home, Movies, TV, Kids, Collections (only Discover goes). Accepted: `home` becomes its own page look carrying the Combo hero values (112px at 96,390, OK/Add chips, tray, no band); the current rail-page hero look is renamed `.hero--rail` — still one hero component.

- Orchestrator, after third block: `src/api/youtube.ts` added. All seven defaults accepted as differences the merge of
  Combo and Discover forces (Stuart's call to merge the pages): duration chip only when YouTube returns a length; wide-row
  title and date inside the card, art bottom-aligned at 1039; no Ceist hint under the search bar (Ceist not built); In
  cinemas now uses Combo's 176×264 tiles at 202 stride; no row labels on Home, the eyebrow carries the row title; OK chip
  "Resume" with a resume point, else "Details"; eyebrow = row title plus "· S2 · E4" for an episode. List them under
  "Differs from board, because" with that reason. Stuart may overrule after seeing it on the TV.

## Worker notes

## Graph writes proposed
