/* What plays after an episode ends. nextInList is the arithmetic of it, split
   out from the fetching so it can be checked without a server — get it wrong
   and the wrong episode starts itself, which is the one failure this feature
   can produce unattended.
   Run: node test/shows.test.js */
import assert from 'node:assert';
import { test } from 'vitest';
import { Media, Merge, Servers, Shows } from './modules';

test('what comes next', () => {
  function ep(key, n, sources) {
    var e = {
      ratingKey: key,
      _server: 'srv-main',
      type: 'episode',
      index: n,
      parentIndex: 1,
      title: 'Episode ' + n,
    };
    if (sources) e._sources = sources;
    return e;
  }

  var one = ep('11', 1),
    two = ep('12', 2),
    three = ep('13', 3);
  var series = [one, two, three];

  /* ---- the ordinary case ---- */

  assert.strictEqual(Shows.nextInList(series, one), two);
  assert.strictEqual(Shows.nextInList(series, two), three);

  /* ---- the end of the series, and things that are not in it ---- */

  assert.strictEqual(Shows.nextInList(series, three), null, 'the last episode has no next');
  assert.strictEqual(
    Shows.nextInList(series, ep('99', 9)),
    null,
    'an episode that is not in this list offers nothing',
  );
  assert.strictEqual(Shows.nextInList([], one), null);
  assert.strictEqual(Shows.nextInList(null, one), null);
  assert.strictEqual(Shows.nextInList(series, null), null);

  /* ---- the entry after this one, found by rating key rather than by number ----

     The list is whatever order the season came back in, and the episode playing
     is matched to a position in it — not to an index one higher than its own. */

  var outOfOrder = [three, one, two];
  assert.strictEqual(Shows.nextInList(outOfOrder, one), two);
  assert.strictEqual(
    Shows.nextInList(outOfOrder, two),
    null,
    'last in the list is last, whatever its episode number',
  );
  assert.strictEqual(Shows.nextInList(outOfOrder, three), one);

  /* ---- the same episode arriving from the other server ----

     A merged entry leads with one server's copy and carries the other as a
     source, with a different rating key. The copy that was playing may be
     either, so a match has to look at all of them. */

  var backup = {
    ratingKey: '2012',
    _server: 'srv-backup',
    type: 'episode',
    index: 2,
    parentIndex: 1,
    title: 'Episode 2',
  };
  var merged = [one, ep('12', 2, [backup]), three];
  assert.strictEqual(
    Shows.nextInList(merged, backup),
    three,
    'the copy that played is a copy of the merged entry',
  );

  /* And a rating key that only *looks* alike is still a different episode. */
  assert.strictEqual(Shows.nextInList(merged, ep('201', 2)), null);

  console.log('what comes next: all assertions passed');
});

test('which titles are hidden', () => {
  function ep(n, seen) {
    return Object.assign({ ratingKey: String(n), index: n, title: 'Episode ' + n }, seen || {});
  }
  /* The board's own season: three watched, one part-watched, then unstarted. */
  var season = [
    ep(1, { viewCount: 1 }),
    ep(2, { viewCount: 1 }),
    ep(3, { viewCount: 1 }),
    ep(4, { viewOffset: 60000 }),
    ep(5),
    ep(6),
    ep(7),
  ];
  assert.deepStrictEqual(
    Shows.hidden(season, false),
    [false, false, false, false, false, true, true],
    'the next one shows its title and the ones after it do not',
  );
  assert.deepStrictEqual(
    Shows.hidden(season, true),
    [false, false, false, false, true, true, true],
    'a later season hides every unstarted one',
  );
  assert.deepStrictEqual(
    Shows.hidden([ep(1), ep(2, { viewCount: 1 }), ep(3)], false),
    [false, false, true],
    'a watched one past the next keeps its title',
  );
  assert.deepStrictEqual(
    Shows.hidden([ep(1, { viewCount: 1 }), ep(2, { viewCount: 1 })], false),
    [false, false],
    'a season watched through hides nothing',
  );
});
