---
id: 104
slug: a-key-costs-nothing
status: approved
branch: crew/104-a-key-costs-nothing
model: sonnet
env: laptop
rounds: 0
work: v2-page-component
files:
  - dev/smoke/budget.js
  - dev/smoke.js
  - src/core/pagedefs.ts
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

# Every menu page passes a per-key cost check

## Goal
A smoke area walks every page in `menuPages()` and asserts the B8 rules hold while moving: N arrows at 60 ms make no
network request, write nothing on `:root`, create no new elements, and toggle at most the classes a focus move needs.

## Why now
`docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01. Problem 10: the TV performance rules are conventions only; Movies slipped through them
(per-tile TMDB lookups, fixed in 099).

## Existing work
After 094. Base `feat/v2`.

## Approach
1. `dev/smoke/budget.js` registered as an area; page-side collectors registered after the app's own (network via
   `PerformanceObserver`/request hooks, `MutationObserver` on `:root` style and on element count).
2. A control per page: one rest after the sweep must make ≥1 request (the hero facts), so the collector is proven live.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] Every menu page passes; deliberately adding a per-key fetch makes it fail (shown in Worker notes).
- [ ] the gate passes (`crew gate .claude/tasks/104-a-key-costs-nothing.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
