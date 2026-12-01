import assert from 'node:assert';
import { expect, test, vi } from 'vitest';

const writes: string[] = [];
vi.mock('../src/api/plex/library', () => ({
  scrobble: (server: { id: string }, key: string) => {
    writes.push(`scrobble ${server.id} ${key}`);
    return Promise.resolve();
  },
  unscrobble: (server: { id: string }, key: string) => {
    writes.push(`unscrobble ${server.id} ${key}`);
    return Promise.resolve();
  },
}));

vi.mock('../src/core/ui', () => ({ toast: () => {}, debug: () => {} }));

const servers = await import('../src/data/servers');
const watched = await import('../src/data/watched');

servers.set([{ id: 'a' }, { id: 'b' }] as PlexServer[]);

test('marks every copy on its own server, updates the item and tells listeners once', async () => {
  const film = {
    ratingKey: '1',
    _server: 'a',
    viewOffset: 5,
    _sources: [{ ratingKey: '9', _server: 'b' }],
  } as PlexItem;
  const heard = vi.fn();
  watched.onChange(heard);
  assert.strictEqual(await watched.setWatched([film], true), true);
  assert.deepStrictEqual(writes, ['scrobble a 1', 'scrobble b 9']);
  assert.strictEqual(film.viewCount, 1);
  assert.strictEqual(film.viewOffset, 0);
  expect(heard).toHaveBeenCalledTimes(1);
  expect(heard).toHaveBeenCalledWith([film], true);
});
