import assert from 'node:assert';
import { test, vi } from 'vitest';
import type { PageDefinition } from '../src/core/pagedefs';
import type { Fetched } from '../src/data/rowsources';

const puts: { id: string; value: unknown }[] = [];
/* How long each row takes, by its source's kind: the first is the slowest. */
const delays: Record<string, number> = { trending: 30, discover: 0, genre: 10 };

vi.mock('../src/data/rowsources', () => ({
  rowFetch: (source: { kind: string }): Promise<Fetched | null> =>
    new Promise((resolve) => {
      setTimeout(() => {
        const items = [{ title: source.kind } as PlexItem];
        resolve(source.kind === 'genre' ? null : { items, pages: 1 });
      }, delays[source.kind]);
    }),
}));
vi.mock('../src/screen/pages', () => ({
  fetchDeck: async () => [],
  serversOf: () => [],
  buildDeck: () => [{ title: 'on deck' }],
}));
vi.mock('../src/data/cached', () => ({
  rows: { put: async (id: string, value: unknown) => puts.push({ id, value }) },
}));

const { definedRow, loadPage } = await import('../src/screen/page');

const definition: PageDefinition = {
  id: 'p',
  title: 'P',
  look: 'board',
  rows: [
    { id: 'first', title: 'First', source: { from: 'tmdb', kind: 'trending' } },
    { id: 'empty', title: 'Empty', source: { from: 'tmdb', kind: 'genre' } },
    { id: 'second', title: 'Second', source: { from: 'tmdb', kind: 'discover' } },
  ],
};

test('rows land in the definition order, whatever order they arrive in', async () => {
  const landed: string[][] = [];
  const generation = 1;
  const done = new Promise<void>((resolve) => {
    loadPage(
      definition,
      [],
      () => generation,
      (page) => {
        landed.push(page.rows.map((row) => row.title));
        if (page.loadedAt) resolve();
      },
    );
  });
  await done;
  assert.deepStrictEqual(landed, [['First'], ['First', 'Second'], ['First', 'Second']]);
  assert.deepStrictEqual(puts, [
    {
      id: 'page:p',
      value: {
        rows: [
          { id: 'first', title: 'First', items: [{ title: 'trending' }] },
          { id: 'second', title: 'Second', items: [{ title: 'discover' }] },
        ],
      },
    },
  ]);
});

test('a page left before its rows arrive lands none of them', async () => {
  let generation = 1;
  let landings = 0;
  const page = loadPage(
    definition,
    [],
    () => generation,
    () => landings++,
  );
  generation++;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.strictEqual(landings, 0);
  assert.strictEqual(page.rows.length, 0);
  /* The control: the deck did arrive, so the page did start loading. */
  assert.deepStrictEqual(page.deckItems, [{ title: 'on deck' }]);
});

test('a wide row is marked for the rail, and a poster row is not', () => {
  const got = { items: [{ title: 'one' } as PlexItem], pages: 1 };
  const source = { from: 'tmdb', kind: 'trailers' } as const;
  const wide = definedRow({ id: 'w', title: 'W', source, tile: 'wide' }, 'W', got);
  const poster = definedRow({ id: 'p', title: 'P', source, tile: 'poster' }, 'P', got);
  assert.strictEqual(wide.kind === 'list' && wide.wide, true);
  assert.strictEqual(poster.kind === 'list' && poster.wide, undefined);
});
