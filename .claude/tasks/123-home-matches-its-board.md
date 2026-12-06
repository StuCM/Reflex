---
id: 123
slug: home-matches-its-board
status: approved
model: opus
env: laptop
work: v2-page-component
files:
  - index.html
  - css/browse.css
  - css/v2.css
  - css/hero.css
  - src/screen/browse.ts
  - src/screen/search.ts
  - src/app.ts
  - dev/smoke/boards.js
  - dev/boards/allowed.json
  - css/screens.css
  - src/core/ui.ts
  - src/view/hud.ts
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

# Home matches its board: no search bar, and a test that fails on any difference

## Goal
Home's first screen is the Home board and nothing else: the search bar 095 added goes, and a smoke area compares
the running page with the board element by element, failing on anything extra, missing or out of place.

## Why now
Stuart, 2026-12-06, on the TV: "Why is there a search on the home page? This is not in the designs" — then "yes
remove it and add a test to match the designs and fail if something is wrong". The bar came from the orchestrator's
095 spec, copied from `Discover.dc.html` when Home and Discover merged; Stuart asked only for Discover's rows. Every
existing board step asserts values that are *present*; nothing asserts that nothing *else* is, which is how it got
through. Standing rule: "The designs must match exactly".

## Existing work
Base `feat/v2` (095, 121, 122 merged). 095 put the bar in: `#home-search` in `index.html:41-44`, its focus stop in
`src/screen/browse.ts`, styles in `css/`, and steps in `dev/smoke/discovery.js` (~:324-378). Home's board is
`designs/v2/Combo.dc.html` (095's reading: Combo hero over one tray). 095's task file lists the seven accepted board
differences with reasons — those, and only those, may be allowed.

## Approach
1. Remove the search bar: the element, its CSS, the focus stop (Up from Home's first row opens the menu again, as
   before 095) and the smoke steps that assert it. Search stays on the menu's Search tile and RED, unchanged.
2. New smoke area `boards` (`dev/smoke/boards.js`, registered in `dev/smoke.js` AREAS):
   - Load the board in the same browser at 1920×1080 (`/designs/v2/Combo.dc.html`, walking shadowRoots) and the app's
     Home as launched against the mock, focus on the first tile.
   - Collect from each the visible leaf boxes: elements with text, a background image or an `<img>`, or a visible
     background/border, clipped to the viewport, ignoring zero-size and fully transparent ones.
   - Match by geometry, not content (pictures, titles and the clock differ): each app box needs a board box of the
     same kind (text / picture / fill) overlapping it substantially, with x, y, w, h within 4px.
   - Fail with a list of every **extra** app box, every **missing** board box and every **misplaced** pair, each with
     its rect and a short label (id/class or text).
   - Allowed differences live in `dev/boards/allowed.json`: one entry per difference, with the board, a selector or
     rect, and the reason quoted from 095's accepted list. No new entry may be added without the orchestrator; say so
     in Worker notes if one seems needed rather than adding it.
3. Prove it: run the area against the parent commit (bar present) and record in Worker notes that it fails and names
   `#home-search`. Also add a deliberate 10px shift to one tray element locally, see it fail, and revert.
4. Write the area so a second page is one more entry (board file + how to reach the page) — but only Home is in scope.

## Constraints that bite here
- Chromium 53 rules apply to `src/` and `css/` only; the smoke runs in Playwright's Chromium.
- An assertion that can pass on nothing is worse than none: assert the board yielded a plausible number of boxes
  (non-zero, and the count printed) and that the app did too, so a broken collector cannot pass.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at
  1920×1080, walking shadowRoots. The boards use `{{…}}` template values resolved by `support.js` — wait for it.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps
  rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the hunks you
  changed. The naming lint bans `def`/`ctx`.

## Orchestrator, after block (2026-12-06)
`#debug` is a diagnostic, not part of any board: it is hidden unless the tuning panel is open (a class toggled by the
panel, the rule in `css/screens.css`), so it is still there for measuring on the TV. No `allowed.json` entry for it.
The full-screen backdrop is Stuart's earlier call (the hero picture came back, glows hidden behind it) — leave it, and
say in the area's table that the collector cannot tell it from the board's gradient. The tab-bar entry quoting 095's
second-block acceptance stands.

## Definition of done
- [ ] Home shows no search bar; Up from the first row opens the menu; search still opens from the menu tile and RED (smoke).
- [ ] `npm run smoke -- boards` compares Home with `Combo.dc.html` and passes, with only `dev/boards/allowed.json` entries excused.
- [ ] Worker notes show the area failing on the parent commit naming the search bar, and failing on a deliberate 10px shift.
- [ ] the gate passes (`crew gate .claude/tasks/123-home-matches-its-board.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
