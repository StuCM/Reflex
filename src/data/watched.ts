import { scrobble, unscrobble } from '../api/plex/library';
import { debug, toast } from '../core/ui';
import * as merge from './merge';
import * as servers from './servers';

type Listener = (items: PlexItem[], watched: boolean) => void;

const listeners: Listener[] = [];

/** Told after every successful mark, with the items marked. */
export function onChange(listener: Listener): void {
  listeners.push(listener);
}

/** Every copy of an entry, folded ones included — each server keeps its own watch state. */
export function copiesOf(entry: PlexItem): PlexItem[] {
  const copies = merge.sources(entry);
  const folded = (entry as merge.Folded)._folded ?? [];
  folded.forEach((item) => copies.push(...merge.sources(item)));
  return copies;
}

/** Marks every copy of every item on its own server, then tells the listeners; false if it did not take. */
export async function setWatched(items: PlexItem[], watched: boolean): Promise<boolean> {
  const write = watched ? scrobble : unscrobble;
  const writes: Promise<unknown>[] = [];
  items.forEach((item) => {
    copiesOf(item).forEach((copy) => {
      const server = servers.of(copy);
      if (server) writes.push(write(server, copy.ratingKey));
    });
  });
  if (!writes.length) {
    toast('No server to mark it on');
    return false;
  }
  try {
    await Promise.all(writes);
  } catch (error) {
    debug(`watched: ${(error as Error).message}`);
    toast('Could not change it');
    return false;
  }
  items.forEach((item) => {
    item.viewCount = watched ? 1 : 0;
    item.viewOffset = 0;
  });
  if (!watched) toast('Marked unwatched');
  else toast(items.length === 1 ? 'Marked watched' : `Marked ${items.length} episodes watched`);
  listeners.forEach((listener) => listener(items, watched));
  return true;
}
