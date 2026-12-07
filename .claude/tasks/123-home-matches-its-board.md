---
id: 123
slug: home-matches-its-board
status: done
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
blocked-by: worker
gate: pass
gateSha: 174e0807e1c59d0fe3b6fecb3c67e3c5f752cc64
gateAt: 2026-12-07T17:07:12.840Z
rounds: 2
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
- Round 1 (gate on 690ac84, smoke 210/210): **CHANGES** from crew-reviewer. (1) matching was not one-to-one, so a
  stacked duplicate passed; (2) everything non-text inside a poster was dropped on both sides, so an extra badge
  passed; (3) the tab allowance excused any box in its band. Advice: cap the continuation. All four taken, folded into
  the test commit: one-to-one pairing (a continuation matches the run's last without consuming it; screen-sized
  pictures fold to one backdrop); inside a poster only the board's boxes are placeholder art — the app's are
  compared, bar a ≤8px bar on the bottom edge (progress, which is data); the allowance now names the app labels
  (`.tab`, `.tab.on`) and a count of 6; a continuation is one stride only. Proved with temporary injections
  (reverted): a duplicate poster img stacked on the focused tile, a 48px badge inside it, and a chip in the tab band
  each fail (`123-twin.log`, `123-inject.log`). Parent and 10px-shift proofs re-run on the revised area and still
  fail as before.
- Round 2 (gate on 174e080, smoke 210/210): **PASS** from crew-reviewer. Advice, not taken (each reopens the gate
  for a narrow case): a continuation matches without consuming, so a second picture stacked on the edge-of-screen 9th
  poster would pass; `count` limits only the app side of an allowance.

## Worker notes
Built (2026-12-06), one line per file:
- `index.html`, `css/browse.css` — `#home-search` and its styles gone.
- `src/screen/browse.ts` — the bar's focus stop gone (`onBar`, `barKey`); Up from Home's first row opens the menu again.
- `dev/smoke/discovery.js` — the bar step replaced by "Up from the first row opens the menu, and Down comes back to it".
  Search from the menu tile and RED is already covered by `shell` ("Search opens search") and `search` (F1), unchanged.
- `dev/smoke.js` — `openMenu` is one Up again; `boards` registered after `link`.
- `dev/smoke/boards.js` — new area. Board and app each opened in their own page of the smoke's browser at 1920×1080
  (so the area neither needs nor disturbs the main page's state); boxes collected page-side (text / picture / fill),
  clipped to overflow ancestors and the screen. Rules, each in the file: the app's texts take the board's words where
  a board text sits at the same left/right and top/bottom, so flow after a title is placed after the same title; a
  text's lines its own overflow hides are dropped (the 2-line synopsis clamp); inside a sub-screen picture only text
  counts (board posters are drawn shapes, the app's are photos; this also drops the progress bar — 095's discovery
  step still measures it); a picture past the end of an equal-stride run continues it (the board samples 8 posters,
  the app draws a 9th at the edge). Board's React comes from unpkg once, cached in `$TMPDIR/reflex-boards`; Google
  Fonts are answered with the app's own `css/base.css` faces. Counts printed and asserted non-trivial (board ≥ 20
  boxes and ≥ 10 texts, app ≥ 20). `PAGES` is the one list a second page joins.
- `dev/boards/allowed.json` — one entry: the tab bar band (Discover gone, so the bar recentres), reason quoted from
  095's "Accepted: the tab bar keeps Home, Movies, TV, Kids, Collections (only Discover goes)". None of 095's seven
  "defaults" needed an entry: none of them shows on Home's first screen at rest except the eyebrow/OK chip text, which
  are words, not geometry.

Proofs (logs in the scratchpad, `123-parent.log`, `123-shift.log`):
- Parent code (index.html, css/browse.css, src/screen/browse.ts restored from 679dc4b): FAIL, naming
  `extra: app fill #home-search at [96, 150, 1100, 63]`, its svg at [96, 152, 40, 40] and
  `#home-search-text "Search, or describe what you fancy"` at [158, 150, 609, 44].
- Deliberate 10px shift (`margin-top: 10px` on the third tray tile's `.tile-inner`, reverted): FAIL,
  `misplaced: app picture img at [534, 785, 176, 264], board picture div at [534, 775, 176, 264]`.

Differences the comparison found that are NOT excused and not mine to fix:
1. `#debug` — the app's debug line (`src/core/ui.ts`, styled in `css/screens.css`), drawn at [96, 1050, ~330, 21]
   under the tray on Home, on the TV as well as the laptop. Combo has nothing there. `css/screens.css` is not in
   `files:`, and hiding the debug line is a decision, so the area fails on it today — the only difference left.
Gate (2026-12-06, on 5a1f41c): verify fails 209/210 — every other check and smoke step green; the one failure is
the boards step, on `extra: app text #debug` alone. Blocked rather than excuse it or hide it outside `files:`.
After the orchestrator's unblock: `src/view/hud.ts` toggles `body.tuning` with the panel and `css/screens.css` hides
`#debug` without it (`690ac84`); `dev/smoke/shell.js`'s Blue step now asserts the line is 0 tall before F6 and 22
tall after. No allowed.json entry added. The backdrop limit is a comment on Home's entry in `PAGES`.
`npm run smoke -- boards shell`: 38/38.
2. Not caught by geometry, observed: the app draws the focused title's backdrop full screen; Combo has no backdrop
   picture, only its theme gradient. Both are full-screen pictures, so the comparison treats them as the same box.

## Graph writes proposed
- Pattern: comparing a running page with a design board by geometry needs the board's words copied into the app's
  text first (anything placed after a title moves with the title's width), text lines clipped by their own overflow
  (clamps), and one-to-one pairing — otherwise a stacked duplicate passes. Board posters are drawn shapes, so their
  inner boxes are placeholder art; the app's must still be compared.
- Gotcha: the dc boards' support.js loads React from unpkg; a smoke step can cache it once via Playwright `route`
  and answer Google Fonts with the app's own @font-face so both sides are set in the same faces.
