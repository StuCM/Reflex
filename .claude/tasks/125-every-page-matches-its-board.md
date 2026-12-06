---
id: 125
slug: every-page-matches-its-board
status: approved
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
- [ ] `npm run smoke -- boards` compares every board in "Which boards" and passes, excusing only `allowed.json` entries and the printed `pending` list.
- [ ] Worker notes list every pending mismatch (board, box, what differs) and every CSS fix made.
- [ ] the gate passes (`crew gate .claude/tasks/125-every-page-matches-its-board.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
