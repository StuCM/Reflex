---
id: 107
slug: rows-have-ids
status: done
branch: crew/107-rows-have-ids
model: sonnet
env: laptop
rounds: 1
work: v2-page-component
files:
  - src/screen/page.ts
  - src/screen/pages.ts
  - src/screen/browse.ts
  - src/screen/deckpick.ts
  - src/screen/search.ts
  - src/view/sidebar.ts
  - src/view/rail.ts
  - src/data/cached.ts
  - src/rules/rows.ts
  - types/plex.d.ts
  - test/rows.test.ts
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
gateSha: e3d4affabb4a3dafe5ad01761055a9f37843668f
gateAt: 2026-12-01T12:44:31.150Z
---

# Rows have stable ids, and everything that found a row by its title uses the id

## Goal
Every row has an id (from its page JSON, or a fixed id for built-in rows such as Continue watching), carried on the
row element as `data-row`; deck lookup, `refreshed`, focus restore, the sidebar's categories and the `cached.rows`
keys use it instead of the title.

## Why now
`docs/architecture-review.md` on feat/v2, agreed with Stuart 2026-12-01; split from 094 on the challenger's advice. Review problem 3: rows found by title break user-renamed or duplicate rows.

## Existing work
After 094. Base `feat/v2`.

## Background
Title lookups: `isDeckRow` (pages.ts:136), `placeDeck` (:155-163), `refreshed` (:60), `heldTitle` (browse.ts:977),
`cached.rows` (:931) and its drop in deckpick (`cached.rows.drop(section.title)`, `rowModel.list(current.title, …)`,
moved there by 100), sidebar entries (sidebar.ts:85, :153), `noteCategories` (browse.ts:701).

## Approach
1. `id` on every row model; `data-row` on the pooled row element per draw (cleared on reuse).
2. Each lookup above switches to the id; `cached.rows` keys become `<page id>:<row id>` (migrate by dropping the old
   title-keyed entries once).
3. Smoke steps that select rows by position or label switch to `data-row` where they touch these paths.

## Constraints that bite here
- Chromium 53: no grid, no flex `gap` (use margins), no `backdrop-filter`; animate only transform and opacity; never write custom properties on `:root` per key.
- B8 per-key budget: no network request, no new layer and no `will-change` toggle per key; work that costs waits for the focus to rest.
- Any new TMDB or image path the app requests must be answered by `dev/mock-tmdb.js`, or the smoke's console-error step fails in every area.
- Many smoke areas find rows, buttons and captions by position or text; every `dev/smoke*.js` is in `files:` so fix such steps rather than blocking.
- Commits: conventional, no Co-Authored-By or attribution footer (the hook rejects them). Format only the files you changed.

## Definition of done
- [ ] No row lookup by title remains in the listed paths (code); two rows with the same title behave independently (unit).
- [ ] the gate passes (`crew gate .claude/tasks/107-rows-have-ids.md`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Review rounds

- Orchestrator, after scope block: `src/screen/search.ts` added to `files:` (its two `rowModel.list` calls need ids). Accepted: `cached.rows` stays one entry per page or section, keyed by id (`page:<id>`, `section:<viewKey>`) with row ids inside, rather than one entry per row; orphaned title-keyed entries left as harmless. Re-gate, then review.

## Worker notes
Unblocked; the BLOCKED note below is resolved. Round 1: crew-reviewer PASS (gate 201/201 on e3d4aff).
Smoke fixes: `cachedRows` and deck `writeRows` take Home/Movies/TV Shows and key to `rows:section:home|lib0|lib1`; stale and cached deck rows carry `id: 'watching'`. Minor: a doc comment in dev/smoke.js now sits above `rowsKeyOf`, not `cachedRows`.
BLOCKED: spec bug. `rowModel.list` now takes an id first, so the two search-result rows in `src/screen/search.ts`
(lines ~99-101) must pass one (`search:<n>`). That file is not in `files:`, the gate's scope check fails on it, and
I was refused permission to amend `files:`. Needs `src/screen/search.ts` added to `files:` (the only change there is
the two `rowModel.list` calls), then re-run `crew gate` and review.

Done on branch crew/107-rows-have-ids (commit 441d385), typecheck and test/rows.test.ts pass; full gate not reached.
- types/plex.d.ts, src/rules/rows.ts: `id` on every row; list/ranked/paged/merged take it first.
- src/view/rail.ts: `data-row` set in `adopt` on every reuse.
- src/screen/pages.ts: WATCHING_ID/NEXT_ID; `isDeckRow`, `placeDeck`, `refreshed` match by id; hubs get `hub:<title>`.
- src/screen/page.ts: `rowOf` takes the definition id.
- src/screen/browse.ts: focus restore, landNext, sidebar categories ({id,title}), loading/all/collection/kids/discovery rows carry ids.
- src/view/sidebar.ts: skips the deck entry by id.
- src/screen/deckpick.ts: select-mode row keeps its id.
- test/rows.test.ts: ids in calls; new test that two rows titled alike are refreshed independently.
- Not done: `cached.rows` is still one entry per page/section (now `section:<view key>` instead of the section title,
  `page:<id>` already), not per row as `<page id>:<row id>`: that needs the cache reshaped. Old title-keyed entries are
  orphaned, not dropped. No smoke steps changed (none run yet).

## Graph writes proposed
