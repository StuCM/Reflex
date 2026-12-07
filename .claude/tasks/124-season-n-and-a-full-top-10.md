---
id: 124
slug: season-n-and-a-full-top-10
status: done
model: sonnet
env: laptop
work: v2-page-component
files:
  - src/screen/showpage.ts
  - css/show.css
  - css/browse.css
  - css/v2.css
  - src/view/rail.ts
  - src/screen/browse.ts
  - src/data/rowsources.ts
  - src/data/discovery.ts
  - src/api/tmdb.ts
  - dev/mock-tmdb.js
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
  - test/tmdb.test.ts
blocked-by: worker
gate: pass
gateSha: a7b55602ec355a2f1c2cd7dcc4fb7c3bd8080fa6
gateAt: 2026-12-07T17:42:45.726Z
rounds: 1
---

# Seasons read "Season N" always, and the Top 10 shows ten

## Goal
The series page's season bar labels every season "Season N", however many there are; and the Top 10 today rows on
Movies, TV and Home reach 10.

## Why now
Stuart, 2026-12-06: "the season page lists seasons as 1 2 3 4 but I want Season 1 Season 2" and "The numbered titles
in movie and tv don't go to ten? They stop at 6".

## Decision (Stuart, 2026-12-06)
The boards conflict: `Series.dc.html` (few seasons) draws "Season N"; `SeriesMany.dc.html` draws bare numbers. Asked,
Stuart chose **always "Season N"** — SeriesMany's bare numbers are overruled. A long show's season bar scrolls/winds
to keep the current season in view, using the bar's existing behaviour; no new layout beyond that.

## Existing work
Base `feat/v2`, after 123 (shares smoke files and browse.ts).
- `src/screen/showpage.ts:69` `MANY_SEASONS = 6`; `renderSeasons()` (~:327-335) uses `String(season.index)` when
  `many`, else `seasonName()` (:174). The `many` class on the bar may carry SeriesMany's tighter spacing in CSS.
- Top 10: `src/pages/{home,movies,tv}.json` rows `top10` (`tmdb` trending, `limit: 10`, `ranked: true`).
  `rowsources.fromTmdb` → `discovery.more(category, [], 1)` with no keep filter, then `slice(0, 10)` — so data looks
  like ten unless TMDB's page or the cache answers fewer. `src/view/rail.ts:70` `RANKED` pitch (`visible: 5`,
  `offset: 150`), `:367` writes the rank. Cause not found yet — find it first.

## Approach
1. Seasons: every label is `seasonName()`; drop the numbers branch and any `many`-only CSS that only served the
   numbers (keep anything the bar needs to scroll). Board values for "Season N" come from `Series.dc.html`.
2. Top 10: reproduce on the mock (make sure the mock's trending answers at least 10), find why a ranked row stops at
   6 — data (fewer entries kept), or drawing (pool/winding with the wider RANKED pitch, the last tiles never placed
   or never reachable by ▶). Fix the cause where it lives; say which it was in Worker notes.
3. Smoke: a show with more than 6 seasons labels them "Season 1"… (fails on the old code); on Movies and TV, ▶ walks
   the Top 10 to rank 10 and the focused tile's numeral reads "10" (fails on the old code). Assert positive content.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins); animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer per key.
- Any new TMDB path must be answered by `dev/mock-tmdb.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the hunks you changed. The naming lint bans `def`/`ctx`.

## Orchestrator, after block (2026-12-07)
Cause found by the worker: `api/tmdb.ts` `trending()` → `paged()`/`films()` drops results under `MIN_VOTES` (500)
via `goodEnough`; today's trending is mostly new releases, so ~6 of 20 survive. Fix: trending takes no vote floor
(it is TMDB's own ranking). Other rows keep theirs. `src/api/tmdb.ts` added to `files:`. The smoke step must make
`dev/mock-tmdb.js` answer `/trending/{movie,tv}/day` with a mix of low-vote titles so it fails on the old code, and
must leave focus where later steps expect it.

## Definition of done
- [ ] Every season on the series page reads "Season N", including shows with more than 6 seasons (smoke, failing on the old code).
- [ ] Top 10 today on Movies and TV reaches rank 10 by ▶ (smoke, failing on the old code); Worker notes name the cause.
- [ ] the gate passes (`crew gate .claude/tasks/124-season-n-and-a-full-top-10.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
Round 1 (a7b5560): PASS, no advice.

## Worker notes
Top 10 cause: `tmdb.trending()` went through `paged()`/`films()`, which drop results under `MIN_VOTES` (500). Today's trending is mostly new releases, so about 6 of 20 survived. Fix: trending passes minVotes 0; other rows keep the floor.
Seasons: every label is `seasonName()`; the `many` class, `MANY_SEASONS`, the Season word and its CSS are removed.
Smoke: the mock's trending/day gives two in three titles 3 votes; new Movies and TV steps walk to rank 10 and restore focus. With tmdb.ts reverted they fail (numeral "4"). The 14-season step in show.js asserts "Season 1".."Season 14" and fails on the old bare numbers.
Spec: files: lacked src/api/tmdb.ts and test/tmdb.test.ts; both added by the orchestrator.

## Graph writes proposed
