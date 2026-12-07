/* The two pure halves of the Discovery page: which TMDB endpoint a configured
   category reaches, and whether the entry built from a result is something the
   rest of the app can read as a film.

   Everything else in js/discovery.js talks to a server. These are the parts
   that decide what the page costs and whether it draws at all.
   Run: node test/tmdb.test.js */
import assert from 'node:assert';
import { test } from 'vitest';
import { Discovery, Plex, Tmdb } from './modules';
import settings from '../src/core/config';
import { byDate, released } from '../src/data/franchise';

test('catalogue dispatch and the vote floor', () => {
  /* What TMDB was asked for, and what it answered. The client is XHR, so a fake
     one is the whole seam — nothing here reaches a network. */
  const asked = [];
  let payload = { results: [] };

  class FakeXhr {
    url = '';
    status = 0;
    responseText = '';
    onload: () => void = () => {};
    open(_method: string, url: string) {
      this.url = url;
    }
    send() {
      asked.push(this.url);
      this.status = 200;
      this.responseText = JSON.stringify(payload);
      this.onload();
    }
  }
  (globalThis as Record<string, unknown>).XMLHttpRequest = FakeXhr;

  function result(id, over) {
    const m = {
      id: id,
      title: 'Film ' + id,
      release_date: '2011-06-01',
      poster_path: '/p' + id + '.jpg',
      backdrop_path: '/b' + id + '.jpg',
      vote_count: 900,
      vote_average: 7.5,
    };
    Object.keys(over || {}).forEach(function (k) {
      m[k] = over[k];
    });
    return m;
  }

  function fetched(category, seeds, page?) {
    asked.length = 0;
    return Tmdb.catalogue(category, seeds, page).then(function (got) {
      return { films: got.films, pages: got.pages, asked: asked.slice() };
    });
  }

  /* ---- one function per kind, and the config says which ---- */

  payload = { results: [result(11), result(22)] };

  return (
    Promise.resolve()

      .then(function () {
        return fetched({ title: 'Trending this week', kind: 'trending' }).then(function (got) {
          assert.strictEqual(got.asked.length, 1);
          assert.ok(/\/trending\/movie\/week\?/.test(got.asked[0]), got.asked[0]);
          assert.strictEqual(
            got.films
              .map(function (f) {
                return f.id;
              })
              .join(','),
            '11,22',
          );
          /* The tile is drawn from these fields alone — an id on its own would put
           the page back to a lookup per title. */
          assert.strictEqual(got.films[0].title, 'Film 11');
          assert.strictEqual(got.films[0].year, 2011);
          assert.strictEqual(got.films[0].poster_path, '/p11.jpg');
        });
      })

      .then(function () {
        return fetched({ kind: 'provider', id: 8 }).then(function (got) {
          assert.ok(/\/discover\/movie\?/.test(got.asked[0]), got.asked[0]);
          assert.ok(/with_watch_providers=8/.test(got.asked[0]), got.asked[0]);
        });
      })

      .then(function () {
        payload = { results: [result(11, { vote_count: 12 })] };
        return fetched({ kind: 'provider', id: 9, minVotes: 5, newest: true })
          .then(function (got) {
            assert.ok(/vote_count\.gte=5\b/.test(got.asked[0]), got.asked[0]);
            assert.ok(/sort_by=primary_release_date\.desc/.test(got.asked[0]), got.asked[0]);
            assert.ok(/primary_release_date\.lte=\d{4}-\d\d-\d\d/.test(got.asked[0]), got.asked[0]);
            assert.strictEqual(got.films.length, 1, 'a 12-vote title survives the floor of 5');
            return fetched({
              kind: 'provider',
              id: 9,
              media: 'tv',
              minVotes: 5,
              newest: true,
            });
          })
          .then(function (got) {
            assert.ok(/sort_by=first_air_date\.desc/.test(got.asked[0]), got.asked[0]);
            payload = { results: [result(11), result(22)] };
          });
      })

      .then(function () {
        return fetched({ kind: 'genre', id: 878 }).then(function (got) {
          assert.ok(/\/discover\/movie\?/.test(got.asked[0]), got.asked[0]);
          assert.ok(/with_genres=878/.test(got.asked[0]), got.asked[0]);
          assert.ok(
            !/with_watch_providers/.test(got.asked[0]),
            'a genre row is not a provider row',
          );
        });
      })

      .then(function () {
        return fetched({ kind: 'recommended' }, ['11', '22']).then(function (got) {
          assert.strictEqual(got.asked.length, 2, 'one request per seed, and no more');
          assert.ok(/\/movie\/11\/recommendations\?/.test(got.asked[0]), got.asked[0]);
          /* A seed is not a recommendation, and both seeds return both seeds. */
          assert.strictEqual(got.films.length, 0);
        });
      })

      /* ---- one-title recommendations, the day's trending, and the row cap ---- */

      .then(function () {
        payload = { results: [result(31), result(32), result(33)] };
        return fetched({ kind: 'because', seed: 603 }).then(function (got) {
          assert.ok(/\/movie\/603\/recommendations\?/.test(got.asked[0]), got.asked[0]);
          assert.strictEqual(got.films.length, 3);
          return fetched({ kind: 'because', seed: 1399, media: 'tv' });
        });
      })
      .then(function (got) {
        assert.ok(/\/tv\/1399\/recommendations\?/.test(got.asked[0]), got.asked[0]);
        assert.strictEqual(got.films.length, 3);
        assert.strictEqual(got.films[0].media, 'tv');
        return fetched({ kind: 'trending', window: 'day', media: 'tv' });
      })
      .then(function (got) {
        assert.ok(/\/trending\/tv\/day\?/.test(got.asked[0]), got.asked[0]);
        return fetched({ kind: 'trending' });
      })
      .then(function (got) {
        assert.ok(/\/trending\/movie\/week\?/.test(got.asked[0]), got.asked[0]);
        return Discovery.more({ title: 'Top', kind: 'trending', limit: 2 }, [], 1);
      })
      .then(function (got) {
        assert.strictEqual(got.entries.length, 2, 'three came back, the cap is two');
        assert.notStrictEqual(
          Discovery.pageKey({ title: 'a', kind: 'trending', window: 'day' }, [], 1),
          Discovery.pageKey({ title: 'a', kind: 'trending' }, [], 1),
        );
      })

      /* ---- paging: the page reaches the URL and the total comes back ---- */

      .then(function () {
        payload = { results: [result(11)], total_pages: 7 };
        return fetched({ kind: 'trending' }, undefined, 3).then(function (got) {
          assert.ok(/[?&]page=3(&|$)/.test(got.asked[0]), got.asked[0]);
          assert.strictEqual(got.pages, 7);
        });
      })

      .then(function () {
        return fetched({ kind: 'provider', id: 8 }, undefined, 2).then(function (got) {
          assert.ok(/[?&]page=2(&|$)/.test(got.asked[0]), got.asked[0]);
        });
      })

      .then(function () {
        return fetched({ kind: 'genre', id: 878 }).then(function (got) {
          assert.ok(/[?&]page=1(&|$)/.test(got.asked[0]), 'page defaults to 1: ' + got.asked[0]);
        });
      })

      .then(function () {
        payload = { results: [result(11)], total_pages: 41000 };
        return fetched({ kind: 'genre', id: 878 }).then(function (got) {
          assert.strictEqual(got.pages, 500, 'TMDB refuses above page 500');
        });
      })

      .then(function () {
        payload = { results: [result(11)] };
        return fetched({ kind: 'recommended' }, ['99']).then(function (got) {
          assert.strictEqual(got.pages, 1, 'recommended is computed across seeds, not paged');
          assert.ok(!/page=/.test(got.asked[0]), got.asked[0]);
          payload = { results: [result(11), result(22)] };
        });
      })

      /* ---- a kind nobody implemented is a typo in the config, not a crash ---- */

      .then(function () {
        return fetched({ title: 'Whatever', kind: 'documentaries' }).then(function (got) {
          assert.strictEqual(got.films.length, 0);
          assert.strictEqual(got.asked.length, 0, 'an unknown kind asks TMDB nothing');
        });
      })

      .then(function () {
        return fetched({}).then(function (got) {
          assert.strictEqual(got.films.length, 0);
          assert.strictEqual(got.asked.length, 0);
        });
      })

      /* ---- the rubbish filter survived carrying titles about ---- */

      .then(function () {
        payload = {
          results: [
            result(1, { vote_count: 4 }),
            result(2, { vote_count: 500 }),
            result(3, { vote_count: 0 }),
            { title: 'no id', vote_count: 9000 },
          ],
        };
        return fetched({ kind: 'genre', id: 878 }).then(function (got) {
          assert.strictEqual(
            got.films
              .map(function (f) {
                return f.id;
              })
              .join(','),
            '2',
            'only titles over the vote floor, and only ones with an id',
          );
        });
      })

      .then(function () {
        return fetched({ kind: 'trending' }).then(function (got) {
          assert.strictEqual(
            got.films
              .map(function (f) {
                return f.id;
              })
              .join(','),
            '1,2,3',
            "trending is TMDB's own ranking, so it has no vote floor, but still needs an id",
          );
        });
      })

      /* ---- the kids rows: discover and upcoming ---- */

      .then(function () {
        payload = {
          results: [result(1, { vote_count: 5 }), result(2, { vote_count: 20 })],
        };
        const kidsFilm = settings.kidsCategories.find((c) => c.title === 'On Netflix');
        return fetched(kidsFilm).then(function (got) {
          const url = got.asked[0];
          assert.ok(/\/discover\/movie\?/.test(url), url);
          assert.ok(/with_watch_providers=8/.test(url), url);
          assert.ok(/watch_region=GB/.test(url), url);
          assert.ok(/certification_country=GB/.test(url), url);
          assert.ok(/certification\.lte=PG/.test(url), url);
          assert.strictEqual(
            got.films.map((f) => f.id).join(','),
            '2',
            'minVotes 20 drops 5 votes',
          );
        });
      })

      .then(function () {
        const upcoming = settings.kidsCategories.find((c) => c.kind === 'upcoming');
        payload = { results: [result(7, { vote_count: 0 })] };
        return fetched(upcoming).then(function (got) {
          const url = got.asked[0];
          const today = new Date().toISOString().slice(0, 10);
          assert.ok(/\/discover\/movie\?/.test(url), url);
          const now = new Date();
          const later = new Date(now.getFullYear(), now.getMonth() + 6, now.getDate());
          assert.ok(url.indexOf('primary_release_date.gte=' + today) >= 0, url);
          assert.ok(
            url.indexOf('primary_release_date.lte=' + later.toISOString().slice(0, 10)) >= 0,
            url,
          );
          assert.ok(/sort_by=popularity\.desc/.test(url), url);
          assert.ok(/region=GB/.test(url), url);
          assert.ok(/with_release_type=3/.test(url), url);
          assert.ok(/with_genres=10751(&|$)/.test(url), url);
          assert.ok(!/certification/.test(url), 'unreleased films have no certificate: ' + url);
          assert.strictEqual(got.films.length, 1, 'a zero-vote film is kept');
        });
      })

      .then(function () {
        const films = settings.kidsCategories.filter(
          (c) => c.kind === 'discover' && c.media === 'movie',
        );
        assert.ok(films.length > 0);
        films.forEach((c) => {
          assert.strictEqual(c.params?.certification_country, 'GB', c.title);
          assert.strictEqual(c.params?.['certification.lte'], 'PG', c.title);
        });
      })

      .then(function () {
        const one = {
          title: 'A',
          kind: 'discover',
          params: { with_genres: '1' },
        };
        const two = {
          title: 'B',
          kind: 'discover',
          params: { with_genres: '2' },
        };
        assert.notStrictEqual(Discovery.pageKey(one, [], 1), Discovery.pageKey(two, [], 1));
        const reversed = { title: 'C', kind: 'discover', params: { b: 1, a: 2 } };
        const sorted = { title: 'C', kind: 'discover', params: { a: 2, b: 1 } };
        assert.strictEqual(Discovery.pageKey(reversed, [], 1), Discovery.pageKey(sorted, [], 1));
      })

      /* ---- and the entry the rail is handed ---- */

      .then(function () {
        const one = Discovery.entry({
          id: '603',
          title: 'The Matrix',
          year: 1999,
          poster_path: '/m.jpg',
        });
        assert.strictEqual(
          Plex.tmdbId(one),
          '603',
          'js/art.js finds the poster through Plex.tmdbId, or the tile is blank',
        );
        assert.strictEqual(one.type, 'movie');
        assert.strictEqual(one.title, 'The Matrix');
        assert.strictEqual(one.year, 1999);
        assert.strictEqual(one.ratingKey, undefined, 'nothing may take it for a library item');
        assert.strictEqual(one._server, undefined);
        assert.strictEqual(
          one._resolved,
          undefined,
          'unknown, which is not the same as "not held"',
        );
        assert.strictEqual(Discovery.isEntry(one), true);
        assert.strictEqual(Discovery.isEntry({ type: 'movie', ratingKey: '7' }), false);
        assert.strictEqual(Discovery.isEntry(null), false);
      })

      .then(
        function () {
          console.log('tmdb.test.js: catalogue dispatch, the vote floor and the Discovery entry');
        },
        function (e) {
          console.error((e && e.stack) || e);
          process.exit(1);
        },
      )
  );
});

