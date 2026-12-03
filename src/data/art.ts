/* A title's picture and its facts, from TMDB — queued, cached, and published
   when they land. Painting never waits on it: tile() and hero() answer
   synchronously, and warm() is for the title being rested on, never every tile drawn. */
import { photoUrl, posterUrl, artUrl } from '../api/plex/images';
import { tmdbId } from '../api/plex/library';
import { clips as clipsOf, details, enabled } from '../api/tmdb';
import * as cached from './cached';
import * as servers from './servers';
import settings, { SERVICES } from '../core/config';

/* The tile is 176 wide, so w342 is the next size up — w500 was for a tile
   nearly twice as wide and is a third of a megabyte per poster wasted. */
let posterSize = 'w185';
const HERO_SIZE = 'w1280';
const CARD_SIZE = 'w780';
const MAX_IN_FLIGHT = 4;

/** Names in the header's key-actors line. */
const CAST = 4;
/** People kept with an id, which is what the series page matches Plex's roles against. */
const CAST_IDS = 30;

const held: Record<string, ArtEntry> = {};
const pending: Record<string, true> = {};
const queue: string[] = [];
let active = 0;
const listeners: ((id: string) => void)[] = [];

/** The best-voted path out of one of TMDB's image lists, or null. */
function bestOf(list: TmdbImage[] | undefined): string | null {
  if (!Array.isArray(list)) return null;
  const usable = list.filter((image) => image?.file_path);
  usable.sort(
    (one, two) =>
      (two.vote_average ?? 0) - (one.vote_average ?? 0) ||
      (two.vote_count ?? 0) - (one.vote_count ?? 0),
  );
  return usable[0]?.file_path ?? null;
}

/* The backdrop behind the header and the poster on the tile, from one payload.
   Never throws: nothing usable gives two nulls. */
export function pick(payload: TmdbDetails | null | undefined): ArtEntry {
  /* The images used to be the whole payload and are now appended to it, so both
     shapes are read — old cache entries are still the old one. */
  const images = payload?.images ?? payload ?? {};
  return { hero: bestOf(images.backdrops), poster: bestOf(images.posters) };
}

/* The first of our services, in SERVICES order, that streams it here. */
function serviceOf(payload: TmdbDetails | null | undefined): ArtFacts['service'] {
  const flatrate = payload?.['watch/providers']?.results?.GB?.flatrate ?? [];
  for (const service of SERVICES) {
    const found = flatrate.find((provider) => provider.provider_id === service.id);
    if (found)
      return {
        id: service.id,
        name: service.name,
        logo: found.logo_path ?? null,
      };
  }
  return null;
}

/* The UK certificate: a film's first dated release that names one, a show's rating. */
function certificateOf(payload: TmdbDetails | null | undefined): string {
  const shows = payload?.content_ratings?.results?.find((entry) => entry.iso_3166_1 === 'GB');
  if (shows?.rating) return shows.rating;
  const release = payload?.release_dates?.results?.find((entry) => entry.iso_3166_1 === 'GB');
  return release?.release_dates?.find((one) => one.certification)?.certification ?? '';
}

/* What the header says about a title, out of the same payload. Never throws:
   anything missing gives empty. */
export function facts(payload: TmdbDetails | null | undefined): ArtFacts {
  const billing = Array.isArray(payload?.credits?.cast) ? payload.credits.cast : [];
  const cast: string[] = [];
  billing.forEach((person) => {
    if (person?.name && cast.length < CAST) cast.push(person.name);
  });
  const ids: CastId[] = [];
  billing.forEach((person) => {
    if (person?.name && person.id && ids.length < CAST_IDS) {
      ids.push({
        name: person.name,
        id: String(person.id),
        profile: person.profile_path ?? null,
      });
    }
  });
  const score = typeof payload?.vote_average === 'number' ? payload.vote_average : 0;
  const clips = clipsOf(payload?.videos?.results);
  return {
    overview: typeof payload?.overview === 'string' ? payload.overview : '',
    runtime: typeof payload?.runtime === 'number' ? payload.runtime : null,
    certificate: certificateOf(payload),
    /* Out of ten, one decimal. Zero is TMDB's "nobody has voted", not a score. */
    rating: score ? Math.round(score * 10) / 10 : null,
    cast,
    castIds: ids,
    trailerKey: clips[0]?.key ?? null,
    videos: clips.map((clip) => ({
      key: clip.key ?? '',
      name: clip.name ?? clip.type ?? '',
    })),
    service: serviceOf(payload),
    seasons: payload?.number_of_seasons ? payload.number_of_seasons : null,
    status: typeof payload?.status === 'string' ? payload.status : null,
    lastAirDate: typeof payload?.last_air_date === 'string' ? payload.last_air_date : null,
    collection: payload?.belongs_to_collection?.id
      ? {
          id: String(payload.belongs_to_collection.id),
          name: payload.belongs_to_collection.name ?? '',
        }
      : null,
  };
}

/** Which TMDB poster size tiles ask for; applies to tiles drawn after the change. */
export function setPosterSize(size: string): void {
  posterSize = size;
}

export function url(path: string, size: string): string {
  return settings.tmdbImageBase + size + path;
}

/* An episode has no film id of its own, and its show's poster already came from
   Plex for nothing, so it is never looked up. */
function idOf(item: PlexItem | null | undefined): string | null {
  if (!item || item.type === 'episode') return null;
  return keyOf(item);
}

/** The key a title's art is held under: `tv/<id>` for a show, since a show's bare id is also some film's. */
export function keyOf(item: PlexItem | null | undefined): string | null {
  const id = tmdbId(item);
  if (!id) return null;
  return item?.type === 'show' && !id.startsWith('tv/') ? `tv/${id}` : id;
}

