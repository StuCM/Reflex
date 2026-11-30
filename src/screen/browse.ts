/* What is in the rails, and where the focus is: sections, rows, focus, mode.

   Nothing here holds a whole section. The All row is virtual over the servers'
   own totals and walks them in title order only as far as you scroll. */
import {
  collectionItems as plexCollectionItems,
  hideFromDeck as plexHideFromDeck,
  sectionHubs,
  items as plexItems,
  scrobble as plexScrobble,
  unscrobble as plexUnscrobble,
  search as plexSearch,
  tmdbId as plexTmdbId,
} from '../api/plex/library';
import { autoplayLabel, cycleAutoplay } from './player';
import { cycleTheme, themeLabel } from './showpage';
import { identity } from '../rules/identity';

interface DeckJob {
  entry: PlexItem;
  copies: PlexItem[];
}
import * as cached from '../data/cached';
import * as devices from '../data/devices';
import { report as panelReport } from '../core/panel';
import * as discovery from '../data/discovery';
import * as kids from '../data/kids';
import settings from '../core/config';
import * as saved from './pages';
import * as router from './router';
import * as masthead from '../view/masthead';
import * as glyphs from '../view/glyphs';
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
const searchInput = must('search-input') as HTMLInputElement;
const hintLine = must('browse-hint');
const confirmHost = must('confirm');
const holdHost = must('hold-menu');

interface BrowseSection {
  title: string;
  type: 'movie' | 'show';
  parts: MergePart[];
  current?: boolean;
}

type Mode = 'library' | 'kids' | 'discover' | 'collection';

interface BrowseOptions {
  onOpen?: (item: PlexItem) => void;
  onShow?: (item: PlexItem) => void;
  onExit?: () => void;
  [key: string]: unknown;
}

let sections: BrowseSection[] = [];
/** Snapshot key of the library page showing or last shown: home, movies, tv, or libN from the sidebar. */
let viewKey = 'home';
let homeSection: BrowseSection | undefined;
let rows: Row[] = [];
let rowIndex = 0;
/** section title -> its row titles, for the sidebar. */
const cats: Record<string, string[]> = {};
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
/** Rows parked while showing search results. */
let savedRows: Row[] | null = null;
/** Non-null while the results page is showing. */
let searchQuery: string | null = null;
/** Bumps on any row change, kills stale paints. */
let generation = 0;
let pageTimer: ReturnType<typeof setTimeout> | null = null;
/** A Discovery tile, once you stop on it. */
let resolveTimer: ReturnType<typeof setTimeout> | null = null;
const RESOLVE_HOLD = 420; // the stillness the backdrop also waits for
const MAX_SEEDS = 8; // titles the recommended row is built from
let options: BrowseOptions = {};

let picking = false; // green has the deck row in select mode
/** The entries picked, while it has. */
let picks: PlexItem[] = [];
let pickAt = -1; // the row that is happening on
let pickTitle = ''; // and what it was called

const RESULTS_PER_ROW = 10;
const WATCHING = saved.WATCHING;
const isDeckRow = saved.isDeckRow;
/* KEY carries red, which search already uses; green is free on this
   screen and is the only other key the Magic Remote's siblings all have. */
const GREEN = 404;

/* One section per kind of thing this app can play, whatever the servers call
   their libraries. Music and photos are neither, so they are left out. */
const SECTION_TITLES: Record<'movie' | 'show', string> = {
  movie: 'Movies',
  show: 'TV Shows',
};
const SECTION_ORDER: ('movie' | 'show')[] = ['movie', 'show'];

