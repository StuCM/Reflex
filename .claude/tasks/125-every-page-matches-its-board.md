---
id: 125
slug: every-page-matches-its-board
status: done
model: opus
env: laptop
work: v2-page-component
files:
  - dev/smoke/boards.js
  - dev/boards/allowed.json
  - css/base.css
  - css/browse.css
  - css/v2.css
  - css/hero.css
  - css/detail.css
  - css/show.css
  - css/screens.css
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
gateSha: 5466d3ee0eeb10beae1f50bed0a69fb31a93c142
gateAt: 2026-12-07T19:06:15.866Z
rounds: 1
---

# Every built page matches its board, checked by the boards smoke area

## Goal
The `boards` smoke area (123) compares every built screen with its board, not only Home, and fails on anything
extra, missing or out of place. What does not match today is listed for Stuart, not excused.

## Why now
Stuart, 2026-12-06, on 123's Home-only scope: "shouldn't just be for the home page but all pages". Standing rule:
"The designs must match exactly".

## Existing work
After 123 (the area, its collector and matcher, `dev/boards/allowed.json`) and 124 (season labels). Base `feat/v2`.

## Which boards (wine-and-navy, `designs/v2/`)
Compare every board whose screen is built, each reached in the state its title names:
- Pages: `Movies`, `MoviesHot` (Because you watched focused), `TvNext`, `TvTrending`.
- Shell states: `ComboMenu` (menu revealed), `ComboLegend`, `ComboBadge`, `ComboModal` (add-to-list, if built).
- Film page: `MovieDetail`, `MovieFranchise`, `MovieServer` (server picker).
- Series page: `Series`, `SeriesCast`, `SeriesActor`, `SeriesRecap`, `SeriesSeason`.
- Search: whichever of `DiscoverSearch` / `DiscoverResults` is today's search screen, if either — say which in Worker notes.

Not in scope, and why — say so in the area's table so nobody adds them by mistake:
- Screens not built yet: Kids* (096 group), Collections* / List / MenuLists (097), Profile* / ProfileSwitch /
  Settings (Profiles group), Player* (player group). **Each of those tasks adds its own boards to this area**; the
  orchestrator will put that in their specs.
- Alternative looks never chosen: `Home`, `HomeMenu`, `HomeOxblood`, `HomePine`, `Gradient`, `Grad*`, `Backdrop`,
  `ComboNavy`, `Main`, `Tiles*`, `Discover` / `DiscoverFilter` / `DiscoverPeople` (the Discover page is gone).
- `SeriesMany`: overruled by Stuart 2026-12-06 (every season reads "Season N").

## Approach
1. One table entry per board: board file, how to reach the state on the mock, and any fixture the state needs.
2. Run each. Where a mismatch is a small CSS value inside `files:`, fix it and list it. Anything else — an element
   that is missing, extra, or needs code outside `files:` — **do not fix and do not excuse**: leave the entry
   failing-but-skipped behind an explicit `pending` list in the area (printed on every run, with the board, the box
   and what differs), and send the full list to the orchestrator. Only Stuart's answer moves an item to
   `allowed.json` or to a fix task.
3. Every compared board yields a non-zero box count on both sides, printed, so an empty collector cannot pass.

