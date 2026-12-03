---
id: 095
slug: home-is-home-and-discover
status: done
branch: crew/095-home-is-home-and-discover
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: 6f084fe4141d23ae751e8893d1f6dbed914ffa98
gateAt: 2026-12-03T16:46:26.067Z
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

Measured by rect at 1920×1080, walking shadowRoots (worker, 2026-12-03); each is asserted in `dev/smoke/discovery.js`.
- Combo hero: eyebrow 96,390, 24px/600, 3px tracking; title 96,429, 112px, line-height 112px; meta 96,557, 28px;
  OK chip top 555, height 37, 48 after the meta; synopsis 96,602, width 780, 30px / 42px.
- Combo tray: focused poster 96,724 210×315; next 332,775 176×264; then 534,775 (stride 202, bottom 1039); poster
  title 18px/700, 2px, uppercase, 14 in and 16 up from the poster's bottom, 22px focused; progress 6px, bottom 1039.
- Discover search bar: 96,150 1100×63, border-bottom 3px rgba(255,255,255,.22); icon 96,152 40×40; text 158,150
  36px/600 rgba(255,255,255,.45) "Search, or describe what you fancy". Focused: line accent, icon white.
- Discover trailer card: 560×315, radius 16, 40 apart (96, 696); play button 76×76 at the centre (242,119 in the card),
  white when focused; focused ring 3px rgba(255,255,255,.95); length chip 22px/600, padding 3px 12px, radius 8,
  14 from the right and 12 from the bottom; title 30px/600; date 24px, accent when focused.

## Differs from board, because
- Rows below the tray (Top 10, New trailers, In cinemas now, trending, Recently added) — Stuart's order; Combo draws
  one tray.
- The hero stays full height on every row — Stuart, 2026-11-30.
- The duration chip draws only when YouTube returns a length — Stuart's call to merge the pages (orchestrator,
  after third block): TMDB has no length.
- A trailer card's title and date sit inside the card, bottom left (left 24, date 16 up), with its art bottom-aligned at
  1039 — same call: under Combo's tray the board's captions below the card would fall off screen.
- No Ceist hint under the search bar — same call: Ceist is not built.
- In cinemas now uses Combo's 176×264 tiles at 202 stride, not Discover's 170×255 at .75 — same call: it is a tray row.
- No row labels on Home; the eyebrow carries the row title (so no "New trailers"/"In cinemas now" 30px headings) — same
  call: Combo draws one tray.
- The OK chip reads "Resume" with a resume point, else "Details" — same call: the board shows a part-watched episode.
- The eyebrow is the row title plus "· S2 · E4" for an episode — same call.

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

- Round 1 (gate stamped on 6f084fe, full smoke 207/207): **PASS** from crew-reviewer. Board eyebrow and OK chip
  re-measured on Combo and match. Advice, not taken (each would reopen the gate for no DoD item): the OK chip says
  "Details" on a trailer card where OK plays it ("Play" would be honest — the board has no such chip); `landNext`
  saving a half-landed Home is corrected by the next full load; real Plex hub ids for Recently added want checking on
  the TV.

## Worker notes
Blocked before any code (2026-12-03), on Approach 2: the search bar is to open search "on OK", yet "Up from the
first row still opens the menu", so no key reaches it. Two readings: (a) a focus stop, Up from row 0 -> bar -> menu;
(b) a drawn slot only, with RED and the menu's Search tile opening search as today. Needs Stuart's call.

For the restart, the spec's `files:` also needs, per the current code (094/102/107/108):
- `src/pages/home.json` (new) and `src/core/pagedefs.ts` (imports the page JSONs; `TMDB_KINDS`, `RowSource`,
  `tile?: 'poster'` all need widening for `now_playing`, trailers, `hubs` and `tile: 'wide'`).
- `src/data/rowsources.ts` (rowFetch gains hubs, now_playing, trailers).
- `src/view/hero.ts` / `css/hero.css` only if the search bar sits in the hero's frame; `src/view/masthead.ts` no
  longer exists (the hero replaced it).
- Whatever answers `/movie/now_playing` and `/movie/{id}/videos` in the mock is `dev/mock-tmdb.js`, already listed.
Reading taken for "the trending rows Discover had": the two `kind: 'trending'` categories in `settings.categories`
(films, shows) — say if all eleven were meant.

Second block (2026-12-03), after the restart: Approach 3 says OK on a trailer tile plays it by "the existing trailer
path". That path is `openRecap` in `src/app.ts` (detail's `onTrailer` is wired there); browse reaches app only through
`browse.init` options, so `src/app.ts` needs one line (`onTrailer: (key, title) => openRecap(...)`) and is not in
`files:`. Nothing else found missing. Two readings I am taking unless told otherwise: the tab bar keeps Kids and
Collections (router.IDS minus discover) rather than showing only `menuPages()`, which would drop them; Recently added
is every server hub titled "Recently Added…" folded into one row, matched by title because `PlexHub` drops
`hubIdentifier` in `api/plex/library.ts`.

Third block (2026-12-03), after reading both boards against the code — every gap at once, each with the default I
would build if told "defaults":
1. Duration chip ("2:31") on a trailer card: TMDB videos carry no length; only YouTube `videos.list` does, through
   `src/api/youtube.ts` (not in `files:`, and inert without a YouTube key). Default: add `youtube.ts`, draw the chip
   only when a length came back.