function picked(item: PlexItem | null | undefined): ArtEntry | null {
  const id = idOf(item);
  return id ? (held[id] ?? null) : null;
}

/* The tile picture, always a poster: the one a TMDB list sent with the entry,
   else TMDB's once looked up, else for an episode its show's — Plex hands that
   over as grandparentThumb, so it costs no lookup — else the item's own thumb.
   Never a backdrop: 16:9 in a 2:3 box is a smear. */
export function tile(item: PlexItem | null | undefined, width: number, height: number): string {
  if (!item) return '';
  const listed = (item as DiscoveryEntry)._tmdb?.poster_path;
  if (listed) return url(listed, posterSize);
  const got = picked(item);
  if (got?.poster) return url(got.poster, posterSize);
  if (item.type === 'episode') {
    const show = (item as { grandparentThumb?: string }).grandparentThumb;
    return photoUrl(servers.of(item), show, width, height) || posterUrl(item, width, height);
  }
  return posterUrl(item, width, height);
}

/** A 16:9 card's picture: the backdrop TMDB listed it with, else the hero's. */
export function card(item: PlexItem | null | undefined): string {
  const listed = (item as DiscoveryEntry | null | undefined)?._tmdb?.backdrop_path;
  return listed ? url(listed, CARD_SIZE) : backdrop(item, CARD_SIZE);
}

function heldAt(item: PlexItem | null | undefined, size: string): string {
  const got = picked(item);
  return got?.hero ? url(got.hero, size) : '';
}

function backdrop(item: PlexItem | null | undefined, size: string): string {
  return heldAt(item, size) || artUrl(item, 960, 540) || posterUrl(item, 960, 540);
}

/** TMDB's backdrop if it has already answered for this title, else ''. Never a lookup. */
export function heldHero(item: PlexItem | null | undefined): string {
  return heldAt(item, HERO_SIZE);
}

/** The backdrop: TMDB's best, else the same Plex fallback. */
export function hero(item: PlexItem | null | undefined): string {
  return backdrop(item, HERO_SIZE);
}

/* The description, run time and key actors, or null if TMDB has not answered
   yet. Synchronous, like tile() and hero(). */
export function factsFor(item: PlexItem | null | undefined): ArtFacts | null {
  return picked(item)?.facts ?? null;
}

/* Look a title's artwork up once, then tell the listeners so they can repaint.
   Cheap to call again: a hit, a miss and a request already in flight
   all return without doing anything. */
export function warm(item: PlexItem | null | undefined): void {
  const id = idOf(item);
  if (!id || !enabled() || held[id] || pending[id]) return;
  pending[id] = true;
  queue.push(id);
  pump();
}

/** Whoever wants to know a title's art has landed. Called with the TMDB id. */
export function onReady(listener: (id: string) => void): void {
  listeners.push(listener);
}

function pump(): void {
  while (active < MAX_IN_FLIGHT && queue.length) {
    const id = queue.shift();
    if (!id) return;
    active++;
    void fetchOne(id);
  }
}

async function fetchOne(id: string): Promise<void> {
  let got: ArtEntry;
  try {
    got = await lookUp(id);
  } catch {
    got = { hero: null, poster: null };
  }
  /* landed() is outside the try: it decrements the in-flight count, and a throw
     inside it must not be mistaken for a failed lookup and count it twice. */
  landed(id, got);
}

export function isComplete(entry: ArtEntry | undefined): boolean {
  return !!(
    entry?.facts &&
    entry.facts.trailerKey !== undefined &&
    entry.facts.castIds !== undefined &&
    entry.facts.service !== undefined &&
    entry.facts.seasons !== undefined &&
    entry.facts.status !== undefined &&
    entry.facts.videos !== undefined &&
    entry.facts.collection !== undefined &&
    entry.poster !== undefined
  );
}

async function lookUp(id: string, wanted = isComplete): Promise<ArtEntry> {
  /* An entry cached before the facts or the poster existed is a miss for them,
     or an old cache would leave a title short of one for ever. */
  const entry = (await cached.art.get(id)) as ArtEntry | undefined;
  if (wanted(entry)) return entry as ArtEntry;
  const payload = (await details(id)) as TmdbDetails;
  const got = pick(payload);
  got.facts = facts(payload);
  void cached.art.put(id, got);
  return got;
}

/* A title with no usable backdrops is cached too, or an obscure one costs a
   request every time the row is walked past. */
function landed(id: string, got: ArtEntry): void {
  active--;
  delete pending[id];
  held[id] = got;
  pump();
  listeners.forEach((listener) => listener(id));
}

/* A series' facts, asked by the show's own `tv/` key, since a Plex show's bare
   id is also some film's. Null without a key or an answer. */
export async function series(item: PlexItem | null | undefined): Promise<ArtFacts | null> {
  const id = item ? tmdbId(item) : null;
  if (!id || !enabled()) return null;
  const key = id.startsWith('tv/') ? id : `tv/${id}`;
  try {
    return (await lookUp(key)).facts ?? null;
  } catch {
    return null;
  }
}

/* A credit's facts, for the actor board's hero: asked of a title being rested
   on, never of one passed over. An entry cached before certificates is asked again. */
export async function credit(film: TmdbFilm): Promise<ArtFacts | null> {
  if (!enabled()) return null;
  const key = film.media === 'tv' ? `tv/${film.id}` : film.id;
  const hasCertificate = (entry: ArtEntry | undefined) =>
    isComplete(entry) && entry?.facts?.certificate !== undefined;
  try {
    return (await lookUp(key, hasCertificate)).facts ?? null;
  } catch {
    return null;
  }
}
