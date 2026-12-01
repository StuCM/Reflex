---
id: 103
slug: back-is-a-stack-of-commands
status: approved
branch: crew/103-back-is-a-stack-of-commands
model: opus
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/nav.ts
  - src/app.ts
  - src/screen/browse.ts
  - src/screen/detail.ts
  - src/screen/showpage.ts
  - src/screen/player.ts
  - src/core/ui.ts
  - test/nav.test.ts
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

# Back is a stack of navigation commands

## Goal
Every move between screens (a page, a grid, a title, a show, the player, the recap) is a command pushed on one
stack; it shows its screen, records the state of the screen it left (page, row, tile, zone), and has a `leave()` that
tears down what the screen started. Menus and the player's own Back chain stay inside their screens. Back pops the top command and restores exactly where
you were. keyUp and keys go only to the top screen.

## Why now
Stuart, 2026-12-01: "Nav Stack - What will this do? Could we use a command pattern for keeping track of back?" —
agreed. `docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01. Problem 7: no navigation stack — back closures rebuilt per open (app.ts:83-120, :210-245),
a message-key guess (:525-528), a fake-BACK loop to reach Kids (:463), keyUp sent to two screens (:508-509).

## Existing work
After 094. Base `feat/v2`. Before 097 and 098 (grids push onto it).

## Approach
1. `src/screen/nav.ts`: `push(command)`, `back()`, `top()`; a command `{view, show(), save(), restore(state), leave()}`; a return refreshes stale data (the deck after a
   play, today's `playedSince` in app.ts:41-47) and `leave()` does what each back closure did on the way out
   (`showpage.silence()` on every route out of a show, app.ts:104-107; stopping the recap iframe).
   Unit tested: push/back restores the saved state; back at the root does nothing.
2. `app.ts` dispatches keys to `top()`; `openDetail`, `openShow`, the player, the recap overlay and Kids push
   commands; the back closures, `toBrowse`, the message-key guess and the fake-BACK loop go.
3. Smoke: Home → film → actor → title → Back ×3 lands on the same Home tile; Kids via yellow and back; Back out of
   the player refreshes Continue watching; Back out of a show with its theme playing leaves it silent.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] One stack drives Back everywhere; the listed closures and the fake-BACK loop are gone (code + unit).
- [ ] Deep Back paths restore the exact tile and zone (smoke).
- [ ] the gate passes (`crew gate .claude/tasks/103-back-is-a-stack-of-commands.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
