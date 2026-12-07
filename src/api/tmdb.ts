/* TMDB, for the curated rows and the artwork.
   External-first on purpose: fetch ~20 titles, then ask Plex which it has.
   The other direction would mean crawling a server we do not own. */
import { queryString, request } from './http';
import * as youtube from './youtube';
import settings from '../core/config';

const KEY = settings.tmdbKey;
const API = settings.tmdbBase;
const REGION = 'GB';

/** The rubbish filter. Junk has almost no votes, so a floor removes most of it. */
const MIN_VOTES = 500;

type Media = 'movie' | 'tv';

export function enabled(): boolean {
  return !!KEY;
}

function get(
  path: string,
  parameters: Record<string, string | number> = {},
): Promise<TmdbResponse> {
  return request(`${API}${path}?${queryString({ ...parameters, api_key: KEY })}`, {
    label: `TMDB ${path}`,
  }) as Promise<TmdbResponse>;
}

function goodEnough(result: TmdbResult, minVotes = MIN_VOTES): boolean {
  return !!result.id && (result.vote_count ?? 0) >= minVotes;
}

/* Enough to draw a tile with and nothing more: the rest of a TMDB result is
   never shown, and a discovery row holds a dozen of these per category. */
export function film(result: TmdbResult, media: Media): TmdbFilm {
  return {
    id: String(result.id),
    media,
    title: result.title ?? result.name ?? '',
    year: Number(String(result.release_date ?? result.first_air_date ?? '').slice(0, 4)) || null,
    poster_path: result.poster_path ?? null,
    backdrop_path: result.backdrop_path ?? null,
    vote_average: result.vote_average ?? 0,
  };
}

function films(
  results: TmdbResult[] | undefined,
  media: Media = 'movie',
  minVotes = MIN_VOTES,
): TmdbFilm[] {
  return (results ?? [])
    .filter((result) => goodEnough(result, minVotes))
    .map((result) => film(result, media));
}

/* TMDB refuses a page above 500, whatever total_pages claims. */
const MAX_PAGES = 500;

export interface TmdbPage {
  films: TmdbFilm[];
  pages: number;
}

function paged(body: TmdbResponse, media: Media, minVotes = MIN_VOTES): TmdbPage {
  return {
    films: films(body.results, media, minVotes),
    pages: Math.min(Math.max(body.total_pages ?? 1, 1), MAX_PAGES),
  };
}

export async function trending(
  page = 1,
  media: Media = 'movie',
  window: 'day' | 'week' = 'week',
): Promise<TmdbPage> {
  return paged(await get(`/trending/${media}/${window}`, { page }), media, 0);
}

/** What is on a streaming service in this region; `newest` sorts by release date, released so far. */
export async function onProvider(
  providerId: number,
  page = 1,
  media: Media = 'movie',
  minVotes = MIN_VOTES,
  newest = false,
): Promise<TmdbPage> {
  const dated = media === 'tv' ? 'first_air_date' : 'primary_release_date';
  const order: Record<string, string> = newest
    ? {
        [`${dated}.lte`]: new Date().toISOString().slice(0, 10),
        sort_by: `${dated}.desc`,
      }
    : { sort_by: 'popularity.desc' };
  return paged(
    await get(`/discover/${media}`, {
      with_watch_providers: providerId,
      watch_region: REGION,
      ...order,
      'vote_count.gte': minVotes,
      page,
    }),
    media,
    minVotes,
  );
}

/** One genre, most popular first. Ids come from /genre/movie/list. */
export async function byGenre(
  genreId: number,
  page = 1,
  media: Media = 'movie',
): Promise<TmdbPage> {
  return paged(
    await get(`/discover/${media}`, {
      with_genres: genreId,
      sort_by: 'popularity.desc',
      'vote_count.gte': MIN_VOTES,
      page,
    }),
    media,
  );
}