export function init(chosen: BrowseOptions) {
  options = chosen;
  /* Enter from the on-screen keyboard arrives on the input, not the document.
     It must not go on to reach the browse key handler: runSearch switches
     back to the browse view synchronously, so by the time the event bubbled
     up it would read as OK on whatever was focused before the search. */
  searchInput.addEventListener(
    'keydown',
    (event) => {
      if (event.keyCode !== KEY.OK) return;
      event.preventDefault();
      event.stopPropagation();
      runSearch();
    },
    false,
  );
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

export function render() {
  browseView.classList.toggle('results', !!searchQuery);
  const board = !searchQuery && (viewKey === 'movies' || viewKey === 'tv');
  /* Below the first row the hero becomes a band, except on Movies and TV. */
  browseView.classList.toggle('dense', !board && rowIndex !== 0);
  rail.render(rows, rowIndex, board);
  menubar.tabs(router.IDS, pageId());
  setDrift(focusedRow()?.focus ?? 0, rowIndex);
  masthead.render(focusedRow() ?? null, focusedItem(), rows.length > 0 && !loadingRow);
  masthead.showFacts(focusedItem());
  const focused = focusedItem();
  if (focused) scheduleResolve(focused);
  markPicks();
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

function serversOf(section: BrowseSection): PlexServer[] {
  const out: PlexServer[] = [];
  const seen: Record<string, true> = {};
  section.parts.forEach((part) => {
    if (seen[part.server.id]) return;
    seen[part.server.id] = true;
    out.push(part.server);
  });
  return out;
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
  if (mode === 'kids' || mode === 'discover') return mode;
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
router.register('movies', (settled) => showPage('movies', settled));
router.register('tv', (settled) => showPage('tv', settled));
router.register('kids', (settled) => showMode('kids', 'kids', loadKids, settled));
router.register('discover', (settled) => showMode('discover', 'discover', loadDiscover, settled));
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
    openSearch();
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
  if (picking) return pickAt;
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
  rows[at] = rowModel.list(WATCHING, deckCut());
  rowIndex = at;
  render();
}

/* ---------- clearing Continue watching ----------

   The row grows and never shrinks, and Plex's own way out is marking things
   watched — which for a series two seasons in means losing the fact that you
   have seen two. So an item is hidden where the server can, and only where it
   cannot is the user asked to mark it watched instead. Nothing goes without a
   confirmation, and nothing leaves the row before the server has agreed. */

function pickIndex(item: PlexItem): number {
  const wanted = identity(item);
  for (let i = 0; i < picks.length; i++) if (identity(picks[i]) === wanted) return i;
  return -1;
}

/* Amber on tiles the rail has already drawn. The row model knows nothing
   about a mode that lasts seconds, and Rail owns no state to teach. */
function markPicks() {
  const tiles = document.querySelectorAll('#rows .tile');
  tiles.forEach((element) => {
    const tile = element as RailTileElement;
    tile.classList.toggle('picked', !!(picking && tile._item && pickIndex(tile._item) >= 0));
  });
}

function paintPicking() {
  const row = rows[pickAt];
  if (!row || row.kind !== 'list') return;
  /* A new row object rather than a renamed one: the rail repaints a label
     only when the row it is handed changes identity. */
  const renamed = rowModel.list(
    picking ? `Select to remove — ${picks.length} picked` : pickTitle,
    row.items,
  );
  renamed.focus = row.focus;
  rows[pickAt] = renamed;
  hintLine.textContent =
    '◀ ▶ move  ·  OK picks one  ·  green removes what is picked  ·  ' +
    'BACK leaves it all as it was';
  hintLine.classList.toggle('hidden', !picking);
  render();
}

function startPicking() {
  const at = watchingRowIndex();
  if (at < 0 || at !== rowIndex) {
    toast('Green clears things out of Continue watching');
    return;
  }
  if (!rows[at]?.total) {
    toast('Nothing part-watched to remove');
    return;
  }
  picking = true;
  pickAt = at;
  pickTitle = rows[at]?.title ?? WATCHING;
  picks = [];
  paintPicking();
}

function stopPicking() {
  if (!picking) return;
  picking = false;
  picks = [];
  paintPicking();
}

function togglePick() {
  const item = focusedItem();
  let at;
  if (!item) return;
  at = pickIndex(item);
  if (at >= 0) picks.splice(at, 1);
  else picks.push(item);
  paintPicking();
}

/* The confirmation, in the shared menu shell — a title saying what will
   happen and to how many, the action, and Cancel. Cancel is what it lands on:
   the action is one key away and never the default. */
function askThen(count: number, action: string, run: () => void) {
  const hide = action === 'hide';
  menu.open({
    host: confirmHost,
    tabs: [
      {
        label: hide ? `Remove ${count} from Continue watching` : `Mark ${count} watched`,
        note: hide
          ? 'They stay part-watched.'
          : 'This server cannot hide them. Marking a show watched marks ' + 'every episode.',
        rows: () => {
          return [
            { label: hide ? 'Remove them' : 'Mark them watched', value: 'go' },
            { label: 'Cancel', on: true, value: null },
          ];
        },
      },
    ],
    onChoose: (value: unknown) => {
      if (value === 'go') run();
    },
    onClose: render,
  });
}

/* Marking an episode watched only advances the deck to the next episode, so
   the series stays in the row. Its show is what removes it — and marks every
   episode of it, which is why this path is confirmed in exactly those
   words. */
function watchedKey(copy: PlexItem): string {
  if (copy.type === 'episode' && copy.grandparentRatingKey) return copy.grandparentRatingKey;
  return copy.ratingKey;
}

/* Out of the row and out of the cache, so a reload does not bring it back.
   ponytail: the whole section's cached rows go rather than the one row —
   Continue watching is per account and so sits in every section's entry, and
   they are refetched on the next visit anyway. */
function dropFromDeck(entry: PlexItem) {
  const gone = identity(entry);
  saved.clear();
  deckItems = deckItems.filter((held) => identity(held) !== gone);
  sections.concat(homeSection ?? []).forEach((section) => void cached.rows.drop(section.title));
  rows.forEach((current, at) => {
    if (current.kind !== 'list' || !(isDeckRow(current) || (picking && at === pickAt))) return;
    const items = current.items.filter((held) => identity(held) !== gone);
    const row = rowModel.list(current.title, items);
    row.focus = clamp(current.focus, 0, Math.max(0, row.total - 1));
    rows[at] = row;
  });
}

/* A job is an entry and the copies of it still to be dealt with — a film on
   both servers is still in the row if only one of them is told, and a copy
   that has already been hidden must not then be marked watched as well. */
function jobFor(entry: PlexItem): DeckJob {
  const folded = (entry as merge.Folded)._folded ?? [];
  const copies = merge.sources(entry);
  folded.forEach((item) => copies.push(...merge.sources(item)));
  return { entry: entry, copies };
}

/* The entry leaves the row only once every copy of it has gone; whatever a
   server would not hide comes back as `copies` for the caller to ask about. */
interface ClearResult {
  ok?: boolean;
  needsWatched?: boolean;
  copies?: PlexItem[];
}

function clearFromDeck(job: DeckJob, action: string): Promise<ClearResult> {
  return Promise.all(
    job.copies.map((copy) => {
      const server = servers.of(copy);
      if (!server) return Promise.resolve(false);
      if (action !== 'watched') return plexHideFromDeck(server, copy.ratingKey);
      return plexScrobble(server, watchedKey(copy)).then(() => true);
    }),
  ).then(
    (done): ClearResult => {
      const refused = job.copies.filter((_copy, at) => !done[at]);
      if (refused.length) return { needsWatched: true, copies: refused };
      dropFromDeck(job.entry);
      return { ok: true };
    },
    (error: Error): ClearResult => {
      debug(`clear: ${error.message}`);
      return { ok: false };
    },
  );
}

/* Clear a list of jobs, asking again about only the copies the server would
   not hide. A server that refuses both leaves its item in the row and says
   so. */
function clearAll(jobs: DeckJob[], action: string, after?: () => void) {
  Promise.all(
    jobs.map((job) => {
      return clearFromDeck(job, action);
    }),
  ).then((results) => {
    const again: DeckJob[] = [];
    let failed = 0;
    results.forEach((result, at) => {
      const job = jobs[at];
      if (result.ok || !job) return;
      if (result.needsWatched) again.push({ entry: job.entry, copies: result.copies ?? [] });
      else failed++;
    });
    if (picking) {
      picks = again.map((job) => job.entry);
      paintPicking();
    } else render();
    if (failed) {
      toast(`${failed}${failed === 1 ? ' was' : ' were'} refused — still in the row`);
    }
    if (again.length) {
      askThen(again.length, 'watched', () => {
        clearAll(again, 'watched', after);
      });
      return;
    }
    stopPicking();
    if (after) after();
  });
}

/* Green a second time: confirm everything picked. */
function confirmPicks() {
  const chosen = picks.map(jobFor);
  if (!chosen.length) {
    toast('Nothing picked — OK picks the tile you are on');
    return;
  }
  askThen(chosen.length, 'hide', () => {
    clearAll(chosen, 'hide');
  });
}

/* The same action for one title, from its own page. */
export function clearOne(entry: PlexItem, after?: () => void) {
  askThen(1, 'hide', () => {
    clearAll([jobFor(entry)], 'hide', after);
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

function activate(choice: { kind: string; index?: number; row?: number; type?: string | null }) {
  if (choice.kind === 'search') {
    openSearch();
    return;
  }
  if (choice.kind === 'watching') {
    /* Kids and discovery have no Continue watching row, so the library comes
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
  if (choice.kind === 'discover') {
    loadDiscover();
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
  cats[section.title] = rows.map((row) => row.title);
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
  picking = false;
  picks = [];
  hintLine.classList.add('hidden');
  render();
}

const collectionKey = (title: string) => `collection:${title}`;

function snapshotKey(): string {
  if (mode === 'collection') return collectionKey(collectionTitle);
  return mode === 'library' ? viewKey : mode;
}

/* The page on screen, put by for when it is come back to. A page that has not finished loading has loadedAt 0 and is not kept. */
function keepPage() {
  if (searchQuery !== null || !rows.length || loadingRow) return;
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
function listRows(built: { title: string; items: PlexItem[] }[]): Row[] {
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
  const tmdbPage = viewKey === 'movies' || viewKey === 'tv';
  if (picking || mode !== 'library') return;
  if (tmdbPage) return viewKey === 'tv' ? landNext(deck) : undefined;
  deckItems = deck;
  const parked = searchQuery !== null && savedRows !== null;
  const target = (parked ? savedRows : rows) ?? rows;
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
  if (!rows.some((row) => row.title === saved.NEXT_TITLE)) return;
  rowIndex = saved.placeDeck(rows, saved.splitDeck(deck).episodes, rowIndex).focus;
  rail.invalidateEmpty();
  render();
}

/* The cache holds the rows as they are, so a deck that landed ahead of the
   hubs is what the next launch paints. */
function cacheLists(section: BrowseSection, held: Row[]) {
  const lists: { title: string; items: PlexItem[] }[] = [];
  held.forEach((row) => {
    if (row.kind !== 'list' || row === loadingRow || isDeckRow(row)) return;
    lists.push({ title: row.title, items: row.items });
  });
  void cached.rows.put(section.title, { rows: saved.deckRows(deckItems).concat(lists) });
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
    .fetchDeck(serversOf(section), true)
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
  if (name === 'movies' || name === 'tv') return loadPageRows(name, allowFetch);
  keepPage();
  const here = mode === 'library' && viewKey === name;
  /* Asking again for the page on screen leaves it there until the answer lands. */
  const stay = here && rows.length > 0 && !loadingRow && !picking && searchQuery === null;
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
    loadingRow = rowModel.list(section.title, []);
    loadingRow.total = 9;
    rows = [loadingRow];
    render();
  }
  void (page || stay ? Promise.resolve(undefined) : cached.rows.get(section.title))
    .then((hit) => {
      if (!isCurrent()) return;
      if (hit?.rows?.length) {
        loadingRow = null;
        rows = listRows(hit.rows as { title: string; items: PlexItem[] }[]);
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
      const reachable = serversOf(section);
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
        const built: { title: string; items: PlexItem[] }[] = [];

        const deck = saved.buildDeck(results[0]);
        built.push(...saved.deckRows(deck));

        saved.mergeHubs(results[1]).forEach((hub) => {
          built.push(hub);
        });

        void cached.rows.put(section.title, { rows: built });
        const heldTitle = focusedRow() === loadingRow ? undefined : focusedRow()?.title;
        const walked = rows[rows.length - 1];
        const last = withAll && (page && walked?.kind === 'merge' ? walked : allRow(section));
        loadingRow = null;
        rows = listRows(built);
        if (last) rows.push(last);
        loadedAt = Date.now();
        if (withAll) noteCategories(section);
        const heldAt = rows.findIndex((row) => row.title === heldTitle);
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

/* Movies and TV: TMDB rows, no hub, nothing written to the library's cached rows. */
function loadPageRows(name: 'movies' | 'tv', allowFetch: boolean): void {
  keepPage();
  const section = viewSection(name);
  if (!section) return;
  const again = mode === 'library' && viewKey === name;
  viewKey = name;
  if ((!again && restore(name, 'library')) || !allowFetch) return;
  reset('library');
  const isCurrent = generationGuard();
  void saved.loadPageRows(name, serversOf(section), isCurrent, addDiscoveryRow).then((deck) => {
    if (!isCurrent()) return;
    deckItems = deck;
    loadedAt = Date.now();
  });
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
  rows = [rowModel.merged(entry.title, parts, fetch)];
  loadedAt = Date.now();
  render();
}

/* Three empty pages running and the row is taken to be spent, so a list that
   TMDB pads with titles under the vote floor cannot ask for ever. */
const MAX_EMPTY_PAGES = 3;

/* Which category a paged row came from; the row model holds no config. */
const categoryOf = new WeakMap<PagedRow, DiscoveryCategory>();

/* Set while Kids is up, so a row's later pages are filtered as its first was. */
let keepHeld: ((entry: DiscoveryEntry) => boolean) | undefined;

/* Asks for pages until the row has what the focus needs, one request in flight,
   and only for the row that is focused when the walk starts. */
async function walkPaged(row: PagedRow): Promise<void> {
  if (!rowModel.wantsMore(row)) return;
  const category = categoryOf.get(row);
  if (!category) return;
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
      const got = await discovery.more(category, deckSeeds(), row.next, keepHeld);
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
  if (watching.length) rows.push(rowModel.list(WATCHING, watching));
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
        const row = rowModel.list(WATCHING, full);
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
  if (category.kind === 'recommended') {
    rows.push(rowModel.list(title, items, category.sub));
  } else if (category.ranked) {
    rows.push(rowModel.ranked(title, items, category.sub));
  } else {
    const row = rowModel.paged(title, items, 2, pages, category.sub);
    categoryOf.set(row, category);
    rows.push(row);
  }
  render();
}

function loadDiscover() {
  reset('discover');
  const isCurrent = generationGuard();

  if (!discovery.enabled()) {
    mode = 'library';
    message(
      'Discovery needs a TMDB key',
      'Curated rows come from TMDB. Put a free v3 API key in tmdbKey in ' +
        'js/config.js. Everything else works without it.',
    );
    return;
  }

  discovery
    .load({
      isCurrent: isCurrent,
      seeds: deckSeeds(),
      /* Rows appear as they arrive rather than all at the end — the first one
       lands while the rest are still being fetched. */
      add: addDiscoveryRow,
    })
    .then(() => {
      if (!isCurrent()) return;
      loadedAt = Date.now();
      if (rows.length) return;
      message(
        'Nothing to show',
        'TMDB returned no titles for any of the categories in js/config.js. ' +
          'Check the debug line for which came back empty.',
      );
    });
}

function leaveMode() {
  if (mode === 'library') return false;
  loadView(viewKey, true);
  return true;
}

/* ---------- search ---------- */

function openSearch() {
  showView('search');
  searchInput.value = '';
  /* webOS raises its own on-screen keyboard when an input takes focus —
     no need to build a letter grid. */
  setTimeout(() => {
    searchInput.focus();
  }, 50);
}

function closeSearch() {
  searchInput.blur();
  showView('browse');
  render();
}

/* Results land on their own page, not back on the library rows — laid out as
   a grid of RESULTS_PER_ROW using the same row machinery. Both servers are
   asked, and a film on both appears once. */
function runSearch() {
  const query = searchInput.value.trim();
  if (!query) {
    closeSearch();
    return;
  }
  searchInput.blur();
  showView('browse');
  toast('Searching…');
  const isCurrent = generationGuard();
  Promise.all(
    servers.all().map((server) => {
      return plexSearch(server, query);
    }),
  )
    .then((perServer) => {
      if (!isCurrent()) return;
      const found = merge.lists(perServer);
      if (!savedRows) savedRows = rows;
      searchQuery = query;
      const noun = countNoun(found);
      /* The results page has no chips to head it any more, so the first row's
       own title carries what was asked, what came back, and the way out. */
      const header = query + '  ·  ' + found.length + ' ' + noun + '  ·  BACK to library';
      rows = [];
      for (let i = 0; i < found.length; i += RESULTS_PER_ROW) {
        rows.push(rowModel.list(i === 0 ? header : '', found.slice(i, i + RESULTS_PER_ROW)));
      }
      if (!rows.length) rows = [rowModel.list(header, [])];
      rowIndex = 0;
      render();
      debug(`search "${query}": ${found.length} ${noun}`);
    })
    .catch((error: Error) => {
      message('Search failed', error.message);
    });
}

/* "3 films", "1 show", or "7 results" when it is both. Saying "films" over a
   list that is half shows is the kind of small lie that makes a screen feel
   untrustworthy. */
function countNoun(found: PlexItem[]): string {
  const shows = found.filter((item) => item.type === 'show').length;
  const films = found.length - shows;
  if (shows && films) return 'results';
  if (shows) return `show${shows === 1 ? '' : 's'}`;
  return `film${films === 1 ? '' : 's'}`;
}

/* Back out of a results list to the rows we parked. */
function clearResults() {
  if (!savedRows) return false;
  rows = savedRows;
  savedRows = null;
  searchQuery = null;
  rowIndex = 0;
  render();
  return true;
}

/* ---------- keys ---------- */

/* The search view: the system keyboard owns every key, OK included — pressing
   OK picks a letter. Only Back is ours; Enter is handled on the input.
   Backspace passes `isBack` but is the keyboard's delete key here. */
export function searchKey(code: number): boolean {
  if (code === KEY.BACKSPACE) return false;
  if (isBack(code)) {
    closeSearch();
    return true;
  }
  return false;
}

/* A tap opens the film; holding OK on a film offers to change its watched
   state. Anything else held is a tap. */
const okHold = createHold(openFocused, () => {
  const chosen = focusedItem();
  if (chosen && chosen.type === 'movie') openFilmMenu(chosen);
  else {
    okHold.cancel(); // the release will go to the page this opens
    openFocused();
  }
});

function openFocused() {
  const chosen = focusedItem();
  if (chosen && options.onOpen) options.onOpen(chosen);
}

function openFilmMenu(film: PlexItem) {
  const tile = browseView.querySelector('.tile.on') as HTMLElement | null;
  if (!tile) return;
  browseView.classList.add('holding');
  menu.open({
    host: holdHost,
    head: { kicker: film.year ? String(film.year) : 'Film', title: film.title ?? '' },
    tabs: [
      {
        label: '',
        rows: () => {
          const list = [
            { icon: glyphs.watched, label: 'Mark watched', value: 'watched' },
            { icon: glyphs.watched, label: 'Mark unwatched', value: 'unwatched' },
          ];
          if (isOnDeck(film)) {
            list.push({
              icon: glyphs.remove,
              label: 'Remove from Continue watching',
              value: 'hide',
            });
          }
          return list;
        },
      },
    ],
    onChoose: (value: unknown) => {
      if (value === 'hide') clearOne(film);
      else if (value) setWatched(film, value === 'watched');
    },
    onClose: () => {
      browseView.classList.remove('holding');
      render();
    },
  });
  const box = tile.getBoundingClientRect();
  const at = menu.holdMenuAt(box.left, box.top, holdHost.offsetHeight);
  holdHost.style.setProperty('--menu-left', `${at.left}px`);
  holdHost.style.setProperty('--menu-top', `${at.top}px`);
}

/* Every copy, because each server keeps its own watch state. */
function setWatched(film: PlexItem, watched: boolean) {
  const writes: Promise<unknown>[] = [];
  jobFor(film).copies.forEach((copy) => {
    const server = servers.of(copy);
    if (!server) return;
    writes.push(
      watched ? plexScrobble(server, copy.ratingKey) : plexUnscrobble(server, copy.ratingKey),
    );
  });
  if (!writes.length) {
    toast('No server to mark it on');
    return;
  }
  void Promise.all(writes).then(
    () => {
      const seen = film as { viewCount?: number; viewOffset?: number };
      seen.viewCount = watched ? 1 : 0;
      seen.viewOffset = 0;
      if (watched && isOnDeck(film)) dropFromDeck(film);
      render();
      toast(watched ? 'Marked watched' : 'Marked unwatched');
    },
    (error: Error) => {
      debug(`watched: ${error.message}`);
      toast('Could not change it');
    },
  );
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
      if (picking) break;
      if (rowIndex > 0) {
        rowIndex--;
        render();
      } else menubar.open(pageId(), rows[0]?.title ?? '');
      break;
    case K.DOWN:
      if (!picking && rowIndex < rows.length - 1) {
        rowIndex++;
        render();
      }
      break;
    case K.OK:
      if (picking) {
        togglePick();
        break;
      }
      okHold.down();
      break;
    case K.RED: // red, on remotes that have it
      openSearch();
      break;
    case GREEN: // enter the mode, then confirm it
      if (picking) confirmPicks();
      else startPicking();
      break;
    default:
      if (!isBack(code)) return false;
      if (picking) {
        stopPicking();
        break;
      }
      if (!clearResults() && !leaveMode()) options.onExit?.();
      break;
  }
  return true;
}
