---
id: 109
slug: the-smoke-stops-flaking
status: done
branch: crew/109-the-smoke-stops-flaking
model: opus
env: laptop
rounds: 1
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
gate: pass
gateSha: 668993912eabb098919a4a4db1bca372511b6552
gateAt: 2026-12-03T12:18:53.720Z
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
- [x] The five steps pass 10 area runs in a row; `npm run verify` 3/3 and `npm run smoke:built` 2/2 green (logs in Worker notes).
- [x] Each step's cause is named in Worker notes; no retry wrappers added.
- [x] the gate passes (`crew gate .claude/tasks/109-the-smoke-stops-flaking.md`)
- [x] no file outside `files:` is touched
- [x] commits follow the convention (the hook enforces it)

## Review rounds

- Round 1 (6689939): **PASS**, conditional on the pending verify 2-3 and smoke:built runs finishing green. No
  blocking findings; the dead-address exemption judged in scope. Advice noted, not taken: `deckForLaunch`'s
  read-then-write is not atomic against a concurrent Home cache write, which the next load rebuilds anyway.

## Worker notes

Causes, per step:

- `deck.js` "the refreshed deck is what the cache holds" — **app bug**, deterministic in the deck area alone (3/3
  on base). `openTitle` reaches the film through the sidebar's Movies (`lib0`), so the deck refreshed on return is
  cached under `rows:section:lib0`; the next launch opens Home, whose cached rows still held the old deck. It passed
  in full runs only because an earlier area had already played the same film. Fix: `cacheLists` in
  `src/screen/browse.ts` also rewrites Home's cached deck halves when the deck lands on another page (one read and
  one write, on a deck landing only — never per key).
- `deck.js` "a deck half landing above the focus does not move it" — the step held onDeck for a fixed 2.5s from the
  request; when reload + ready + the cached-rows wait outlasted that, the deck landed before ArrowDown and the step
  saw a different layout. Now the requests are held until the focus is down and released by the step, and it waits
  for Home's own "rows from N servers" line (Home's load waits on the deck, so that line means both have landed).
  The labels cannot be the landing condition: the rail draws from the focused row down. Control: removing the
  focus shift in `placeDeck` fails it ("got Your next episodes, wanted Recently Added").
- `sections.js` "OK on an episode opens its series, at that episode" — the wait accepted `.sh-episode.on`, but the
  series page's "Loading…" placeholder is an `.sh-episode` and takes the focus; the read then hit a card with no
  `.sh-ep-num`. Slower loads (the full run) widen the window. Both series-page waits now require
  `.sh-episode.on .sh-ep-num`.
- `sections.js` "the hero is a w780 picture…" — asserted on network requests, but a backdrop an earlier area already
  loaded is served from the memory cache and fires no request, so in the full run the collector saw none. Now the
  w780 check runs over what the hero layers were actually painted with (the page-side log the step already kept),
  plus any fresh requests, and it waits for a layer to light after the move instead of a fixed 1200ms.
- `shell.js` "a pan restarts no fade…" — twelve Playwright presses at 60ms plus a round trip each; under load one gap
  passed the 150ms hero hold and the app rested mid-pan, correctly. The pan is now dispatched page-side on a 60ms
  timer chain: each key's timer falls due before the hold the previous key set, so a stalled page still delivers
  them in order. Control: a 200ms chain fails it ("style writes during the pan: got 11, wanted 0").

- Not one of the five, found by the first gate run: "no console errors and nothing left this machine" failed on
  `net::ERR_NETWORK_CHANGED` for `10.255.255.1/identity` — the dead address the mock advertises on purpose. A host
  network change makes that intended failure log an error; `dev/smoke.js` now exempts that address, as it does the
  other deliberate failures. In scope (`dev/smoke.js` is in `files:`).

No retries added. The one remaining sleep-like loop (deck, up to 15s at 100ms) polls for a positive console line.

Proof runs (summary `/tmp/claude-1000/-home-stuart-git-personal-Reflex/e3c6d202-bc28-4c8a-9672-6c46f98434d8/scratchpad/109-proof-summary.log`, each run `109-proof-<area>-<n>.log` beside it):
deck 10/10 (21/21), sections 10/10 (13/13), shell 10/10 (36/36); `npm run verify` 3/3 (201/201);
`npm run smoke:built` 2/2 (201/201). Gate passed and stamped on 6689939 (`109-gate-2.log`); the first gate
(`109-gate-1.log`) failed only on the network-change console error fixed in 6689939.

Per file:
- `src/screen/browse.ts` — `deckForLaunch`: a deck landing on another page also updates Home's cached deck halves.
- `dev/smoke/deck.js` — onDeck held until the step releases it; landing judged by Home's own load line.
- `dev/smoke/sections.js` — series waits need a real episode card; hero step checks what was painted.
- `dev/smoke/shell.js` — the pan is dispatched page-side on a 60ms timer chain.
- `dev/smoke.js` — the deliberately dead address is exempt from the console-error check.

## Graph writes proposed

- Pattern: a smoke step that holds a request for a fixed time races the page's own load; hold it on a promise the
  step releases, and judge the landing by a positive signal (here a console line), not by elapsed time.
- Pattern: Playwright key presses are a round trip each, so gaps between them are unbounded under load; a test about
  "keys faster than a debounce" must dispatch them page-side on a timer chain shorter than the debounce.
- Gotcha: the rail draws a pool of rows from the focused row down, so `#rows .row-label` indexes are not row indexes
  once focus has moved; and the series page's "Loading…" placeholder is itself a focused `.sh-episode`.
- Gotcha: a network-request collector cannot see a picture served from Chromium's memory cache; assert on what was
  painted.
