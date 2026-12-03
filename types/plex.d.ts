/* The Plex payloads, as this app actually reads them.

   Hand-written from what the servers send and what dev/library.js generates.
   Everything is optional that a real server has ever omitted — the list
   endpoints carry Media but not Stream, episodes carry no Guid of their own,
   and a film with no certificate simply has no contentRating. Being honest
   about that is the whole point: the guard's job is deciding with a partial
   payload. */

/** A single audio, video or subtitle track inside a Part. */
interface PlexStream {
  id: number | string;
  /** 1 video · 2 audio · 3 subtitle. */
  streamType: 1 | 2 | 3;
  codec?: string;
  profile?: string;
  channels?: number;
  languageCode?: string;
  language?: string;
  title?: string;
  displayTitle?: string;
  extendedDisplayTitle?: string;
  selected?: boolean;
  default?: boolean;
  forced?: boolean;
  hearingImpaired?: boolean;
  key?: string;
  width?: number;
  height?: number;
}

/** One file on disk. Stream is absent on list endpoints. */
interface PlexPart {
  id: number | string;
  key: string;
  container?: string;
  duration?: number;
  size?: number;
  Stream?: PlexStream[];
}

/** One version of an item. An item may hold several. Everything is optional
    because an item with no version at all still needs one to stand in. */
interface PlexMedia {
  id?: number | string;
  container?: string;
  videoResolution?: string;
  videoCodec?: string;
  videoDynamicRange?: string;
  audioCodec?: string;
  audioChannels?: number;
  bitrate?: number;
  width?: number;
  height?: number;
  duration?: number;
  Part?: PlexPart[];
}

interface PlexGuid {
  id: string;
}

/** A cast or crew credit, a genre, a country — Plex shapes them all alike. */
interface PlexTag {
  tag?: string;
  role?: string;
  thumb?: string;
  id?: number | string;
}

/** An intro or credits sequence Plex found, in milliseconds. */
interface PlexMarker {
  type?: string;
  startTimeOffset?: number;
  endTimeOffset?: number;
}

/** Same offsets as a marker. `thumb` is absent far more often than not. */
interface PlexChapter {
  tag?: string;
  title?: string;
  index?: number;
  startTimeOffset?: number;
  endTimeOffset?: number;
  thumb?: string;
}

/** A chapter as the trackbar wants it: seconds, in order. */
interface Chapter {
  title: string;
  start: number;
  end: number;
  thumb: string | null;
}

/** A row of the quality menu. A null bitrate is the file as it stands.
    `detail` is what the choice costs — it belongs under the label, not in it. */
interface Quality {
  label: string;
  detail?: string;
  bitrate: number | null;
}

/** A film, show, season or episode. */
interface PlexItem {
  ratingKey: string;
  key?: string;
  type?: 'movie' | 'show' | 'season' | 'episode' | 'clip';
  title?: string;
  year?: number;
  /** `YYYY-MM-DD`; episodes carry it, seasons do not. */
  originallyAvailableAt?: string;
  duration?: number;
  contentRating?: string;
  /** Present on server-wide lookups such as search and guid. */
  librarySectionTitle?: string;
  thumb?: string;
  art?: string;
  summary?: string;
  viewOffset?: number;
  viewCount?: number;
  lastViewedAt?: number;
  index?: number;
  parentIndex?: number;
  grandparentRatingKey?: string;
  grandparentTitle?: string;
  /** The legacy single guid, a `plex://movie/…` string. Distinct from Guid[],
      which carries the external imdb/tmdb/tvdb ids. Both are used. */
  guid?: string;
  Guid?: PlexGuid[];
  Marker?: PlexMarker[];
  Chapter?: PlexChapter[];
  titleSort?: string;
  grandparentGuid?: string;
  childCount?: number;
  Media?: PlexMedia[];

  /* Only the metadata endpoint sends these; a list item never has them. */
  tagline?: string;
  studio?: string;
  rating?: number;
  audienceRating?: number;
  Genre?: PlexTag[];
  Director?: PlexTag[];
  Writer?: PlexTag[];
  Role?: PlexTag[];
  Extras?: { Metadata?: PlexItem[] };
  /** Trailer, scene, interview — what kind of extra a clip is. */
  subtype?: string;
  extraType?: string;

  /* Reflex's own, stamped on the way through. Underscored so nothing
     confuses them with something the server sent. */
  /** The id of the server it came from — Servers.stamp sets this. */
  _server?: string;
  _sources?: PlexItem[];
  _part?: string;
}

interface PlexServer {
  id: string;
  name: string;
  /** Whichever of its addresses answered first. */
  base: string;
  token: string;
}

