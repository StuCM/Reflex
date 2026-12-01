---
id: 105
slug: the-film-page-uses-the-hero
status: approved
branch: crew/105-the-film-page-uses-the-hero
model: sonnet
env: laptop
rounds: 0
work: v2-page-component
files:
  - src/screen/detail.ts
  - src/view/hero.ts
  - css/hero.css
  - css/detail.css
  - index.html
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

# The film page draws its head with the shared hero

## Goal
The film page's head (eyebrow, title, service, meta with the Ends pill, synopsis) is the shared hero in a `film`
look; its own `#dt-*` head code and CSS go. MovieDetail values unchanged.

## Why now
`docs/architecture-review.md` on feat/v2 (2026-11-30), agreed with Stuart 2026-12-01. Step K. Stuart: one hero everywhere.

## Existing work
After 102. Base `feat/v2`.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] The film page head is `view/hero.ts`; MovieDetail board values unchanged (existing smoke).
- [ ] the gate passes (`crew gate .claude/tasks/105-the-film-page-uses-the-hero.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

## Worker notes

## Graph writes proposed
