import { onDeck as plexOnDeck } from '../api/plex/library';
import type { PageDefinition } from '../core/pagedefs';
import * as devices from '../data/devices';
import * as profiles from '../data/profiles';
import * as merge from '../data/merge';
import { splitDeck } from '../data/rowsources';
import * as rowModel from '../rules/rows';

/* The last state of each page, by key, so changing page does not blank it. */

export interface Page {
  rows: Row[];
  rowIndex: number;
  deckItems: PlexItem[];
  /** When the rows last came from the servers; 0 if only from the cache. */
  loadedAt: number;
  /** Kids only: the filter its later pages are cut by. */
  held?: (entry: DiscoveryEntry) => boolean;
}

export const FRESH_FOR = 2 * 60 * 1000;

const kept = new Map<string, Page>();

export function keep(key: string, page: Page): void {
  kept.set(key, page);
}

export function recall(key: string): Page | undefined {
  return kept.get(key);
}

export function isFresh(page: Page): boolean {
  return Date.now() - page.loadedAt < FRESH_FOR;
}

/** Every page and the deck are out of date: the preference or viewer changed, or something was played. */
export function clear(): void {
  kept.clear();
  prefetched = null;
}

function sameItem(one: PlexItem, two: PlexItem): boolean {
  return (
    one.title === two.title &&
    one.ratingKey === two.ratingKey &&
    one._server === two._server &&
    one.viewOffset === two.viewOffset
  );
}

/** Whether a row fetched again holds what the one on screen does, so the one on screen can stay. */
export function sameRow(old: Row, fresh: Row): boolean {
  if (old.kind !== fresh.kind || old.kind === 'merge' || fresh.kind === 'merge') return false;
  return (
    old.title === fresh.title &&
    old.items.length === fresh.items.length &&
    old.items.every((item, at) => sameItem(item, fresh.items[at]!))
  );
}

/* The row for fresh items: the one on screen if nothing changed, else a new one
   that keeps the focus on the same item. */
export function refreshed(
  shown: Row[],
  fresh: { id: string; title: string; items: PlexItem[]; sub?: string },
): Row {
  const old = shown.find((row) => row.kind === 'list' && row.id === fresh.id);
  if (!old || old.kind !== 'list')
    return rowModel.list(fresh.id, fresh.title, fresh.items, fresh.sub);
  if (
    old.items.length === fresh.items.length &&
    old.items.every((item, at) => sameItem(item, fresh.items[at]!))
  ) {
    return old;
  }
  const row = rowModel.list(fresh.id, fresh.title, fresh.items, fresh.sub);
  const was = old.items[old.focus];
  const moved = was ? fresh.items.findIndex((item) => sameItem(was, item)) : -1;
  row.focus = moved >= 0 ? moved : Math.min(old.focus, Math.max(0, row.total - 1));
  return row;
}

/* Both servers offer a "Recently Added"; they are one row, deduplicated.
   Order within it is first-seen, which keeps each server's own ordering
   intact rather than inventing a ranking across them. */
export function mergeHubs(
  perPart: PlexHub[][],
): { id: string; title: string; items: PlexItem[] }[] {
  const byTitle: Record<string, PlexItem[][]> = {};
  const order: string[] = [];
  perPart.forEach((hubs) => {
    hubs.forEach((hub) => {
      if (!byTitle[hub.title]) {
        byTitle[hub.title] = [];
        order.push(hub.title);
      }
      byTitle[hub.title]?.push(hub.items);
    });
  });
  return order
    .map((title) => ({ id: `hub:${title}`, title, items: merge.lists(byTitle[title] ?? []) }))
    .filter((hub) => hub.items.length > 0);
}

/* onDeck is per server, not per section, and hands back films and episodes
   together — which is what you want to carry on with, so it is kept whole
   rather than cut to the section's own type. Most recently watched first. */
export function buildDeck(perServer: PlexItem[][]): PlexItem[] {
  const deck = merge.newestPerShow(devices.mine(merge.lists(perServer)));
  deck.sort((one, two) => (two.lastViewedAt ?? 0) - (one.lastViewedAt ?? 0));
  return deck;
}

