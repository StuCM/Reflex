/* The virtual row is what makes a 30,000 film library browsable across two
   servers, and its arithmetic is entirely off-screen: get it wrong and tiles
   show the wrong film rather than throwing anything.
   Run: node test/rows.test.js */
import assert from 'node:assert';
import { test } from 'vitest';
import { Merge, Rows, Servers } from './modules';

test('row model', () => {
  var MAIN = { id: 'srv-main', name: 'Main', base: 'http://main', token: 'a' };
  Servers.set([MAIN]);

  /* ---- list rows hold their items outright ---- */

  var list = Rows.list('watching', 'Continue watching', [{ title: 'A' }, { title: 'B' }]);
  assert.strictEqual(list.total, 2);
  assert.strictEqual(list.focus, 0);
  assert.strictEqual(Rows.itemAt(list, 1).title, 'B');
  assert.strictEqual(Rows.itemAt(list, 2), null);
  assert.strictEqual(Rows.itemAt(list, -1), null);

  /* ---- a Top 10 is ten, marked, with its sub-line ---- */

  var twelve = [];
  for (var place = 0; place < 12; place++) twelve.push({ title: 'R' + place });
  var top = Rows.ranked('top', 'Top 10 today', twelve, 'Most watched in your region');
  assert.strictEqual(top.kind, 'list');
  assert.strictEqual(top.ranked, true);
  assert.strictEqual(top.total, 10);
  assert.strictEqual(Rows.itemAt(top, 9).title, 'R9');
  assert.strictEqual(Rows.itemAt(top, 10), null);
  assert.strictEqual(top.sub, 'Most watched in your region');
  assert.strictEqual(list.ranked, undefined, 'an ordinary list is not ranked');

  /* ---- paged rows grow when the focus nears the end ---- */

  function film(id: string) {
    return { title: 'T' + id, _tmdb: { id: id } };
  }
  function films(from: number, n: number) {
    const out = [];
    for (let i = from; i < from + n; i++) out.push(film(String(i)));
    return out;
  }

  var paged = Rows.paged('trending', 'Trending', films(0, 12), 2, 3);
  assert.strictEqual(paged.kind, 'paged');
  assert.strictEqual(paged.total, 12);
  assert.strictEqual(Rows.itemAt(paged, 11).title, 'T11');
  assert.strictEqual(Rows.itemAt(paged, 12), null);

  paged.focus = 0;
  assert.strictEqual(Rows.wantsMore(paged), true, '12 held, 24 needed from the first tile');
  paged.asking = true;
  assert.strictEqual(Rows.wantsMore(paged), false, 'one request in flight per row');
  paged.asking = false;
  assert.strictEqual(Rows.wantsMore(list), false, 'a list row never asks');
  var farFrom = Rows.paged('far', 'Far', films(0, 100), 2, 3);
  assert.strictEqual(Rows.wantsMore(farFrom), false, 'focus far from the end');
  farFrom.focus = 80;
  assert.strictEqual(Rows.wantsMore(farFrom), true, 'and near it');
  farFrom.next = 4;
  assert.strictEqual(Rows.wantsMore(farFrom), false, 'exhausted: next is past pages');

  /* Page 2 repeats two titles from page 1 and adds ten. */
  Rows.extend(paged, films(10, 12));
  assert.strictEqual(paged.total, 22, 'duplicates by TMDB id are dropped');
  assert.strictEqual(paged.items.length, 22);
  assert.strictEqual(paged.next, 3);
  assert.strictEqual(Rows.itemAt(paged, 21).title, 'T21');
  Rows.extend(paged, films(0, 5));
  assert.strictEqual(paged.total, 22, 'an all-duplicate page adds nothing');
  assert.strictEqual(paged.next, 4, 'but still counts as asked');

  /* ---- merge rows are virtual over the servers' own totals ---- */

  var LIBRARY = 5000;
  var fetched = [];

  function item(i) {
    var t = 'Film ' + String(100000 + i).slice(1); // sorts the same as i
    return {
      ratingKey: String(i),
      _server: MAIN.id,
      title: t,
      titleSort: t,
      year: 2000,
      Guid: [{ id: 'imdb://tt' + i }],
      Media: [{ videoResolution: '1080', videoCodec: 'h264', container: 'mkv' }],
    };
  }

  var row = Rows.merged('all', 'All films', [{ server: MAIN, key: '1' }], function (part, offset) {
    fetched.push(offset);
    var out = [],
      i;
    for (i = offset; i < Math.min(offset + Rows.PAGE, LIBRARY); i++) out.push(item(i));
    return Promise.resolve({ items: out, total: LIBRARY });
  });

  assert.strictEqual(row.total, 0, 'nothing is known before anything is asked');
  assert.strictEqual(Rows.itemAt(row, 0), null, 'and nothing can be drawn yet');

  /* The row is told its length separately and cheaply — one size=0 request per
     server — which is what browse.js does before any walking. */
  row.state.streams[0].total = LIBRARY;
  row.total = Merge.estimate(row.state);
  assert.strictEqual(row.total, LIBRARY);

  // A position that exists but has not been walked to is null, not an error: the
  // tile draws a placeholder and the walk continues.
  assert.strictEqual(Rows.itemAt(row, 0), null);

  Merge.advance(row.state, Rows.needsUpTo(row))
    .then(function () {
      assert.strictEqual(Rows.itemAt(row, 0).title, 'Film 00000');
      assert.strictEqual(Rows.itemAt(row, 5).title, 'Film 00005');

      // Only as far as asked: a screenful plus the lookahead, not the library.
      assert.ok(
        Rows.haveUpTo(row) <= Rows.PAGE,
        'one page covers the first screen; ' + Rows.haveUpTo(row) + ' walked',
      );
      assert.deepStrictEqual(fetched, [0], 'exactly one request so far');

      // Past the end there is nothing, walked or not.
      assert.strictEqual(Rows.itemAt(row, LIBRARY), null);
      assert.strictEqual(Rows.itemAt(row, 999999), null);

      // Scroll deeper and the walk follows, a page at a time.
      row.focus = 150;
      return Merge.advance(row.state, Rows.needsUpTo(row));
    })
    .then(function () {
      assert.strictEqual(Rows.itemAt(row, 150).title, 'Film 00150');
      assert.deepStrictEqual(fetched, [0, 100], 'one more page, not a crawl to 150');

      // needsUpTo is the focus plus a lookahead, so holding a direction key does
      // not outrun the walk.
      row.focus = 10;
      assert.strictEqual(Rows.needsUpTo(row), 10 + Rows.LOOKAHEAD);

      console.log('row model: all assertions passed');
    })
    .catch(function (e) {
      console.error((e && e.stack) || e);
      process.exit(1);
    });
});

test('rows with the same title are told apart by id', async () => {
  const { refreshed } = await import('../src/screen/pages');
  const one = Rows.list('a', 'Trending', [{ title: 'A', ratingKey: '1' }]);
  const two = Rows.list('b', 'Trending', [{ title: 'B', ratingKey: '2' }]);
  const shown: Row[] = [one, two];
  const same = refreshed(shown, {
    id: 'b',
    title: 'Trending',
    items: [{ title: 'B', ratingKey: '2' }],
  });
  assert.strictEqual(same, two);
  const changed = refreshed(shown, {
    id: 'a',
    title: 'Trending',
    items: [{ title: 'C', ratingKey: '3' }],
  });
  assert.notStrictEqual(changed, one);
  assert.strictEqual(changed.id, 'a');
  assert.strictEqual((changed as ListRow).items[0]!.ratingKey, '3');
});
