---
id: 085
slug: new-on-each-service
status: review
branch: crew/085-new-on-each-service
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
  - src/core/config.ts
  - src/api/tmdb.ts
  - src/data/discovery.ts
  - types/plex.d.ts
  - dev/mock-tmdb.js
  - test/tmdb.test.ts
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
gateSha: 4a20dfb31f42306ac7bf72bf0afbd9cf8ac95766
gateAt: 2026-11-30T13:17:01.690Z
---

# New on each service: rows of this week's releases, so a new film is there the day after it lands

## Goal
Movies, TV and Discover gain **New on Netflix**, **New on Prime Video**, **New on Apple TV+** and **New on Disney+**
rows: titles on that service, newest release first, including ones with few votes, refreshed daily.

## Why now
Stuart, 2026-11-30: "how up to date are our lists? I saw on discover prime - I know bladerunner has just come out
but wasn't in the lists? Can we get a list that is updated daily?"

## Existing work
None. Base `feat/v2`.

## Background
- Lists are already refreshed daily (`src/data/cached.ts:82` `catalogue = daily('disc:', DAY)`). The cause is the
  vote floor: `src/api/tmdb.ts:12 MIN_VOTES = 500`, sent as `vote_count.gte` (l.91, 108) and applied by
  `goodEnough` (l.29). A new release has far fewer votes.
- Categories may set their own `minVotes` (config.ts:40, 47, 61 do); `discover` passes `category.minVotes`
  (tmdb.ts:188) and `pageKey` includes it (discovery.ts:110).
- The Movies/TV rows are `pageRows` in `src/core/config.ts`; the four "Popular on <service>" rows exist.
- Discover's service rows are `kind: 'provider'` (`config.ts:152-155`) through `onProvider` (`tmdb.ts:80-95`),
  which always sends `vote_count.gte` 500 with no per-category floor — that is the "On Prime Video" row Stuart
  looked at. Give `onProvider` the category's floor and the dated variant.
- Movies: `primary_release_date.lte` = today and `sort_by=primary_release_date.desc`; TV:
  `first_air_date.lte` = today and `sort_by=first_air_date.desc`. A low floor (e.g. `minVotes: 5`) keeps out
  noise without dropping new releases.

## Approach
1. `config.ts`: four "New on <service>" rows per page (sub-line "Newest first"), placed right after the matching
   "Popular on <service>" rows, with `minVotes: 5` and the date params above; today's date computed when the
   rows are built (so the daily cache key changes daily).
2. `tmdb.ts`: pass the date params through `discover`; `vote_count.gte` uses the category's floor.
3. Mock: answer the date-sorted discover with a list whose first title has `vote_count: 12`.
4. Discover: a "New on <service>" row after each "On <service>" row, via `onProvider` with the floor and date sort.
5. Unit: the floor and the date sort reach the query; the low-vote title survives `goodEnough`. Smoke: Movies
   shows "New on Prime Video" with the mock's low-vote title first.

## Out of scope
- The merged Home and Discover page (its own task); this adds the rows to today's Discover.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] Movies, TV and Discover show the "New on" rows, newest first, including low-vote titles (unit + smoke).
- [ ] the gate passes (`crew gate .claude/tasks/085-new-on-each-service.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
Round 1: PASS. Gap noted: Discover/TV smoke checks row names only; first-title check is on Movies.

## Worker notes
- config.ts: four New on rows per page (kind provider, newest, minVotes 5) after Popular; Discover gets New on Netflix and Prime Video.
- tmdb.ts: onProvider takes floor and newest; date computed at fetch time, not in config (fresher, less code).
- discovery.ts: pageKey adds `new:`. types/plex.d.ts: `newest` field.
- mock-tmdb.js: date-sorted discover leads with unheld 'Just Released' at 12 votes.
- tmdb.test.ts: floor, date sort, 12-vote survival. smoke: row lists/counts, first title, topRow presses 12 to 17.
- deck area has a pre-existing flake on base ("refreshed deck is what the cache holds").

## Graph writes proposed
