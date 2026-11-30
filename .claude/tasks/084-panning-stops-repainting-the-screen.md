---
id: 084
slug: panning-stops-repainting-the-screen
status: done
branch: crew/084-panning-stops-repainting-the-screen
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: a98cc8bf0501e6739feb596725a8ddd5e3f2ca3a
gateAt: 2026-11-30T12:20:01.217Z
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

- Round 1 (a98cc8b): **PASS**. Advice only: the settled offer now re-renders, which is cheap and is what
  re-arms the walk for the page the focus rests on; kept.

## Worker notes

Measured on the laptop (headless Chromium, 1920×1080, CDP trace: `Paint` events by owning node, `Animation` starts),
Home row 1, 8 Rights at 60 ms. Scripts: scratchpad `trace.js`, `menu*.js`, `ctl.js`.

- **Before:** 42 animations started per burst; 5 per key were the masthead children (`mh-row`, `mh-title`,
  `mh-info`, `mh-desc`, `mh-cast`), restarted on every title change and each promoted to its own layer for the
  run. `--hold` was written on `#masthead` every key (12 style writes in 12 keys, smoke).
  `#document` (the root layer) repainted once per key.
- **After:** 7 per burst, all tile/ring/strip; no masthead animation during the pan, one on rest. `#masthead` is
  now its own layer (`will-change: opacity`), and its text repaints are attributed to it, not the root.
  `#masthead`/`#bg` style writes during the pan: 0.
- **Still repainting per key:** `#document` repaints once per key with the masthead hidden too, so it is the rail
  (tiles), not the hero. Out of scope here; worth a look if the B8 number does not come down enough.
- Headless has no GPU raster and the mock serves SVG art, so the 60 → 24 ms question is the B8's to answer.

Per file:
- `src/view/masthead.ts` — no `--hold` write; a new title adds `.wait` (text hidden, no animation), and the
  existing rest timer (`heroHold()`) adds `.fade` once. The rest also applies the drift.
- `css/browse.css` — `.wait`/`.fade` replace `.fa`/`.fb` and the `--hold` delay.
- `css/v2.css` — `#masthead` gets `will-change: opacity`, and `.nowc` turns it off with the rest.
- `src/core/ui.ts` — `setDrift` only records; `applyDrift` writes `--f`/`--r` on `#bg`, skipping a repeat.
- `src/view/menubar.ts` — `settling()`: a settle is pending.
- `src/screen/browse.ts` (net zero, 1547) — the merge walk and the Discovery resolve check `settling()` when they
  fire; a settled offer re-renders so they are armed again for the page it rests on. `generationGuard` lost two
  lines to pay for it.
- `dev/smoke/shell.js` — two steps, and the old fade count is now 4 class changes (wait on the key, fade on rest).

**The menu: not reproduced on the laptop.** With pages kept (fresh and stale), at 60 ms gaps, and with the CPU
throttled 15×, a walk asked the servers for posters only — never `/all`, `/genre`, `onDeck` or `hubs/promoted`.
The path that can do it: an unsettled offer restores a kept page and renders, which arms the merge walk (150 ms)
and the Discovery resolve; the next arrow lands on a non-page tile and renders nothing, so those timers fire
against the restored page while the focus is elsewhere. That is closed. A second possibility I cannot rule out
from here: on the B8 a long frame may delay the next key past the 150 ms settle, so the settle fires mid-walk and
loads legitimately as far as the app can tell. The new smoke step passes on the base branch as well — it guards
the behaviour, it does not reproduce the B8 report. The B8 measurement decides.

Smoke clock: the shell area runs with a page clock months behind the one that stamped kept pages, so
`h.AGE_PAGES` (+3 min) cannot make Home stale there. The menu step reloads and uses a never-loaded Collections as
its control instead.

When `hero` is `off`, the rest is 0 ms, so the text fade and the drift follow every key, as the fade did before.

## Graph writes proposed

- Pattern: on Chromium 53, restarting a CSS animation per key (alternating classes) on text over full-screen
  layers is a per-key repaint even when the animation is only opacity; hide on the key, animate once on rest.
- Pattern: a debounced timer armed by a render during an unsettled menu offer fires after the focus has left that
  page; any timer that asks a server should check the menu is not mid-walk when it fires.
- Gotcha: the smoke's shell area runs on a page clock far behind kept pages' `loadedAt`; `AGE_PAGES` does not
  make a page stale there.
