---
id: 116
slug: profiles-carry-their-settings
status: approved
branch: crew/116-profiles-carry-their-settings
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/data/profiles.ts
  - src/app.ts
  - test/profiles.test.ts
  - src/seam.ts
  - types/seam.d.ts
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

# Profiles carry their own colour, face and startup settings, and tell the app when they change

## Goal
`src/data/profiles.ts` keeps editable accents (an override over the defaults), a face colour and initial per profile
(the face uses the profile's accent), `askAtStart` (default off), `defaultProfile` (default Together), `tint` (default
off), and a `changed(fn)` subscription fired on every switch and every setting change.

## Why now
Stuart, 2026-12-03: "I would like to have the profiles in"; decisions "happy with the suggestions". Boards `designs/v2/Profile.dc.html`, `ProfileSwitch.dc.html`, `ProfileColour.dc.html`, `Settings.dc.html`. Decisions: avatar face = the profile's own colour, Together shows two faces; boot opens the default
profile when "ask on startup" is off.

## Existing work
After 103. Base `feat/v2`. Before 111.

## Background (scout)
- Today: three fixed profiles, `{v:1,id}` stored under kv `profile`; `--ac`, `--ac-soft`, `--ac-tint` set on `:root`
  only on a change; CH 427/428 handled by `profiles.ts`' own document listener (`profiles.ts:121-128`).
- Swatches (ProfileColour): Peach F4C8B6, Periwinkle AEBBF0, Mint 8FD9C4, Sage B9D69A, Rose F0A6C0, Lilac CDB0F0, Sky
  8CCBF0, Coral F5A28A.

## Approach
1. A v2 record `{v:2, id, accents, askAtStart, defaultProfile, tint}`; an old `{v:1,id}` loads into it.
2. `changed(fn)` subscription; `seam.ts` names used by `dev/smoke/shell.js:1622` keep working.
3. Ch± moves out of `profiles.ts`' own document listener (`:121-137`, browse only) into `app.ts` before dispatch, so
   it works from any screen and later tasks (113's Kids gate) hook one key path.
4. Unit: version migration, defaults, accent override, the changed event.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Settings persist and migrate from v1; changed fires on switch and on setting change (unit).
- [ ] the gate passes (`crew gate .claude/tasks/116-profiles-carry-their-settings.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