/** A subtitle cue, in seconds. */
interface Cue {
  start: number;
  end: number;
  text: string;
}

/** One server section a merge row walks. */
interface MergePart {
  server: PlexServer;
  key: string;
  updatedAt?: number;
  filter?: Record<string, string | number>;
  tag?: string;
  /** The library's own name. */
  title?: string;
}

type MergeFetch = (
  part: MergePart,
  offset: number,
) => Promise<{ items: PlexItem[]; total: number }>;

interface MergeIndex {
  map: Record<string, number>;
  out: PlexItem[];
  dupes: number;
}

interface MergeStream {
  part: MergePart;
  offset: number;
  buffer: PlexItem[];
  total: number;
  done: boolean;
}

interface MergeState {
  fetch: MergeFetch;
  streams: MergeStream[];
  idx: MergeIndex;
  exhausted: boolean;
  busy: Promise<PlexItem[]> | null;
}

interface ListRow {
  kind: 'list';
  /** Stable across renames and duplicate titles. */
  id: string;
  title: string;
  /** The line under the title. */
  sub?: string;
  /** Drawn with its places numbered (078). */
  ranked?: true;
  /** Drawn as 16:9 cards: New trailers. */
  wide?: true;
  items: PlexItem[];
  total: number;
  focus: number;
}

interface MergeRow {
  kind: 'merge';
  id: string;
  title: string;
  focus: number;
  total: number;
  parts: MergePart[];
  state: MergeState;
}

interface PagedRow {
  kind: 'paged';
  id: string;
  title: string;
  sub?: string;
  items: PlexItem[];
  total: number;
  focus: number;
  next: number;
  pages: number;
  asking: boolean;
}

type Row = ListRow | MergeRow | PagedRow;

/* ---------- TMDB ---------- */

interface TmdbResult {
  id?: number | string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  /** Only on a person's combined credits. */
  media_type?: string;
}

/** Enough to draw a tile with, and nothing else. */
interface TmdbFilm {
  id: string;
  title: string;
  year: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  media?: 'movie' | 'tv';
  /** New trailers only: its YouTube key, release date and length as 2:31. */
  trailer?: string;
  released?: string;
  length?: string;
}

/** One film of a TMDB collection, with the date it is or will be released. */
interface TmdbPart {
  film: TmdbFilm;
  /** `YYYY-MM-DD`, or empty when TMDB has no date yet. */
  date: string;
}

interface TmdbResponse {
  results?: TmdbResult[];
  total_pages?: number;
  [key: string]: unknown;
}

/** One row of the Discovery page, from js/core/config.js. */
interface DiscoveryCategory {
  title: string;
  kind:
    | 'trending'
    | 'provider'
    | 'genre'
    | 'recommended'
    | 'because'
    | 'discover'
    | 'upcoming'
    | 'now_playing'
    | 'trailers';
  id?: number;
  media?: 'movie' | 'tv';
  params?: Record<string, string | number>;
  minVotes?: number;
  /** Provider rows only: newest release first, including titles with few votes. */
  newest?: true;
  /** Trending only: the day's list rather than the week's. */
  window?: 'day' | 'week';
  /** Most entries the row shows; a capped row has no further pages. */
  limit?: number;
  /** The TMDB id a 'because' row is recommended from. */
  seed?: number;
  /** The line under the row's title. */
  sub?: string;
  /** The row is a Top 10: a plain list of ten, marked for the rail. */
  ranked?: true;
}

/* ---------- YouTube ---------- */

interface YoutubeThumb {
  url?: string;
}

interface YoutubeSnippet {
  title?: string;
  thumbnails?: {
    medium?: YoutubeThumb;
    high?: YoutubeThumb;
    default?: YoutubeThumb;
  };
}

interface YoutubeContentDetails {
  duration?: string;
}

interface YoutubeItem {
  id?: string | { videoId?: string };
  snippet?: YoutubeSnippet;
  contentDetails?: YoutubeContentDetails;
}

interface YoutubeResponse {
  items?: YoutubeItem[];
}

/** One recap, as the show page's rail draws it. */
interface Recap {
  id: string;
  title: string;
  thumb: string;
  season: number | null;
  length: string;
}

/* ---------- what the Plex client hands back ---------- */

/** A library section, as the app groups them. */
interface PlexSection {
  key: string;
  title: string;
  type: 'movie' | 'show';
  updatedAt: number;
  server: string;
}

/** A server's section list as the cache holds it: named by id, because the
    server object itself is rebuilt by discovery on every launch. */
interface CachedSections {
  serverId: string;
  sections: PlexSection[];
}

