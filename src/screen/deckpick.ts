/* Select mode on Continue watching, and the confirmed removal behind it. */
import {
  hideFromDeck as plexHideFromDeck,
  scrobble as plexScrobble,
  unscrobble as plexUnscrobble,
} from '../api/plex/library';
import { KEY, debug, isBack, toast } from '../core/ui';
import * as merge from '../data/merge';
import * as servers from '../data/servers';
import { identity } from '../rules/identity';
import * as rowModel from '../rules/rows';
import { must } from '../view/dom';
import * as glyphs from '../view/glyphs';
import * as menu from '../view/menu';
import type { RailTileElement } from '../view/rail';
import * as saved from './pages';

interface DeckJob {
  entry: PlexItem;
  copies: PlexItem[];
}

interface Host {
  rows: () => Row[];
  focusedItem: () => PlexItem | null;
  render: () => void;
  drop: (entry: PlexItem) => void;
  onDeck: (item: PlexItem) => boolean;
}

const hintLine = must('browse-hint');
const confirmHost = must('confirm');
const browseView = must('browse');
const holdHost = must('hold-menu');
const WATCHING = saved.WATCHING;
/* KEY carries red, which search already uses; green is free on this
   screen and is the only other key the Magic Remote's siblings all have. */
export const GREEN = 404;

let host: Host;
let picking = false; // green has the deck row in select mode
let picks: PlexItem[] = []; // the entries picked, while it has
let pickAt = -1; // the row that is happening on
let pickTitle = ''; // and what it was called

const render = () => host.render();

export function init(given: Host) {
  host = given;
}

/** The row select mode is on, or -1. */
export function rowAt(): number {
  return picking ? pickAt : -1;
}

/** Drops select mode without repainting; the rows are being replaced. */
export function reset() {
  picking = false;
  picks = [];
  hintLine.classList.add('hidden');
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
export function mark() {
  const tiles = document.querySelectorAll('#rows .tile');
  tiles.forEach((element) => {
    const tile = element as RailTileElement;
    tile.classList.toggle('picked', !!(picking && tile._item && pickIndex(tile._item) >= 0));
  });
}

function paintPicking() {
  const row = host.rows()[pickAt];
  if (!row || row.kind !== 'list') return;
  /* A new row object rather than a renamed one: the rail repaints a label
     only when the row it is handed changes identity. */
  const renamed = rowModel.list(
    picking ? `Select to remove — ${picks.length} picked` : pickTitle,
    row.items,
  );
  renamed.focus = row.focus;
  host.rows()[pickAt] = renamed;
  hintLine.textContent =
    '◀ ▶ move  ·  OK picks one  ·  green removes what is picked  ·  ' +
    'BACK leaves it all as it was';
  hintLine.classList.toggle('hidden', !picking);
  render();
}

/** Enter select mode on the deck row at `at`. */
export function start(at: number) {
  const rows = host.rows();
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
  const item = host.focusedItem();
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

/* A job is an entry and the copies of it still to be dealt with — a film on
   both servers is still in the row if only one of them is told, and a copy
   that has already been hidden must not then be marked watched as well. */
export function jobFor(entry: PlexItem): DeckJob {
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
      host.drop(job.entry);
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

/** Holding OK on a film: change its watched state, or take it off the deck. */
export function openFilmMenu(film: PlexItem) {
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
          if (host.onDeck(film)) {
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
      if (watched && host.onDeck(film)) host.drop(film);
      render();
      toast(watched ? 'Marked watched' : 'Marked unwatched');
    },
    (error: Error) => {
      debug(`watched: ${error.message}`);
      toast('Could not change it');
    },
  );
}

/** Keys while select mode is on; false for the ones that go on to browse. */
export function key(code: number): boolean {
  if (!picking) return false;
  if (code === KEY.UP || code === KEY.DOWN) return true;
  if (code === KEY.OK) togglePick();
  else if (code === GREEN) confirmPicks();
  else if (isBack(code)) stopPicking();
  else return false;
  return true;
}
