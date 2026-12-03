---
id: 113
slug: kids-settings-and-the-lock
status: approved
branch: crew/113-kids-settings-and-the-lock
model: opus
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/data/kidssettings.ts
  - src/screen/kidssettings.ts
  - src/screen/settings.ts
  - src/app.ts
  - src/screen/browse.ts
  - src/data/profiles.ts
  - src/view/menubar.ts
  - src/view/clock.ts
  - src/view/glyphs.ts
  - src/view/kids.ts
  - src/core/ui.ts
  - index.html
  - css/kids.css
  - css/settings.css
  - test/kidssettings.test.ts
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

# Kids settings and its look picker

## Goal
Settings › Kids is the KidsSettings board (ages, highest rating, search inside Kids, lists on the Kids page in order with
On/Off and "+ Add a TMDB list", PIN on/off and change) and its "Greeting and look" page is KidsLook (names, greeting
template, fun font, four backgrounds). The PIN rows store the setting; the lock itself is 120.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions" (2026-12-03). Scout report recorded in the session; boards `designs/v2/Kids*.dc.html`, approved by Stuart 2026-11-16 ("I'm happy with the kids page"). Decisions: the PIN gates every exit (Back, menu, yellow, Ch±); stored hashed; glyph only when on.

## Existing work
After 111 (Settings page), 112 (Kids look) and 116. Base `feat/v2`.

## Board values
- KidsSettings: app ground and accent; heading "KIDS" 84/700 uppercase under "Settings"; left column x96 (820 wide):
  four age pills 64 high; rows 88 high (Highest rating, Search inside Kids, Greeting and look); right column x1000 (824):
  list rows 80 high (name, "N films", On/Off), "+ Add a TMDB list" in accent, LOCK rows. Worker measures the rest.
- KidsLook: Kids' own look; GREETING rows (Names, Greeting, Fun font) and Fredoka 64 preview; BACKGROUND 2×2 swatches
  388×218 radius 24, focused 4px ring.

## Differs from board, because
- The list reorder control is not drawn on the board: OK lifts a list, Up/Down moves it, OK drops it — Stuart,
  2026-12-03.
- "+ Add a TMDB list" asks for the list's number on the system keyboard (TMDB cannot search lists by name) — Stuart,
  2026-12-03.

## Approach
1. `src/data/kidssettings.ts`: one versioned kv record (names, greeting, funFont, theme, ages, maxRating, searchInKids,
   lists [{id,title,on}], pinHash), unit tested; setting the PIN hashes it with 120's `rules/pin.ts` (built here if 120
   is not in yet — a pure synchronous hash, no `crypto.subtle`).
2. Text entry for Names: the system keyboard on an `<input>` at the top of the page (spec: search fields stay at the top
   for the same reason).
4. Backgrounds Dusk/Mint/Berry from `KidsLook.dc.html`'s `defs`.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Kids settings and the look page persist and drive the Kids page (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/113-kids-settings-and-the-lock.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
