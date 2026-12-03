---
id: 122
slug: a-show-never-wears-a-films-picture
status: done
branch: crew/122-a-show-never-wears-a-films-picture
model: sonnet
env: laptop
rounds: 2
work: v2-page-component
files:
  - src/data/art.ts
  - src/rules/library.ts
  - src/view/rail.ts
  - src/view/hero.ts
  - src/data/discovery.ts
  - src/screen/browse.ts
  - src/screen/detail.ts
  - src/screen/showpage.ts
  - dev/mock-tmdb.js
  - dev/mock-plex.js
  - dev/library.js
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
gateSha: cb0a504b9cdd4ecc76002e070d86b06809ad35d7
gateAt: 2026-12-03T17:22:43.806Z
---

# A show never wears a film's picture: art keys shows apart from films

## Goal
A show's tile, hero picture and facts are the show's own, never a film's that shares its TMDB number.

## Why now
Stuart, 2026-12-03, on the TV: "I'm getting some incorrect tile images and hero images for titles".

## Existing work
After 095 (shares hero.ts and browse.ts). Before 121. Base `feat/v2`.

## Background (scout, 2026-12-03)
- `tmdbId()` (`src/rules/library.ts:3`) returns the bare number for a Plex show (its Guid is `tmdb://<tv id>`).
  `idOf` (`src/data/art.ts:142`) excludes only episodes, so `warm(show)` (art.ts:189; called from `view/hero.ts:85` and
  `screen/detail.ts:190`) runs `lookUp(bareId)` (art.ts:236) → `details(id)` → `/movie/<id>` (`api/tmdb.ts:222-224`) —
  a different title whenever a film has that number. The answer is stored in `held[bareId]` (art.ts:254) and in IndexedDB
  `cached.art` under the same bare key (art.ts:238-241), so `picked()` (art.ts:147) hands the film's picture and text to
  `tile()`, `heldHero()`, `hero()` and `factsFor()` for the show.
- `series()` (art.ts:262-264), `credit()` (:276), `discovery.keyOf` (discovery.ts:34) and `data/kids.ts:20-22` already
  use `tv/<id>`; `showpage.ts:529` strips a `tv/` it never gets.
- `onReady` subscribers compare `tmdbId(item)` to the key: `view/rail.ts:200`, `view/hero.ts:185`.
- Discovery entries are already `tmdb://tv/<id>`; unchecked: whether `askServers` (discovery.ts:46-55) compares a
  `tv/`-prefixed entry id with a show's bare `tmdbId(hit)` — if so a held show is never matched.

## Reported titles (Stuart, 2026-12-03)
"bluey was wrong and cat in the hat wrong hero". Bluey is a show and fits the cause above. The Cat in the Hat may be
the 2003 film or the *Knows a Lot About That* series: check both against the mock and the real lookup path (which TMDB
kind and id each resolves to) and say in Worker notes whether the fix covers it. If a film is still wrong, name the
second cause (title/year match, remake) in Worker notes rather than widening this task.

## Approach
1. One exported `art.keyOf(item)`: `tv/<id>` for a show (a bare id from a show's Guid), the bare id for a film; `idOf`,
   `rail.ts:200` and `hero.ts:185` use it; lookups for a `tv/` key ask `/tv/<id>`.
2. Old bare-keyed IndexedDB `art:` entries for shows are left (they now serve films only); no migration.
3. Check and fix `askServers`' show comparison so a `tv/` entry matches a show's bare Guid id.
4. Check 108's `paintSaved`/`overSaved` swap resets every recycled tile (no stale `_idx`).
5. Unit: a film and a show sharing a number get different keys, lookups and pictures. Smoke: the mock gets a film and a
   show with the same TMDB number and different art; the show's tile and hero show the show's picture (fails on the old
   code).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] A show and a film sharing a TMDB number each show their own tile, hero and facts (unit + smoke, failing on the old code).
- [ ] Worker notes say what Bluey and The Cat in the Hat resolved to before and after.
- [ ] A held show is matched from a TMDB TV row (smoke, or Worker notes show it already was).
- [ ] the gate passes (`crew gate .claude/tasks/122-a-show-never-wears-a-films-picture.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
- Round 1: CHANGES (Worker notes missing). Round 2: PASS.

## Worker notes
- Commit cb0a504: `art.keyOf` (`tv/<id>` for a Plex show, bare for a film, idempotent for discovery's `tv/` ids); `idOf`, `rail.ts` repaint and `hero.ts` onReady use it, so `lookUp` asks `/tv/<id>` for a show. Mock: a show's TMDB pictures live under id+5000000 so a shared number is told apart by file.
- Smoke step "a show and a film sharing a TMDB number wear their own pictures" (show area) fails on the parent: show tile came back as `/poster/1000/0.svg`, the film's. Unit: `keyOf` test; the lookup route (`tv/` to `/tv/<id>`) is covered by that smoke step, not a separate unit.
- Held show from a TMDB TV row: already matched. `askServers` is called with `item._tmdb.id` (bare) and compares it to a show's bare `tmdbId(hit)`; `tv/` only enters the cache key. No change, no new smoke.
- Bluey / The Cat in the Hat: real TMDB is not reachable here (no key), so the ids were not measured. Bluey is a Plex show with a bare tv id: before, it was looked up as `/movie/<tv id>` (some unrelated film or nothing); after, `/tv/<tv id>`. The Cat in the Hat: if the library entry is the 2003 film it is a movie guid and this fix does not touch it; if it is the *Knows a Lot About That* series it is fixed as Bluey is. If the film's hero is still wrong, the likely second cause is the Plex guid mapping to a different TMDB film (title/year or remake), which needs the real id to confirm; not widened here.

## Graph writes proposed
