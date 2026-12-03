---
id: 117
slug: whos-watching
status: draft
branch: crew/117-whos-watching
model: opus
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/view/whoswatching.ts
  - src/view/clock.ts
  - src/app.ts
  - src/screen/browse.ts
  - src/screen/pages.ts
  - src/data/profiles.ts
  - src/view/menubar.ts
  - index.html
  - css/v2.css
  - css/base.css
  - dev/smoke/profiles.js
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

# The avatar chip and Who's watching: switch from any screen, and the deck follows

## Goal
An avatar chip sits beside the clock (Together = two overlapping faces). Up to the menu bar, Right to the chip: OK
opens Who's watching (the ProfileSwitch board), as does Ch± from any screen; OK switches, Back closes. Switching refreshes
Continue watching at once. With "Pick a profile on startup" on, Who's watching shows before Home; otherwise boot opens the
default profile.

## Why now
Stuart, 2026-12-03: "I would like to have the profiles in"; decisions "happy with the suggestions". Boards `designs/v2/Profile.dc.html`, `ProfileSwitch.dc.html`, `ProfileColour.dc.html`, `Settings.dc.html`. Decisions: reach via Up → Right to the chip → OK; the chip opens Who's watching; Ch± from any screen.

## Existing work
After 116 (settings + changed) and 111. Base `feat/v2`.

## Board values
- Chip: 46px circle at x1590, y36, gradient face (Stu #C8506A→#7A2238, Naoise #4F7FD0→#26407E; now each profile's accent),
  initial 24/700, 12px gap, name 26/600 at .8 white; hidden with the clock while the player is up.
- Modal: scrim rgba(8,5,18,.78); 760×619 at 580,240, radius 36, glass (gradient .14→.04 over rgba(24,16,46,.96), 1px .26
  border, inset highlight, 0 40px 100px .55 shadow), padding 44/48; "Who's watching?" 44/700; sub 26 at .7; rows 96 high,
  8 apart, radius 18, padding 0 20, 140×60 face area, label 32/600, sub 22 at .62; focused row bg .16; current row a 34px
  white tick; Together two 60px faces offset 38 with a 3px ring; footer "Returns to Together after 4 hours idle." 24;
  chips OK Switch / Back Close.

## Differs from board, because
- Face colours follow each profile's accent (Stuart: colour picker changes the face), not the fixed wine/navy.
- Focus and current can differ: focus = bg .16, current = tick (the board draws them on one row) — board forces nothing.

## Approach
1. `src/view/whoswatching.ts` draws the modal (glass shell from `view/menu.ts` if it fits the face area, else its own
   DOM); it is an overlay that swallows keys, not a nav command.
2. CH handling moves from `profiles.ts`' document listener into `app.ts` before dispatch (one key path, any screen).
3. On `profiles.changed`: refresh the deck with `fetchDeck(..., fresh=true)` (30 s prefetch cache otherwise).
4. New smoke area `profiles`: switch via the modal → deck count and `--ac` change; Ch± from a film page; startup ask.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Chip and modal match their boards; switching refreshes the deck at once; Ch± works from any screen; startup ask and default profile behave (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/117-whos-watching.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
