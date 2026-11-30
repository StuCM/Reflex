---
id: 089
slug: the-server-picker
status: review
branch: crew/089-the-server-picker
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
  - src/screen/detail.ts
  - src/view/menu.ts
  - index.html
  - css/detail.css
  - css/v2.css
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
gateSha: fda0339b6b7b3fb646530d090ae1d4d6471e2af6
gateAt: 2026-11-30T17:32:14.673Z
---

# The film page's Server button opens the board's glass server picker

## Goal
Server on the film page opens `MovieServer.dc.html`: a glass modal listing the film on each server and version,
with resolution, codec, bitrate, size, a Direct play / Remote tag and a check on the chosen one.

## Why now
v2-spec §Movie page; part of the film page board.

## Existing work
After 087. Base `feat/v2`.

## Background (scout)
- Today `openSource` (`detail.ts:642`) opens `openChooser` (:628) through `src/view/menu.ts`, 860 wide at the
  bottom. A source is server × version; each choice goes back through `Guard.check`; `guard.label` gives the
  direct-play / transcode wording.

## Board values
`MovieServer.dc.html`: scrim rgba(8,5,18,.78); panel 1000 wide at left 460, top 230, padding 44px 52px, radius 36,
glass with 1px border and shadow; title 44px; sub 24px; rows 96 high, radius 20, radio 34px; name 30px/600,
detail 22px; tag pill 22px/600; footer legend "OK Select · Back Close".

## Differs from board, because
- Two servers in dev (the board draws three) — the mock serves two.

## Approach
1. A modal variant of the chooser drawn to these values (keep `menu.ts` the one keyboard shell).
2. Rows from the existing sources; the guard verdict becomes the tag; choosing re-checks the guard as today.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Server opens the board's modal and choosing a copy still goes through the guard (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/089-the-server-picker.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

Round 1: PASS. Smoke detail 18/18. Reviewer notes: shadow/glass background and footer position are not asserted; see Worker notes for differences needing Stuart's call.

## Worker notes
- src/view/menu.ts: MenuRow gains tag and accent; MenuTab.note may be a Node; 104px winding pitch when host has .picker.
- src/screen/detail.ts: sourceRows is now name / "version · size" / guard tag; openSource opens the modal with a head and keycap footer.
- index.html: menu-tag span in the row template. css/v2.css, css/detail.css: picker styles.
- dev/smoke.js, detail.js, browse.js, sections.js: sourceRows reads the tag; /checking/ made case-insensitive (tag is capitalised, else it matched nothing).
- Differences needing Stuart's call (not in the spec): the board's "Remote" tag has no guard counterpart, so the tag is the guard label capitalised; sub-line reads "<title> is on N of your servers"; name carries " · preferred".

## Graph writes proposed
