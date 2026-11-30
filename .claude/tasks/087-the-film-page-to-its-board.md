---
id: 087
slug: the-film-page-to-its-board
status: done
branch: crew/087-the-film-page-to-its-board
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: c8f25fbe7c591f78bdfee4374010ecf46abfd45f
gateAt: 2026-11-30T14:30:26.151Z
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

- Round 1 (c8f25fb): **PASS**. Reviewer confirmed the title top of 187 against the board's markup (150 + 29 + 8). Advice, not taken here: Stuart to confirm the three behaviours the board does not draw (trailers-focused lift, Trailer as the unheld page's primary, TMDB cards wearing the backdrop); fold the meta line and Mark watched back into shared helpers when `masthead.ts` and `browse.ts` are in a task's `files:`.

- Orchestrator side by side (MovieDetail.dc.html vs the app, 1920×1080, by rect): eyebrow 96,150; title 96,187 92px/700; synopsis 96,353 860 wide; Cast 96,596 30px/700; Resume 96,470 248×76; icon buttons 376/468/560,478 60×60 — all identical. Resume label 158 vs board 147 and the time 4px lower: the board's own play icon is squashed by flex to 8px wide (declared 32); the app keeps the declared 32px. Accepted as board-forced.

## Worker notes

Per file:
- `src/screen/detail.ts` — rebuilt on the board: eyebrow, service, meta + Ends pill, synopsis, column legend, Resume/Play + Play from start, Server, Audio; colour keys (yellow toast, red scrobble/unscrobble every copy, blue trailer); cast in two states with a sliding track; trailers and extras from `facts.videos` then Plex extras. Quality, Subtitles, Remove, captions, kicker, tagline, names, crew, ratings and `#dt-art` gone; no `browse` import left.
- `index.html`, `css/detail.css` — new markup and stylesheet at the measured board values; `css/base.css` loses the `.dt-act*` halves of the shared button rules (player only now).
- `src/view/glyphs.ts` — the board's four 24-unit icons at stroke 2.2; `trailer` and `source` deleted (no users left).
- `src/data/art.ts`, `types/plex.d.ts`, `test/art.test.ts`, `dev/mock-tmdb.js` — `facts.videos` (YouTube trailers, official first, then teasers); `isComplete` refetches entries cached without it; `PlexItem.viewCount`.
- `src/app.ts` — yellow no longer jumps to Kids from the film page; the page takes it.
- `dev/smoke*.js` — helpers rewritten (`waitForVerdict`, `actionRow`, `detailFace`, `dottedParts`); board steps for both states, colour keys, trailers; areas fixed (browse, deck, discovery, sections, show). The subtitle-from-the-film-page step went with the button.

Where the spec was off or silent:
- **Title top is 187, not 158.** Measured on the board: eyebrow 150 + 29 + 8. Asserted 187.
- Board-measured values added: logo 44 at 96,295; name at 152; meta 28 after the service, pill 28 after the meta, both centred on y 317; synopsis at 353; buttons 60×60 at y 478 (centred on Resume), 92 apart; cast name at 796 / 802, role at 838; Resume's icon-to-words 14.
- The board draws no trailers-focused state. Focusing them lifts the row to where the franchise state puts its row (label 520, cards 566) and fades the buttons and cast. Not a difference from the board — there is nothing to differ from — but say if you want it otherwise.
- The board draws no unheld page: its primary button is Trailer.
- A TMDB clip has no still of its own, so its card wears the film's backdrop; the card's title sits on the board's bottom gradient (real titles).
- The focused cast face is 220 by `scale(1.1579)`, no ring — the spec names only the size.
- The meta line is written in detail.ts rather than reusing masthead's `boardMeta`, and Mark watched repeats browse's `setWatched`: neither is exported and neither file is in `files:`.
- `data-verdict` on the primary button is read by the smoke only; it replaced the caption every area waited on.

## Graph writes proposed

- Pattern: refilling an inner container (`#dt-cast-track`) instead of its parent leaves anything appended to the parent alive across a reopen — the actor panel survived a page reopen until `paintSkeleton` refilled `#dt-cast` with just the track.
- Pattern: a "focused N px" board value on a disc is met with `transform: scale()`, which `getBoundingClientRect` reports, so it stays a transform-only change on the panel.
