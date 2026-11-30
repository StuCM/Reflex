---
id: 090
slug: the-series-page-to-its-board
status: done
branch: crew/090-the-series-page-to-its-board
model: opus
env: laptop
rounds: 1
work: v2-pages
files:
  - src/screen/showpage.ts
  - index.html
  - css/show.css
  - css/v2.css
  - css/base.css
  - src/view/legend.ts
  - src/view/glyphs.ts
  - src/data/art.ts
  - src/data/shows.ts
  - types/plex.d.ts
  - src/app.ts
  - dev/mock-tmdb.js
  - dev/mock-plex.js
  - test/art.test.ts
  - test/shows.test.ts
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
gateSha: ffb946571b829faed6fbdb509ab90bccc032f2f3
gateAt: 2026-11-30T18:36:27.599Z
---

# The series page is the Series board: hero, season bar, episode cards and legend

## Goal
A show opens as `designs/v2/Series.dc.html` (states resume, season, many): the hero for the focused episode or
season, the season bar, episode cards with ticks, progress and hidden titles, and the legend.

## Why now
Stuart, 2026-11-30: match the designs; recommendations approved.

## Existing work
After 086. Base `feat/v2`.

## Background (scout, 2026-11-30)
- `src/screen/showpage.ts` is v1's "6d" layout: margin 64, title 54px/300, `.chip` season bar (shared base CSS,
  `css/base.css:151` — use a new class), episode cards 472×266 stride 508 (`CARD_STRIDE` :46), text plates,
  verdict badge and `#sh-chips`.
- Data already present: season `summary`, `leafCount`, episode `viewOffset`, `viewCount`, `contentRating`
  (:114). TMDB `tv/{id}` carries `status` and `last_air_date` — add to facts for "Returning/Ended" and "New
  season".
- `loadEpisodes` (:624) asks every server's `children()` on each ← →: add a settle (as `scheduleCheck`, 300 ms).
- The guard (`guard.check` :586) and the hold menu (`createHold` :722-760) stay; the verdict chips and badge go.

## Board values
`Series.dc.html` (worker: measure and add any not listed): margin 96; eyebrow 24px/600 3px accent, top 150; title
Space Grotesk 700 92px uppercase -1px; meta: service 44px box + name 26px/600, line 28px .78, tag pill 1px accent
22px/600 padding 4px 16px; synopsis 28px/1.4 width 860 .88. Season bar top 520, Space Grotesk 600: few — "Season
N" 32px, active 40px, 4px accent underline; many — bare numbers 30px, active 40px, 3px underline, "Season" prefix
26px .6, 36 apart; inactive .42; counter "4 of 10" right 26px; season focus adds ‹ › 30px. Episodes top 590, 32
apart, 380×214 (focused 440×248), radius 14, ring `0 0 0 3px rgba(255,255,255,.95), 0 20px 50px
rgba(0,0,0,.55)`, rest shadow `0 10px 24px rgba(0,0,0,.35)`; number 46px Space Grotesk 700 at left 18, bottom 10;
watched tick disc 40px top 12 right 12; progress 6px white on .3; hidden overlay .62 dark; title 28px/600 (white
focused, .72 others, margin-top 14), sub 22px .55 (accent for "N min left"); hidden reads "Episode N" / "Hidden
until watched". Legend column at right 96, top 190 (OK Resume, yellow, red, blue). In the resume, season and many states a dimmed
Cast peek: "Cast" 30px/700 at top 920, .6, then 150px circles 40 apart at top 966 (`Series.dc.html:104-112`).

## Differs from board, because
- Real shows and stills; the board's are placeholder art.
- The hold menu stays (not drawn) — Stuart, 2026-11-30.

## Approach
1. Rebuild `#show` markup and `css/show.css` to the values; new season-bar class, not `.chip`.
2. Hero follows focus: an episode (eyebrow "Season S · Episode E · Resume", title, "<title> · N min", tag, its
   synopsis) or a season in the bar ("Season N · K episodes", "<year> · <cert> · Returning|Ended", OK Open
   season).
3. Hide titles of unwatched episodes after the next one (a constant now, on; Settings later — Stuart).
4. Legend: OK Resume; red marks the focused episode watched (`scrobble`/`unscrobble`); yellow toasts "Lists are
   coming"; blue opens the recap (092 builds it; until then nothing).
