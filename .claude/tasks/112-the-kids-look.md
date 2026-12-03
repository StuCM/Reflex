---
id: 112
slug: the-kids-look
status: approved
branch: crew/112-the-kids-look
model: opus
env: laptop
rounds: 0
work: v2-kids-profiles
files:
  - src/pages/kids.json
  - src/core/pagedefs.ts
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/view/kids.ts
  - src/view/rail.ts
  - src/data/rowsources.ts
  - src/data/kids.ts
  - index.html
  - css/kids.css
  - css/base.css
  - css/fonts/Fredoka-500.woff2
  - css/fonts/Fredoka-600.woff2
  - css/fonts/LICENSE-Fredoka.txt
  - src/core/config.ts
  - dev/mock-tmdb.js
  - dev/mock-plex.js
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

# Kids looks like its boards: the Sunny world, the greeting, the tabs and the Keep watching cards

## Goal
Kids is drawn as `designs/v2/Kids.dc.html` (state watch): the Sunny background with its shapes, the Fredoka greeting
"Hello <names>!", Watch / Collections pill tabs, "Keep watching" as 16:9 cards with progress and "Episode N · M min
left", and "New this week" — recent releases the servers hold, newest first, within the age limit — with "New and
coming" (cinemas) kept as its own row. Collections shows a placeholder until 114.

## Why now
Stuart, 2026-12-03: "the kids sections is quite important"; decisions "happy with the suggestions" (2026-12-03). Scout report recorded in the session; boards `designs/v2/Kids*.dc.html`, approved by Stuart 2026-11-16 ("I'm happy with the kids page"). Decisions: New this week is a new row of recent held releases; Fredoka is bundled (woff2 + OFL), never
fetched; Kids keeps its own yellow accent, not the profile's.

## Existing work
After 096 and 110. Base `feat/v2`.

## Background (scout)
- Today Kids is the generic browse page (dark ground, big hero, uppercase labels, posters). Fredoka is not in the repo
  (`css/fonts` has Inter and Space Grotesk; `@font-face` at `css/base.css:76`).
- Names and greeting come from Kids settings (113); until then a stored default ("Hello there!").
- Profiles write `--ac` on `:root`; Kids must scope its own `--kids-ac: #FFD66B`.

## Board values
- Background Sunny: radial `rgba(255,140,90,.72)` at 85% 12%, `rgba(60,170,200,.58)` at 6% 100%, `rgba(255,214,107,.14)`
  at 55% 55%, base `#1D1646`. Shapes at 7-8% white: 220px yellow-10% circle right 150/top 520; 120px ring 14px border
  right 420/top 830; stars 150px right 60/top 860 and 90px left 1180/top 150 (`-webkit-clip-path`).
- Greeting Fredoka 600 64px `#FFD66B` at x96 y105. Tabs y204, 58 high, radius 29, Fredoka 28/600, 16 apart; active
  fill .2 border .34 white text; inactive transparent border .26 text .65.
- "Keep watching" Fredoka 32 at y302; cards 380×214 radius 22, 36 apart, top 352; bottom gradient 40%; 8px progress in
  `#FFD66B`; title Inter 28/600 at y578; sub Inter 22 at .65; focus `0 0 0 3px rgba(255,255,255,.95)` + drop shadow;
  rest `0 10px 24px rgba(0,0,0,.35)`.
- "New this week" Fredoka 32 at y690, row at .7; posters 176×264 radius 22, 36 apart, y742.

## Differs from board, because
- Collections tab content arrives in 114 (placeholder until then).
- The board's menu has no icons; the app's menu tiles do (menu-wide, 081) — not Kids-specific.

## Approach
1. Fonts: add Fredoka 500/600 woff2 and its OFL licence to `css/fonts`; `@font-face` in `css/base.css`.
2. `src/pages/kids.json` gains `look: 'kids'`, the Keep watching (wide/card tile) and New this week rows; `css/kids.css`
   draws the ground, shapes, greeting and tabs; `src/view/kids.ts` the greeting and tabs.
3. The rail gets a `card` tile (380×214) from the same pool; New this week is a TMDB discover of recent releases with the
   kids filter and the certificate ceiling, newest first.
4. Smoke: Kids board values by rect/style; tabs switch on Left/Right at the tab row; Down enters content.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] Kids matches the Kids (watch) board (smoke, board values); Fredoka is served locally, no font request leaves the machine (smoke).
- [ ] Every value under **Board values** is asserted in the smoke by rect or computed style. Every difference is under **Differs from board, because**, with Stuart's call or what the board itself forces as the reason. A worker may not add its own; if something cannot match, stop and ask.
- [ ] the gate passes (`crew gate .claude/tasks/112-the-kids-look.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
