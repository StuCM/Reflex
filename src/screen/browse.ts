/* What is in the rails, and where the focus is: sections, rows, focus, mode.

   Nothing here holds a whole section. The All row is virtual over the servers'
   own totals and walks them in title order only as far as you scroll. */
import {
  collectionItems as plexCollectionItems,
  sectionHubs,
  items as plexItems,
  tmdbId as plexTmdbId,
} from '../api/plex/library';
import { autoplayLabel, cycleAutoplay } from './player';
import { cycleTheme, themeLabel } from './showpage';
import { identity } from '../rules/identity';

import * as deckpick from './deckpick';
import * as search from './search';
import * as cached from '../data/cached';
import * as devices from '../data/devices';
import { report as panelReport } from '../core/panel';
import * as discovery from '../data/discovery';
import * as kids from '../data/kids';
import settings from '../core/config';
import { menuPages, pageDefinition, type Look, type PageDefinition } from '../core/pagedefs';
import { definedRow, rowsKey, loadPage, pagers, rowOf, saveRows, type PageState } from './page';
import * as saved from './pages';
import * as router from './router';
import * as hero from '../view/hero';
import { createHold } from '../view/hold';
import * as menu from '../view/menu';
import * as merge from '../data/merge';
import * as rail from '../view/rail';
import type { RailTileElement } from '../view/rail';
import * as rowModel from '../rules/rows';
import * as servers from '../data/servers';
import * as sidebar from '../view/sidebar';
import * as menubar from '../view/menubar';
import {
  KEY,
  clamp,
  debug,
  isBack,
  message,
  setDrift,
  setPage,
  show as showView,
  toast,
} from '../core/ui';

function must(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`index.html has no #${id}`);
  return element;
}

const browseView = must('browse');
const searchBar = must('home-search');

interface BrowseSection {
  title: string;
  type: 'movie' | 'show';
  parts: MergePart[];
  current?: boolean;
}

type Mode = 'library' | 'kids' | 'collection';

interface BrowseOptions {
  onOpen?: (item: PlexItem) => void;
  onShow?: (item: PlexItem) => void;
  onExit?: () => void;
  /** Plays a YouTube trailer, as the film page's Trailer does. */
  onTrailer?: (key: string, title: string) => void;
  [key: string]: unknown;
}

let sections: BrowseSection[] = [];
/** Snapshot key of the library page showing or last shown: home, movies, tv, or libN from the sidebar. */
let viewKey = 'home';
let homeSection: BrowseSection | undefined;
let rows: Row[] = [];
let rowIndex = 0;
/** section title -> its row titles, for the sidebar. */
const cats: Record<string, { id: string; title: string }[]> = {};
/** Continue watching, before any type filter. */
let deckItems: PlexItem[] = [];
let loadedAt = 0;
let loadingRow: Row | null = null;
/** The cut applied to it: null, movie or episode. */
let watchingType: string | null = null;
/** Row to land on once the next section is built. */
let wantRow = 0;
let mode: Mode = 'library';
/** The one showing, while mode is 'collection'. */
let collectionTitle = '';
/** Home's search bar has the focus, above the first row. */
let onBar = false;
/** Bumps on any row change, kills stale paints. */
let generation = 0;
let pageTimer: ReturnType<typeof setTimeout> | null = null;
/** A Discovery tile, once you stop on it. */
let resolveTimer: ReturnType<typeof setTimeout> | null = null;
const RESOLVE_HOLD = 420; // the stillness the backdrop also waits for
const MAX_SEEDS = 8; // titles the recommended row is built from
let options: BrowseOptions = {};

const WATCHING = saved.WATCHING;
const WATCHING_ID = saved.WATCHING_ID;
const isDeckRow = saved.isDeckRow;

/* One section per kind of thing this app can play, whatever the servers call
   their libraries. Music and photos are neither, so they are left out. */
const SECTION_TITLES: Record<'movie' | 'show', string> = {
  movie: 'Movies',
  show: 'TV Shows',
};
const SECTION_ORDER: ('movie' | 'show')[] = ['movie', 'show'];

export function init(chosen: BrowseOptions) {
  options = chosen;
  search.init({
    rows: () => rows,
    show: (shown) => {
      rows = shown;
      rowIndex = 0;
      render();
    },
    render,
    guard: generationGuard,
  });
  deckpick.init({ rows: () => rows, focusedItem, render, drop: dropFromDeck, onDeck: isOnDeck });
}

/* ---------- state the rest of the app asks about ---------- */

function focusedRow() {
  return rows[rowIndex];
}
export function focusedItem(): PlexItem | null {
  const row = focusedRow();
  return row ? rowModel.itemAt(row, row.focus) : null;
}
export function hasRows() {
  return rows.length > 0;
}
export function currentSection() {
  return viewSection() || null;
}

const sectionKey = (i: number) => `lib${i}`;
const sectionRowsKey = (view: string) => `section:${view}`;
function viewKeys(): string[] {
  const keys = ['home', 'movies', 'tv'];
  for (let at = 0; at < sections.length; at++) keys.push(sectionKey(at));
  return keys;
}
/* Only a library opened from the sidebar carries the All row. */
const hasAll = (name: string) => name.startsWith('lib');

