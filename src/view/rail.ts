/* Draws rows from a fixed pool: 4 row elements, 12 tiles each, whatever the
   library size. Owns no state — everything it needs is on the row model. */
import { clamp } from '../core/ui';
import type { Look } from '../core/pagedefs';
import * as art from '../data/art';
import { trailerCaption } from '../data/discovery';
import { railSub, railTitle } from '../rules/labels';
import { itemAt } from '../rules/rows';
import { div, put, svg } from './dom';
import * as glyphs from './glyphs';

/* The pool hangs its bookkeeping on the elements themselves rather than in a
   parallel array. Underscored so nothing mistakes them for DOM properties. */
/** One tile in the pool. Recycled: _item says which film is in it now. */
export interface RailTileElement extends HTMLDivElement {
  _img: HTMLImageElement;
  _name: HTMLDivElement;
  _sub: HTMLDivElement;
  _prog: HTMLDivElement;
  _rank: HTMLDivElement;
  _length: HTMLDivElement;
  /** In a row of 16:9 cards, whose picture is a backdrop. */
  _wide: boolean;
  /** Index within the row, or -1 while unused. */
  _idx: number;
  _filled: boolean;
  _item: PlexItem | null;
  /** Its picture waits for the rail to settle. */
  _wait: boolean;
  /** Below the fold when drawn, so its poster was skipped. */
  _deferred: boolean;
}

export interface RailRowElement extends HTMLDivElement {
  _label: HTMLDivElement;
  _strip: HTMLDivElement;
  /** Index into the row model, or -1 while unused. */
  _row: number;
  _rowRef: Row | null;
  _tiles: RailTileElement[];
  _onScreen: boolean;
}

/** v2's poster, 2:3; focus scales it to 210×315 in CSS. */
const TILE_W = 176;
const TILE_H = 264;
const GAP = 26;
const STRIDE = TILE_W + GAP;

/** 44 header + 264 art + 74 two lines + 36 below. */
const ROW_H = 418;

/** css #viewport, well below the 264px header. */
const VIEWPORT_H = 580;

const TILE_POOL = 12;
const ROW_POOL = 4;
const TILES_VISIBLE = 9;

/** How far apart a row's tiles are, how many fit across, and where the first sits. */
interface Pitch {
  stride: number;
  visible: number;
  offset: number;
}
const HOME: Pitch = { stride: STRIDE, visible: TILES_VISIBLE, offset: 0 };
const BOARD: Pitch = { stride: TILE_W + 40, visible: 8, offset: 0 };
/** New trailers: 560×315 cards, 40 apart, as Discover.dc.html. */
const WIDE: Pitch = { stride: 560 + 40, visible: 3, offset: 0 };
/** A numeral 170 wide that the poster overlaps by 20, then the poster; offset so rank 1's numeral shows. */
const RANKED: Pitch = { stride: 170 - 20 + TILE_W + 40, visible: 5, offset: 150 };

/** Movies and TV: resting posters at 621 and 972. Not the 402 between the board's row tops, which bottom-align a focused row in 315. */
const BOARD_ROW_H = 351;
const BOARD_DROP = 77;

/** Tiles kept to the left of the focused one. */
const LEAD = 1;

/* Two different questions, and answering both with one number clipped the last
   row of every section. ROWS_FIT is how many fit *whole*, and is what stops the
   window scrolling past the end. ROWS_VISIBLE is how many are on screen at all,
   including the one peeking, and is only about which posters are worth
   fetching. */
const ROWS_FIT = Math.floor(VIEWPORT_H / ROW_H);
const ROWS_VISIBLE = ROWS_FIT + 1;

/* The tall hero and the header differ by this much, and the rows carry the
   whole move on one transform rather than anything animating a height. */
/* Where row 0 sits under the tall hero: low enough to clear the text, high enough that row 1's label peeks. */
const BIG_DROP = 80;
/* Home (Combo.dc.html): the focused row's resting posters at 775, so its art ends at 1039. */
const HOME_DROP = 231;

/* Sweeping a row used to cost a poster per tile passed, all for tiles already
   gone by. A tile's cheap parts still draw at once; its picture waits this long
   for the movement to stop. */
const SETTLE = 160;

const rowsElement = document.getElementById('rows');
if (!rowsElement) throw new Error('index.html has no #rows');
const container: HTMLElement = rowsElement;

