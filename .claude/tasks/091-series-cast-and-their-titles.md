---
id: 091
slug: series-cast-and-their-titles
status: approved
branch: crew/091-series-cast-and-their-titles
model: sonnet
env: laptop
rounds: 0
work: v2-pages
files:
  - src/screen/showpage.ts
  - src/view/person.ts
  - src/screen/detail.ts
  - src/data/art.ts
  - types/plex.d.ts
  - css/show.css
  - css/detail.css
  - index.html
  - src/data/people.ts
  - src/data/discovery.ts
  - src/api/tmdb.ts
  - dev/mock-tmdb.js
  - test/people.test.ts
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

# The series page's cast, an actor's titles and More like this, as the boards draw them

## Goal
Down from the episodes gives the board's `cast` state (SeriesCast): the cast row replaces the season bar and
episodes, the hero is the focused actor, and "More like this" follows. OK on an actor gives `actor`
(SeriesActor): their titles newest first with years, TV tags and "Not on server".

## Why now
Stuart approved: More like this is selectable and opens the title; actor credits are checked only for the focused
credit and the ones either side.

## Existing work
After 090. Base `feat/v2`.

## Background (scout)
- The actor swap exists: `openPerson` (`showpage.ts:864`), `src/view/person.ts:42-94` (face 160, tiles 176×264
  stride 233, bio below) — shared with the film page (`detail.ts:1062`).
- `tmdb.recommendationsFor(id, 'tv')` (`tmdb.ts:170`) for More like this: one TMDB request.
- Actor hero "also in …" needs `people.person(id)` on focus (cached `cached.people`).
- "Not on server": `discovery.resolve` per credit (two searches) — focused credit and its two neighbours only.

## Board values
SeriesCast: "Cast" 36px/700 at top 520, "1 of 12" counter; columns 230, 48 apart, top 596; circle 190 (focused 220),
ring 3px white; name 28px/600 (.72 unfocused); role 22px .55. More like this at top 920: posters 176×264, .6, 40
apart. SeriesActor: header "Name · Newest first" 36px + 26px, "1 of 38"; face 190 at left 96 top 596, name
26px/600; credits from left 350 top 590, 36 apart, year label 36px high 28px/700 (white focused, .6 others);
posters 210×315 focused / 176×264, radius 14, title on the poster uppercase 22/18px 2px tracking; "TV" tag
top-right; "Not on server" top-left at .45.

## Differs from board, because
- Cast circles keep Plex photos where there are any (the board draws initials as placeholder).

## Approach
1. The `cast` zone draws the row and More like this to the values; the hero follows the focused actor.
2. `person.ts` takes the board layout for the actor view (the film page's actor view follows — check 087's smoke).
3. Resolve availability for the focused credit ±1 after rest.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Cast, actor and More like this match their boards; OK on a credit or a recommendation opens it (smoke).
- [ ] Availability is resolved for at most three credits per rest (smoke, with control).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/091-series-cast-and-their-titles.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

- Stuart, after round 1 (2026-11-30, "Yep agree"): both match the board. (1) The actor-state hero shows the focused credit's service, certificate and runtime as the board does: fetch that credit's TMDB details on rest only (the same rest rule as the rails; no request per credit passed over), via `art`. (2) The film page's actor view uses the new `person.ts` layout too: `src/screen/detail.ts` added to `files:`. Neither goes under "Differs from board".

## Worker notes

## Graph writes proposed