function viewSection(name = viewKey): BrowseSection | undefined {
  if (name === 'home') return homeSection;
  if (name === 'movies') return sections.find((section) => section.type === 'movie');
  if (name === 'tv') return sections.find((section) => section.type === 'show');
  return sections[Number(name.slice(3))];
}

/* A guard any in-flight load can check before it paints. */
function generationGuard() {
  const mine = generation;
  return () => mine === generation;
}

/** How the page on screen is drawn: a defined page's own look, else the rail. */
export function look(): Look {
  const definition = !search.active() && mode === 'library' ? pageDefinition(viewKey) : undefined;
  return definition ? definition.look : 'rail';
}

export function render() {
  browseView.classList.toggle('results', search.active());
  const shown = look();
  /* Below the first row the hero becomes a band, on the rail look only. */
  const band = shown === 'rail' && rowIndex !== 0;
  browseView.classList.toggle('dense', band);
  browseView.classList.toggle('home', shown === 'home');
  if (shown !== 'home') onBar = false;
  searchBar.classList.toggle('on', onBar);
  rail.render(rows, rowIndex, shown);
  menubar.tabs(router.IDS, pageId());
  const row = focusedRow();
  setDrift(row?.focus ?? 0, rowIndex);
  const focused = focusedItem();
  hero.show(focused, shown, {
    row: row ?? null,
    hasRows: rows.length > 0 && !loadingRow,
    band,
    neighbours: row
      ? [rowModel.itemAt(row, row.focus - 1), rowModel.itemAt(row, row.focus + 1)]
      : [],
  });
  if (focused) scheduleResolve(focused);
  deckpick.mark();
  scheduleWalk();
}

/* ---------- servers and sections ----------

   Every movie library on every server is one part of Movies, and every show
   library one part of TV shows. A server that splits its films across a 4K
   library and an LQ one contributes two parts; the merge folds them back to
   one entry per film, the way it already does across servers. */

export function setSections(perServer: { server: PlexServer; sections: PlexSection[] }[]): void {
  const byType: Partial<Record<'movie' | 'show', BrowseSection>> = {};

  perServer.forEach((entry) => {
    entry.sections.forEach((section) => {
      const type = section.type;
      const title = SECTION_TITLES[type];
      if (!title) return;
      byType[type] ??= { title, type, parts: [] };
      byType[type].parts.push({
        server: entry.server,
        key: section.key,
        updatedAt: section.updatedAt || 0,
        title: section.title,
      });
    });
  });

  sections = SECTION_ORDER.map((type) => byType[type]).filter(
    (section): section is BrowseSection => !!section,
  );
  const parts = ([] as MergePart[]).concat(...sections.map((section) => section.parts));
  homeSection = parts.length ? { title: 'Home', type: 'movie', parts } : undefined;
  void router.listCollections(byType.movie?.parts ?? []);
}

/** Launch: show the page the app is on, from the cache or the servers. */
export function start(allowFetch: boolean): void {
  loadView(viewKey, allowFetch);
}

/* ---------- the sidebar ----------

   The Magic Remote has no colour buttons, so every action has to be reachable
   with the d-pad. Left from the first tile of a row lands here. */

function openSidebar() {
  /* Continue watching is per account rather than per section, so it heads the
     list on its own rather than once under every section. */
  const at = watchingRowIndex();
  const watching = {
    current: mode === 'library' && rowIndex === at,
    type: watchingType,
    has: mode === 'library' && at >= 0 && (rows[at]?.total ?? 0) > 0,
  };
  sidebar.open(
    sections.map((section, i) => {
      /* Category titles are the row titles of a section we have already built,
       so this fetches nothing. A section never visited simply lists none. */
      return {
        title: section.title,
        categories: cats[section.title] ?? [],
        current: mode === 'library' && viewKey === sectionKey(i),
      };
    }),
    activate,
    mode,
    watching,
    router.collectionEntries().map((entry) => ({
      title: entry.title,
      current: mode === 'collection' && entry.title === collectionTitle,
    })),
  );
}

/* ---------- the top menu ---------- */

function pageId(): router.PageId {
  if (mode === 'kids') return mode;
  if (mode === 'collection') return 'collections';
  if (viewKey === 'home') return 'home';
  return viewSection()?.type === 'show' ? 'tv' : 'movies';
}

function showPage(name: string, settled: boolean): void {
  const here = mode === 'library' && viewKey === name;
  if (!viewSection(name)) toast('Nothing there on these servers');
  else if (
    settled ? !here || Date.now() - loadedAt >= saved.FRESH_FOR : !here && saved.recall(name)
  ) {
    loadView(name, settled);
  }
}

/* A page kept within the window comes back as it was; otherwise it loads, once settled. */
function showMode(wanted: Mode, snapshot: string, load: () => void, settled: boolean): void {
  if (mode === wanted || restore(snapshot, wanted)) return;
  if (settled) load();
}

router.register('home', (settled) => showPage('home', settled));
menuPages().forEach((definition) => {
  router.register(definition.id as router.PageId, (settled) => showPage(definition.id, settled));
});
router.register('kids', (settled) => showMode('kids', 'kids', loadKids, settled));
router.register('collections', (settled) => {
  const first = router.collectionEntries()[0];
  if (first)
    showMode('collection', collectionKey(first.title), () => loadCollection(first), settled);
  else if (settled) toast('No collections on these servers');
});