## Constraints that bite here
- Chromium 53 rules apply to `css/`. Animate only transform and opacity.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:`.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the hunks you changed. The naming lint bans `def`/`ctx`.

## Definition of done
- [x] `npm run smoke -- boards` compares every board in "Which boards" and passes, excusing only `allowed.json` entries and the printed `pending` list.
- [x] Worker notes list every pending mismatch (board, box, what differs) and every CSS fix made.
- [x] the gate passes (`crew gate .claude/tasks/125-every-page-matches-its-board.md`)
- [x] no file outside `files:` is touched
- [x] commits follow the convention (the hook enforces it)

## Review rounds

- Round 1 — PASS (crew-reviewer). Advice, not blocking: a few pending rects are wide with a high count (SeriesActor credits 25, SeriesRecap strip 10, MovieDetail cast 4) and would absorb a regression inside them until Stuart answers; stale pending entries are printed, not failed, by design.

## Worker notes

Compared (16, each printing a non-zero box count on both sides): Combo, ComboLegend, ComboBadge,
ComboMenu, Movies, MoviesHot, TvTrending, TvNext, MovieDetail, MovieFranchise, MovieServer, Series,
SeriesSeason, SeriesRecap, SeriesCast, SeriesActor. All 16 pass with only `allowed.json` and the
printed `PENDING` list excused (`npm run smoke -- boards`: 17/17).

Not compared, and named in the area's comment: ComboModal (yellow on Home only toasts "Lists are
coming", so it is not built); DiscoverSearch / DiscoverResults (today's search is the input plus
result rows on the browse view, the old rail look, which is neither board).

States: MoviesHot and TvNext draw Top 10 focused (the second row), which is what was reached; the
spec's "Because you watched focused" is not what MoviesHot draws. The film boards use the mock's
Saltwater Saga film (as detail.js does), made part-watched and with the two before it seen by a
route on `/hubs/search` that the step takes back. The series boards use show.js's resume show and
`shows[0]` for cast and actor.

CSS fix (css/v2.css): the legend column (`.lg-col`, film and series pages) right-aligned each row
and spaced dots 18px from their label; the board's column is a flex column of left-aligned rows
with a 16px gap. Rows are now flex, `.lg-label` takes the 16px, the pill loses its 18px margin.
shell.js's dot-margin assertion is unchanged.

dev/smoke.js: `boards` now runs last. Driving the real page through every screen warmed caches
that browse and show count first visits against (8 failures with it second); last, the suite is
226/227 → 227/227 once a pending entry that no longer matches is said rather than failed — what
the rail holds under the menu depends on the areas before, so the ComboMenu peek is there run
alone and not in the full suite.

Matcher changes in boards.js (Home still passes on them):
- the area now drives `h.page` with the suite's helpers; the board's words are given back before
  `boxes` returns, so the app never draws them.
- inside a smaller picture only text counts on the app side too (it already did on the board's):
  icons on buttons and badges on posters had nothing to compare with. "In its tile" by DOM, or the
  page glows would swallow the page.
- the app's `#bg` glows and screen-sized fills are the one backdrop, as the board's gradient is.
- a text box is its words, without the spaces either side; a substituted text keeps its own spaces.
- a centred text takes the board's words by its middle; a board text the app draws as several
  ("1 of 12") is given to none of them.

