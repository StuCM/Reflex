/* Which of Plex's trailers is played, and that a title is asked about once,
   whether it has one or not. The client is XHR, so a fake one is the seam. */
import assert from 'node:assert';
import { test } from 'vitest';
import { state } from '../src/api/plex/client';
import { trailerFor } from '../src/api/plex/playback';

const PROVIDER = 'https://metadata.provider.plex.tv';
const asked: string[] = [];
let answers: Record<string, unknown> = {};

class FakeXhr {
  url = '';
  status = 0;
  responseText = '';
  onload: () => void = () => {};
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader() {}
  send() {
    asked.push(this.url);
    const path = this.url.slice(PROVIDER.length).split('?')[0];
    this.status = 200;
    this.responseText = JSON.stringify({ MediaContainer: { Metadata: answers[path] ?? [] } });
    this.onload();
  }
}
(globalThis as Record<string, unknown>).XMLHttpRequest = FakeXhr;
state.token = 'account';

const clip = (title: string, subtype: string, height: number, key: string) => ({
  title,
  subtype,
  Media: [{ height, Part: [{ key }] }],
});

test('the tallest trailer that fits 1080, the plain Trailer on a tie, asked once', async () => {
  answers = {
    '/library/metadata/abc/extras': [
      clip('Teaser', 'trailer', 1080, '/teaser'),
      clip('Trailer', 'trailer', 2160, '/uhd'),
      clip('Trailer', 'trailer', 720, '/small'),
      clip('Trailer', 'trailer', 1080, '/plain'),
      clip('Behind the Scenes', 'behindTheScenes', 1080, '/bts'),
    ],
  };
  asked.length = 0;
  const film = { ratingKey: '7', type: 'movie' as const, title: 'Held', guid: 'plex://movie/abc' };
  const found = await trailerFor(film);
  assert.deepStrictEqual(found, {
    title: 'Trailer',
    url: `${PROVIDER}/plain?X-Plex-Token=account`,
  });
  assert.deepStrictEqual(asked, [`${PROVIDER}/library/metadata/abc/extras`]);

  assert.deepStrictEqual(await trailerFor(film), found);
  assert.strictEqual(asked.length, 1, 'a hit is not asked again');
});

test('an unheld title is matched by type, title and year, and a miss is kept', async () => {
  answers = {
    '/library/metadata/matches': [{ guid: 'plex://show/xyz' }],
    '/library/metadata/xyz/extras': [clip('Featurette', 'featurette', 1080, '/f')],
  };
  asked.length = 0;
  const show = {
    ratingKey: '',
    type: 'show' as const,
    title: 'Some Show',
    year: 2024,
    Guid: [{ id: 'tmdb://tv/42' }],
  };
  assert.strictEqual(await trailerFor(show), null);
  assert.deepStrictEqual(asked, [
    `${PROVIDER}/library/metadata/matches?type=2&title=Some%20Show&year=2024`,
    `${PROVIDER}/library/metadata/xyz/extras`,
  ]);

  assert.strictEqual(await trailerFor(show), null);
  assert.strictEqual(asked.length, 2, 'a miss is not asked again');
});

test('a film nothing matches asks no further', async () => {
  answers = {};
  asked.length = 0;
  const film = {
    ratingKey: '',
    type: 'movie' as const,
    title: 'Nobody',
    Guid: [{ id: 'tmdb://9' }],
  };
  assert.strictEqual(await trailerFor(film), null);
  assert.deepStrictEqual(asked, [`${PROVIDER}/library/metadata/matches?type=1&title=Nobody`]);
});