/* A tile that is a page loads it; the rest wait for OK. */
function goToTile(id: string, settled: boolean): void {
  const index = router.indexOf(id as router.PageId);
  if (index < 0) return;
  if (!settled) setPage(index);
  router.goTo(index, settled);
  if (settled) render();
}

function menuKey(code: number): boolean {
  if (menubar.key(code, goToTile)) return true;
  const tile = menubar.focused();
  if (code === KEY.OK && tile === 'search') {
    menubar.close();
    search.open();
  } else if (code === KEY.OK && (tile === 'settings' || tile === 'servers')) {
    menubar.close();
    openSidebar();
  } else if (code === KEY.OK || code === KEY.DOWN || isBack(code)) {
    menubar.flush(goToTile);
    menubar.close();
  }
  return true;
}

/* Select mode renames the row, so while it is on the row is known by where it
   is rather than by what it says. */
function watchingRowIndex(): number {
  const picked = deckpick.rowAt();
  if (picked >= 0) return picked;
  const focused = rows[rowIndex];
  if (focused && isDeckRow(focused)) return rowIndex;
  return rows.findIndex(isDeckRow);
}

function deckCut(type = watchingType) {
  if (!type) return deckItems;
  return deckItems.filter((entry) => entry.type === type);
}

/* Continue watching as one mixed list, cut to films or episodes. The whole deck is kept so
   the cut can lift; an empty cut changes nothing, since a row vanishing reads as a crash. */
function showWatching(type: string | null) {
  const at = rows.findIndex(isDeckRow);
  if (at < 0 || !deckCut(type || null).length) return toast('Nothing part-watched there');
  watchingType = type || null;
  rows = rows.filter((row, i) => i === at || !isDeckRow(row));
  rows[at] = rowModel.list(WATCHING_ID, WATCHING, deckCut());
  rowIndex = at;
  render();
}

/* Out of the row and out of the cache, so a reload does not bring it back.
   ponytail: the whole section's cached rows go rather than the one row —
   Continue watching is per account and so sits in every section's entry, and
   they are refetched on the next visit anyway. */
function dropFromDeck(entry: PlexItem) {
  const gone = identity(entry);
  saved.clear();
  deckItems = deckItems.filter((held) => identity(held) !== gone);
  viewKeys().forEach((view) => void cached.rows.drop(sectionRowsKey(view)));
  menuPages().forEach((definition) => void cached.rows.drop(rowsKey(definition)));
  rows.forEach((current, at) => {
    if (current.kind !== 'list' || !(isDeckRow(current) || at === deckpick.rowAt())) return;
    const items = current.items.filter((held) => identity(held) !== gone);
    const row = rowModel.list(current.id, current.title, items);
    row.focus = clamp(current.focus, 0, Math.max(0, row.total - 1));
    rows[at] = row;
  });
}

/* Is this on Continue watching? The detail page only offers to clear
   something the row actually holds. */
export function isOnDeck(item: PlexItem | null | undefined): boolean {
  const wanted = item && identity(item);
  if (!wanted) return false;
  for (let i = 0; i < deckItems.length; i++) {
    if (identity(deckItems[i]) === wanted) return true;
  }
  return false;
}

function startPicking() {
  const at = watchingRowIndex();
  if (at < 0 || at !== rowIndex) {
    toast('Green clears things out of Continue watching');
    return;
  }
  deckpick.start(at);
}

function activate(choice: { kind: string; index?: number; row?: number; type?: string | null }) {
  if (choice.kind === 'search') {
    search.open();
    return;
  }
  if (choice.kind === 'watching') {
    /* Kids and collections have no Continue watching row, so the library comes
       back first — it lands on row 0, which is it. */
    if (mode !== 'library') loadView(viewKey, true);
    else showWatching(choice.type ?? null);
    return;
  }
  if (choice.kind === 'clear') {
    /* The focus can be anywhere when this is chosen, so land on the row
       first: a mode you then have to go and find is not reachable, which is
       the whole reason this entry exists beside the green key. */
    const deckAt = watchingRowIndex();
    if (deckAt < 0) {
      toast('Nothing part-watched to remove');
      return;
    }
    rowIndex = deckAt;
    startPicking();
    return;
  }
  if (choice.kind === 'kids') {
    loadKids();
    return;
  }
  if (choice.kind === 'collections') return;
  if (choice.kind === 'collection') {
    const entry = router.collectionEntries()[choice.index ?? -1];
    if (entry) loadCollection(entry);
    return;
  }
  if (choice.kind === 'prefer') {
    const now = servers.get(servers.cyclePreferred() ?? undefined);
    debug(`preferring ${now ? now.name : '?'} where both servers have a film`);
    /* Rebuild the rows: which copy of a shared film is shown changes with
       the preference. */
    saved.clear();
    loadView(viewKey, true);
    return;
  }
  if (choice.kind === 'autoplay') {
    cycleAutoplay();
    toast(`Autoplay next: ${autoplayLabel()}`);
    render();
    return;
  }
  if (choice.kind === 'theme') {
    cycleTheme();
    toast(`Theme music: ${themeLabel()}`);
    render();
    return;
  }
  if (choice.kind === 'panel') {
    message('What this panel claims it can play', panelReport());
    return;
  }
  if (choice.kind === 'devices') {
    devices.open((changed) => {
      showView('browse');
      if (changed) {
        saved.clear();
        loadView(viewKey, true);
      } else render();
    });
    return;
  }
  if (choice.kind === 'row') {
    if (mode === 'library' && viewKey === sectionKey(choice.index ?? 0)) {
      rowIndex = clamp(choice.row ?? 0, 0, rows.length - 1);
      render();
    } else {
      loadView(sectionKey(choice.index ?? 0), true, choice.row);
    }
    return;
  }
  const name = sectionKey(choice.index ?? 0);
  if (mode !== 'library' || viewKey !== name) loadView(name, true);
  else render();
}

