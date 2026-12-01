import assert from 'node:assert';
import { test } from 'vitest';
import { heroMeta, runtimeText } from '../src/rules/hero';

test('runtime reads the same everywhere', () => {
  assert.strictEqual(runtimeText(65), '1h 05m');
  assert.strictEqual(runtimeText(112), '1h 52m');
  assert.strictEqual(runtimeText(45), '45m');
  assert.strictEqual(runtimeText(0), '');
});

test('hero meta line', () => {
  const film = { type: 'movie', year: 2023, contentRating: '15', duration: 3900000 } as PlexItem;
  assert.deepStrictEqual(heroMeta(film, { rating: 7.8 }), ['2023', '15', '1h 05m', '★ 7.8']);
  assert.deepStrictEqual(heroMeta(film, { runtime: 112 }), ['2023', '15', '1h 52m']);
  const show = { type: 'show', year: 2020, childCount: 1 } as PlexItem;
  assert.deepStrictEqual(heroMeta(show, null), ['2020', '1 season']);
  assert.deepStrictEqual(heroMeta(show, { seasons: 3 }, 'S1 E2'), ['S1 E2', '1 season']);
  assert.deepStrictEqual(heroMeta({ type: 'movie' } as PlexItem, null), []);
  const episode = { type: 'episode', contentRating: '15', duration: 2700000 } as PlexItem;
  assert.deepStrictEqual(heroMeta(episode, null, 'S1 E2'), ['S1 E2', '15', '45m']);
});
