---
id: 119
slug: profile-colours
status: approved
branch: crew/119-profile-colours
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/screen/colours.ts
  - src/screen/settings.ts
  - src/data/profiles.ts
  - index.html
  - css/settings.css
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
---

# The Profile colours page, from its board

## Goal
Settings › Profile colours opens the ProfileColour board: the three profiles on the left, a 4×2 swatch grid on the right,
a live preview card, and "Tint the background". OK applies the swatch; the accent repaints once.

## Why now
Stuart, 2026-12-03: "I would like to have the profiles in"; decisions "happy with the suggestions". Boards `designs/v2/Profile.dc.html`, `ProfileSwitch.dc.html`, `ProfileColour.dc.html`, `Settings.dc.html`.

## Existing work
After 111 and 116. Base `feat/v2`.

## Board values
Title 84px at y150; left column x96 y300 700 wide: eyebrow "Profile" in the profile accent, rows 88 high radius 22, 8
apart, 36px dot, name 32, colour name 24 at .6, focused bg .16 + 3px white ring; divider; "Tint the background" row.
Right column x900 y300: eyebrow "Colour for <name>"; cells 200×140, circle 96, selected 4px white ring + 40px dark tick
+ name in white. Preview card y672, 800×214, radius 32, glass at .7, padding 32/40: 64px avatar with 4px accent border,
"Resume · 48 min left" in accent, "Ends 21:43" outline pill, 12px progress with a 32px thumb.

## Approach
1. `src/screen/colours.ts`; arrows move, OK applies via `profiles` (accent override); `--ac` on `:root` only on apply.
2. Tint on/off writes `--ac-tint` use in the glows (`css/v2.css`).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] The page matches ProfileColour; choosing a swatch changes the profile's accent and face everywhere after one repaint (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/119-profile-colours.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