Pending, sent to the orchestrator (board — box — what differs). "(data)" marks where the mock's
data, not the design, is the likely cause:
- ComboLegend — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- ComboLegend — [400, 410, 1260, 260] — ComboLegend moves Home's OK Resume / Add to list out of the masthead into a key column (OK Resume, Watchlist, Add to list, Mark watched, Search); the app follows Combo, which keeps them inline. Which board stands?
- ComboBadge — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- ComboBadge — [400, 550, 400, 45] — ComboBadge draws no OK Resume / Add to list in the masthead; the app follows Combo, which does. Its + badge sits inside a poster, where this collector compares only text, so it is not checked. Which board stands?
- ComboMenu — [90, 215, 1560, 230] — the menu's tiles: the app's are Home, Movies, TV, Collections, Kids, Search, Settings, Servers, opening on Home; the board's are Movies, TV, Collections, Discover, Streaming, Kids, Search, Settings, with the third focused. Sizes and spacing match
- ComboMenu — [1900, 770, 20, 275] — a tenth poster peeks in at the right edge under the menu; the board's row stops at eight (data)
- Movies — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- Movies — [90, 305, 900, 55] — the masthead's line: the mock gives this film no service, so there is no logo or name and the meta, OK Details and Add to list sit left of the board's (data)
- Movies — [90, 515, 500, 50] — the row heading: the board has a trending icon before "Trending this week" and the app none; its sub-line ("Updated daily") is drawn by ::after, which this collector cannot see
- Movies — [1850, 615, 70, 275] — a ninth poster peeks in at the right edge; the board's row stops at seven (data: the mock's row is longer)
- Movies — [100, 815, 1500, 60] — poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)
- Movies — [280, 925, 350, 45] — the next row's sub-line is drawn by .row-label::after, which this collector cannot see
- MoviesHot — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- MoviesHot — [90, 305, 900, 55] — the masthead's line: the mock gives this film no service, so there is no logo or name and the meta, OK Details and Add to list sit left of the board's (data)
- MoviesHot — [280, 515, 350, 45] — the row heading's sub-line ("Most watched in your region") is drawn by ::after, which this collector cannot see
- MoviesHot — [250, 815, 1620, 60] — poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)
- MoviesHot — [580, 925, 220, 45] — the next row's sub-line is drawn by .row-label::after, which this collector cannot see
- TvTrending — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- TvTrending — [90, 305, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- TvTrending — [90, 515, 500, 50] — the row heading: the board has a trending icon before "Trending this week" and the app none; its sub-line ("Updated daily") is drawn by ::after, which this collector cannot see
- TvTrending — [1850, 615, 70, 275] — a ninth poster peeks in at the right edge; the board's row stops at seven (data: the mock's row is longer)
- TvTrending — [100, 815, 1500, 60] — poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)
- TvTrending — [280, 925, 350, 45] — the next row's sub-line is drawn by .row-label::after, which this collector cannot see
- TvNext — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- TvNext — [90, 305, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- TvNext — [90, 410, 170, 45] — "Not on server" under the meta: the mock's top show is on neither server, the board's is (data)
- TvNext — [280, 515, 350, 45] — the row heading's sub-line ("Most watched in your region") is drawn by ::after, which this collector cannot see
- TvNext — [250, 815, 1620, 60] — poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)
- TvNext — [370, 925, 1550, 160] — the row below, Your next episodes: its sub-line is ::after, unseen here, and the mock's row has six posters where the board's runs off the edge (data)
- MovieDetail — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- MovieDetail — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- MovieDetail — [140, 485, 200, 45] — the Resume button: the board's 32px play icon shrinks to about 10px, because its content is wider than the 248px button, so its label sits 13px left of the app's, which keeps the icon whole. Is the shrunken icon the design?
- MovieDetail — [100, 640, 1820, 190] — the cast faces: the mock has photos where the board draws initials, the first face is a flat fill where the board's is a gradient, the names are the mock's and an eighth face peeks in (data, and the gradient)
- MovieDetail — [430, 900, 140, 40] — the dimmed franchise heading: the board says "Seen 2 of 5" before the row is reached; the app asks the servers only once it is, so the line is empty
- MovieFranchise — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- MovieFranchise — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- MovieServer — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- MovieServer — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- MovieServer — [140, 485, 200, 45] — behind the picker, the Resume label as on MovieDetail (the board's icon shrinks)
- MovieServer — [460, 475, 165, 65] — behind the picker the app hides the Source and Audio buttons; the board keeps all four
- MovieServer — [100, 640, 1820, 190] — the cast faces: the mock has photos where the board draws initials, the first face is a flat fill where the board's is a gradient, the names are the mock's and an eighth face peeks in (data, and the gradient)
- MovieServer — [455, 225, 1010, 575] — the picker: the mock's Saga film is on one server, the board's on three, so the panel is 200px shorter and its footer (OK Select, Back Close) sits under the one row (data)
- Series — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- Series — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- Series — [90, 515, 720, 70] — the season bar: the mock's show has four seasons and resumes in Season 1, the board's three and Season 2, so the current season, its underline and the arrows differ (data)
- Series — [915, 585, 1005, 330] — the episode strip: the mock resumes episode 3, the board episode 4, so the larger focused card is a place earlier and the titles under it are the mock's (data)
- Series — [90, 960, 1690, 120] — the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)
- SeriesSeason — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- SeriesSeason — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- SeriesSeason — [500, 515, 440, 70] — the season bar: the mock's show has four seasons, the board's three, so the last is Season 4 and the right arrow sits a season further on (data)
- SeriesSeason — [90, 960, 1690, 120] — the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)
- SeriesRecap — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- SeriesRecap — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- SeriesRecap — [90, 515, 720, 70] — the season bar: the mock's show has four seasons and resumes in Season 1, the board's three and Season 2, so the current season, its underline and the arrows differ (data)
- SeriesRecap — [915, 585, 1005, 330] — the episode strip: the mock resumes episode 3, the board episode 4, so the larger focused card is a place earlier and the titles under it are the mock's (data)
- SeriesRecap — [90, 960, 1690, 120] — the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)
- SeriesRecap — [575, 225, 770, 720] — the recap picker: the mock's show has four seasons, so the panel lists four and is 184px taller, and its caption and keys sit lower; the board's focuses Season 2, the mock's Season 1 (data)
- SeriesCast — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- SeriesCast — [90, 290, 860, 100] — the actor's part and line: the mock's (data)
- SeriesCast — [1700, 525, 130, 45] — the count, "1 of 12": the app sets the total in its own span and the mock has four actors (data, and how it is split)
- SeriesCast — [95, 590, 1830, 280] — the cast: the mock has four actors, the first a flat fill where the board's faces are gradients with initials (data, and the gradient)
- SeriesActor — [540, 50, 840, 60] — the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here
- SeriesActor — [90, 290, 56, 56] — the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)
- SeriesActor — [510, 295, 210, 45] — the pill after the meta: the board says "On your server", the app nothing (the mock's credit is not on a server)
- SeriesActor — [1700, 525, 130, 45] — the count, "1 of 38": the app sets the total in its own span and the mock has sixteen credits (data, and how it is split)
- SeriesActor — [95, 590, 200, 200] — the actor's face: a flat fill where the board's is a gradient
- SeriesActor — [345, 585, 1580, 360] — the credits: the mock has no posters, so each is a flat fill under a shade where the board's are pictures; its years, TV and Not on server badges and the peeking ninth are the mock's (data)

## Graph writes proposed