/** A free-form /discover query; the kids rows are built from these. */
export async function discover(
  media: Media,
  parameters: Record<string, string | number>,
  page = 1,
  minVotes = MIN_VOTES,
): Promise<TmdbPage> {
  const query: Record<string, string | number> = { ...parameters, page };
  if ('with_watch_providers' in parameters) query.watch_region = REGION;
  return paged(await get(`/discover/${media}`, query), media, minVotes);
}

/** What is showing in cinemas here; a film just out has few votes, so there is no floor. */
export async function nowPlaying(page = 1): Promise<TmdbPage> {
  return paged(await get('/movie/now_playing', { region: REGION, page }), 'movie', 0);
}

/** YouTube trailers and teasers: official trailers, other trailers, then teasers. */
export function clips(videos: TmdbVideo[] | undefined): TmdbVideo[] {
  const hosted = (videos ?? []).filter((video) => video?.key && video.site === 'YouTube');
  const trailers = hosted.filter((video) => video.type === 'Trailer');
  return [
    ...trailers.filter((video) => video.official),
    ...trailers.filter((video) => !video.official),
    ...hosted.filter((video) => video.type === 'Teaser'),
  ];
}

/* The upcoming list is twenty films and each needs its own videos request; past these the row is long enough. */
const TRAILER_LOOKUPS = 12;

/** Films coming to cinemas here that have a trailer, each carrying its key, date and length. */
export async function newTrailers(): Promise<TmdbPage> {
  const body = await get('/movie/upcoming', { region: REGION, page: 1 });
  const listed = (body.results ?? []).filter((result) => result.id).slice(0, TRAILER_LOOKUPS);
  const found = await Promise.all(
    listed.map(async (result) => {
      const videos = (await get(`/movie/${result.id}/videos`).catch(() => ({}))) as {
        results?: TmdbVideo[];
      };
      const clip = clips(videos.results)[0];
      if (!clip?.key) return null;
      return Object.assign(film(result, 'movie'), {
        trailer: clip.key,
        released: result.release_date ?? '',
      });
    }),
  );
  const trailers = found.filter((one) => one !== null);
  const lengths = await youtube.lengths(trailers.map((one) => one.trailer));
  trailers.forEach((one) => {
    const length = lengths[one.trailer];
    if (length) one.length = length;
  });
  return { films: trailers, pages: 1 };
}

/** One at a time, on purpose — this is a courtesy API and the rows are small. */
function serial<T>(list: T[], each: (entry: T) => Promise<unknown>): Promise<void> {
  let index = 0;
  function step(): Promise<void> {
    if (index >= list.length) return Promise.resolve();
    const entry = list[index++] as T;
    return each(entry).then(step);
  }
  return step();
}

/* Content-based recommendations: ask TMDB what resembles each thing recently
   watched, then count how often each suggestion comes up. No model, no
   training — frequency across several seeds is enough to be useful. */
export function recommendedFrom(seedTmdbIds: string[] | undefined): Promise<TmdbFilm[]> {
  const seeds = (seedTmdbIds ?? []).slice(0, 8);
  if (!seeds.length) return Promise.resolve([]);

  const score: Record<string, number> = {};
  const seen: Record<string, TmdbFilm> = {};

  return serial(seeds, (seed) =>
    get(`/movie/${seed}/recommendations`).then(
      (body) => {
        films(body.results).forEach((suggestion) => {
          if (seeds.indexOf(suggestion.id) >= 0) return; // do not suggest the seed
          seen[suggestion.id] = suggestion;
          score[suggestion.id] = (score[suggestion.id] ?? 0) + 1;
        });
      },
      () => {
        /* one bad seed should not sink the row */
      },
    ),
  ).then(() =>
    Object.keys(score)
      .sort((one, two) => (score[two] ?? 0) - (score[one] ?? 0))
      .map((id) => seen[id])
      .filter((entry): entry is TmdbFilm => entry !== undefined),
  );
}

/** What TMDB says resembles one title; the "Because you watched" row. */
export async function recommendationsFor(id: number, media: Media = 'movie'): Promise<TmdbPage> {
  return paged(await get(`/${media}/${id}/recommendations`), media);
}

