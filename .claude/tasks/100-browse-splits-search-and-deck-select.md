---
id: 100
slug: browse-splits-search-and-deck-select
status: review
branch: crew/100-browse-splits-search-and-deck-select
model: sonnet
env: laptop
rounds: 1
work: v2-page-component
files:
  - src/screen/browse.ts
  - src/screen/search.ts
  - src/screen/deckpick.ts
  - src/app.ts
  - eslint.config.mjs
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
gateSha: 1c4ec271d42c4f8ea40495eae48789d625adda40
gateAt: 2026-12-01T10:32:37.397Z
---

# browse.ts splits out search and Continue watching select mode, with no change in behaviour

## Goal
`browse.ts` loses search and the deck select/clear mode to two modules of their own, so the page restructure has
room to work. Nothing visible changes.

## Why now
`docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01. Problem 1: `browse.ts` is 1547 lines against a 1548 `max-lines`; every task after it would
spend effort shaving lines instead of moving responsibilities out.

## Existing work
Base `feat/v2`. First of the restructure.

## Background (review)
- Search: `browse.ts:1294-1395` (`openSearch`, `runSearch` :1321, `clearResults` :1371, `searchQuery`,
  `savedRows`).
- Deck select/clear: `browse.ts:347-600` (`picking`, `askThen`, `clearAll`, `markPicks`, `dropFromDeck` :494);
  `picking` gates up/down at :1510, :1517 and is cleared in `reset` (:705).
- Keys reach browse through its own chain (:1487): okHold → menu → sidebar → menubar → arrows.

## Approach
1. `src/screen/search.ts` and `src/screen/deckpick.ts` own their state and expose small functions browse calls
   (`search.open/active/key`, `deckpick.start/active/key/reset`). Browse keeps calling them where it called the code
   before; no new behaviour.
2. Layer rules: both are `screen/`; add them to `eslint.config.mjs` LAYERS if the table lists files.
3. `browse.ts` ends well under the limit (target ≤ 1150 lines).

## Out of scope
- Any change in what search or select mode does.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] Search and deck select live in their own modules; browse.ts is ≤ 1150 lines (wc).
- [ ] Every existing smoke step passes unchanged (positive control that nothing moved).
- [ ] the gate passes (`crew gate .claude/tasks/100-browse-splits-search-and-deck-select.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

Round 1: PASS. No findings.

## Worker notes

- src/screen/search.ts (new): search state, input handler, results page; browse supplies rows/show/render/guard.
- src/screen/deckpick.ts (new): select mode, confirm and clear, plus the film hold menu and setWatched (moved to reach 1150 lines).
- src/screen/browse.ts: 1547 -> 1148 lines; calls both modules.
- src/app.ts: search.key replaces browse.searchKey.
- eslint.config.mjs untouched: LAYERS is per directory. No smoke file changed; 200/200 passed.
- oxlint no-shadow forced exports named parkedRows and rowAt.

## Graph writes proposed