/* Row titles are what the sidebar lists under a section, and their positions
   are what picking one jumps to, so the two must be the same list. */
function noteCategories(section: BrowseSection) {
  cats[section.title] = rows.map((row) => ({ id: row.id, title: row.title }));
}

/* ---------- building rows ---------- */

function reset(newMode: Mode) {
  generation++;
  if (newMode !== 'library') keepPage();
  mode = newMode;
  loadedAt = 0;
  keepHeld = undefined;
  rows = [];
  rowIndex = 0;
  loadingRow = null;
  watchingType = null;
  /* The rows the mode was over are gone, so it goes with them rather than
     counting picks nobody can see. */
  deckpick.reset();
  render();
}

const collectionKey = (title: string) => `collection:${title}`;

function snapshotKey(): string {
  if (mode === 'collection') return collectionKey(collectionTitle);
  return mode === 'library' ? viewKey : mode;
}

/* The page on screen, put by for when it is come back to. A page that has not finished loading has loadedAt 0 and is not kept. */
function keepPage() {
  if (search.active() || !rows.length || loadingRow) return;
  if (mode !== 'library' && !loadedAt) return;
  saved.keep(snapshotKey(), { rows, rowIndex, deckItems, loadedAt, held: keepHeld });
}

/* Puts a fresh snapshot back as the mode, without asking anyone. */
function restore(name: string, newMode: Mode): boolean {
  const page = saved.recall(name);
  if (!page || !saved.isFresh(page)) return false;
  reset(newMode);
  rows = page.rows;
  rowIndex = page.rowIndex;
  deckItems = page.deckItems;
  loadedAt = page.loadedAt;
  keepHeld = page.held;
  render();
  return true;
}

/* Rows from titled lists, keeping the deck for the Continue watching cut to filter. */
function listRows(built: { id: string; title: string; items: PlexItem[] }[]): Row[] {
  deckItems = built.filter(isDeckRow).reduce((all, row) => all.concat(row.items), [] as PlexItem[]);
  return saved
    .deckRows(deckItems)
    .concat(built.filter((row) => !isDeckRow(row)))
    .map((fresh) => saved.refreshed(rows, fresh));
}

/* One page of one server's section, for the merge walk. */
function pageFetcher(): MergeFetch {
  return (part, offset) =>
    plexItems(part.server, part.key, offset, rowModel.PAGE, part.filter).then((page) => ({
      items: page.items,
      total: page.total,
    }));
}

function allRow(
  section: BrowseSection,
  title?: string,
  filter?: Record<string, string | number>,
  tag?: string,
): Row {
  /* type 2 asks a show section for shows rather than every episode in it. */
  const base: Record<string, string | number> = {
    type: section.type === 'show' ? 2 : 1,
    ...filter,
  };
  const parts: MergePart[] = section.parts.map((part) => ({
    server: part.server,
    key: part.key,
    updatedAt: part.updatedAt ?? 0,
    filter: base,
    tag: tag ?? '',
  }));
  return rowModel.merged(
    'all',
    title || (section.type === 'show' ? 'All shows' : 'All films'),
    parts,
    pageFetcher(),
  );
}

/* A section's length, cheaply: size=0 returns totalSize and no items, once
   per server. The merged length is the sum less whatever duplicates the walk
   has found so far, so it only gets more accurate. */
function primeTotals(row: Row | undefined, isCurrent: () => boolean) {
  if (!row || row.kind !== 'merge') return;
  const jobs = row.state.streams.map((one) => {
    if (one.total) return Promise.resolve();
    const cacheKey = `${one.part.server.id}:${one.part.key}:${one.part.tag ?? ''}`;
    return cached.total
      .get(cacheKey)
      .then((hit) => {
        if (hit?.total && hit.updatedAt === one.part.updatedAt) {
          one.total = hit.total;
          return;
        }
        return plexItems(one.part.server, one.part.key, 0, 0, one.part.filter).then((page) => {
          one.total = page.total;
          void cached.total.put(cacheKey, {
            updatedAt: one.part.updatedAt,
            total: page.total,
          });
        });
      })
      .catch((error: Error) => {
        debug(`count: ${error.message}`);
      });
  });
  Promise.all(jobs).then(() => {
    if (!isCurrent()) return;
    row.total = merge.estimate(row.state);
    render();
    debug(
      row.title +
        ': about ' +
        row.total +
        ' across ' +
        row.state.streams.length +
        ' server' +
        (row.state.streams.length === 1 ? '' : 's'),
    );
  });
}

/* Replace Continue watching in the rows, keeping focus where it is. Select
   mode owns the row while it lasts, so it is left alone; a results page has
   parked the rows, and those are the ones that get the new deck. */
