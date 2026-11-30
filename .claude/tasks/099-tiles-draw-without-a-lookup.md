---
id: 099
slug: tiles-draw-without-a-lookup
status: done
branch: crew/099-tiles-draw-without-a-lookup
model: opus
env: laptop
rounds: 1
work: v2-page-component
files:
  - src/data/art.ts
  - src/view/rail.ts
  - src/data/discovery.ts
  - src/api/tmdb.ts
  - src/view/masthead.ts
  - types/plex.d.ts
  - css/browse.css
  - css/v2.css
  - dev/mock-tmdb.js
  - test/art.test.ts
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
gateSha: 3d778bab2c163439df70918a1c85de10e635d495
gateAt: 2026-11-30T17:56:19.712Z
---

# Tiles draw from the list they came in, and only the title you rest on fetches its details

## Goal
Moving along a TMDB row on the B8 does no network work per tile: a TMDB tile draws straight from the poster its list
already carries, and a title's full details (synopsis, cast, service, trailers) are fetched only for the title the
focus rests on.

## Why now
Stuart, 2026-11-30: still "jittery and sluggish". B8 measurements, 2026-11-30, Movies row 1 (right8/left8 at 150 ms):
- 54–84 ms a frame against Home's 31–34 ms; an early Movies trace spent ~1.0 s of 3 s in JavaScript
  (`v8.callFunction`) and 0.5 s in `XHRLoad` (27 responses for 12 keys, up to 81 ms each).
- CSS probes ruled the drawing out: hiding the push, focus scale, in-poster titles, shadows, row labels, the glows,
  or the poster images themselves did not help; only removing tile/strip transitions helped (~44 ms).

## Existing work
Base `feat/v2`. First of the v2-page-component group (before 094).

## Background
- `src/view/rail.ts` `paint(tile)` calls `art.warm(tile._item)` for every painted tile, then `art.tile(...)`.
- `src/data/art.ts:144 tile()` returns TMDB's poster only once `picked(item)` holds a looked-up entry; `warm()`
  queues a lookup whose payload is `details(id)` (`art.ts:223`; `tmdb.details` appends
  `images,credits,videos,watch/providers`). A TMDB list entry (`DiscoveryEntry`) already has `poster_path` from the
  list response — the rail never uses it.
- Home's Plex tiles also warm a TMDB lookup per tile (TMDB posters for Plex items); cached in IndexedDB, so warm on a
  second pass.

## Approach
1. A TMDB entry's tile URL comes from its own `poster_path` (via `art`'s URL helper and `posterSize`); no lookup to
   draw it.
2. `paint` does not call `warm` for every tile. The full details lookup runs for the focused tile at rest (the
   masthead's existing rest timer), plus at most its two neighbours after that.
3. For Plex tiles that want a TMDB poster: a light lookup (no `append_to_response`) per tile is acceptable only if the
   measurement says so; otherwise the Plex poster until the title is focused.
4. Smoke, page-side network collector: during 12 Rights at 60 ms on Movies, zero `/movie/{id}` or `/tv/{id}` detail
   requests; after rest exactly one for the focused title (control). Posters drawn from list data (positive: the tile
   `src` equals the list's `poster_path` URL).
5. The orchestrator measures Movies and Home on the B8 after merge; target: Movies within a few ms of Home.

## Out of scope
- Transitions and layout (no visible change).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [x] No detail request per passed tile; one for the rested title (smoke, with control).
- [x] TMDB tiles draw from their list's poster (smoke, positive).
- [x] the gate passes (`crew gate .claude/tasks/099-tiles-draw-without-a-lookup.md`)
- [x] no file outside `files:` is touched
- [x] commits follow the convention (the hook enforces it)

## Review rounds

- Round 1 (3d778ba): PASS. All approach items met; neighbours read as zero (within "at most two"); no advice.

## Worker notes

- `src/data/art.ts`: `tile()` draws a TMDB list entry from its own `_tmdb.poster_path` (via `url` and `posterSize`) before any looked-up poster.
- `src/view/rail.ts`: `paint` no longer calls `art.warm`; the only browse lookup left is `masthead.paintArt` on the rest timer.
- `dev/smoke.js`: `detailLookups` collector for `/__tmdb/(movie|tv)/<id>?`.
- `dev/smoke/movies.js`: zero detail requests during 12 Rights, exactly one for the rested title after (control), every drawn tile's src is its list poster. Fails on the pre-change src.
- `test/art.test.ts`: `tile()` on a list entry returns the list poster.
- Neighbour warming (approach 2) skipped: "at most two", and zero keeps the smoke's "exactly one" honest. Plex tiles keep the Plex poster until rested on (approach 3); no light lookup without a measurement asking for one.

## Graph writes proposed

- Decision: rail tiles never trigger a TMDB detail lookup; a TMDB list entry draws from the poster_path its list sent, and details are fetched only for the title rested on (masthead's hero timer). Rationale: B8 Movies spent ~1 s of 3 s in JS and 27 XHRs per 12-key sweep on per-tile lookups.
