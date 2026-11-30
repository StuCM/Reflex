---
id: 088
slug: part-of-a-franchise
status: review
branch: crew/088-part-of-a-franchise
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
  - src/screen/detail.ts
  - src/data/franchise.ts
  - src/data/art.ts
  - src/data/cached.ts
  - src/api/tmdb.ts
  - types/plex.d.ts
  - index.html
  - css/detail.css
  - eslint.config.mjs
  - dev/mock-tmdb.js
  - test/art.test.ts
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
gateSha: b570542183b168343377b3cca7cfd640f6dbe1fd
gateAt: 2026-11-30T16:30:09.970Z
---

# The film page shows "Part of <franchise>" with what you have seen and what the servers lack

## Goal
A film in a collection gets the board's franchise row (MovieDetail `franchise` state, MovieFranchise): "Part of
<name>", "Seen N of M", the parts in release order with years above, the current film ringed and "You are here",
a tick on each seen part, and "Not on server" / "Coming soon" tags.

## Why now
v2-spec §Movie page; Stuart approved checking the servers only when the row is reached, cached.

## Existing work
After 087. Base `feat/v2`.

## Background (scout)
- `tmdb.details` (`tmdb.ts:211`) already returns `belongs_to_collection`; keep it in `art.facts` as
  `collection: {id, name}`. `GET /collection/{id}` gives `parts[]` (id, title, release_date, poster_path): one
  request per franchise, cache with `kept` or `daily` (`cached.ts:81`).
- Per-part "on server" and "seen": `discovery.resolve(entry)` (`discovery.ts:63`) — one search per server per part,
  cached 7 days in `cached.lookup`. Seen comes from the resolved item's `viewCount` (check `types/`).
- `art.onReady` repaints only unheld titles: a franchise that lands late needs its own repaint.

## Board values
`MovieDetail.dc.html` `franchise` state and `MovieFranchise.dc.html`: dim heading "Part of <name>" 30px + "Seen
2 of 5" 24px .65; focused heading 36px + 26px "in release order", "3 of 5" right-aligned; tiles 176×264 (current
210×315), radius 14, 40 apart; year line 36px high, 28px/700 above; title on the poster bottom-left 18px (22px
current), 2px tracking, uppercase; "You are here" in accent; Seen tick 40px circle rgba(255,255,255,.92), 24px
check `#1A1030`, top 10 right 10; unavailable at .45 with a top-left 18px/600 chip on rgba(0,0,0,.6), radius 8.

## Differs from board, because
- Real collections and parts.
- The dim heading has no "Seen N of M" until the row has been reached once: counting what has been seen
  needs the servers, and Stuart approved asking them only when the row is reached.

## Approach
1. `facts.collection`; `src/data/franchise.ts` (new, `data/` layer): fetch and cache a collection's parts, sorted by
   release date.
2. Resolve parts only when Down reaches the row (and keep the result), never on page open.
3. Draw the row and its two heading states on the board values; OK on a part opens that title (held or not).
4. Mock: `belongs_to_collection` on some films and `/collection/{id}` with a released, an unreleased and an unheld
   part. Unit: the collection is kept in facts; parts sort by date; an old cached facts entry refetches.

## Out of scope
- Watching state for unheld parts (none).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] A collection film shows the row in release order with seen, here, not-on-server and coming-soon marks (smoke).
- [ ] No server search runs before the row is reached (smoke, with control).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/088-part-of-a-franchise.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

Round 1: PASS. verify 193/193; board values checked against the franchise state; the Differs entry rests on Stuart's ask-on-reach approval.

## Worker notes
- css/detail.css, index.html, src/screen/detail.ts: the row (dim under the cast, `.fran` state when focused), lanes now walk actions, cast, franchise, trailers; with a franchise the trailers sit under it.
- src/data/franchise.ts: new; load (cached daily), byDate (index tie-break), ask (searches released parts only when the row is reached).
- src/api/tmdb.ts, src/data/art.ts, src/data/cached.ts, types/plex.d.ts: collection in facts (isComplete refetches old entries), `tmdb.collection`, `cached.franchise`.
- dev/mock-tmdb.js, dev/smoke/detail.js, test/art.test.ts, test/tmdb.test.ts: mock Saltwater Saga, smoke step with zero/non-zero control, unit tests.
- Interpretation: size, ring and white year follow focus; "You are here" stays on the open film.
- OK on a part reuses onOpenTitle (app.ts is not in files:), so Back returns to the page at the buttons, not the row.

## Graph writes proposed
- Pattern: `crew gate` resets HEAD; commit before it, and check `git log` after, a `--amend` once folded work into the merge commit. Format with `oxfmt` only, never prettier.
