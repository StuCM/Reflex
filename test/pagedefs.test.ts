import assert from 'node:assert';
import { test } from 'vitest';
import { menuPages, pageDefinition, validate } from '../src/core/pagedefs';

test('Home, Movies and TV are defined, Movies and TV as boards, with every row intact', () => {
  assert.deepStrictEqual(
    menuPages().map((page) => page.id),
    ['home', 'movies', 'tv'],
  );
  const movies = pageDefinition('movies');
  const tv = pageDefinition('tv');
  assert.strictEqual(movies?.look, 'board');
  assert.strictEqual(movies.rows.length, 17);
  assert.strictEqual(tv?.rows.length, 18);
  assert.deepStrictEqual(
    tv.rows.slice(0, 4).map((row) => row.id),
    ['trending', 'top10', 'next', 'because'],
  );
  assert.deepStrictEqual(tv.rows[2]?.source, { from: 'deck', cut: 'episodes' });
});

test("Home is Stuart's order: the deck, Top 10, trailers, cinemas, trending, Recently added last", () => {
  const home = pageDefinition('home');
  assert.strictEqual(home?.look, 'home');
  assert.deepStrictEqual(
    home.rows.map((row) => row.id),
    ['watching', 'next', 'top10', 'trailers', 'cinemas', 'trending', 'trending-tv', 'recent'],
  );
  assert.strictEqual(home.rows[3]?.tile, 'wide');
  assert.deepStrictEqual(home.rows[7]?.source, { from: 'hubs', hub: 'recentlyadded' });
  assert.strictEqual(pageDefinition('discover'), undefined);
});

test('the shipped definitions validate without a complaint', async () => {
  for (const id of ['home', 'movies', 'tv']) {
    // eslint-disable-next-line no-await-in-loop -- three files
    const raw = (await import(`../src/pages/${id}.json`)) as { default: unknown };
    assert.deepStrictEqual(validate(raw.default).errors, []);
  }
});

test('a bad row is named and dropped, the rest kept', () => {
  const checked = validate({
    id: 'p',
    title: 'P',
    look: 'rail',
    rows: [
      { id: 'a', title: 'A', source: { from: 'tmdb', kind: 'discover' } },
      { id: 'b', title: 'B', source: { from: 'nowhere' } },
      { id: 'c', title: 'C', source: { from: 'deck', cut: 'all' } },
      { title: 'No id', source: { from: 'deck', cut: 'films' } },
      'not a row',
    ],
  });
  assert.deepStrictEqual(
    checked.definition?.rows.map((row) => row.id),
    ['a'],
  );
  assert.deepStrictEqual(checked.errors, [
    'p row 1: source from nowhere',
    'p row 2: deck cut all',
    'p row 3: no id or title',
    'p row 4: not a row',
  ]);
});

test('a bad page is reported, not crashed on', () => {
  assert.deepStrictEqual(validate(null), {
    definition: null,
    errors: ['a page needs an id and a title'],
  });
  assert.deepStrictEqual(validate({ id: 'p', title: 'P', look: 'grid', rows: [] }).errors, [
    'p: look grid',
  ]);
  assert.deepStrictEqual(validate({ id: 'p', title: 'P', look: 'board' }).errors, ['p: no rows']);
});
