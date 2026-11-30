---
id: 093
slug: the-hero-picture-steps-aside-while-moving
status: done
branch: crew/093-the-hero-picture-steps-aside-while-moving
model: sonnet
env: laptop
rounds: 1
work: v2-pages
files:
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
gate: pass
gateSha: 82b4f9545185fabe893588f4413ee4b951e08630
gateAt: 2026-11-30T15:33:58.019Z
---

# The hero picture fades out while the focus moves and back in when it rests

## Goal
On the browse pages the hero's backdrop picture is gone while you move along or between rows, and fades back in
for the title you stop on. Nothing else about the hero changes.

## Why now
Stuart, 2026-11-30: "lets have the hero fade in and out". Measured on the B8 after 084: with the picture hidden,
Home row 1 runs ~26 ms a frame (p50 16.7) against 42–57 ms with it; hiding the scrims or glows saves only a few ms,
and drawing the picture smaller or without its own layer made no difference. The composited full-screen picture
under a sliding row is the cost.

## Existing work
After 084 (rest timer, `.wait`/`.fade` on the masthead text, two fixed picture layers). Base `feat/v2`.

## Background
- `src/view/masthead.ts`: `showFacts` waits `heroHold()` (150 ms, `hud.ts`) before `paintArt`, which loads the
  next picture into `#hero-art-a`/`#hero-art-b` (`.hero-layer`, `will-change: opacity`) and swaps by opacity.
  084's `render()` hides the text with `.wait` per key and fades it in on rest with `.fade`.
- `css/browse.css:14-56` `#hero-art`, `.hero-layer`, scrims and their transitions (`--t-move`).

## Approach
1. On the first key of a move, the picture wrapper `#hero-art` goes to opacity 0 (a class, quick fade — the
   UI's `--t-quick`); on rest, after the new picture has loaded into the hidden layer, `#hero-art` fades back to 1
   showing the new picture. If the rest lands on the same title, it simply fades back.
2. While hidden the picture layers stop being composited: `will-change: auto` and `visibility: hidden` once the
   fade-out ends (on `transitionend`), restored before the fade-in — so the GPU does not keep blending a
   transparent full-screen layer.
3. The scrims follow the picture (they exist only to darken it).
4. Smoke, page-side: during 12 Rights at 60 ms `#hero-art` is at opacity 0 and `visibility: hidden` from the
   second key on; after rest it is opacity 1 with the last title's picture; a control at 600 ms gaps sees it
   come back per title.
5. The orchestrator re-measures on the B8 after merge; target: Home row 1 average near today's 26 ms probe.

## Out of scope
- The menu, Movies/TV boards (they draw no picture already? — check: if a board page shows the picture, the same
  rule applies; do not add a picture where none is drawn).

## Constraints that bite here
- `src/screen/browse.ts` is at its 1548-line `max-lines` limit: keep it net-zero; new logic goes in `src/screen/pages.ts` or the page's own module.
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `http://localhost:<n>/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots. Stop the server before you finish.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.

## Definition of done
- [ ] The picture and scrims are hidden and uncomposited while moving, and fade in once on rest (smoke, with control).
- [ ] the gate passes (`crew gate .claude/tasks/093-the-hero-picture-steps-aside-while-moving.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

Round 1: PASS. Class sits on #browse (common ancestor of picture and scrims), not #hero-art.

## Worker notes

- src/view/masthead.ts: `moving` on #browse set with the text's `.wait`, cleared by `settle()` only once at rest (facts landing mid-move also call paintArt).
- css/browse.css: `#browse.moving` hides picture and scrims (opacity 0, visibility after --t-quick), drops will-change on layers.
- dev/smoke/browse.js: step with a 600 ms control; it walks back 15 so later steps keep their focus (they failed otherwise).
- Spec slip: #bg holds only the glows; the hero lives in #browse.

## Graph writes proposed

Pattern: the hero picture is inside #browse, not #bg; a class on #bg silently does nothing to it.
