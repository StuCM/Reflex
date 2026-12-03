---
id: 120
slug: the-kids-lock
status: approved
branch: crew/120-the-kids-lock
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/screen/kidslock.ts
  - src/rules/pin.ts
  - src/data/kidssettings.ts
  - src/app.ts
  - src/screen/nav.ts
  - src/screen/browse.ts
  - src/view/clock.ts
  - src/view/glyphs.ts
  - index.html
  - css/kids.css
  - test/pin.test.ts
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

# With a PIN set, leaving Kids asks for it

## Goal
When a Kids PIN is on, every way out of Kids — Back, a menu tile to another page, yellow, Ch± — opens the KidsLock modal
("Leave Kids?", four dots, number keys); the right PIN leaves, Back stays in Kids. A lock glyph sits beside the clock
only while a PIN is on.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions": the PIN gates every
exit (Back, menu, yellow, Ch±), stored hashed, glyph only when on. Split from 113 on the challenger's advice.

## Existing work
After 103 (Kids is a nav command: the gate is a check on its back/leave path), 116 (Ch± in app.ts) and 113 (the PIN
setting). Base `feat/v2`.

## Board values
KidsLock: scrim rgba(8,5,18,.78); modal 720 wide at 600,270, radius 36, padding 48/56, glass (gradient .14→.04 over
rgba(24,16,46,.96), 1px .26 border, inset .4 highlight, 0 40px 100px .55 shadow); "Leave Kids?" Space Grotesk 44/700;
"Enter the PIN with the number buttons" Inter 26 at .7; four 36px dots, 3px .7 border, 28 apart; footer "Back to stay
in Kids" Inter 24 at .55. Lock glyph 36px at right 208 by the clock (Kids board).

## Differs from board, because
- A wrong PIN shakes the dots and clears them (the board draws no wrong-PIN state) — Stuart, 2026-12-03.

## Approach
1. `src/rules/pin.ts`: a pure synchronous hash of the four digits with a stored salt (no `crypto.subtle`: Chromium 53 on
   file:// may lack it, and the laptop's localhost cannot prove the TV path); unit tested.
2. `src/screen/kidslock.ts` draws the modal as an overlay; digits 0–9 fill dots; four digits check; Back closes and stays.
3. The Kids nav command's back/leave path, the menu's page change, yellow and Ch± (in `app.ts`) ask kidslock first when
   a PIN is on — one gate, not four.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] With a PIN on, Back, a menu page change, yellow and Ch± out of Kids each open the lock; the right PIN leaves; Back stays (smoke).
- [ ] The glyph shows only while a PIN is on (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/120-the-kids-lock.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