const pool: RailRowElement[] = [];
const ring = div('');
ring.id = 'ring';
let settleTimer: ReturnType<typeof setTimeout> | null = null;

/* Every picture the rail has fetched. The settle exists to stop a sweep asking
   a server we do not own for posters it will scroll past — not to blank ones
   the browser already has, which is what made a second pass grey. */
const drawn = new Set<string>();

/* What each element was last given, so an unchanged position writes nothing and
   invalidates no style. Returns whether it wrote. */
const placed = new WeakMap<HTMLElement, string>();

function translate(element: HTMLElement, across: number, down: number): boolean {
  const value = `${across}px ${down}px`;
  if (placed.get(element) === value) return false;
  placed.set(element, value);
  element.style.setProperty('--tx', `${across}px`);
  element.style.setProperty('--ty', `${down}px`);
  return true;
}

/* Moving within a row animates; being recycled to a different row must not. A
   pool element carries the last row's scroll position, so letting that
   transition means the row you just stepped onto slides in from wherever you
   had walked to on the one above. The offsetWidth read commits the jump before
   the transition comes back — without it the browser coalesces both changes and
   animates anyway. */
function place(element: HTMLElement, across: number, animate: boolean): void {
  if (animate) {
    translate(element, across, 0);
    return;
  }
  if (placed.get(element) === `${across}px 0px`) return;
  element.classList.add('no-anim');
  translate(element, across, 0);
  void element.offsetWidth;
  element.classList.remove('no-anim');
}

/* One ring, slid along the focused row's strip; a jump to another row is not animated. */
function moveRing(strip: HTMLElement, across: number): void {
  if (ring.parentNode !== strip) {
    ring.classList.add('no-anim');
    strip.appendChild(ring);
    translate(ring, across, 0);
    void ring.offsetWidth;
    ring.classList.remove('no-anim');
    return;
  }
  translate(ring, across, 0);
}

export function build(): void {
  for (let slot = 0; slot < ROW_POOL; slot++) {
    const rowElement = div('row hidden') as RailRowElement;
    const label = div('row-label');
    const strip = div('strip');
    put(rowElement, label, strip);
    rowElement._label = label;
    rowElement._strip = strip;
    rowElement._row = -1;
    rowElement._rowRef = null;
    rowElement._tiles = [];
    rowElement._onScreen = false;

    for (let i = 0; i < TILE_POOL; i++) {
      /* Hidden until something is in it — otherwise the pool shows as a stack
         of empty cards for as long as the first rows take to arrive. */
      const tile = div('tile hidden') as RailTileElement;
      const inner = div('tile-inner');
      const image = document.createElement('img');
      image.alt = '';
      const progress = div('tile-progress');
      /* The title sits under the art rather than over it: a poster carries its
         own title already, and text on top of it is unreadable. */
      const name = div('tile-title');
      const sub = div('tile-sub');
      const rank = div('tile-rank');
      const length = div('tile-length');
      put(inner, image, progress, length);
      put(tile, rank, inner, name, sub);
      tile._img = image;
      tile._name = name;
      tile._sub = sub;
      tile._prog = progress;
      tile._rank = rank;
      tile._length = length;
      tile._wide = false;
      tile._idx = -1;
      tile._filled = false;
      tile._item = null;
      tile._wait = false;
      tile._deferred = false;
      put(strip, tile);
      rowElement._tiles.push(tile);
    }
    put(container, rowElement);
    pool.push(rowElement);
  }
  art.onReady(repaint);
}

function picture(tile: RailTileElement): string {
  return tile._wide ? art.card(tile._item) : art.tile(tile._item, TILE_W, TILE_H);
}

function repaint(id: string): void {
  pool.forEach((rowElement) => {
    rowElement._tiles.forEach((tile) => {
      if (!tile._item || tile._deferred || tile._wait || art.keyOf(tile._item) !== id) return;
      const url = picture(tile);
      if (url) draw(tile, url);
    });
  });
}

/* Assigning src to what is already there re-decodes the poster on a 2018 SoC. */
function draw(tile: RailTileElement, url: string): void {
  if (tile._img.getAttribute('src') !== url) tile._img.src = url;
  drawn.add(url);
}

