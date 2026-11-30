---
id: 086
slug: the-film-and-series-pages-wear-v2
status: review
branch: crew/086-the-film-and-series-pages-wear-v2
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
  - index.html
  - src/core/ui.ts
  - src/view/menubar.ts
  - src/view/legend.ts
  - css/v2.css
  - css/base.css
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
gateSha: b1d3617b74dccd784bdcd6f871c9b69607e643a9
gateAt: 2026-11-30T13:39:25.675Z
---

# The film and series pages wear v2: the tab bar, glows and clock, and the board legend

## Goal
The film page and the series page show what every board draws around them: the glows, the tab bar at rest
(Movies or TV underlined) and the clock. The shared legend matches the boards: a vertical column at right 96,
top 190, with the board's colours, used by every page from here on.

## Why now
Stuart, 2026-11-30, approving the recommendations: tab bar and glows on the film and series pages; legend colours
are the boards'.

## Existing work
None. Base `feat/v2`. First of the v2-pages group: 087–092 build on it.

## Background
- `#tabs` lives inside `#browse` (`index.html:61`), so it has no size on other views. `src/core/ui.ts:46` `BARE`
  lists views that hide the glows (`no-bg`); `show` is in it.
- `src/view/legend.ts:10 legend(host, entries)` draws an inline row; `css/v2.css:231-241` colours
  `#e5484d` / `#f5c84c` / `#4d8ef0`. It has no callers in `src/` yet.

## Board values
From `MovieDetail.dc.html` and `Series.dc.html`:
- Legend: column at right 96, top 190, items 14 apart, 26px text. OK is a bordered pill: 24px/600, 1px
  rgba(255,255,255,.5) border, radius 10, padding 3px 14px. Dots 24px, margin 0 18px 0 8px. Red `#FF5A5A`,
  yellow `#F5C84C`, blue `#5AA0FF`.
- Tab bar and clock: as on Combo (top 22, labels 30px/600 Space Grotesk 48 apart, active underline 3px accent;
  clock right 96, top 44, 32px/600 rgba(255,255,255,.7)). The film page underlines Movies, the series page TV.

## Differs from board, because
- (none yet)

## Approach
1. Move `#tabs` out of `#browse` so it can show over any view; `menubar.ts` underlines the page a film or show was
   opened from (Movies for a film, TV for a show). Up on these pages still does what it does today.
2. Drop `show` and the film page from `BARE`.
3. `legend.ts`: a `column` option drawn to the values above; colours updated for every caller.
4. Smoke: on a film page and a show page, the tab bar is visible with the right tab underlined, the glows are
   visible, and the clock reads the time; the legend column's rect and colours match.

## Out of scope
- Using the legend on a page (087, 090).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Tab bar, glows and clock show on the film and series pages (smoke).
- [ ] The legend column matches the boards (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/086-the-film-and-series-pages-wear-v2.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
Round 1: PASS (verify 192/192).

## Worker notes
- index.html: #tabs moved out of #browse, after the views. css/v2.css: tabs hidden unless body.with-tabs; legend colours to board; .lg-col column and OK pill.
- src/core/ui.ts: BARE is now player only; with-tabs for browse/detail/show; onShow hook. src/view/menubar.ts: underlines Movies for detail, TV for show; .menu on #tabs.
- src/view/legend.ts: `column` argument. dev/smoke*: chrome steps on film and series pages, legend column step.
- Episode detail underlines Movies (detail view cannot tell a film from an episode).

## Graph writes proposed