2. A trailer card is 315 tall with its title and date caption under it (~80px more); Combo's tray puts the bottom of
   the art at 1039, so the captions fall off screen. Default: on a wide row the caption pair goes inside the card,
   bottom-left over the scrim (like a poster's title), and the art stays bottom-aligned at 1039.
3. Search bar hint "Try 'slow tense thrillers…'" (left 158, top 222) is Ceist's; Ceist is not built. Default: omit it.
4. In cinemas now: Discover draws 170×255 posters, 40 apart, at .75 (a peek). On Home it is a tray row. Default:
   Combo tiles (176×264, stride 202), as every other Home row.
5. Row headings: Combo has none (the hero eyebrow names the row); Discover heads "New trailers" / "In cinemas now"
   30px/700 with a sub. Default: no row labels on Home; the eyebrow carries the row title.
6. Combo's chip reads "OK Resume" on a part-watched episode, but OK opens the detail page. Default: "Resume" when the
   item has a resume point, "Details" otherwise.
7. Combo's eyebrow is "Continue watching · S2 · E4". Default: row title, plus "· S2 · E4" for an episode.

Built (2026-12-03), one line per file:
- `src/pages/home.json` — Home's eight rows in Stuart's order, look `home`; New trailers `tile: "wide"`.
- `src/core/pagedefs.ts` — look `home`, kinds `now_playing` and `trailers`, a `hubs` source, `tile: 'wide'`; Home loads.
- `src/data/rowsources.ts` — `fromHubs`: every library's hub of that Plex id, folded into one row.
- `src/api/tmdb.ts` — `nowPlaying` (GB, no vote floor), `newTrailers` (upcoming GB, a `/movie/{id}/videos` each, kept
  only with a YouTube trailer, lengths from YouTube); `clips` moved here from art so both use one ordering.
- `src/api/youtube.ts` — `lengths(ids)`, sharing `detailsById` with the recap path.
- `src/api/plex/library.ts`, `types/plex.d.ts` — `PlexHub.id` from `hubIdentifier`; `ListRow.wide`; trailer fields.
- `src/screen/page.ts` — `definedRow` (marks wide), loads take library parts so hubs can be asked.
- `src/screen/pages.ts` — `serversOf` (moved from browse), `pageDeck` (the deck cut a page's rows ask for).
- `src/screen/browse.ts` — Home through `openPage`; search bar focus stop; OK on a trailer plays it; Discover gone;
  `landNext` serves any page's deck rows; saved rows drawn in definition order and the focus kept on its row as rows
  land; an unsettled menu hop no longer claims a page it did not draw.
- `src/view/rail.ts` — `home` look (tray at 724–1039, push of 34, title in the poster), wide 560×315 cards, backdrop.
- `src/view/hero.ts`, `css/hero.css` — `rail` look renamed from the old `home`; `home` is Combo's; Resume/Details chip.
- `index.html`, `css/browse.css`, `css/v2.css` — the search bar; Home's tray, poster titles, progress, trailer cards.
- `src/view/menubar.ts`, `src/view/sidebar.ts`, `src/screen/router.ts`, `src/core/config.ts`, `src/data/discovery.ts`
  — Discover's tile, entry, id, categories and `enabled` gone; `trailerCaption` added.
- `src/app.ts` — `onTrailer` to `openRecap`. `src/data/art.ts` — `card()` picture for wide tiles.
- `dev/mock-tmdb.js` — upcoming, now_playing (GB only), videos. Tests: tmdb (cinemas, trailers, caption), page, pagedefs.
- Smoke: `discovery.js` rewritten around Home; `goHome`/`openMenu` helpers; deck, shell, sections, browse follow Home.

Found on the way, fixed because Home now goes through `openPage`:
- `openPage` showed nothing for an unsettled menu hop or a launch without fetch, yet named the page, so the settled
  load thought it was already there; it now shows what the page last showed (or its saved rows, or placeholders) and
  lands fresh rows over it, keeping a row object whose items have not changed so the rail redraws only what did, and
  keeping the focus on its row as rows land above it (the deck smoke's "half landing above the focus").
- A defined page's deck landing (`landNext`) now writes the page's saved rows, as a section's always did.
- The hold menu measured itself before Space Grotesk 500 loaded (2px short), which over Home's lower tray put it past
  the edge; `app.ts` loads that face at boot. The measuring itself is `deckpick.ts`, not in `files:`.
Spec notes: the spec's `masthead.ts` is `src/view/hero.ts`; tab bar keeps router.IDS minus Discover (accepted).
Unverified here: real Plex hub ids for Recently added — matched by `recentlyadded` contained in `hubIdentifier`
(the mock's is `recentlyAdded`; real section hubs are `movie.recentlyadded`/`tv.recentlyadded`, promoted ones unchecked).

## Graph writes proposed
- Pattern: a defined page (`openPage`) must draw something on every path — kept page, saved rows or placeholders —
  or a menu hop names the page without drawing it and the settled load thinks it is already there. Cost two smoke
  rounds in 095.
- Pattern: the smoke's TMDB collectors miss requests an earlier area already cached for the day (`disc:`); a step
  counting TMDB requests must clear `disc:` and reload first.
- Gotcha: a lazily loaded font face (Space Grotesk 500) changes a box's height after it is measured; the hold menu's
  clamp was 2px out over Home's tray until the face was loaded at boot.
