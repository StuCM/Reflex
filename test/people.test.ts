/* Which TMDB person is a Plex actor, and in what order their work reads.
   Run: npx vitest run test/people.test.ts */
import assert from 'node:assert';
import { test } from 'vitest';
import { facts } from '../src/data/art';
import { alsoIn, match, newestFirst } from '../src/data/people';

function credit(title: string, year: number | null): TmdbFilm {
  return { id: title, title, year, poster_path: null, backdrop_path: null, vote_average: 7 };
}

test('newestFirst keeps the given order for equal years, past ten items', () => {
  const same = Array.from({ length: 14 }, (_, at) => credit(`same ${at}`, 2019));
  const list = [credit('old', 1990), credit('undated', null), ...same, credit('new', 2024)];
  const titles = newestFirst(list).map((entry) => entry.title);
  assert.deepStrictEqual(titles, ['new', ...same.map((entry) => entry.title), 'old', 'undated']);
});

test('newestFirst stops at thirty', () => {
  const long = Array.from({ length: 45 }, (_, at) => credit(`film ${at}`, 2000 + (at % 20)));
  assert.strictEqual(newestFirst(long).length, 30);
});

test('match ignores case and accents, and wants the whole name', () => {
  const cast: CastId[] = [
    { name: 'Penélope Cruz', id: '1', profile: null },
    { name: 'Tom Hanks', id: '2', profile: null },
  ];
  assert.strictEqual(match('penelope CRUZ', cast)?.id, '1');
  assert.strictEqual(match('Tom Hanks', cast)?.id, '2');
  assert.strictEqual(match('Tom', cast), undefined);
});

test('alsoIn names the newest three other titles as a sentence', () => {
  const list = [
    credit('This Show', 2025),
    credit('A', 2024),
    credit('B', 2020),
    credit('C', 2019),
    credit('D', 2001),
  ];
  assert.strictEqual(alsoIn(list, 'This Show'), 'A, B and C');
  assert.strictEqual(alsoIn([credit('This Show', 2025), credit('A', 2024)], 'This Show'), 'A');
  assert.strictEqual(alsoIn([credit('This Show', 2025)], 'This Show'), '');
});

test("a credit's certificate is the UK one: a show's rating, a film's first named release", () => {
  const show = {
    content_ratings: {
      results: [
        { iso_3166_1: 'US', rating: 'TV-MA' },
        { iso_3166_1: 'GB', rating: '15' },
      ],
    },
  };
  const film = {
    release_dates: {
      results: [
        { iso_3166_1: 'GB', release_dates: [{ certification: '' }, { certification: '12A' }] },
      ],
    },
  };
  assert.strictEqual(facts(show).certificate, '15');
  assert.strictEqual(facts(film).certificate, '12A');
  assert.strictEqual(facts({}).certificate, '');
});