/** One of a section's own category rows. */
interface PlexHub {
  title: string;
  /** Plex's own name for the hub, as `movie.recentlyadded`; stable where the title is localised. */
  id?: string;
  items: PlexItem[];
}

/** A server's curated collection, as listed by its movie library. */
interface PlexCollection {
  ratingKey: string;
  title: string;
  count: number;
  server: string;
}

interface PlexDevice {
  id: string;
  name: string;
  platform: string;
}

/** The verdict from /video/:/transcode/universal/decision, with hasMDE=1. */
interface PlexDecision {
  decision: string;
  video: string;
  audio: string;
  text: string;
  raw: Record<string, unknown>;
}

interface PlaybackOptions {
  maxBitrate?: number | null;
  forceStream?: boolean;
}

/** What /api/v2/resources says about one server on the account. */
interface PlexResource {
  clientIdentifier: string;
  name?: string;
  provides?: string;
  accessToken?: string;
  connections?: { uri: string; relay?: boolean }[];
}

/** What Guard.check resolves with. Never rejects. */
interface Verdict {
  ok: boolean;
  /** Not ok, but only because it is a 4K transcode: warn, and play if asked. */
  overridable?: boolean;
  state: string;
  text?: string;
  transcode?: boolean;
  video?: string;
  audioDecision?: string;
  audio?: PlexStream | null;
  passes?: boolean;
  maxBitrate?: number | null;
  forceStream?: boolean;
  metadata?: PlexItem;
  media?: PlexMedia;
  part?: PlexPart;
  mediaIndex?: number;
}

/* ---------- TMDB artwork ---------- */

interface TmdbImage {
  file_path?: string;
  vote_average?: number;
  vote_count?: number;
}

interface TmdbDetails {
  images?: { backdrops?: TmdbImage[]; posters?: TmdbImage[] };
  backdrops?: TmdbImage[];
  posters?: TmdbImage[];
  credits?: {
    cast?: { name?: string; id?: number; profile_path?: string | null }[];
  };
  videos?: { results?: TmdbVideo[] };
  overview?: string;
  runtime?: number;
  number_of_seasons?: number;
  status?: string;
  last_air_date?: string;
  vote_average?: number;
  belongs_to_collection?: { id?: number; name?: string } | null;
  release_dates?: {
    results?: { iso_3166_1?: string; release_dates?: { certification?: string }[] }[];
  };
  content_ratings?: { results?: { iso_3166_1?: string; rating?: string }[] };
  'watch/providers'?: {
    results?: Record<string, { flatrate?: { provider_id: number; logo_path?: string | null }[] }>;
  };
}

interface TmdbVideo {
  key?: string;
  name?: string;
  site?: string;
  type?: string;
  official?: boolean;
}

interface ArtFacts {
  overview: string;
  /** YouTube id of the best trailer, or null. */
  trailerKey: string | null;
  runtime: number | null;
  /** Its UK certificate, '' when TMDB has none; absent on an entry cached before it. */
  certificate?: string;
  rating: number | null;
  cast: string[];
  /** Billing order, with the TMDB person id; absent on an entry cached before it. */
  castIds?: CastId[];
  /** Which of our four services carries it, or null; absent on an entry cached before it. */
  service?: { id: number; name: string; logo: string | null } | null;
  /** A show's season count, null for a film; absent on an entry cached before it. */
  seasons?: number | null;
  /** TMDB's "Returning Series", "Ended" and so on; absent on an entry cached before it. */
  status?: string | null;
  /** A show's latest air date, YYYY-MM-DD, or null. */
  lastAirDate?: string | null;
  /** Its YouTube trailers and teasers, best first; absent on an entry cached before it. */
  videos?: TmdbClip[];
  /** The franchise a film belongs to, or null; absent on an entry cached before it. */
  collection?: { id: string; name: string } | null;
}

interface TmdbClip {
  key: string;
  name: string;
}

interface CastId {
  name: string;
  id: string;
  profile: string | null;
}

/** An actor, and what they have been in. */
interface TmdbPerson {
  name: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  profile: string | null;
  credits: TmdbFilm[];
}

interface ArtEntry {
  hero: string | null;
  poster: string | null;
  facts?: ArtFacts;
}

/** A TMDB title on the Discovery page, before anyone asks if we hold it. */
interface DiscoveryEntry extends PlexItem {
  _tmdb: TmdbFilm;
  _resolved?: PlexItem | null;
  _availability?: string;
  _asking?: Promise<PlexItem | null> | null;
}

/** What the media pipeline exposes past src and play. */
interface PanelFeatures {
  audioTracks: string;
  videoTracks: string;
  textTracks: string;
  playbackQuality: boolean;
  mediaSource: boolean;
  webOS: boolean;
  webOSVersion: string;
}