function landDeck(deck: PlexItem[]) {
  if (deckpick.rowAt() >= 0 || mode !== 'library') return;
  if (pageDefinition(viewKey)) return landNext(deck);
  deckItems = deck;
  const held = search.parkedRows();
  const parked = held !== null;
  const target = held ?? rows;
  const placed = saved.placeDeck(target, deckCut(), parked || loadingRow ? -1 : rowIndex);
  if (!placed.changed) return;
  if (!parked && !loadingRow) rowIndex = placed.focus;
  const section = viewSection();
  if (section) {
    if (!parked && hasAll(viewKey)) noteCategories(section);
    cacheLists(section, target);
  }
  if (parked) return;
  rail.invalidateEmpty();
  render();
}

function landNext(deck: PlexItem[]) {
  const definition = pageDefinition(viewKey);
  if (!definition || !rows.some(isDeckRow)) return;
  rowIndex = saved.placeDeck(rows, saved.pageDeck(definition, deck), rowIndex).focus;
  saveRows(definition, rows);
  if (definition.id !== 'home') void deckForLaunch(deck);
  rail.invalidateEmpty();
  render();
}

/* The cache holds the rows as they are, so a deck that landed ahead of the
   hubs is what the next launch paints. */
function cacheLists(section: BrowseSection, held: Row[]) {
  const lists: { id: string; title: string; items: PlexItem[] }[] = [];
  held.forEach((row) => {
    if (row.kind !== 'list' || row === loadingRow || isDeckRow(row)) return;
    lists.push({ id: row.id, title: row.title, items: row.items });
  });
  void cached.rows.put(sectionRowsKey(viewKey), { rows: saved.deckRows(deckItems).concat(lists) });
  if (viewKey !== 'home') void deckForLaunch(deckItems);
}

/* The next launch opens on Home, whichever page the deck landed on. */
async function deckForLaunch(deck: PlexItem[]) {
  const home = pageDefinition('home');
  if (!home) return;
  const hit = await cached.rows.get(rowsKey(home));
  if (!hit?.rows?.length) return;
  const lists = (hit.rows as { id: string; title: string; items: PlexItem[] }[]).filter(
    (row) => !isDeckRow(row),
  );
  await cached.rows.put(rowsKey(home), {
    rows: saved.deckRows(saved.pageDeck(home, deck)).concat(lists),
  });
}

/* Ask the servers again what is on deck. Called on coming back from the
   player, when the history `mine` filters by is also a launch old. */
export function refreshDeck(forgetHistory?: boolean) {
  const section = viewSection();
  if (!section || mode !== 'library') return;
  if (forgetHistory) devices.forgetHistory();
  saved.clear();
  const isCurrent = generationGuard();
  saved
    .fetchDeck(saved.serversOf(section.parts), true)
    .then((lists) => {
      if (isCurrent()) landDeck(saved.buildDeck(lists));
    })
    .catch((error: Error) => {
      debug(`deck: ${error.message}`);
    });
}

/* focusRow lands on a named category once its section is built, which is what
   picking one out of the sidebar has to do when it belongs to another
   section. */
function loadView(name: string, allowFetch: boolean, focusRow?: number) {
  const definition = pageDefinition(name);
  if (definition) return openPage(definition, allowFetch);
  keepPage();
  const here = mode === 'library' && viewKey === name;
  /* Asking again for the page on screen leaves it there until the answer lands. */
  const stay = here && rows.length > 0 && !loadingRow && deckpick.rowAt() < 0 && !search.active();
  const page = here ? undefined : saved.recall(name);
  viewKey = name;
  const withAll = hasAll(name);
  wantRow = focusRow || 0;
  if (stay) generation++;
  else reset('library');
  const isCurrent = generationGuard();
  const section = viewSection(name);
  if (!section) return;
  if (page) {
    rows = page.rows;
    rowIndex = focusRow === undefined ? page.rowIndex : clamp(focusRow, 0, rows.length - 1);
    deckItems = page.deckItems;
    loadedAt = page.loadedAt;
    if (withAll) noteCategories(section);
    render();
    if (saved.isFresh(page) || !allowFetch) return;
  } else if (!stay) {
    loadingRow = rowModel.list('loading', section.title, []);
    loadingRow.total = 9;
    rows = [loadingRow];
    render();
  }
  void (page || stay ? Promise.resolve(undefined) : cached.rows.get(sectionRowsKey(name)))
    .then((hit) => {
      if (!isCurrent()) return;
      if (hit?.rows?.length) {
        loadingRow = null;
        rows = listRows(hit.rows as { id: string; title: string; items: PlexItem[] }[]);
        if (withAll) rows.push(allRow(section));
        loadedAt = 0;
        if (withAll) noteCategories(section);
        rowIndex = clamp(wantRow, 0, rows.length - 1);
        primeTotals(rows[rows.length - 1], isCurrent);
        render();
        debug(section.title + ': rows from cache');
      }
      if (!allowFetch) return;

      /* Continue watching is per server; the category rows are per section. The
       deck is one request per server and is painted the moment it lands, rather
       than waiting behind the hubs, which are one per section part. */
      const reachable = saved.serversOf(section.parts);
      const deckLists = saved.fetchDeck(reachable, false);
      deckLists
        .then((lists) => {
          if (isCurrent()) landDeck(saved.buildDeck(lists));
        })
        .catch((error: Error) => {
          debug(`deck: ${error.message}`);
        });
      return Promise.all([deckLists, sectionHubs(section.parts)]).then((results) => {
        if (!isCurrent()) return;
        const built: { id: string; title: string; items: PlexItem[] }[] = [];

        const deck = saved.buildDeck(results[0]);
        built.push(...saved.deckRows(deck));

        saved.mergeHubs(results[1]).forEach((hub) => {
          built.push(hub);
        });

        void cached.rows.put(sectionRowsKey(name), { rows: built });
        const heldId = focusedRow() === loadingRow ? undefined : focusedRow()?.id;
        const walked = rows[rows.length - 1];
        const last = withAll && (page && walked?.kind === 'merge' ? walked : allRow(section));
        loadingRow = null;
        rows = listRows(built);
        if (last) rows.push(last);
        loadedAt = Date.now();
        if (withAll) noteCategories(section);
        const heldAt = rows.findIndex((row) => row.id === heldId);
        rowIndex = heldAt >= 0 ? heldAt : clamp(rowIndex || wantRow, 0, rows.length - 1);
        primeTotals(rows[rows.length - 1], isCurrent);
        render();
        debug(
          `${section.title}: ${rows.length} rows from ${reachable.length} server` +
            (reachable.length === 1 ? '' : 's'),
        );
      });
    })
    .catch((error: Error) => {
      if (!isCurrent()) return;
      debug(`rows: ${error.message}`);
      if (!rows.length || loadingRow) toast('Could not reach the servers');
    });
}

