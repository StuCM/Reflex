---
id: 113
slug: kids-settings-and-the-lock
status: draft
branch: crew/113-kids-settings-and-the-lock
model: opus
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/data/kidssettings.ts
  - src/screen/kidssettings.ts
  - src/screen/kidslock.ts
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

# Kids settings, its look picker, and the PIN that guards leaving Kids

## Goal
Settings › Kids is the KidsSettings board (ages, highest rating, search inside Kids, lists on the Kids page in order with
On/Off and "+ Add a TMDB list", PIN on/off and change) and its "Greeting and look" page is KidsLook (names, greeting
template, fun font, four backgrounds). With a PIN set, every way out of Kids — Back, the menu, yellow, Ch± — asks for it
in the KidsLock modal; the lock glyph shows beside the clock only while a PIN is on.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions" (2026-12-03). Scout report recorded in the session; boards `designs/v2/Kids*.dc.html`, approved by Stuart 2026-11-16 ("I'm happy with the kids page"). Decisions: the PIN gates every exit (Back, menu, yellow, Ch±); stored hashed; glyph only when on.

## Existing work
After 111 (Settings page) and 112 (Kids look). Base `feat/v2`.

## Board values
- KidsSettings: app ground and accent; heading "KIDS" 84/700 uppercase under "Settings"; left column x96 (820 wide):
  four age pills 64 high; rows 88 high (Highest rating, Search inside Kids, Greeting and look); right column x1000 (824):
  list rows 80 high (name, "N films", On/Off), "+ Add a TMDB list" in accent, LOCK rows. Worker measures the rest.
- KidsLook: Kids' own look; GREETING rows (Names, Greeting, Fun font) and Fredoka 64 preview; BACKGROUND 2×2 swatches
  388×218 radius 24, focused 4px ring.
- KidsLock: scrim rgba(8,5,18,.78); modal 720 wide at 600,270, radius 36, padding 48/56, glass (gradient .14→.04 over
  rgba(24,16,46,.96), 1px .26 border, inset .4 highlight, 0 40px 100px .55 shadow); "Leave Kids?" Space Grotesk 44/700;
  "Enter the PIN with the number buttons" Inter 26 .7; four 36px dots, 3px .7 border, 28 apart; footer Inter 24 .55.

## Differs from board, because
- A wrong PIN shakes the dots and clears them (the board draws no wrong-PIN state) — needs Stuart's yes in review.
- The list reorder control is not drawn on the board ("in this order"): reorder by OK-to-lift, Up/Down, OK-to-drop —
  needs Stuart's yes in review.

## Approach
1. `src/data/kidssettings.ts`: one versioned kv record (names, greeting, funFont, theme, ages, maxRating, searchInKids,
   lists [{id,title,on}], pinHash). PIN hashed (SHA-256 is unavailable on Chromium 53's insecure origins? check
   `crypto.subtle` on file:// — if absent, a small pure JS hash in `rules/`); unit tested.
2. Text entry for Names: the system keyboard on an `<input>` at the top of the page (spec: search fields stay at the top
   for the same reason).
3. `kidslock.ts`: the modal; exits from Kids route through it when a PIN is on (Back from Kids, menu tile to another
   page, yellow, Ch±).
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
- [ ] With a PIN on, Back, menu, yellow and Ch± out of Kids all ask for it; the right PIN leaves, Back stays (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/113-kids-settings-and-the-lock.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
