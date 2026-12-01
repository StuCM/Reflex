---
id: 109
slug: the-smoke-stops-flaking
status: approved
branch: crew/109-the-smoke-stops-flaking
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - dev/smoke.js
  - dev/smoke/deck.js
  - dev/smoke/sections.js
  - dev/smoke/shell.js
  - src/screen/browse.ts
  - src/screen/pages.ts
  - src/screen/page.ts
  - src/screen/deckpick.ts
  - src/view/masthead.ts
  - dev/smoke/browse.js
  - dev/smoke/detail.js
  - dev/smoke/devices.js
  - dev/smoke/discovery.js
  - dev/smoke/link.js
  - dev/smoke/movies.js
  - dev/smoke/player.js
  - dev/smoke/recaps.js
  - dev/smoke/search.js
  - dev/smoke/show.js
---

# The smoke suite stops flaking: five steps pass every run

## Goal
`npm run verify` and CI's built smoke pass on every run. Five steps currently fail intermittently and cost a re-run
on most merges; each is made deterministic by fixing the race it exposes (in the step or in the app), not by retries.

## Why now
Stuart, 2026-12-01: "send an agent to fix the ci". After the lock-file fix (8d2692b) and the built-bundle palette/noise
fix (32ec2cd), CI on feat/v2 is red only on these flakes.

## Existing work
Base `feat/v2` (a7fd213). A stopped CI agent's unfinished attempt at the deck step is saved as
`.claude/crew/work/deck-flake-wip.patch` on main (46 lines against `dev/smoke/deck.js`) — read it, reuse what holds.

## The five steps
- `dev/smoke/deck.js:342` "a deck half landing above the focus does not move it" — fails often, also on base.
- `dev/smoke/deck.js:601` "the refreshed deck is what the cache holds" — fails often, also on base.
- `dev/smoke/sections.js:296` "OK on an episode opens its series, at that episode" — fails only in the full run
  (`page.evaluate: Cannot read properties of null (reading 'textContent')`), passes when the area runs alone.
- `dev/smoke/sections.js:640` "the hero is a w780 picture, painted hidden for two frames before it fades in" — full
  run only ("moving focus fetched no backdrop, so this collector sees none").
- `dev/smoke/shell.js:1091` "a pan restarts no fade and writes no #masthead or #bg style until it rests" — timing.

## Approach
1. For each: reproduce (loop the area, or the full run for the order-dependent two), find the race — a wait on the
   wrong condition, state left by an earlier area (kept pages, caches, the 093 `moving` class, the 099 rest-only
   lookups), or a real app bug — and fix the cause. Say the cause per step in Worker notes.
2. Prove it: each step's area 10 runs in a row green, and the full `npm run verify` 3 runs green, and
   `npm run smoke:built` 2 runs green.
3. No added retries and no longer sleeps unless the wait is the real condition and the note says why.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] The five steps pass 10 area runs in a row; `npm run verify` 3/3 and `npm run smoke:built` 2/2 green (logs in Worker notes).
- [ ] Each step's cause is named in Worker notes; no retry wrappers added.
- [ ] the gate passes (`crew gate .claude/tasks/109-the-smoke-stops-flaking.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
