/* The other films of a collection, and which of them we hold and have seen.
   The collection is one TMDB request; whether a server has each film is one
   search per server per film, so it is only asked when the row is reached. */
import { tmdbId } from '../api/plex/library';
import * as tmdb from '../api/tmdb';
import * as cached from './cached';
import * as discovery from './discovery';

export interface Part extends TmdbPart {
  /** Undefined until the servers were asked, then our copy or null. */
  found?: PlexItem | null;
}

export interface Franchise {
  name: string;
  parts: Part[];
  asked: boolean;
}

const loaded: Record<string, Franchise> = {};

/* Release order, an undated film last, and equal dates in TMDB's own order:
   sort is not stable on this panel, so the position breaks the tie. */
export function byDate(parts: TmdbPart[]): TmdbPart[] {
  const order: number[] = [];
  parts.forEach((_unused, at) => order.push(at));
  const key = (at: number) => parts[at]?.date || '9999';
  order.sort((one, two) => (key(one) < key(two) ? -1 : key(one) > key(two) ? 1 : one - two));
  return order.map((at) => parts[at] as TmdbPart);
}

export async function load(ref: { id: string; name: string }): Promise<Franchise> {
  const known = loaded[ref.id];
  if (known) return known;
  let parts = await cached.franchise.get(ref.id);
  if (!parts) {
    parts = await tmdb.collection(ref.id);
    void cached.franchise.put(ref.id, parts);
  }
  const got = { name: ref.name, parts: byDate(parts), asked: false };
  loaded[ref.id] = got;
  return got;
}

/** Has this part been released by `today` (YYYY-MM-DD)? */
export function released(part: TmdbPart, today: string): boolean {
  return !!part.date && part.date <= today;
}

/* Asks the servers about every released part but the open film, which we hold
   or do not as the page already knows. */
export async function ask(got: Franchise, open: PlexItem, held: boolean): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const mine = tmdbId(open);
  await Promise.all(
    got.parts.map(async (part) => {
      if (part.film.id === mine) part.found = held ? open : null;
      else if (!released(part, today)) part.found = null;
      else part.found = await discovery.resolve(discovery.entry(part.film));
    }),
  );
  got.asked = true;
}
