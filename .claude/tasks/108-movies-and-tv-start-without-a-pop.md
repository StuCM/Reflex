---
id: 108
slug: movies-and-tv-start-without-a-pop
status: approved
branch: crew/108-movies-and-tv-start-without-a-pop
model: sonnet
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/data/cached.ts
  - src/view/rail.ts
  - src/view/masthead.ts
  - css/browse.css
  - css/v2.css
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

# Movies and TV draw their saved rows first on a cold start, with nothing popping in

## Goal
Opening Movies or TV with nothing in memory draws the rows saved from last time straight away, then refreshes them
quietly; while anything is a placeholder, every row label, tile and the hero keep their final size, so nothing moves
or pops when the real content lands.

## Why now
Stuart, 2026-12-01: "The cold start causes a delay and a pop of the titles which is not ideal". Review problem 12:
Movies/TV skip the cold-cache paint (browse.ts:1000) and never write `cached.rows`.

## Existing work
After 094 and 107 (rows keyed by id). Base `feat/v2`.

## Approach
1. Movies/TV write their landed rows to `cached.rows` (by page and row id) and paint them first on a cold open.
2. Placeholders reserve the final geometry: row label line height, tile size, hero title box.
3. Smoke, page-side: record the rect of each row label and the hero title at first paint and after the rows land;
   assert no shift (control: today's code shifts).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] A cold open of Movies paints saved rows before any request returns, and no label or title moves when content lands (smoke, with control).
- [ ] the gate passes (`crew gate .claude/tasks/108-movies-and-tv-start-without-a-pop.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