/* A tile showing a placeholder must re-render once its page lands. One that
   already shows a poster must not, or we reassign src for nothing. */
export function invalidateEmpty(): void {
  pool.forEach((rowElement) => {
    rowElement._tiles.forEach((tile) => {
      if (!tile._filled || tile._deferred) tile._idx = -1;
    });
  });
}

/* The expensive half of a tile: its picture. It never looks a title up — that
   is the hero's, for the one title rested on — so a TMDB tile draws from its
   list and a Plex tile from Plex until its title has been rested on. */
function paint(tile: RailTileElement): void {
  tile._wait = false;
  const url = picture(tile);
  if (url) draw(tile, url);
  else tile._img.removeAttribute('src');
}

/* The tile's own picture, if the rail has been past it before. A cache hit
   costs nothing, so a row walked a second time stays filled while it moves;
   anything else is left blank for the settle rather than wearing the poster of
   the film this slot was showing. Says whether the tile now has one. */
function drawHeld(tile: RailTileElement): boolean {
  const url = picture(tile);
  if (!drawn.has(url)) {
    tile._img.removeAttribute('src');
    return false;
  }
  draw(tile, url);
  return true;
}

/* The rail has stopped moving, so the tiles still on it can have their
   pictures. Off-screen rows keep waiting — they have their own reason to. */
function settled(): void {
  pool.forEach((rowElement) => {
    if (!rowElement._onScreen) return;
    rowElement._tiles.forEach((tile) => {
      if (tile._wait && tile._item) paint(tile);
    });
  });
}

/* A pool row taking on a different row: its label, and every tile marked for refilling. */
function adopt(rowElement: RailRowElement, row: Row, at: number): void {
  rowElement._row = at;
  rowElement._rowRef = row;
  rowElement._label.textContent = row.title;
  if (row.id === 'trending') {
    rowElement._label.insertBefore(svg(glyphs.trending), rowElement._label.firstChild);
  }
  rowElement.setAttribute('data-row', row.id);
  if (row.kind !== 'merge' && row.sub) rowElement._label.setAttribute('data-sub', row.sub);
  else rowElement._label.removeAttribute('data-sub');
  rowElement._tiles.forEach((tile) => {
    tile._idx = -1;
    tile._filled = false;
  });
}

/* A tile's text and progress: a trailer card carries its date and length where a poster has its sub. */
function words(tile: RailTileElement, item: PlexItem, wide: boolean): void {
  const trailer = wide ? (item as DiscoveryEntry)._tmdb : null;
  tile._name.textContent = railTitle(item);
  tile._sub.textContent = trailer ? trailerCaption(trailer.released, new Date()) : railSub(item);
  tile._length.textContent = trailer?.length ?? '';
  const started = !!(item.viewOffset && item.duration);
  tile.classList.toggle('started', started);
  tile._prog.style.setProperty(
    '--progress',
    started ? `${Math.round((100 * (item.viewOffset ?? 0)) / (item.duration ?? 1))}%` : '0',
  );
}