/** Each server the parts are on, once, in first-seen order. */
export function serversOf(parts: MergePart[]): PlexServer[] {
  const out: PlexServer[] = [];
  parts.forEach((part) => {
    if (!out.some((server) => server.id === part.server.id)) out.push(part.server);
  });
  return out;
}

interface DeckFetch {
  ids: string;
  at: number;
  lists: Promise<PlexItem[][]>;
}
/** The last refreshDeck, for loadSection to take once instead of asking again. */
let prefetched: DeckFetch | null = null;
const PREFETCH_FOR = FRESH_FOR;

/* One onDeck per server, and the history `mine` needs. A launch asks twice —
   once from the cached servers, once after discovery — so loadSection takes
   the answer refreshDeck already has rather than asking again. */
export function fetchDeck(reachable: PlexServer[], fresh: boolean): Promise<PlexItem[][]> {
  const ids = reachable.map((server) => server.id).join(',');
  const held = prefetched;
  if (!fresh && held && held.ids === ids && Date.now() - held.at < PREFETCH_FOR) return held.lists;
  const lists = Promise.all([
    Promise.all(reachable.map((server) => plexOnDeck(server))),
    devices.ensureHistory(),
    profiles.ready(),
  ]).then((results) => results[0]);
  prefetched = { ids, at: Date.now(), lists };
  return lists;
}

export const WATCHING = 'Continue watching';
export const NEXT_TITLE = 'Your next episodes';
export const WATCHING_ID = 'watching';
export const NEXT_ID = 'next';
const NEXT_SUB = 'Shows you are watching';

/** The part of the deck a page draws: films, episodes or both, as its deck rows ask. */
export function pageDeck(definition: PageDefinition, deck: PlexItem[]): PlexItem[] {
  const cuts = definition.rows.map((row) => (row.source.from === 'deck' ? row.source.cut : ''));
  const { films, episodes } = splitDeck(deck);
  return (cuts.indexOf('films') >= 0 ? films : []).concat(
    cuts.indexOf('episodes') >= 0 ? episodes : [],
  );
}

/** Whether a row is one of the two the deck is drawn as. */
export function isDeckRow(row: { id: string }): boolean {
  return row.id === WATCHING_ID || row.id === NEXT_ID;
}

/** The deck as the rows Home draws, an empty half left out. */
export function deckRows(
  deck: PlexItem[],
): { id: string; title: string; items: PlexItem[]; sub?: string }[] {
  const { films, episodes } = splitDeck(deck);
  const out: { id: string; title: string; items: PlexItem[]; sub?: string }[] = [];
  if (films.length) out.push({ id: WATCHING_ID, title: WATCHING, items: films });
  if (episodes.length) {
    out.push({ id: NEXT_ID, title: NEXT_TITLE, items: episodes, sub: NEXT_SUB });
  }
  return out;
}

/** Syncs the deck rows in `held` to `deck`; `focus` is shifted past rows added or removed above it, and -1 leaves it be. */
export function placeDeck(
  held: Row[],
  deck: PlexItem[],
  focus: number,
): { changed: boolean; focus: number } {
  const halves = deckRows(deck);
  let changed = false;
  [WATCHING_ID, NEXT_ID].forEach((id) => {
    const half = halves.find((one) => one.id === id);
    const at = held.findIndex((row) => row.id === id);
    if (at >= 0 && !half) {
      held.splice(at, 1);
      if (focus > at) focus--;
      changed = true;
    } else if (at >= 0 && half) {
      const row = refreshed(held, half);
      if (row === held[at]) return;
      held[at] = row;
      changed = true;
    } else if (half) {
      const place = id === WATCHING_ID ? 0 : held.findIndex((row) => row.id === WATCHING_ID) + 1;
      held.splice(place, 0, rowModel.list(id, half.title, half.items, half.sub));
      if (place <= focus && held.length > 1) focus++;
      changed = true;
    }
  });
  return { changed, focus: Math.max(0, Math.min(focus, held.length - 1)) };
}