/* One category from settings.categories to its films. An unknown kind is a typo
   in the config rather than a crash: it gives an empty row. `seeds` are TMDB
   ids of what has been watched, and only the recommended kind uses them. */
export async function catalogue(
  category: DiscoveryCategory | null | undefined,
  seeds?: string[],
  page = 1,
): Promise<TmdbPage> {
  const media = category?.media ?? 'movie';
  if (category?.kind === 'trending') return trending(page, media, category.window);
  if (category?.kind === 'provider')
    return onProvider(category.id as number, page, media, category.minVotes, category.newest);
  if (category?.kind === 'genre') return byGenre(category.id as number, page, media);
  const parameters = category?.params ?? {};
  if (category?.kind === 'discover') {
    return discover(media, parameters, page, category.minVotes);
  }
  /* No votes yet is the point of an unreleased film, so this row has no floor. */
  if (category?.kind === 'upcoming') {
    const now = new Date();
    const later = new Date(now.getFullYear(), now.getMonth() + 6, now.getDate());
    const upcoming = {
      ...parameters,
      'primary_release_date.gte': now.toISOString().slice(0, 10),
      'primary_release_date.lte': later.toISOString().slice(0, 10),
      sort_by: 'popularity.desc',
    };
    return discover('movie', upcoming, page, 0);
  }
  if (category?.kind === 'now_playing') return nowPlaying(page);
  if (category?.kind === 'trailers') return newTrailers();
  if (category?.kind === 'because') return recommendationsFor(category.seed as number, media);
  if (category?.kind === 'recommended') return { films: await recommendedFrom(seeds), pages: 1 };
  return { films: [], pages: 1 };
}

/* Everything js/data/art.js keeps about a film in one request: the backdrops,
   the overview, the run time and the billing order. `include_image_language`
   matters — without it the appended images are filtered to the request language
   and most backdrops disappear. */
export function details(tmdbId: string): Promise<TmdbResponse> {
  /* A show's id is `tv/<id>` everywhere it is keyed, so it is its own path. */
  const path = tmdbId.startsWith('tv/') ? `/${tmdbId}` : `/movie/${tmdbId}`;
  return get(path, {
    append_to_response: `images,credits,videos,watch/providers,${
      tmdbId.startsWith('tv/') ? 'content_ratings' : 'release_dates'
    }`,
    include_image_language: 'en,null',
  });
}

/** The films of one collection, in TMDB's order. */
export async function collection(id: string): Promise<TmdbPart[]> {
  const body = (await get(`/collection/${id}`)) as { parts?: TmdbResult[] };
  return (body.parts ?? [])
    .filter((part) => part.id)
    .map((part) => ({
      film: film(part, 'movie'),
      date: part.release_date ?? '',
    }));
}

interface PersonBody {
  name?: string;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  profile_path?: string | null;
  combined_credits?: { cast?: (TmdbResult & { character?: string; overview?: string })[] };
}

/** A credit with the part played and the synopsis, which a tile does not need. */
export interface TmdbCredit extends TmdbFilm {
  character?: string;
  overview?: string;
}

/** An actor's dates, place and acting credits, in TMDB's order. */
export async function person(id: string): Promise<TmdbPerson> {
  const body = (await get(`/person/${id}`, {
    append_to_response: 'combined_credits',
  })) as PersonBody;
  const cast = body.combined_credits?.cast ?? [];
  return {
    name: body.name ?? '',
    birthday: body.birthday || null,
    deathday: body.deathday || null,
    placeOfBirth: body.place_of_birth || null,
    profile: body.profile_path ?? null,
    credits: cast
      .filter((credit) => goodEnough(credit))
      .map((credit) =>
        Object.assign(film(credit, credit.media_type === 'tv' ? 'tv' : 'movie'), {
          character: credit.character ?? '',
          overview: credit.overview ?? '',
        }),
      ),
  };
}
