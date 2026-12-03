---
id: 121
slug: the-hero-picture-is-sharp-and-calm
status: done
branch: crew/121-the-hero-picture-is-sharp-and-calm
model: opus
env: laptop
rounds: 1
work: v2-page-component
files:
  - src/data/art.ts
  - src/view/hero.ts
  - css/browse.css
  - css/hero.css
  - css/base.css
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
gateSha: 81121955681e131ed85f55ed6f5b0b9bfd99dc52
gateAt: 2026-12-03T17:57:58.191Z
---

# The hero picture is sharp, never shows the old one, and fades slowly

## Goal
On the TV the hero picture looks sharp, the previous title's picture never reappears when you change tile, and it fades
out and back in slowly and smoothly.

## Why now
Stuart, 2026-12-03, after testing on the B8: "The image quality is too low now. When you change tile, the old hero
flicks on for a sec before changing to the new one. I think we need a longer smoother fade out and in for the hero".

## Existing work
After 095 (it edits hero.ts and hero.css). Base `feat/v2`. Before 096 and the Kids/Profiles group.

## Background
- `src/data/art.ts:14` `HERO_SIZE = 'w780'`, stretched to 1920×1080 — soft on the panel. 068/067 chose w780 because
  decoding w1280 on every key was the dominant cost; since 093 and 099 the picture loads only on rest and is hidden
  while moving, so w1280's decode no longer sits in the per-key path. No tuning-panel knob (orchestrator, 2026-12-03:
  the panel has no hero size and no free key; Stuart never asked for one). `art.card()` 16:9 cards stay w780.
- 093's fade: `#browse.moving` hides `#hero-art` and both scrims (`css/browse.css:51-63`, `--t-quick` 180 ms out,
  `--t-move` 360 ms back). On rest the wrapper fades back in while its visible layer still holds the previous title's
  picture; the new picture lands in the other layer afterwards — that is the flash Stuart sees.

## Approach
1. Hero picture w1280; `art.card()` keeps w780 (its own constant).
2. On rest: load the new picture into the hidden layer first; only when it has loaded (and been painted once hidden,
   as 068 does for Chromium 53, whose onload is not decode) make it the visible layer and fade the wrapper in. The old
   picture's layer is cleared, so the wrapper can never fade in on it. If the user moves on before it loads, nothing
   shows.
3. Slower, smoother fades on their own tokens: out ~400 ms, in ~700 ms, ease-out; transform/opacity only. Expose both
   in the tuning panel so Stuart can tune them on the TV.
4. Smoke, page-side: during a move then rest, the visible layer's picture is never the previous title's at any frame
   where the wrapper's opacity > 0 (sample with rAF); the picture URL is w1280; control: the old code shows the old URL
   at opacity > 0.
5. The orchestrator re-measures the B8 frame time after merge (it must not regress Home's ~31–34 ms).

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; costly work waits for the focus to rest.
- Any new TMDB or image path must be answered by `dev/mock-tmdb.js`; any new server path by `dev/mock-plex.js`.
- Smoke areas find rows, buttons and labels by position or text; every `dev/smoke*.js` is in `files:` — fix such steps rather than blocking. New smoke areas go in `dev/smoke.js` AREAS.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed. The naming lint bans `def`/`ctx`.
- Board comparison: `npm run dev -- --port <n>` in the worktree serves `/designs/v2/<Board>.dc.html`; read rects at 1920×1080, walking shadowRoots.

## Definition of done
- [ ] No frame shows the previous title's picture while the hero is visible (smoke, page-side, with control on the old code).
- [ ] The hero picture is w1280 by default; fade timings are CSS tokens in `css/base.css`; no hud change (smoke).
- [ ] the gate passes (`crew gate .claude/tasks/121-the-hero-picture-is-sharp-and-calm.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds
- Round 1 (8112195, gate 209/209): **PASS**. Notes, none blocking: detail page backdrop also goes w1280 via `art.hero()` (already flagged); the loosened sections.js cut check is correct; B8 frame time left to the orchestrator.

## Worker notes
- `src/data/art.ts` — `HERO_SIZE` w1280; new `CARD_SIZE` w780 for `card()`, including its fallback (`heldAt`/`backdrop` helpers shared with `heldHero`/`hero`).
- `src/view/hero.ts` — after a move the layers swap (a cut) only once `#hero-art` has faded out (clock from `--t-hero-out`, confirmed on computed opacity), the outgoing layer's `--art` is cleared, and `.moving` comes off a frame later; `clearArt` also settles a frame later. A non-moving swap (Plex art upgraded to TMDB's on the same title) still crossfades.
- `css/base.css` — `--t-hero-out` 400ms, `--t-hero-in` 700ms. No hud change (spec amended by the orchestrator).
- `css/browse.css` — wrapper and scrims fade in on `--t-hero-in` ease-out, out on `--t-hero-out` ease-out; layers have no transition while `.moving`; `#browse.menu` keeps `--t-move` so the menu still dims the picture at the UI's pace (otherwise shell's menu step read the picture at 0.15 after 400ms).
- `dev/smoke/browse.js` — new step "the hero never fades back in on the previous title's picture": page-side rAF sampler of wrapper opacity and every drawn layer's picture; after the wrapper's lowest frame no frame may draw the old picture at opacity > 0; positive checks: ≥60 frames, wrapper reaches ≤0.05, last frame fully back on the new picture, the new picture is w1280. **Control: run against the parent's src/css (e1bb827) it FAILS** — "20 frames show the previous picture as the hero returns, at 0.17 0.48 … 1.00".
- `dev/smoke/sections.js` — the two-frame step now expects w1280 and accepts a lit layer at opacity 1 only behind a wrapper at 0 (a cut); `dev/smoke/shell.js` — held picture expectation w1280.
- Spec: Approach 3 still says "Expose both in the tuning panel"; the orchestrator's amendment (and DoD) say no hud change — followed the amendment.
- Not proved here: the B8 frame time (orchestrator re-measures). `art.hero()` is also the detail page's backdrop (`src/screen/detail.ts:639`), so that goes w1280 too. While the wrapper is `visibility: hidden` the hidden layer is not actually painted before it shows, as before this task — the two-frame decode only helps a same-title crossfade.

## Graph writes proposed
- Pattern: a class that changes both a wrapper's transition and its children's in the same frame lets the children take their *after* style's transition — swap the children while the wrapper still holds `transition: none` on them, and lift the wrapper's class a frame later (`hero.ts` `fade`).
- Pattern: a CSS duration token read in JS must parse its unit — the build minifies `400ms` to `.4s` (already true of `--t-move` in sections.js).