/* A defined page: its rows from loadPage, over whatever it last showed until each lands. */
function openPage(definition: PageDefinition, allowFetch: boolean): void {
  keepPage();
  const section = viewSection(definition.id);
  if (!section) return;
  const again = mode === 'library' && viewKey === definition.id;
  viewKey = definition.id;
  if (!again && restore(definition.id, 'library')) return;
  const onScreen = loadingRow || !rows.length ? undefined : { rows, rowIndex };
  const shown = again ? onScreen : saved.recall(definition.id);
  reset('library');
  painted = shown ? shown.rows : [];
  if (shown) {
    rows = painted;
    rowIndex = clamp(shown.rowIndex, 0, Math.max(0, rows.length - 1));
  } else {
    loadingRow = rowModel.list('loading', definition.title, []);
    loadingRow.total = 9;
    rows = [loadingRow];
  }
  render();
  const mine = generation;
  if (!allowFetch) {
    if (!shown) void paintSaved(definition, () => mine === generation && !!loadingRow);
    return;
  }
  const loading = loadPage(definition, section.parts, () => generation, landPage);
  if (!shown) void paintSaved(definition, () => mine === generation && !loading.rows.length);
}

/* The rows on screen before the page's own land, each kept while it is what landed. */
let painted: Row[] = [];

async function paintSaved(definition: PageDefinition, stillEmpty: () => boolean): Promise<void> {
  const hit = await cached.rows.get(rowsKey(definition));
  const kept = (hit?.rows ?? []) as { id: string; title: string; items: PlexItem[] }[];
  if (!stillEmpty() || !kept.length) return;
  painted = kept.map((row) => {
    const made = definition.rows.find((one) => one.id === row.id);
    if (!made) return rowModel.list(row.id, row.title, row.items);
    const ranked = made.source.from === 'tmdb' ? made.source.ranked : undefined;
    return definedRow(made, row.title, { items: row.items, pages: 1, ranked });
  });
  loadingRow = null;
  rows = painted;
  render();
}

/* The page in its definition's order: a landed row, or the one shown before if that is what landed, so the rail
   redraws only what changed; until the page has finished, a row yet to land keeps the one shown before. */
function overSaved(page: PageState): Row[] {
  const out: Row[] = [];
  page.definition.rows.forEach((made) => {
    const fresh = page.rows.find((one) => one.id === made.id);
    const old = painted.find((one) => one.id === made.id);
    if (fresh && old && saved.sameRow(old, fresh)) out.push(old);
    else if (fresh) out.push(fresh);
    else if (old && !page.loadedAt) out.push(old);
  });
  return out;
}

/* The focus stays on its row, wherever rows landing above it have moved that row to. */
function landPage(page: PageState): void {
  if (page.generation !== generation) return;
  const focusedId = focusedRow()?.id;
  loadingRow = null;
  rows = overSaved(page);
  const at = rows.findIndex((row) => row.id === focusedId);
  rowIndex = at >= 0 ? at : clamp(rowIndex, 0, Math.max(0, rows.length - 1));
  deckItems = page.deckItems;
  loadedAt = page.loadedAt;
  render();
}

/* ---------- walking the merge ---------- */

/* Debounced: scrolling through twenty screens must not fire twenty walks,
   only one for wherever you come to rest. */