test('a trailer card says Coming before its release and In cinemas from it', () => {
  const today = new Date(2026, 10, 25, 18, 0);
  assert.strictEqual(Discovery.trailerCaption('2026-12-05', today), 'Coming 5 Dec');
  assert.strictEqual(Discovery.trailerCaption('2026-11-21', today), 'In cinemas Sat 21 Nov');
  assert.strictEqual(Discovery.trailerCaption('2026-11-25', today), 'In cinemas Wed 25 Nov');
  assert.strictEqual(Discovery.trailerCaption('', today), '');
});

test('In cinemas now asks for GB with no vote floor; New trailers keeps only films with one', async () => {
  const asked: string[] = [];
  const answers: [RegExp, unknown][] = [
    [/part=contentDetails/, { items: [{ id: 'main', contentDetails: { duration: 'PT2M31S' } }] }],
    [/\/movie\/now_playing\?/, { results: [{ id: 5, title: 'Out', vote_count: 3 }] }],
    [
      /\/movie\/upcoming\?/,
      {
        results: [
          { id: 1, title: 'One', release_date: '2026-12-05', backdrop_path: '/b1.jpg' },
          { id: 2, title: 'Two', release_date: '2026-12-06' },
        ],
      },
    ],
    [
      /\/movie\/1\/videos\?/,
      {
        results: [
          { key: 'tease', site: 'YouTube', type: 'Teaser' },
          { key: 'main', site: 'YouTube', type: 'Trailer', official: true },
        ],
      },
    ],
    [/\/movie\/2\/videos\?/, { results: [{ key: 'elsewhere', site: 'Vimeo', type: 'Trailer' }] }],
  ];
  class FakeXhr {
    url = '';
    status = 0;
    responseText = '';
    onload: () => void = () => {};
    open(_method: string, url: string) {
      this.url = url;
    }
    send() {
      asked.push(this.url);
      const answer = answers.find(([pattern]) => pattern.test(this.url));
      this.status = 200;
      this.responseText = JSON.stringify(answer ? answer[1] : {});
      this.onload();
    }
  }
  (globalThis as Record<string, unknown>).XMLHttpRequest = FakeXhr;
  const key = settings.youtubeKey;
  settings.youtubeKey = 'test-key';
  try {
    const cinemas = await Tmdb.catalogue({ title: 'In cinemas now', kind: 'now_playing' });
    assert.ok(/region=GB/.test(asked[0] ?? ''), asked[0]);
    assert.deepStrictEqual(
      cinemas.films.map((one) => one.title),
      ['Out'],
      'three votes is a film just out, not junk',
    );

    asked.length = 0;
    const trailers = await Tmdb.catalogue({ title: 'New trailers', kind: 'trailers' });
    assert.ok(/\/movie\/upcoming\?.*region=GB/.test(asked[0] ?? ''), asked[0]);
    assert.strictEqual(trailers.films.length, 1, 'Two has no YouTube trailer');
    const one = trailers.films[0];
    assert.strictEqual(one?.trailer, 'main', 'the official trailer, not the teaser');
    assert.strictEqual(one?.released, '2026-12-05');
    assert.strictEqual(one?.length, '2:31');
    assert.strictEqual(one?.backdrop_path, '/b1.jpg');
  } finally {
    settings.youtubeKey = key;
  }
});

test('a franchise runs in release order', () => {
  const part = (id: string, date: string) => ({
    film: {
      id,
      title: id,
      year: null,
      poster_path: null,
      backdrop_path: null,
      vote_average: 0,
    },
    date,
  });
  const ids = (parts: TmdbPart[]) => parts.map((one) => one.film.id).join(',');
  assert.strictEqual(
    ids(byDate([part('c', '2023-05-01'), part('a', '2016-05-01'), part('b', '2018-05-01')])),
    'a,b,c',
  );
  assert.strictEqual(ids(byDate([part('x', ''), part('a', '2016-05-01')])), 'a,x', 'undated last');
  const twelve = [];
  for (let at = 0; at < 12; at++) twelve.push(part(String.fromCharCode(97 + at), '2020-01-01'));
  assert.strictEqual(
    ids(byDate(twelve)),
    'a,b,c,d,e,f,g,h,i,j,k,l',
    'equal dates keep their order',
  );
  assert.strictEqual(released(part('a', '2016-05-01'), '2026-01-01'), true);
  assert.strictEqual(released(part('a', '2099-01-01'), '2026-01-01'), false);
  assert.strictEqual(released(part('a', ''), '2026-01-01'), false);
});
