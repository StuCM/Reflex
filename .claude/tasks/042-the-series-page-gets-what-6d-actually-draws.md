---
id: 042
slug: the-series-page-gets-what-6d-actually-draws
status: draft
branch: crew/036-the-series-page-gets-what-6d-actually-draws
model: sonnet
env: laptop
rounds: 0
files:
  - src/screen/showpage.ts
  - index.html
  - css/show.css
  - css/base.css
  - tools/icons.js
  - src/view/glyphs.ts
  - dev/smoke/show.js
---

# The series page gets the icons and the action row 6d actually draws

## Goal
The show page gains what screen 6d specifies and 032 did not build: the app bar,
the action row of icon buttons, the star rating, and the two overlays an episode
still is supposed to carry — a watched tick and a progress bar, in place of the
words "watched" and "62%".

## Why now
Stuart, on the deployed 0.3.4: *"So much is missing, page layout is wrong, you
haven't put icons in"*, and then *"even the things like you put watched instead
of a tick in the tile, I don't think you fully looked at the design"*. Both are
right, and the fault is 032's **spec**, not its worker — see below.

## Existing work
`npx crew collisions` printed nothing. 032 is merged; this builds on it and
changes nothing it got right (the strip, the four zones, the cast row, the
clipping and `--strip-x`, `anchorMenu`).

## Graph context
**How this was missed, so it is not missed again.** 032's spec was written from
the design's *data arrays* rather than the markup that renders them. It read
`SERIES_ACTIONS = [['ph-monitor-play', '4K HDR'], …]`, took the labels, and said
"chips" — never reading the `sc-for` that draws each one as a 70px circle with a
Phosphor icon. It printed `EPISODES = [['E3','Machines','47m', blurb, 62, 1]]`
and never asked what the trailing `62` and `1` were: the progress-bar width and
the recap flag. **A design's arrays are its content; its `sc-for` is its
design.** Read the markup.

`design/Mantis Screens.dc.html` screen 6d is the brief. It is byte-identical to
the zip Stuart sent, so nothing here is out of date.

**Token names differ between the design and this repo. Map, do not invent:**

| design | this repo |
|---|---|
| `--ac20` | `--ac-soft` — already `rgba(157,147,214,.2)`, exact |
| `--tile` | `--surface` — `#1f2233` |
| `--bg72` | the `rgba(9,10,17,.72)` literal `.sh-ep-num` already uses |
| `--ac40` | **does not exist.** Add `--ac-ring-soft: rgba(157,147,214,.4)` to `css/base.css` — one token, the only change permitted in that file |
| `--soft`, `--ac`, `--ac2`, `--dim` | same name, already there |

**Stuart's decisions, already taken. Build exactly this and no more.**

1. **No recap badge on an episode still.** The design draws one; he does not
   want it — recaps are a series-level thing, not per episode.
2. **No centred play icon on an episode still.** *"Play from start is handled by
   the menu so not needed."* 031's long-press menu already carries it.
3. **The star rating is built**, from the sources the film page already uses.
   `ratingNodes()` in `src/screen/detail.ts:804` is the logic — Plex `rating` as
   "% Critics", `audienceRating` as "% Audience", TMDB's as "N TMDB". **Every
   score keeps the label naming where it came from**; CLAUDE.md is explicit and
   `dev/smoke/detail.js` already guards it on the film page.

**One decision I am taking, flagged as mine.** The action row is **focusable**,
as a zone between the seasons and the episodes: `seasons → actions → episodes →
cast`. A button that cannot be reached is the thing this project keeps refusing
— it is why "My list" was dropped from 032 and "Watch recap" from 031. The
Recaps circle is then the way into the recaps strip; **the ▼-past-the-cast route
stays as it is**, because it already works and the smoke steps drive it.

## Constraints that bite here
- **Icons come from `tools/icons.js`, regenerated.** Never hand-pasted paths.
  New names needed: `arrow-left`, `check-circle`, `star`, `monitor-play`,
  `speaker-high`, `subtitles`. Several already exist for the player — check
  before adding, and do not duplicate.
- `src/view/glyphs.ts` is generated output. Edit the mapping in the tool and
  regenerate; do not hand-edit the generated file.
- **`svg()` from `src/view/dom.ts`, not `innerHTML`.** An SVG parsed without its
  `xmlns` lands in the null namespace and paints nothing while still reading
  correctly as text — that has happened here before, and a text assertion did
  not catch it.
- Animate only `transform` and `opacity`. The progress bar's width is set once
  per paint, not transitioned.
