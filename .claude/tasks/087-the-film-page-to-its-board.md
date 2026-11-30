---
id: 087
slug: the-film-page-to-its-board
status: approved
branch: crew/087-the-film-page-to-its-board
model: opus
env: laptop
rounds: 0
work: v2-pages
files:
  - src/screen/detail.ts
  - src/screen/pages.ts
  - index.html
  - css/detail.css
  - css/base.css
  - css/v2.css
  - src/view/glyphs.ts
  - src/view/legend.ts
  - src/view/person.ts
  - src/data/art.ts
  - src/api/tmdb.ts
  - types/plex.d.ts
  - src/app.ts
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
---

# The film page is the MovieDetail board: hero, Resume and icon buttons, legend, cast and trailers

## Goal
OK on a film opens `designs/v2/MovieDetail.dc.html` (states `buttons` and `cast`): eyebrow "Resume · 48 min
left", the 92px title, service logo and name, meta and an "Ends HH:MM" pill, synopsis, the legend (OK Resume,
yellow Add to list, red Mark watched, blue Trailer), a Resume button with small icon buttons (Play from start,
Server, Audio), the cast row with the actor swap, and Trailers and extras.

## Why now
Stuart, 2026-11-30: "continue with the rest of the redesign, matching the designs as close as possible"; "yes
these all seem good" to the recommendations.

## Existing work
After 086 (legend column, tab bar on this page). Base `feat/v2`.

## Background (scout, 2026-11-30)
- The page is v1: `src/screen/detail.ts` actions Play, From start, Trailer, Quality, Source, Audio, Subtitles,
  Remove as 88px round buttons with captions (`detail.ts:609`); `css/detail.css` has no v2 tokens; `#dt-kicker`,
  tagline, names and crew lines and `#dt-art` the board lacks.
- Reuse: `castNodes` (`detail.ts:949`), `openPerson` (:999), `resumeActor` (:978), `closePerson` (:1041) — the
  actor swap exists; `extraCard` (:709) is 320×180 already; `openSource` (:642), `openAudio`; `play` (:530),
  `start` (:542), `resumeAt()` (:480); trailer action (:553-570); `art.factsFor(item)` (facts with
  `service.logo`, runtime, rating); `scrobble`/`unscrobble` (`src/api/plex/library.ts:140,151`) for Mark watched.
- `art.facts` (`art.ts:80`) keeps only the trailer key of `videos`; keep the list (`facts.videos`) for the
  Trailers and extras row.
- Smoke reads this page by position and text: `.dt-act-cap[4]` (`detail.js:430`), the Play caption "checking"
  (`detail.js:120,234`, and `openTitle` in `dev/smoke.js:1083` — change the helper first or every area times
  out at 15 s).

## Board values
`MovieDetail.dc.html` (worker: measure each by rect and add any not listed):
- Eyebrow left 96, top 150, 24px/600, 3px tracking, accent. Title Space Grotesk 700 92px, uppercase, -1px,
  top 158. Service 44px radius-12 box + name 26px/600. Meta 28px; "Ends HH:MM" pill 22px/600, 1px accent
  border, radius 999, padding 4px 16px. Synopsis 28px/1.4, width 860.
- Resume 248×76, radius 26, padding 0 28px, play icon 32, "Resume" 30px/600 + time 20px at .6, 14 apart, top
  470. Icon buttons 60×60, radius 20, icon 28, glass, 32 apart. Focus: `0 0 0 3px rgba(255,255,255,.95)`.
- `cast` state: heading 36px at top 520; row top 596; columns 230, 48 apart; disc 190 (focused 220) with
  `0 10px 24px` shadow; name 28px/600; role 22px .55. `buttons` state: heading 30px, row top 644, columns 190,
  disc 140, no role, all at .6.
- Trailers and extras: label 30px; cards 320×180, radius 14, 32 apart; label/row at top 900/946 in `buttons`
  and 920/966 in `cast`.

## Differs from board, because
- Real titles, times and people; the board's are placeholder.
- Quality and Subtitles leave this page for the player's menu, and Remove from Continue watching moves to a hold
  of the poster — Stuart, 2026-11-30.
- No play-cost caption; the guard warns on OK — Stuart, 2026-11-30.

## Approach
1. Rebuild `#detail` markup and `css/detail.css` to the board values; remove the kicker, tagline, names, crew
   lines and `#dt-art` (Stuart: remove what the board does not draw).
2. Buttons: Resume (or Play when nothing to resume) → `play`; Play from start → `start`, only when
   `resumeAt()`; Server → `openSource` (the modal becomes 089's); Audio → `openAudio`. No captions.
3. Legend via `legend(host, …, {column: true})`: OK Resume; yellow toasts "Lists are coming"; red marks watched
   (`scrobble`, or `unscrobble` when watched); blue plays the trailer.
4. Cast: the two states, reusing the actor swap.
5. Trailers and extras: TMDB `facts.videos` (trailers and teasers, YouTube) first, then the held copy's Plex
   extras; works for unheld titles.
6. `glyphs.ts`: resume, restart, server and audio icons in the board's stroke.
7. Update `dev/smoke.js` `openTitle`/`actionRow`/`pressButton` first, then the areas.

## Out of scope
- The franchise row (088) and the server modal (089).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] The film page matches MovieDetail in both states (smoke, positive values).
- [ ] Resume, Play from start, Server and Audio work; red marks watched and back; blue plays a trailer; yellow toasts (smoke).
- [ ] Trailers and extras show TMDB videos, and Plex extras when held (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/087-the-film-page-to-its-board.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
