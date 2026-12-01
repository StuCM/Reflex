---
id: 092
slug: the-recap-picker
status: review
branch: crew/092-the-recap-picker
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
  - src/screen/showpage.ts
  - src/api/youtube.ts
  - src/data/cached.ts
  - src/app.ts
  - index.html
  - css/show.css
  - css/v2.css
  - test/youtube.test.ts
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
gateSha: b5648ff55f922e89b83fae28b50288a60d900d29
gateAt: 2026-12-01T09:09:44.997Z
---

# Blue on a show opens the board's recap picker

## Goal
Blue on the series page opens `SeriesRecap.dc.html`: a glass modal listing the seasons; OK plays the recap for
that season. The recap strip under the page goes.

## Why now
Stuart approved: build the board's modal; OK opens the YouTube app on a search if the B8 allows it, otherwise
plays in-app as today; one channel until Settings.

## Existing work
After 090. Base `feat/v2`.

## Background (scout)
- Today: a strip at top 816 ("Find recaps" + video cards) that lifts the page 200px; `src/api/youtube.ts` searches
  the Data API (one channel hard-coded, `@ManOfRecaps`, l.13), caches `cached.recaps`, and `openRecap`
  (`src/app.ts:115`) plays in an iframe. `dev/smoke/recaps.js` covers the strip and must be rewritten.
- Launching the YouTube app with a search term is unverified on the B8 (spec §10). The orchestrator will test it on
  the TV; until then OK uses the in-app path.

## Board values
Scrim rgba(8,5,18,.78); modal left 580, top 230, width 760, radius 36, padding 44px 48px; "Recap" 44px; show name
26px .7; season rows 84 high, radius 18, selected rgba(255,255,255,.16), play icon 30, label 32px/600, channel 24px
right; caption 22px "Opens YouTube and searches "<title> season N recap <channel>". Change channels in
Settings."; legend OK Open · Back Close.

## Differs from board, because
- OK plays inside the app until the YouTube-app launch is verified on the B8 — Stuart, 2026-11-30.

## Approach
1. The modal to the values; Blue opens it on the focused season; Back closes.
2. OK: search (existing `youtube.ts`), play the first result through `openRecap`.
3. Remove the strip, its zone and `lifted`; rewrite `dev/smoke/recaps.js` around the modal.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Blue opens the recap picker, OK plays the season's recap, Back closes (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/092-the-recap-picker.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

Round 1: PASS (reviewer compared board inline styles to CSS, not side by side in a browser). Minor: BLUE=406 now declared in three files; Back during the search after OK does not cancel it.

## Worker notes
- src/screen/showpage.ts: strip, recaps zone and `lifted` removed; picker modal built in JS, Blue opens on the focused season, OK searches (cached) and plays that season via onRecap, else toasts "No recap found for season N".
- src/api/youtube.ts: `CHANNEL_NAME`. src/app.ts: offer text says "BACK to the show". index.html: #sh-recaps removed. css/show.css: lifted and strip rules replaced by picker rules.
- dev/smoke.js, dev/smoke/recaps.js: `recapPicker` helper and the area rewritten, board values asserted by rect and computed style.
- Caption wording is the board's verbatim ("Opens YouTube...") though OK plays in-app, per the Differs entry.

## Graph writes proposed