- `css/base.css` may gain **one** token (`--ac-ring-soft`) and nothing else.

## Approach
1. `tools/icons.js` — add the missing names, regenerate `src/view/glyphs.ts`.
2. **The app bar**: a 56×56 `var(--soft)` square, radius 18, holding
   `arrow-left` at 28px, then the `MANTIS` wordmark at `500 26px` with `.3em`
   letter-spacing in `var(--dim)`. 88px tall, `padding: 0 96px`.
3. **The header** gains the kicker (`400 22px`, `.24em`, uppercase,
   `var(--ac2)` — "Series · Drama"), and the star rating beside the meta line.
4. **The action row**, replacing `#sh-chips`:
   - **Resume** — a pill, height 70, `padding: 0 40px`, radius 999,
     `background: var(--ac)`, `color: var(--bg)`, `500 26px`, with `play` at
     27px; under it a `400 20px var(--dim)` sub-label naming the episode and
     what is left of it.
   - **Recaps** — 70×70 circle, `var(--ac-soft)`, ring `0 0 0 2px var(--ac)`,
     icon 34px in `var(--ac)`; label `400 20px var(--fg)`.
   - **Three fact circles** — 70×70, `var(--soft)`, icon 32px `var(--fg)`,
     label `400 20px var(--dim)`: resolution/HDR, the audio track from
     `Media.pickAudio`, and the subtitle state. **Not "My list"** — there is
     still nowhere to store one.
5. **The episode still** gains two overlays, both conditional, both at 16px from
   their corners:
   - **watched** — 38×38 circle, `rgba(9,10,17,.72)`, `check-circle` at 26px in
     `var(--ac)`, bottom-left. This *replaces* the word "watched".
   - **progress** — full width along the bottom, 5px, track
     `rgba(238,241,243,.18)`, fill `var(--ac2)` at the watched percentage. This
     *replaces* the text "62%".

   `seenLabel()` and `.sh-ep-seen` are what currently draw both as text; they go.
6. `dev/smoke/show.js` — steps per the Definition of done. **Assert structure.**

## Out of scope
- The recap badge and the play icon on an episode still — Stuart's call.
- "My list."
- Screens 6c and 7c, still unread since 2026-09-11 — their own task.
- Anything 032 built that is right: the strip, `--strip-x`, `anchorMenu`, the
  cast row, the zone machinery beyond adding one zone.

## Definition of done
The last task's steps asserted on rendered *text* and passed while the component
was the wrong shape. These assert on **structure**.

- [ ] A watched episode's still holds an element containing a painted `<svg>` —
      assert `namespaceURI` is the SVG namespace and the laid-out box is
      non-zero, not that any text reads "watched"
- [ ] `grep -c "watched" dev/smoke/show.js` aside, no episode still renders the
      word "watched" or a bare percentage anywhere
- [ ] A part-watched episode's still holds a progress element whose **width in
      pixels** is proportional to `viewOffset / duration`, checked against a
      fixture with a known offset — not merely present
- [ ] The action row draws six focusable controls, each holding a painted
      `<svg>`; ◀ ▶ walk them and OK acts on the focused one
- [ ] The Resume pill names the episode it would resume and how much is left
- [ ] The audio circle names the track `Media.pickAudio` chooses — with the
      `hevc-mixed` control 032 added, which must still never read TrueHD
- [ ] Every rating carries the source it came from, as the film page does
- [ ] The app bar's back button paints, and BACK still leaves the page
- [ ] All of 032's and 031's existing steps still pass; **the driving keys may
      change where the new zone sits between them, the assertions may not**
- [ ] `npm run verify` green, at no fewer steps than `main`
- [ ] the gate passes (`npx crew gate <this file>`)
- [ ] no file outside `files:` is touched
- [ ] commits follow the convention (the hook enforces it)

## Docs the orchestrator applies at close
- `CLAUDE.md`'s showpage bullet: the zones are seasons → actions → episodes →
  cast, and the action row is where Resume and Recaps live.

## Review rounds

## Graph writes proposed
- **Pattern:** spec a design screen from its rendering markup, never from the
  data arrays feeding it. 032 read `SERIES_ACTIONS`' labels and wrote "chips"
  for what the `sc-for` draws as icon circles, and read four of six fields in
  `EPISODES`, losing the progress bar and the recap flag.
- **Pattern:** for a screen built to a picture, assert on structure — the
  element exists, holds a painted SVG, its width tracks the number. A text
  assertion passes while the component around it is wrong.