5. Facts gain `status` and `lastAirDate`; settle the season change.

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] The show page matches Series in its resume, season and many states (smoke, positive values).
- [ ] The dimmed Cast peek row shows under the episodes in the resume, season and many states (smoke).
- [ ] Unwatched titles after the next are hidden; red marks watched and back (smoke).
- [ ] Changing season asks the servers once per settled season, not per key (smoke, with control).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask. The reviewer refuses any entry with neither reason, and opens the board beside the app at 1920×1080.
- [ ] the gate passes (`crew gate .claude/tasks/090-the-series-page-to-its-board.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
- Round 1 (ffb9465): **PASS**. Reviewer re-ran the show smoke (29/29) and read the screenshots against
  Series.dc.html; accepted the season-hero line following the board's many state, 90 days for "New season",
  six seasons as the few/many cut and nine faces. Advice, not taken: `HIDE_TITLES` and `NEW_SEASON_DAYS` move
  to config when Settings owns them; note that with no TMDB key the season line says "N seasons" with no pill.

## Worker notes
What changed, per file:
- `src/screen/showpage.ts` — hero follows focus (episode or season), season bar few/many with ‹ › in the
  season zone, 380/440 cards with tick, progress, veil and hidden titles, legend (OK, yellow toast, red
  scrobble/unscrobble, blue drawn only), cast peek of up to nine faces, season change settles 300 ms. Verdict
  badge and chips gone; the verdict now rides on the card as `data-verdict`, which the smoke waits on before OK.
- `index.html`, `css/show.css` — `#show` rebuilt to the board's values; `#sh-art`, `#sh-shade`, `#sh-chips`
  and `#sh-hint` gone (the board has none). Recaps strip left as it was for 092.
- `css/base.css` — `.chip` and `.badge` deleted: nothing uses them now.
- `src/data/art.ts`, `types/plex.d.ts` — facts gain `status` and `lastAirDate` (in `isComplete`, so old cache
  entries refetch); `art.series(item)` replaces `castIds` and hands the page the show's whole facts.
- `src/data/shows.ts` — `hidden(list, laterSeason)`, pure, unit tested in `test/shows.test.ts`.
- `src/view/glyphs.ts` — tick and the two chevrons at the board's stroke weights.
- `dev/mock-tmdb.js` — tv details carry status and last air date (even ids returning, aired last month).
- `dev/mock-plex.js` — a season's children carry the deck's resume point, with the episodes before it watched.
- `dev/smoke/show.js` — board steps for resume, season and many (rects and computed styles), cast peek in all
  three, hidden titles, red and back, and the settle count with a non-zero control; old 6d steps moved to the
  new geometry; the header-chips step removed with the chips. `dev/smoke.js`, `dev/smoke/sections.js` — the
  season bar's new class and the verdict attribute.

Choices the spec left open (flagging for review rather than blocking):
- **"New season" threshold**: a returning show whose TMDB `last_air_date` is within 90 days (`NEW_SEASON_DAYS`).
- **Season hero line**: the spec says "<year> · <cert> · Returning|Ended"; the board's many state reads
  "2017 · 12 · 14 seasons" with the pill "Ended". Implemented to match the board in all three states: returning
  → "Returning" in the line, ended (or unknown) → "N seasons" in the line and "Ended" in the pill.
- **Few vs many**: more than six seasons is many (`MANY_SEASONS`); the board shows 3 and 14.
- **Hidden titles' synopsis**: a hidden episode's hero shows no synopsis and its hold menu heads "Episode N".
- **Cast peek**: up to nine faces (the board's count); faces only, names and roles stay in the DOM hidden for 091.
- Board measured with the dev server at 1920×1080: season item heights 61 (few) / 60 (many), counter top 535,
  arrow top 536, card sub 2px under its title — these are asserted too.

## Graph writes proposed
- Pattern (Reflex smoke): `pkill -f "<pattern>"` from the Bash tool kills the calling shell whenever the
  pattern also appears in that command line — it silently killed a `crew gate` run here (exit 144). Kill by PID.
- Pattern (Reflex crew): agent scratchpads are shared across task sessions; an old `gate.log` there can look
  like this run's output. Name logs per task.
- Decision (series page): the season hero follows the board — "Returning" in the line, an ended or unknown
  show counts its seasons in the line and wears "Ended" as the pill; "New season" is a returning show that
  aired within 90 days.