function drawRow(
  rowElement: RailRowElement,
  rows: Row[],
  at: number,
  rowIndex: number,
  onScreen: boolean,
  rowH: number,
  look: Look,
): void {
  /* Position alone does not identify a row: search results replace the rows in
     place and keep rowIndex 0, so a pool element holding row 0 went on showing
     the library's row 0 — right title over the wrong tiles. */
  const row = rows[at];
  if (!row) return;
  const reused = rowElement._row !== at || rowElement._rowRef !== row;

  rowElement._onScreen = onScreen;
  rowElement.classList.remove('hidden');
  translate(rowElement, 0, at * rowH);
  const ranked = row.kind === 'list' && !!row.ranked;
  const wide = row.kind === 'list' && !!row.wide;
  rowElement.classList.toggle('ranked', ranked);
  rowElement.classList.toggle('wide', wide);
  const pitch = ranked ? RANKED : wide ? WIDE : look === 'board' ? BOARD : HOME;
  const pushes = !wide && look !== 'rail';
  rowElement.classList.toggle('on', at === rowIndex);

  if (reused) adopt(rowElement, row, at);
  /* A merged row's length is an estimate until it has been walked, so the count
     is re-read on every paint rather than only when the row is reused. */
  if (row.kind === 'merge') {
    rowElement._label.textContent = row.title + (row.total ? `  (${row.total})` : '');
  }

  const firstVisible = clamp(row.focus - LEAD, 0, Math.max(0, row.total - pitch.visible));
  const start = clamp(firstVisible - 2, 0, Math.max(0, row.total - TILE_POOL));
  place(rowElement._strip, pitch.offset - firstVisible * pitch.stride, !reused);

  /* A slot per index, not per position in the window: the pool is exactly the
     window, so one step recycles the one tile that wrapped round and leaves the
     other eleven — and the short circuit below — alone. */
  for (let index = start; index < start + TILE_POOL; index++) {
    const tile = rowElement._tiles[index % TILE_POOL];
    if (!tile) continue;
    if (index >= row.total) {
      tile.classList.add('hidden');
      tile._idx = -1;
      tile._item = null;
      continue;
    }
    tile.classList.remove('hidden');
    translate(tile, index * pitch.stride, 0);
    const focused = at === rowIndex && index === row.focus;
    tile.classList.toggle('on', focused);
    tile.classList.toggle('after', pushes && at === rowIndex && index > row.focus);
    if (focused) moveRing(rowElement._strip, index * pitch.stride);

    /* A tile whose poster was skipped has to be redrawn when its row comes into
       view, so the short circuit has to know about that. */
    if (tile._idx === index && !(tile._deferred && onScreen)) {
      /* Nothing else changed, but the focus can arrive on a tile still waiting
         for its picture, and that one never waits. */
      if (focused && tile._wait) paint(tile);
      continue;
    }
    tile._idx = index;
    tile._wide = wide;
    tile._rank.textContent = ranked ? String(index + 1) : '';
    const item = itemAt(row, index);
    tile._filled = !!item;
    tile._item = item;
    tile.classList.toggle('placeholder', !item);
    if (!item) {
      tile._name.textContent = '';
      tile._sub.textContent = '';
      tile._length.textContent = '';
      tile._prog.style.setProperty('--progress', '0');
      tile._img.removeAttribute('src');
      continue;
    }

    words(tile, item, wide);

    /* Rows below the fold get their titles but not their posters. On a first
       run every poster is generated on demand by a server we do not own, so
       asking for two screens' worth before the first has painted is the single
       most expensive thing this app does. */
    if (!onScreen) {
      tile._deferred = true;
      tile._wait = false;
      tile._img.removeAttribute('src');
      continue;
    }
    tile._deferred = false;
    /* The focused tile is the one being looked at, so it draws immediately
       whatever the rail is doing. */
    if (focused) {
      paint(tile);
      continue;
    }
    tile._wait = !drawHeld(tile);
  }
}

/** On a board the hero stays tall and the rows are laid out as the Movies board's. */
export function render(rows: Row[], rowIndex: number, look: Look = 'rail'): void {
  container.classList.toggle('board', look === 'board');
  container.classList.toggle('home', look === 'home');
  const rowH = look === 'board' ? BOARD_ROW_H : ROW_H;
  let drop = rowIndex === 0 ? BIG_DROP : 0;
  if (look === 'board') drop = BOARD_DROP;
  if (look === 'home') drop = HOME_DROP;
  /* Rows of context kept above the focused one — every row that fits bar the
     focused one itself. A portrait row leaves room for exactly one, so this is
     zero and the focused row sits at the top. */
  const firstVisible = clamp(rowIndex - (ROWS_FIT - 1), 0, Math.max(0, rows.length - ROWS_FIT));
  const start = clamp(firstVisible, 0, Math.max(0, rows.length - ROW_POOL));
  /* Row 0 sits under the tall hero; everything below sits under the band. Both
     states are one translate on this element, so the collapse animates for free
     on the transform that was moving anyway. */
  translate(container, 0, drop - firstVisible * rowH);

  pool.forEach((rowElement, offset) => {
    const at = start + offset;
    if (at >= rows.length) {
      rowElement.classList.add('hidden');
      rowElement._row = -1;
      rowElement._onScreen = false;
      return;
    }
    drawRow(rowElement, rows, at, rowIndex, at < firstVisible + ROWS_VISIBLE, rowH, look);
  });

  /* One timer for the whole rail, restarted by every render: a sweep resets it
     on each key and the pictures arrive once, when it stops. */
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(settled, SETTLE);
}
