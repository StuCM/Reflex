---
id: 118
slug: a-profile-page
status: approved
branch: crew/118-a-profile-page
model: sonnet
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/pages/profile.json
  - src/core/pagedefs.ts
  - src/data/rowsources.ts
  - src/screen/page.ts
  - src/screen/browse.ts
  - src/data/profiles.ts
  - src/data/store.ts
  - src/view/whoswatching.ts
  - src/view/hero.ts
  - css/hero.css
  - css/v2.css
  - dev/mock-tmdb.js
  - test/profiles.test.ts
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

# Each person's profile page: Your shows and Picked for you

## Goal
Stu and Naoise each have a profile page (the Profile board): their header, "Your shows" (from their own plays, grouped
by show) and "Picked for <name>" (TMDB recommendations seeded from those plays). It is reached from the chip (Up, Right,
OK, then "Your page" in Who's watching or OK on the current profile — worker proposes, Stuart confirms in review).
Together has no profile page; its page is Home.

## Why now
Stuart, 2026-12-03: "I would like to have the profiles in"; decisions "happy with the suggestions". Boards `designs/v2/Profile.dc.html`, `ProfileSwitch.dc.html`, `ProfileColour.dc.html`, `Settings.dc.html`. Decisions: Picked for you = TMDB recommendations from that profile's plays; profile pages for Stu and
Naoise only.

## Existing work
After 117. Base `feat/v2`.

## Background (scout)
- Plays: kv store `plays` keyed `[profile, ratingKey, server]`, value `{at, offset, duration, type, show}`; nothing reads
  them back except the in-memory `played` set; `store.ts` has `keysIn`/`putIn` but no value reader.
- Board: header at 96,150 — 140px avatar, eyebrow "Profile · just your shows" 24/600 accent, name 84/700 uppercase,
  26px grey line; "Your shows" row y440, tiles y490 (focused 210×315, rest 176×264, radius 14, progress 6px);
  "Picked for <name>" at y850 at .6.

## Approach
1. A `plays` reader (`store.getIn`/values) and `profiles.myShows(id)`; `rowFetch` sources `plays` and `because-plays`.
2. `src/pages/profile.json` with `look: 'profile'`; opened from Who's watching.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Stu's page shows his shows from his plays and TMDB picks from them; Naoise's differ; Together has none (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/118-a-profile-page.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