function scheduleWalk() {
  if (pageTimer) clearTimeout(pageTimer);
  pageTimer = setTimeout(() => {
    const row = menubar.settling() ? undefined : focusedRow();
    if (row?.kind === 'paged') {
      void walkPaged(row);
      return;
    }
    if (!row || row.kind !== 'merge') return;
    if (rowModel.haveUpTo(row) > rowModel.needsUpTo(row)) return;
    const isCurrent = generationGuard();
    const had = rowModel.haveUpTo(row);
    const was = row.total;
    merge
      .advance(row.state, rowModel.needsUpTo(row))
      .then(() => {
        if (!isCurrent()) return;
        row.total = merge.estimate(row.state);
        /* Only repaint if the walk actually produced something, or this would
         schedule itself for ever once the servers are exhausted. */
        if (rowModel.haveUpTo(row) === had && row.total === was) return;
        rail.invalidateEmpty();
        render();
      })
      .catch((error: Error) => {
        if (!isCurrent()) return;
        debug(`walk: ${error.message}`);
      });
  }, 150);
}

/* One row of the collection's films. The merge walks by title, so each page is
   keyed by (server rank, position) instead: the preferred server's films in its
   own collection order, then the other copies' extras. */
function loadCollection(entry: router.CollectionEntry) {
  reset('collection');
  collectionTitle = entry.title;
  const preferred = servers.preferred();
  const ranked = entry.parts
    .map((one) => ({ server: servers.get(one.server), key: one.key }))
    .filter((one): one is { server: PlexServer; key: string } => !!one.server)
    .sort((one, two) => Number(two.server.id === preferred) - Number(one.server.id === preferred));
  const parts: MergePart[] = ranked.map((one) => ({
    server: one.server,
    key: one.key,
    updatedAt: 0,
    tag: `col${one.key}`,
  }));
  const fetch: MergeFetch = async (part, offset) => {
    const rank = parts.indexOf(part);
    const page = await plexCollectionItems(part.server, part.key, offset, rowModel.PAGE);
    page.items.forEach((item, position) => {
      item.titleSort = `${String(100 + rank)}${String(1000000 + offset + position)}`;
    });
    return page;
  };
  rows = [rowModel.merged('collection', entry.title, parts, fetch)];
  loadedAt = Date.now();
  render();
}

/* Three empty pages running and the row is taken to be spent, so a list that
   TMDB pads with titles under the vote floor cannot ask for ever. */
const MAX_EMPTY_PAGES = 3;

/* Set while Kids is up, so a row's later pages are filtered as its first was. */
let keepHeld: ((entry: DiscoveryEntry) => boolean) | undefined;

/* Asks for pages until the row has what the focus needs, one request in flight,
   and only for the row that is focused when the walk starts. */
async function walkPaged(row: PagedRow): Promise<void> {
  if (!rowModel.wantsMore(row)) return;
  const more = pagers.get(row);
  if (!more) return;
  const isCurrent = generationGuard();
  const was = row.total;
  row.asking = true;
  let empty = 0;
  try {
    while (
      empty < MAX_EMPTY_PAGES &&
      row.next <= row.pages &&
      rowModel.haveUpTo(row) <= rowModel.needsUpTo(row)
    ) {
      const before = row.total;
      // eslint-disable-next-line no-await-in-loop -- one page at a time, by design
      const got = await more(row.next);
      if (!isCurrent()) return;
      row.pages = got.pages;
      rowModel.extend(row, got.entries);
      empty = row.total === before ? empty + 1 : 0;
    }
    if (empty >= MAX_EMPTY_PAGES) row.next = row.pages + 1;
  } catch (error) {
    if (isCurrent()) debug(`walk: ${(error as Error).message}`);
    return;
  } finally {
    row.asking = false;
  }
  if (!isCurrent() || row.total === was) return;
  rail.invalidateEmpty();
  render();
}

/* ---------- kids ---------- */

const KIDS_LIBRARY = /kids/i;

/* What on the deck is for children: from a library named Kids, or a film in the held set. */
function kidsWatching(set: Set<string> | null): PlexItem[] {
  return deckItems.filter((item) => {
    if (KIDS_LIBRARY.test(item.librarySectionTitle ?? '')) return true;
    const tmdbKey = kids.keyOf(item);
    return set !== null && tmdbKey !== null && set.has(tmdbKey);
  });
}

/** Yellow: straight to the Kids page, whatever the rail was showing. */
export function openKids(): void {
  sidebar.close();
  menu.close();
  menubar.close();
  menubar.abandon();
  setPage(router.indexOf('kids'));
  showMode('kids', 'kids', loadKids, true);
}

function loadKids() {
  reset('kids');
  const isCurrent = generationGuard();

  const watching = kidsWatching(null);
  if (watching.length) rows.push(rowModel.list(WATCHING_ID, WATCHING, watching));
  render();

  /* The index may take a full build on a cold cache, and may fail. The TMDB
     rows start at once: New and coming needs no index, and the others are held
     back until the set lands. */
  let set: Set<string> | null = null;
  let failed = false;
  const waiting: {
    title: string;
    items: DiscoveryEntry[];
    category: DiscoveryCategory;
    pages: number;
  }[] = [];
  keepHeld = (entry) => (set ? kids.isHeld(set, entry) : !failed);

  const rowsDone = discovery.load({
    isCurrent: isCurrent,
    categories: settings.kidsCategories,
    keep: keepHeld,
    add: (title, items, category, pages) => {
      if (category.kind !== 'upcoming' && !set) {
        if (!failed) waiting.push({ title, items, category, pages });
        return;
      }
      addDiscoveryRow(title, items, category, pages);
    },
  });

  const heldDone = kids.held().then(
    (got) => {
      if (!isCurrent()) return;
      set = got;
      const full = kidsWatching(got);
      if (full.length > watching.length) {
        const row = rowModel.list(WATCHING_ID, WATCHING, full);
        if (watching.length) rows[0] = row;
        else rows.unshift(row);
        render();
      }
      waiting.forEach((held) => {
        const entries = held.items.filter((entry) => kids.isHeld(got, entry));
        if (entries.length) addDiscoveryRow(held.title, entries, held.category, held.pages);
      });
    },
    (error: Error) => {
      failed = true;
      debug(`kids index failed: ${error.message}`);
    },
  );

  void Promise.all([rowsDone, heldDone]).then(() => {
    if (!isCurrent()) return;
    loadedAt = Date.now();
    if (rows.length) return;
    message(
      'Nothing to show',
      'No kids titles on the servers match what TMDB lists. BACK to return.',
    );
  });
}

