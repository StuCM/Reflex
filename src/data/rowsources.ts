/* Where a row's titles come from: one entry point, one private call per source. */
import { sectionHubs, tmdbId as plexTmdbId } from '../api/plex/library';
import type { DeckSource, HubsSource, RowSource, TmdbSource } from '../core/pagedefs';
import { debug } from '../core/ui';
import * as discovery from './discovery';
import * as merge from './merge';
import * as meta from './meta';

export interface RowContext {
  /** The viewer's deck, newest first. */
  deck: PlexItem[];
  /** Every library the page draws from, on every server. */
  parts: MergePart[];
}

export type Pager = (page: number) => Promise<{ entries: DiscoveryEntry[]; pages: number }>;

export interface Fetched {
  items: PlexItem[];
  pages: number;
  /** Replaces the definition's title, as Because you watched names its seed. */
  title?: string;
  ranked?: true;
  /** The row's later pages; absent for a row that has none. */
  more?: Pager;
}

/** The deck cut into its films and its episodes, each in the deck's order. */
export function splitDeck(deck: PlexItem[]): { films: PlexItem[]; episodes: PlexItem[] } {
  return {
    films: deck.filter((item) => item.type !== 'episode'),
    episodes: deck.filter((item) => item.type === 'episode'),
  };
}

/* The title Because you watched is recommended from: the deck's first film, or the show of its first episode. */
async function seedFrom(
  deck: PlexItem[],
  type: 'movie' | 'episode',
): Promise<{ title: string; id: number } | null> {
  const first = deck.find((item) => item.type === type);
  if (!first) return null;
  const owner =
    type === 'movie'
      ? first
      : await meta.load({
          ratingKey: first.grandparentRatingKey,
          _server: first._server,
        } as PlexItem);
  const id = Number(plexTmdbId(owner));
  const title = type === 'movie' ? first.title : first.grandparentTitle;
  return id && title ? { title, id } : null;
}

async function fromTmdb(source: TmdbSource, context: RowContext): Promise<Fetched | null> {
  const category: DiscoveryCategory = Object.assign({ title: source.kind }, source);
  let title: string | undefined;
  if (source.kind === 'because') {
    const seed = await seedFrom(context.deck, source.media === 'tv' ? 'episode' : 'movie');
    if (!seed) return null;
    category.seed = seed.id;
    title = `Because you watched ${seed.title}`;
  }
  const got = await discovery.more(category, [], 1);
  if (!got.entries.length) return null;
  const paged = !category.limit && category.kind !== 'recommended';
  return {
    items: got.entries,
    pages: category.limit ? 1 : got.pages,
    title,
    ranked: category.ranked,
    more: paged ? (page) => discovery.more(category, [], page) : undefined,
  };
}

function fromDeck(source: DeckSource, context: RowContext): Fetched | null {
  const items = splitDeck(context.deck)[source.cut];
  return items.length ? { items, pages: 1 } : null;
}

/* Both servers, and each server's libraries, have a hub of this id; they are one row, first-seen. */
async function fromHubs(source: HubsSource, context: RowContext): Promise<Fetched | null> {
  const wanted = source.hub.toLowerCase();
  const lists: PlexItem[][] = [];
  (await sectionHubs(context.parts)).forEach((hubs) => {
    hubs.forEach((hub) => {
      if ((hub.id ?? '').toLowerCase().indexOf(wanted) >= 0) lists.push(hub.items);
    });
  });
  const items = merge.lists(lists);
  return items.length ? { items, pages: 1 } : null;
}

/** A row's first page from its source, or null for a row with nothing to show. Never rejects. */
export async function rowFetch(source: RowSource, context: RowContext): Promise<Fetched | null> {
  try {
    if (source.from === 'deck') return fromDeck(source, context);
    if (source.from === 'hubs') return await fromHubs(source, context);
    return await fromTmdb(source, context);
  } catch (error) {
    debug(`row ${source.from}: ${(error as Error).message}`);
    return null;
  }
}
