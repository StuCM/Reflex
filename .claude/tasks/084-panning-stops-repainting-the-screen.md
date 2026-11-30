---
id: 084
slug: panning-stops-repainting-the-screen
status: approved
branch: crew/084-panning-stops-repainting-the-screen
model: opus
env: laptop
rounds: 0
work: v2-pages
files:
  - src/view/masthead.ts
  - src/core/ui.ts
  - src/view/hud.ts
  - src/screen/browse.ts
  - src/screen/pages.ts
  - src/view/menubar.ts
  - index.html
  - css/v2.css
  - css/browse.css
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

# Panning stops repainting the screen: the hero's text stops restarting its fade per key, and the menu loads only where it settles

## Goal
Moving along a row on the B8 holds a steady frame: a key press no longer forces the full-screen hero layers to
repaint, and arrowing through the open menu loads nothing until the focus settles on a page tile.

## Why now
Stuart, 2026-11-30, on the TV: "Performance is still not great. Just feels a bit jittery and sluggish."

## Existing work
None. Base `feat/v2`.

## Background
Measured on the B8 by the orchestrator over CDP, 2026-11-30 (scratchpad scripts `pan.mjs`, `trace.mjs`,
`layers.mjs`):
- Key handling is 2–12 ms. A burst of 8 Rights on Home row 1: the GPU thread was busy 2047 ms of 2280 ms; raster
  workers repainted 724 tiles; four 1920×1080 layers were repainted 5–17 times each, and new full-screen layers
  were created per key.
- Hiding `#hero-art` and its scrims (`#hero-scrim-x`, `#hero-scrim-y`): average frame 60 ms → 24 ms.
  Also hiding `.glow`: 22 ms. Turning off the per-key drift (`noshift`) alone cut repainted pixels ~75% but left
  frames ~60 ms. Rows where nothing in the hero changes already run a flat 16.7 ms.
- **The picture is already on rest** (challenger, 2026-11-30): `showFacts` waits `heroHold()` (150 ms,
  `hud.ts:5,28`) before `paintArt`, which preloads into one of two fixed layers (`#hero-art-a`/`#hero-art-b`,
  `index.html:32-34`) and swaps by opacity (`masthead.ts:24-75`). What runs **per key** is `render()`
  (`masthead.ts:142-158`): it writes `--hold` on `#masthead` every call, and on each new title flips `.fa`/`.fb`,
  restarting an opacity animation on every masthead child (`css/browse.css:84-91`) — text drawn over three
  composited 1920×1080 layers (the art and both scrims). That matches "full-screen layers repainted per key" and
  "hiding the art: 60 → 24 ms" without the picture changing. Drift: `setDrift(column, row)` in `src/core/ui.ts:76`
  (only when `body.drift`), called from `src/screen/browse.ts:195` on every render; `css/v2.css:35-46` turns
  `--f`/`--r`/`--gx`/`--gy` into each glow's transform. `hud.ts:7` offers glow `static | page | drift`.
- Menu: `src/view/menubar.ts:87-93` settles a page after `SETTLE_MS` 150. Yet holding Left at 60 ms gaps with the
  menu open walked Home, Kids, Settings and Servers and fired their loads — Kids' discover rows, `onDeck`,
  `hubs/promoted`, and `library/sections/1/all` and `/genre` crawls (the sidebar's) against servers we do not own.

## Graph context
- "Root custom properties kill B8 panning": per-key custom properties belong on the element they move, never
  `:root`. Even on `#bg`, a per-key custom property change still invalidates paint on Chromium 53 — move the
  drift to rest.
- Stuart chose "gradient shift" in the motion lab, so the drift stays; only its timing changes.

## Approach
1. Measure first, on the laptop with Chromium's paint-flashing/layer tools: which layers repaint on one Right
   press. Then remove the per-key causes: no `--hold` write per key (set it once, or as a class); the text change
   does not restart an animation on every child (fade once on rest, or swap without a fade per key); give the
   masthead text its own composited layer so its changes never invalidate the art and scrim layers.
2. Glow drift: keep it, but apply it on the same rest as the picture (it still costs a full-screen repaint per
   key; measured at ~75% of repainted pixels).
3. The menu: find why fast arrows fire page loads despite the settle (a non-page tile acting on focus, or an
   unsettled offer loading an unseen page) and fix it so a page loads only when the focus settles on it, and the
   sidebar opens only on OK.
4. Smoke (page-side, listeners after the app's own): during 12 Rights at 60 ms there are no style writes to
   `#masthead` or `#bg` custom properties and no animation restarts on masthead children (count
   `animationstart` events — a control at 600 ms gaps sees one per title); during a 60 ms walk across the open
   menu, zero `/library/sections/*/all`, `/genre`, `onDeck` or `hubs/promoted` requests, with a control resting
   on Home asserting ≥1.
5. The orchestrator re-measures on the B8 after merge (average frame on Home row 1 and a Movies row, against
   today's 60 ms); that number is the acceptance, not the smoke alone.

## Out of scope
- Any layout or design change. Profiling on the TV (the orchestrator re-measures after merge, with Stuart's ok).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] No per-key custom-property writes on `#masthead`/`#bg` and no per-key animation restarts (smoke, with control).
- [ ] The glow drift applies on rest only (smoke).
- [ ] Worker notes name what repainted before and after, from the laptop's layer tools.
- [ ] A fast walk across the open menu fires no page loads or sidebar crawls (smoke, with control).
- [ ] the gate passes (`crew gate .claude/tasks/084-panning-stops-repainting-the-screen.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