/* ---------- discovery ---------- */

/* A Discovery tile is looked up on the servers only once you have stopped on
   it, on the same stillness the backdrop waits for — so sweeping a row costs
   nothing and painting the page costs nothing at all. */
function scheduleResolve(item: PlexItem) {
  if (resolveTimer) clearTimeout(resolveTimer);
  const entry = item as DiscoveryEntry;
  if (!discovery.isEntry(item) || entry._resolved !== undefined) return;
  const mine = generation;
  resolveTimer = setTimeout(() => {
    if (menubar.settling()) return;
    void discovery.resolve(entry).then(() => {
      if (mine === generation && focusedItem() === item) render();
    });
  }, RESOLVE_HOLD);
}

/* Seeds for the recommended row, out of the Continue watching row already in
   memory. Asking a server for them would cost the page its whole point. */
function deckSeeds() {
  const out = [];
  for (let i = 0; i < deckItems.length && out.length < MAX_SEEDS; i++) {
    const id = plexTmdbId(deckItems[i]);
    if (id && out.indexOf(id) < 0) out.push(id);
  }
  return out;
}

/* Rows appear as they arrive rather than all at the end — the first one lands
   while the rest are still being fetched. */
function addDiscoveryRow(
  title: string,
  items: PlexItem[],
  category: DiscoveryCategory,
  pages: number,
) {
  const more =
    category.kind === 'recommended'
      ? undefined
      : (page: number) => discovery.more(category, deckSeeds(), page, keepHeld);
  rows.push(
    rowOf(`${category.kind}:${title}`, title, category.sub, {
      items,
      pages,
      ranked: category.ranked,
      more,
    }),
  );
  render();
}

function leaveMode() {
  if (mode === 'library') return false;
  loadView(viewKey, true);
  return true;
}

/* ---------- keys ---------- */

/* A tap opens the film; holding OK on a film offers to change its watched
   state. Anything else held is a tap. */
const okHold = createHold(openFocused, () => {
  const chosen = focusedItem();
  if (chosen && chosen.type === 'movie') deckpick.openFilmMenu(chosen);
  else {
    okHold.cancel(); // the release will go to the page this opens
    openFocused();
  }
});

function openFocused() {
  const chosen = focusedItem();
  const trailer = (chosen as DiscoveryEntry | null)?._tmdb?.trailer;
  if (chosen && trailer && options.onTrailer) options.onTrailer(trailer, chosen.title ?? '');
  else if (chosen && options.onOpen) options.onOpen(chosen);
}

/* Home's search bar: OK opens search, Up the menu, Down and BACK the first row. */
function barKey(code: number): boolean {
  onBar = false;
  if (code === KEY.OK) search.open();
  else if (code === KEY.UP) menubar.open(pageId(), rows[0]?.title ?? '');
  else if (code !== KEY.DOWN && !isBack(code)) onBar = true;
  render();
  return true;
}

/** OK acts on release, so a hold can open the film menu instead. */
export function keyUp(code: number): void {
  if (code === KEY.OK) okHold.up();
}

export function key(code: number): boolean {
  if (okHold.swallow(code)) return true;
  if (code !== KEY.OK) okHold.cancel();
  if (menu.isOpen()) return menu.key(code);
  if (sidebar.isOpen()) return sidebar.key(code);
  if (menubar.isOpen()) return menuKey(code);

  if (deckpick.key(code)) return true;
  if (onBar) return barKey(code);
  let row = focusedRow();
  const K = KEY;

  switch (code) {
    case K.LEFT:
      if (row && row.focus > 0) {
        row.focus--;
        render();
      }
      break;
    case K.RIGHT:
      if (row && row.focus < row.total - 1) {
        row.focus++;
        render();
      }
      break;
    case K.UP:
      if (rowIndex > 0) {
        rowIndex--;
        render();
      } else if (look() === 'home') {
        onBar = true;
        render();
      } else menubar.open(pageId(), rows[0]?.title ?? '');
      break;
    case K.DOWN:
      if (rowIndex < rows.length - 1) {
        rowIndex++;
        render();
      }
      break;
    case K.OK:
      okHold.down();
      break;
    case K.RED: // red, on remotes that have it
      search.open();
      break;
    case deckpick.GREEN:
      startPicking();
      break;
    default:
      if (!isBack(code)) return false;
      if (!search.back() && !leaveMode()) options.onExit?.();
      break;
  }
  return true;
}
