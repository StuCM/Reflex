---
id: 111
slug: a-settings-page
status: approved
branch: crew/111-a-settings-page
model: opus
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/screen/settings.ts
  - src/screen/showpage.ts
  - src/screen/nav.ts
  - src/app.ts
  - src/screen/browse.ts
  - src/view/menubar.ts
  - src/data/profiles.ts
  - index.html
  - css/settings.css
  - css/v2.css
  - src/core/ui.ts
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

# A Settings page, from its board, replacing the sidebar behind the Settings tile

## Goal
The menu's Settings tile opens the Settings board's page: General (Pick a profile on startup, Default profile, Profile
colours → , Kids → , Hide titles of unwatched episodes). Rows with a value toggle or cycle on OK; rows with a page open
it (the colour page is 119, Kids settings 113). Back returns to where you were.

## Why now
Stuart, 2026-12-03: "I would like to have the profiles in"; decisions "happy with the suggestions". Boards `designs/v2/Profile.dc.html`, `ProfileSwitch.dc.html`, `ProfileColour.dc.html`, `Settings.dc.html`. Decision: build a real Settings page now; both profiles and Kids settings live in it. The backup rows
wait for the TV background service.

## Existing work
After 095, 103 (Settings is a pushed nav command) and 116 (its profile rows read and write 116's record). Base `feat/v2`. Before 113, 117 and 119.

## Background (scout)
- Settings board: General column at x96, y300, 780 wide, rows of 88px, radius 16, label 30px/600, sub 22px, value
  28px/600 at .75 white; focus ring bg .16 + 3px white ring (as Recap row 1 shows). Recap channels column at x1000 is
  out of scope.
- The Settings tile opens the v1 sidebar today (`src/screen/browse.ts:334`). Hide-titles is the constant `HIDE_TITLES`
  in showpage (090).
- Settings persist in IndexedDB `kv` beside `profile` (`src/data/store.ts`), versioned.

## Board values
`Settings.dc.html` General column as above; heading and eyebrow per the board. Worker measures and lists every value.

## Differs from board, because
- No Backup / Last backup rows and no Recap channels column — Stuart, 2026-12-03 (later).

## Approach
1. `src/screen/settings.ts` owns the page and its keys; opened from the Settings tile as a nav command (103); Back pops.
2. Pick a profile on startup and Default profile read/write 116's record; Hide titles (On/Off) replaces the constant
   `HIDE_TITLES` (`src/screen/showpage.ts:71`) with a stored setting; Profile colours and Kids rows open placeholders until 119/113.
3. The sidebar stays reachable from the Servers tile until 098.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Settings opens the board's page; the three value rows persist across a reload; Back returns (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/111-a-settings-page.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
