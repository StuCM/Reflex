/* A show, as the Series board draws it: a hero for whatever the focus is on,
   the season bar, the episode strip and a dimmed peek at the cast. Each episode
   is checked as you rest on it. Held, OK opens a menu against the card, which
   is why OK here acts on release. */
import { photoUrl, posterUrl, themeUrl } from '../api/plex/images';
import {
  scrobble as plexScrobble,
  tmdbId,
  unscrobble as plexUnscrobble,
} from '../api/plex/library';
import { createHold } from '../view/hold';
import * as tmdb from '../api/tmdb';
import * as youtube from '../api/youtube';
import { KEY, clamp, debug, isBack, show as showView, toast } from '../core/ui';
import * as art from '../data/art';
import * as cached from '../data/cached';
import * as discovery from '../data/discovery';
import * as guard from '../data/guard';
import * as merge from '../data/merge';
import * as meta from '../data/meta';
import * as people from '../data/people';
import * as servers from '../data/servers';
import * as shows from '../data/shows';
import { identity } from '../rules/identity';
import { div, span, fill, put, must, svg } from '../view/dom';
import * as glyphs from '../view/glyphs';
import { legend } from '../view/legend';
import type { LegendEntry } from '../view/legend';
import * as menu from '../view/menu';
import * as personView from '../view/person';

const eyebrowElement = must('sh-eyebrow');
const titleElement = must('sh-title');
const serviceElement = must('sh-service');
const logoElement = must('sh-logo-img') as HTMLImageElement;
const serviceNameElement = must('sh-svc-name');
const metaElement = must('sh-meta');
const pillElement = must('sh-pill');
const summaryElement = must('sh-summary');
const legendElement = must('sh-legend');
const seasonsBar = must('sh-seasons');
const seasonsWindow = must('sh-seasons-window');
const seasonsElement = must('sh-seasons-row');
const countAtElement = must('sh-count-at');
const countOfElement = must('sh-count-of');
const stripElement = must('sh-strip');
const episodesElement = must('sh-episodes');
const castLabelElement = must('sh-cast-label');
const castElement = must('sh-cast');
const paneNameElement = must('sh-pane-name');
const paneSubElement = must('sh-pane-sub');
const paneAtElement = must('sh-pane-at');
const paneOfElement = must('sh-pane-of');
const personElement = must('sh-person');
const moreElement = must('sh-more');
const recapsElement = must('sh-recaps');
const headElement = must('sh-head');
const themeElement = must('theme') as HTMLAudioElement;
const viewElement = must('show');
const menuElement = div('hold-menu hidden');
menuElement.id = 'sh-menu';
put(viewElement, menuElement);

const tickMark = svg(glyphs.tick);
const arrowLeft = svg(glyphs.chevronLeft);
const arrowRight = svg(glyphs.chevronRight);

/** An unfocused card is 380 wide with 32 after it, so the strip steps by this. */
const CARD_STRIDE = 412;
/** The board's focused card is the fourth, so the strip winds only past it. */
const FOCUS_SLOT = 3;
/** Whole cards on screen with the focused one at 440. */
const CARDS_VISIBLE = 4;
/** More seasons than this and the bar names them by number alone. */
const MANY_SEASONS = 6;
/** Unstarted episodes past the next one hide their titles. Settings will own it. */
const HIDE_TITLES = true;
/** A returning show that aired within this many days wears "New season". */
const NEW_SEASON_DAYS = 90;
/** Milliseconds the season bar must rest before the servers are asked for its episodes. */
const SETTLE = 300;
/** Faces in the cast peek — nine fit across without the row having to wind. */
const CAST_MAX = 9;
/** Asked of Plex for a face drawn at 150px, near twice over for the panel's own scaling. */
const FACE_ASKED = 240;
/** Posters in More like this: eight fit across, so it never has to wind. */
const MORE_MAX = 8;
/** Recap cards on screen at once, at 222px each. */
const RECAP_POOL = 7;
const RECAP_LEAD = 2;

/** Enough to reopen the series page on the same actor and credit. */
export interface ActorState {
  name: string;
  /** The credit, or the More like this poster when `more` is set. */
  credit: number;
  more?: boolean;
  at?: { season?: number; episode?: number };
}

interface ShowOptions {
  at?: { season?: number; episode?: number };
  actor?: ActorState;
  onOpenTitle?: (credit: TmdbFilm, actor: ActorState) => void;
  onExit?: () => void;
  onPlay?: (episode: PlexItem, verdict: Verdict, at?: number) => void;
  onChoose?: (episode: PlexItem) => void;
  onRecap?: (video: Recap) => void;
}

let show: PlexItem | null = null;
let facts: ArtFacts | null = null;
let seasons: PlexItem[] = [];
let seasonIndex = 0;
let episodes: PlexItem[] = [];
/** Per episode, whether its title is kept back. */
let veiled: boolean[] = [];
let episodeIndex = 0;
/** Cards scrolled off the left of the strip. */
let stripShift = 0;
let cast: PlexTag[] = [];
let castIndex = 0;
let zone: 'seasons' | 'episodes' | 'cast' | 'more' | 'person' | 'recaps' = 'episodes';
let castIds: CastId[] = [];
/** The actor open in place, or null. */
let opened: {
  strip: personView.CreditStrip;
  name: string;
  role: string;
  credits: tmdb.TmdbCredit[];
  /** Per credit, whether the servers hold it; made when first asked about. */
  entries: (DiscoveryEntry | undefined)[];
  /** The focused credit's TMDB facts, kept once it has been rested on. */
  facts: (ArtFacts | undefined)[];
  index: number;
} | null = null;
/** What TMDB says resembles the show, asked the first time the cast state opens. */
let more: TmdbFilm[] = [];
let moreIndex = 0;
let moreAsked: Promise<void> | null = null;
/** Per actor name, the "Also in …" line, once their credits have been read. */
let alsoLines: Record<string, string> = {};
let actorTimer: ReturnType<typeof setTimeout> | null = null;
let creditTimer: ReturnType<typeof setTimeout> | null = null;
let recaps: Recap[] | null = null;
let recapIndex = 0;
let searching = false;
/** options.at.episode, honoured on the first load only. */
let wantEpisode: number | null = null;
let options: ShowOptions = {};
let generation = 0;
let verdicts: Record<string, Verdict> = {};
let checkTimer: ReturnType<typeof setTimeout> | null = null;
let seasonTimer: ReturnType<typeof setTimeout> | null = null;
/** The hold menu is up against the focused card. */
let holding = false;

function verdictKey(episode: PlexItem): string {
  return `${episode._server}:${episode.ratingKey}`;
}

/* ---------- the hero ---------- */

function ended(): boolean {
  return !!facts?.status && /^(Ended|Canceled)$/.test(facts.status);
}

function isNew(): boolean {
  const aired = facts?.lastAirDate ? Date.parse(facts.lastAirDate) : NaN;
  return !ended() && Date.now() - aired < NEW_SEASON_DAYS * 86400000;
}

/* The board's pill: a returning show that aired lately is new, an ended one
   says so. Anything else has nothing worth a pill. */
function pill(): string {
  if (isNew()) return 'New season';
  return ended() ? 'Ended' : '';
}

function seasonName(season: PlexItem, at: number): string {
  return season.title ?? `Season ${season.index ?? at + 1}`;
}

function episodeName(at: number): string {
  const episode = episodes[at];
  if (!episode) return '';
  return veiled[at] ? `Episode ${episode.index ?? at + 1}` : (episode.title ?? '');
}

/* "Season 2 · Episode 4 · Resume", "The Tide Table · 44 min" and its synopsis,
   unless the title is being kept back. */
function episodeHero(at: number): [string, string, string] {
  const episode = episodes[at] as PlexItem;
  const eyebrow = [
    `Season ${seasonNumber(episode)}`,
    `Episode ${episode.index ?? at + 1}`,
    episode.viewOffset ? 'Resume' : '',
  ];
  const line = [episodeName(at), minutes(episode)];
  return [
    eyebrow.filter(Boolean).join(' · '),
    line.filter(Boolean).join(' · '),
    veiled[at] ? '' : (episode.summary ?? ''),
  ];
}

/* "Season 3 · 8 episodes" and "2026 · 15 · Returning"; an ended show counts
   its seasons there instead, as the board's many state does. */
function seasonHero(): [string, string, string] {
  const season = seasons[seasonIndex] as PlexItem;
  const leaves = (season as { leafCount?: number }).leafCount;
  const year = episodes[0]?.originallyAvailableAt?.slice(0, 4) || season.year;
  const running = facts?.status && !ended() ? 'Returning' : `${seasons.length} seasons`;
  return [
    [seasonName(season, seasonIndex), leaves ? `${leaves} episodes` : '']
      .filter(Boolean)
      .join(' · '),
    [year, show?.contentRating, running].filter(Boolean).join(' · '),
    season.summary || show?.summary || '',
  ];
}

interface Hero {
  title: string;
  words: [string, string, string];
  pill: string;
  service?: ArtFacts['service'];
}

function kind(credit: TmdbFilm): string {
  return credit.media === 'tv' ? 'Show' : 'Film';
}

function creditLine(credit: TmdbFilm): string {
  return [credit.year, kind(credit)].filter(Boolean).join(' · ');
}

function hoursMinutes(total: number | null | undefined): string {
  if (!total) return '';
  return total < 60 ? `${total}m` : `${Math.floor(total / 60)}h ${total % 60}m`;
}

/* The cast board's hero is the focused actor, the actor board's the focused
   credit; neither has a service to name. */
function peopleHero(): Hero | null {
  if (zone === 'cast') {
    const role = cast[castIndex];
    const also = alsoLines[role?.tag ?? ''];
    return {
      title: role?.tag ?? '',
      words: [
        `Cast · ${castIndex + 1} of ${cast.length}`,
        role?.role ?? '',
        also ? `Also in ${also}` : '',
      ],
      pill: '',
    };
  }
  if (zone === 'more') {
    const film = more[moreIndex];
    return {
      title: film?.title ?? '',
      words: ['More like this', film ? creditLine(film) : '', ''],
      pill: '',
    };
  }
  if (zone !== 'person' || !opened) return null;
  const credit = opened.credits[opened.index];
  if (!credit) return { title: opened.name, words: ['', 'No other credits listed.', ''], pill: '' };
  const held = opened.entries[opened.index]?._availability === 'held';
  const got = opened.facts[opened.index];
  return {
    title: credit.title,
    words: [
      [opened.name, credit.character, credit.year].filter(Boolean).join(' · '),
      [credit.year, got?.certificate, hoursMinutes(got?.runtime)].filter(Boolean).join(' · '),
      credit.overview || got?.overview || '',
    ],
    pill: held ? 'On your server' : '',
    service: got?.service,
  };
}

function paintHero(): void {
  if (!show) return;
  const named = peopleHero();
  const words: [string, string, string] = named
    ? named.words
    : zone === 'seasons' && seasons[seasonIndex]
      ? seasonHero()
      : episodes[episodeIndex]
        ? episodeHero(episodeIndex)
        : ['', '', show.summary ?? ''];
  const pillText = named ? named.pill : pill();
  eyebrowElement.textContent = words[0];
  titleElement.textContent = named ? named.title : (show.title ?? '');
  metaElement.textContent = words[1];
  summaryElement.textContent = words[2];
  const service = (named ? named.service : facts?.service) ?? null;
  serviceElement.classList.toggle('hidden', !service);
  serviceNameElement.textContent = service ? service.name : '';
  const logo = service?.logo ? art.url(service.logo, 'w92') : '';
  logoElement.classList.toggle('hidden', !logo);
  if (logo && logoElement.getAttribute('src') !== logo) logoElement.src = logo;
  pillElement.textContent = pillText;
  pillElement.classList.toggle('hidden', !pillText);
  legend(legendElement, legendEntries(), true);
  paintCount();
}

function okWord(episode: PlexItem | undefined): string {
  if (zone === 'seasons') return 'Open season';
  if (zone === 'cast') return 'See their titles';
  if (zone === 'more' || zone === 'person') return 'Open';
  return episode?.viewOffset ? 'Resume' : 'Play';
}

function legendEntries(): LegendEntry[] {
  const episode = episodes[episodeIndex];
  const okLabel = okWord(episode);
  return [
    { key: 'ok', label: okLabel },
    { key: 'yellow', label: 'Add to list' },
    { key: 'red', label: episode?.viewCount ? 'Mark unwatched' : 'Mark watched' },
    { key: 'blue', label: 'Recap' },
  ];
}

/* "4 of 10": the episode, or the season while the bar has the focus. */
function paintCount(): void {
  const onSeasons = zone === 'seasons';
  const total = onSeasons ? seasons.length : episodes.length;
  countAtElement.textContent = total ? String((onSeasons ? seasonIndex : episodeIndex) + 1) : '';
  countOfElement.textContent = total ? String(total) : '';
}

/* ---------- the season bar ---------- */

function renderSeasons(): void {
  const many = seasons.length > MANY_SEASONS;
  seasonsBar.classList.toggle('many', many);
  viewElement.classList.toggle('at-seasons', zone === 'seasons');
  const items = seasons.map((season, at) => {
    const label = many ? String(season.index ?? at + 1) : seasonName(season, at);
    const item = span(`sh-season${at === seasonIndex ? ' cur' : ''}`, label);
    item.classList.toggle('on', zone === 'seasons' && at === seasonIndex);
    return item;
  });
  const left = span('sh-season-arrow');
  const right = span('sh-season-arrow');
  put(left, arrowLeft.cloneNode(true));
  put(right, arrowRight.cloneNode(true));
  fill(seasonsElement, many ? span('sh-season-word', 'Season') : null, left, ...items, right);
  slideSeasons();
}

let seasonsShift = 0;

function slideSeasons(): void {
  const chip = seasonsElement.querySelector('.sh-season.cur') as HTMLElement | null;
  if (!chip) return;
  const room = seasonsWindow.clientWidth;
  if (chip.offsetLeft + chip.offsetWidth - seasonsShift > room) {
    seasonsShift = chip.offsetLeft + chip.offsetWidth - room;
  } else if (chip.offsetLeft < seasonsShift) {
    seasonsShift = chip.offsetLeft;
  }
  seasonsElement.style.setProperty('--seasons-x', `${-seasonsShift}px`);
}

function minutes(episode: PlexItem): string {
  return episode.duration ? `${Math.round(episode.duration / 60000)} min` : '';
}

/* ---------- the episodes ---------- */

/* The whole season, not a window: the strip slides on one transform, and a
   window that moved with the focus would jump each time instead. */
function renderEpisodes(): void {
  if (!episodes.length) {
    fill(episodesElement, div('sh-episode', 'No episodes in this season.'));
    paintHero();
    return;
  }
  const later = seasonIndex > shows.openAt(seasons);
  veiled = HIDE_TITLES ? shows.hidden(episodes, later) : episodes.map(() => false);
  fill(episodesElement, ...episodes.map(episodeCard));
  focusEpisodes();
}

function sub(episode: PlexItem, at: number): string {
  if (episode.viewOffset && episode.duration) {
    return `${Math.max(1, Math.round((episode.duration - episode.viewOffset) / 60000))} min left`;
  }
  return veiled[at] ? 'Hidden until watched' : minutes(episode);
}

function episodeCard(episode: PlexItem, at: number): HTMLDivElement {
  const part = !!(episode.viewOffset && episode.duration);
  const card = div('sh-episode');
  card.classList.toggle('seen', !!episode.viewCount && !part);
  card.classList.toggle('part', part);
  card.classList.toggle('hid', veiled[at] === true);
  const verdict = verdicts[verdictKey(episode)];
  if (verdict) card.setAttribute('data-verdict', guard.label(verdict));
  /* An episode's thumb *is* its still, so the picture is already paid for. */
  const still = span('sh-ep-still');
  const url = posterUrl(episode, 480, 270);
  if (url) still.style.setProperty('--still', `url("${url}")`);
  const tick = span('sh-ep-tick');
  put(tick, tickMark.cloneNode(true));
  const bar = span('sh-ep-bar');
  const fillBar = span('');
  if (part) {
    fillBar.style.setProperty(
      '--seen',
      `${(100 * (episode.viewOffset ?? 0)) / (episode.duration ?? 1)}%`,
    );
  }
  put(bar, fillBar);
  put(
    still,
    span('sh-ep-shade'),
    span('sh-ep-veil'),
    span('sh-ep-num', episode.index === undefined ? '·' : String(episode.index)),
    tick,
    bar,
  );
  put(card, still, span('sh-ep-title', episodeName(at)), span('sh-ep-sub', sub(episode, at)));
  return card;
}

/* Moving along the strip is a ring, an offset and the hero — never a redraw of
   the cards, which would refetch a still for every press. */
function focusEpisodes(): void {
  const cards = episodesElement.children;
  for (let at = 0; at < cards.length; at++) {
    const card = cards[at] as HTMLElement;
    card.classList.toggle('on', at === episodeIndex && zone === 'episodes');
  }
  stripShift = clamp(episodeIndex - FOCUS_SLOT, 0, Math.max(0, episodes.length - CARDS_VISIBLE));
  episodesElement.style.setProperty('--strip-x', `${-stripShift * CARD_STRIDE}px`);
  /* The scrim, the dim on every other card and the ring on the held one are all
     this class: the menu is over the page, so nothing else redraws. */
  viewElement.classList.toggle('holding', holding);
  paintHero();
}

/* Plex's Role first rather than TMDB's names: the row wants the character and
   the photograph, and only Plex carries those. */
function castFrom(metadata: PlexItem | null): PlexTag[] {
  const roles = metadata?.Role ?? [];
  if (roles.length) return roles.slice(0, CAST_MAX);
  return castNamed(castIds);
}

function castNamed(list: CastId[]): PlexTag[] {
  return list.slice(0, CAST_MAX).map((credit) => ({ tag: credit.name }));
}

function renderCast(): void {
  viewElement.classList.toggle('no-cast', !cast.length);
  fill(castElement, ...cast.map(actorCard));
  focusCast();
}

function faceOf(role: PlexTag): HTMLSpanElement {
  const url = photoUrl(servers.of(show), role.thumb, FACE_ASKED, FACE_ASKED);
  return personView.face(role.tag ?? '', url);
}

function actorCard(role: PlexTag): HTMLDivElement {
  const actor = div('sh-actor');
  put(
    actor,
    faceOf(role),
    div('sh-actor-name', role.tag ?? ''),
    div('sh-actor-role', role.role ?? ''),
  );
  return actor;
}

/** Faces on screen across the cast state, which is 278 to a column. */
const CAST_COLUMNS = 6;
const CAST_STRIDE = 278;

function focusCast(): void {
  const faces = castElement.children;
  for (let at = 0; at < faces.length; at++) {
    (faces[at] as HTMLElement).classList.toggle('on', at === castIndex && zone === 'cast');
  }
  const wound = clamp(castIndex - 3, 0, Math.max(0, cast.length - CAST_COLUMNS));
  castElement.style.setProperty('--cast-x', zone === 'cast' ? `${-wound * CAST_STRIDE}px` : '0px');
  paintPane();
  if (zone === 'cast') readActor();
}

/* The cast board's own header, and the actor board's: a name and a position. */
function paintPane(): void {
  const actor = zone === 'person' ? opened : null;
  const total = actor ? actor.credits.length : cast.length;
  const at = actor ? actor.index : castIndex;
  paneNameElement.textContent = actor ? `${actor.name} ` : 'Cast';
  paneSubElement.textContent = actor ? '\u00a0Newest first' : '';
  paneAtElement.textContent = total ? String(at + 1) : '0';
  paneOfElement.textContent = String(total);
}

function paintZone(): void {
  viewElement.classList.toggle('at-cast', zone === 'cast' || zone === 'more');
  viewElement.classList.toggle('at-more', zone === 'more');
  viewElement.classList.toggle('person', zone === 'person');
}

/* Which other titles an actor has been in, read once they have been rested on:
   a TMDB request per face walked past would be a request per key. */
function readActor(): void {
  if (actorTimer) clearTimeout(actorTimer);
  const role = cast[castIndex];
  const known = role?.tag ? people.match(role.tag, castIds) : undefined;
  if (!role?.tag || !known || alsoLines[role.tag] !== undefined) return;
  const mine = generation;
  actorTimer = setTimeout(() => {
    void people.person(known.id).then(
      (got) => {
        if (mine !== generation || !show) return;
        alsoLines[role.tag as string] = people.alsoIn(
          people.newestFirst(got.credits),
          show.title ?? '',
        );
        if (zone === 'cast' && cast[castIndex] === role) paintHero();
      },
      (error: Error) => debug(`person: ${error.message}`),
    );
  }, SETTLE);
}

/* ---------- more like this ---------- */

async function loadMore(): Promise<void> {
  const id = Number((tmdbId(show) ?? '').replace('tv/', ''));
  if (moreAsked) return moreAsked;
  if (!id || !tmdb.enabled()) return;
  const mine = generation;
  moreAsked = (async () => {
    try {
      const got = await tmdb.recommendationsFor(id, 'tv');
      if (mine !== generation) return;
      more = got.films.filter((film) => film.poster_path).slice(0, MORE_MAX);
      renderMore();
    } catch (error) {
      debug(`more like this: ${(error as Error).message}`);
      moreAsked = null;
    }
  })();
  return moreAsked;
}

function renderMore(): void {
  viewElement.classList.toggle('has-more', more.length > 0);
  fill(
    moreElement,
    ...more.map((film) => {
      const card = div('sh-more-card');
      const poster = document.createElement('img');
      poster.src = art.url(film.poster_path ?? '', 'w342');
      poster.alt = '';
      put(card, poster);
      return card;
    }),
  );
  focusMore();
}

function focusMore(): void {
  const cards = moreElement.children;
  for (let at = 0; at < cards.length; at++) {
    (cards[at] as HTMLElement).classList.toggle('on', at === moreIndex && zone === 'more');
  }
}

/* One zone at a time carries the focus, so every change redraws all of them
   rather than leaving a ring behind in the one being left. */
function goZone(to: typeof zone): void {
  zone = to;
  if (to === 'cast') castIndex = clamp(castIndex, 0, Math.max(0, cast.length - 1));
  if (to === 'more') moreIndex = clamp(moreIndex, 0, Math.max(0, more.length - 1));
  paintZone();
  renderSeasons();
  focusEpisodes();
  focusCast();
  focusMore();
  renderRecaps();
  if (to === 'cast') void loadMore();
}

/* Down the page: the cast, the posters under it, then the recaps strip when
   there is a key for it. A show with none of them stays where it is. */
function stepDown(): void {
  if (zone === 'episodes' && cast.length) goZone('cast');
  else if (zone === 'cast' && more.length) goZone('more');
  else if (zone !== 'recaps' && youtube.enabled()) goZone('recaps');
}

/* The recaps strip, which costs nothing to draw: one action until it is
   pressed, then the rail it turned into. Entering the zone lifts the page to
   make room — a transform, not a height. */
function renderRecaps(): void {
  if (!youtube.enabled()) {
    fill(recapsElement);
    return;
  }
  const showing = zone === 'recaps';
  recapsElement.classList.toggle('open', showing);
  /* The whole page moves, or the cast would sit under the recap cards. */
  headElement.classList.toggle('lifted', showing);
  seasonsWindow.classList.toggle('lifted', showing);
  stripElement.classList.toggle('lifted', showing);
  castLabelElement.classList.toggle('lifted', showing);
  castElement.classList.toggle('lifted', showing);

  if (!recaps?.length) {
    fill(
      recapsElement,
      div(
        `sh-recap sh-recap-action${showing ? ' on' : ''}`,
        searching ? 'Searching…' : recaps ? 'No recaps found' : 'Find recaps',
      ),
    );
    return;
  }

  const first = clamp(recapIndex - RECAP_LEAD, 0, Math.max(0, recaps.length - RECAP_POOL));
  const drawn: HTMLDivElement[] = [];
  for (let at = first; at < Math.min(first + RECAP_POOL, recaps.length); at++) {
    const recap = recaps[at];
    if (!recap) continue;
    const card = div(`sh-recap${showing && at === recapIndex ? ' on' : ''}`);
    const thumb = span('sh-recap-thumb');
    if (recap.thumb) thumb.style.setProperty('--thumb', `url("${recap.thumb}")`);
    put(card, thumb, span('sh-recap-title', recap.title), span('sh-recap-len', recap.length));
    drawn.push(card);
  }
  fill(recapsElement, ...drawn);
}

/* A search is 100 units of the day's 10,000, so it happens on a press and never
   on a page opening — and a show already searched is read back from the cache,
   empty answer included. */
function findRecaps(): void {
  if (searching || recaps || !show) return;
  searching = true;
  renderRecaps();
  const mine = generation;
  const title = show.title ?? '';
  const id = identity(show);

  void cached.recaps
    .get(id)
    .then((hit) => {
      if (hit) return hit;
      return youtube.recaps(title).then((items) => {
        const list = youtube.pickForShow(youtube.parse(items), title);
        void cached.recaps.put(id, list);
        return list;
      });
    })
    .then(
      (list) => {
        if (mine !== generation) return;
        searching = false;
        recaps = list;
        recapIndex = 0;
        renderRecaps();
      },
      (error: Error) => {
        if (mine !== generation) return;
        debug(`recaps: ${error.message}`);
        /* Nothing was learnt, so the action goes back to being untried rather
           than claiming this show has no recaps. */
        searching = false;
        renderRecaps();
        toast('Could not search for recaps');
      },
    );
}

/* ---------- the theme tune ----------
   Shows have one, films do not. It is a static file on the server, so playing
   it costs a GET and nothing else: no decision, no session. */

/** Quiet: it announces the show, it is not the show. */
const THEME_VOL = 0.35;
/** Milliseconds between volume steps while fading in. */
const FADE_STEP = 40;

let fadeTimer: ReturnType<typeof setInterval> | null = null;
let themeOn: boolean | null = null;

/* Storage that refuses us reads as on, because on is what was asked for. */
function themePlays(): boolean {
  if (themeOn !== null) return themeOn;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem('reflex.theme');
  } catch {
    stored = null;
  }
  themeOn = stored !== 'off';
  return themeOn;
}

/* Stops the theme dead — paused, rewound, and the source dropped, because a
   paused element still holding a source is still holding the audio pipeline.
   Anything that wants the audio calls this first. */
export function silence(): void {
  if (fadeTimer) clearInterval(fadeTimer);
  fadeTimer = null;
  if (!themeElement.getAttribute('src')) return;
  themeElement.pause();
  themeElement.currentTime = 0;
  themeElement.removeAttribute('src');
  themeElement.load();
}

/** on → off → on, persisted; the sidebar cycles it the way it cycles autoplay. */
export function cycleTheme(): boolean {
  themeOn = !themePlays();
  try {
    localStorage.setItem('reflex.theme', themeOn ? 'on' : 'off');
  } catch {
    /* private mode */
  }
  if (!themeOn) silence();
  return themeOn;
}

/** 'on' or 'off' — what the sidebar entry and its toast say. */
export function themeLabel(): string {
  return themePlays() ? 'on' : 'off';
}

function fadeIn(): void {
  const over =
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-move')) || 340;
  const step = THEME_VOL / Math.max(1, Math.round(over / FADE_STEP));
  if (fadeTimer) clearInterval(fadeTimer);
  fadeTimer = setInterval(() => {
    const next = themeElement.volume + step;
    if (next < THEME_VOL) {
      themeElement.volume = next;
      return;
    }
    themeElement.volume = THEME_VOL;
    if (fadeTimer) clearInterval(fadeTimer);
    fadeTimer = null;
  }, FADE_STEP);
}

/* A show with no theme is the ordinary case, so this says nothing about it. */
function playTheme(): void {
  const url = themePlays() && show ? themeUrl(servers.of(show), show) : '';
  if (!url) return;
  themeElement.loop = true;
  themeElement.volume = 0;
  themeElement.src = url;
  /* The platform may refuse to start audio nobody asked for. That is an answer,
     not a fault: say so once and stay silent. */
  themeElement.play()?.catch((error: Error) => {
    debug(`theme: ${error.message}`);
  });
  fadeIn();
}

/* ---------- loading ---------- */

async function loadEpisodes(): Promise<void> {
  const mine = generation;
  const season = seasons[seasonIndex];
  if (!season) return;
  /* The episode we were opened at is for this load only: switching season
     afterwards goes back to landing on the first unfinished one. */
  const want = wantEpisode;
  wantEpisode = null;
  let list: PlexItem[];
  try {
    list = await shows.episodes(season);
  } catch (error) {
    if (mine !== generation || season !== seasons[seasonIndex]) return;
    debug(`episodes: ${(error as Error).message}`);
    fill(episodesElement, div('sh-episode', 'Could not read the episode list.'));
    return;
  }
  if (mine !== generation || season !== seasons[seasonIndex]) return;
  episodes = list;
  /* Land on the episode we were opened at, or failing that the first
     unfinished one: what you want is almost always the next one. */
  const at = list.findIndex((episode) =>
    want === null ? episode.viewOffset || !episode.viewCount : episode.index === want,
  );
  episodeIndex = Math.max(0, at);
  renderEpisodes();
  scheduleCheck();
}

/* A new season empties the strip at once and asks the servers only once the
   bar has stopped moving: every press would otherwise cost a request each. */
function changeSeason(to: number): void {
  if (to < 0 || to >= seasons.length || to === seasonIndex) return;
  seasonIndex = to;
  episodes = [];
  veiled = [];
  episodeIndex = 0;
  fill(episodesElement, div('sh-episode', 'Loading…'));
  renderSeasons();
  focusEpisodes();
  if (seasonTimer) clearTimeout(seasonTimer);
  seasonTimer = setTimeout(() => {
    seasonTimer = null;
    void loadEpisodes();
  }, SETTLE);
}

/* The focused episode gets checked once you have stopped moving. Everything the
   guard does is either cached or a hasMDE=1 query, so this costs a query per
   episode you rest on and opens no sessions. */
function scheduleCheck(): void {
  if (checkTimer) clearTimeout(checkTimer);
  const episode = episodes[episodeIndex];
  if (!episode || verdicts[verdictKey(episode)]) return;
  const mine = generation;
  checkTimer = setTimeout(() => {
    void guard.check(episode, 0).then((verdict) => {
      if (mine !== generation) return;
      verdicts[verdictKey(episode)] = verdict;
      const card = episodesElement.children[episodes.indexOf(episode)];
      if (card) card.setAttribute('data-verdict', guard.label(verdict));
    });
  }, 300);
}

function openSeason(list: PlexItem[]): number {
  const want = options.at?.season;
  if (want !== undefined && want !== null) {
    const at = list.findIndex((season) => season.index === want);
    if (at >= 0) return at;
  }
  return shows.openAt(list);
}

/* options.at = { season, episode } opens on a named episode — Plex's own index
   values, not array positions. */
export function open(entry: PlexItem | null, chosen?: ShowOptions): void {
  if (!entry) return;
  show = entry;
  facts = null;
  options = chosen ?? {};
  wantEpisode = options.at?.episode ?? null;
  generation++;
  seasons = [];
  episodes = [];
  veiled = [];
  cast = [];
  castIds = [];
  opened = null;
  fill(personElement);
  more = [];
  moreIndex = 0;
  moreAsked = null;
  viewElement.classList.remove('has-more');
  alsoLines = {};
  if (actorTimer) clearTimeout(actorTimer);
  if (creditTimer) clearTimeout(creditTimer);
  fill(moreElement);
  seasonIndex = 0;
  seasonsShift = 0;
  episodeIndex = 0;
  castIndex = 0;
  zone = 'episodes';
  paintZone();
  verdicts = {};
  recaps = null;
  recapIndex = 0;
  searching = false;
  if (seasonTimer) clearTimeout(seasonTimer);
  okHold.cancel();
  holding = false;

  showView('show');
  silence(); // whatever the last series was, it is over
  playTheme();
  renderRecaps();
  renderCast();
  fill(seasonsElement);
  fill(episodesElement, div('sh-episode', 'Loading…'));
  focusEpisodes();

  const mine = generation;
  /* One metadata call for the show, which is where its cast lives — the season
     and episode lists carry none. */
  void meta.load(entry).then((metadata) => {
    if (mine !== generation) return;
    cast = castFrom(metadata);
    renderCast();
    resumeActor();
  });
  void art.series(entry).then((got) => {
    if (mine !== generation) return;
    facts = got;
    castIds = got?.castIds ?? [];
    if (!cast.length) {
      cast = castNamed(castIds);
      renderCast();
    }
    paintHero();
    resumeActor();
  });

  void shows
    .seasons(entry)
    .then((list) => {
      if (mine !== generation) return;
      seasons = list;
      seasonIndex = openSeason(list);
      renderSeasons();
      if (!list.length) {
        fill(episodesElement, div('sh-episode', 'This server lists no seasons for this show.'));
        return;
      }
      void loadEpisodes();
    })
    .catch((error: Error) => {
      if (mine !== generation) return;
      debug(`seasons: ${error.message}`);
      fill(episodesElement, div('sh-episode', 'Could not read the season list.'));
    });
}

function close(): void {
  if (checkTimer) clearTimeout(checkTimer);
  if (seasonTimer) clearTimeout(seasonTimer);
  if (actorTimer) clearTimeout(actorTimer);
  if (creditTimer) clearTimeout(creditTimer);
  okHold.cancel();
  silence();
  show = null;
  options.onExit?.();
}

/** `at` of 0 starts the episode again; undefined picks it up where it was. */
function playFocused(at?: number): void {
  const episode = episodes[episodeIndex];
  if (!episode) return;
  const verdict = verdicts[verdictKey(episode)];
  /* Not checked yet, or the preferred copy will not play: the film page is
     where every copy is listed, so send them there rather than guessing. A 4K
     transcode goes on, to be warned about. */
  if (!verdict || !(verdict.ok || verdict.overridable)) {
    openCopies();
    return;
  }
  options.onPlay?.(episode, verdict, at);
}

function openCopies(): void {
  okHold.cancel(); // or the menu opens behind the film page
  const episode = episodes[episodeIndex];
  if (episode) options.onChoose?.(episode);
}

/* ---------- holding OK on an episode ----------

   OK here acts on *release*. It has to: a hold must be able to open this menu
   instead of playing, and playFocused() reaches the decision endpoint on a
   server we do not own — a side effect that cannot be fired and then taken
   back. Nothing else in the app listens for keyup. */

/** The box in css/show.css, and the gap it keeps from the screen edges. */

const okHold = createHold(playFocused, openHoldMenu);

function seasonNumber(episode: PlexItem): number {
  return episode.parentIndex ?? seasons[seasonIndex]?.index ?? 0;
}

/** 'S2 E3', from the episode's own numbers rather than its place in the list. */
function tag(episode: PlexItem): string {
  return `S${seasonNumber(episode)} E${episode.index ?? 0}`;
}

/** The stretch "mark all up to here" would cover: the series' first episode to
    this one, or just this one when it is the first. */
function spanUpTo(episode: PlexItem): string {
  const first = episodes[0];
  if (!first || first.index === episode.index) return tag(episode);
  return `S${seasonNumber(episode)} E${first.index ?? 0}–E${episode.index ?? 0}`;
}

function holdRows(episode: PlexItem): menu.MenuRow[] {
  return [
    { icon: glyphs.watched, label: 'Mark as watched', value: 'watched' },
    {
      icon: glyphs.watchedAll,
      label: 'Mark all up to here',
      note: spanUpTo(episode),
      value: 'upto',
    },
    { icon: glyphs.restart, label: 'Play from start', note: minutes(episode), value: 'restart' },
    { icon: glyphs.info, label: 'Episode details', value: 'details' },
  ];
}

/* Against the card: its offset is taken back through the shift the strip is
   sitting at, and menu.holdMenuAt keeps the result on the screen. The number
   comes from here, the position stays in CSS. */
function anchorMenu(card: HTMLElement): void {
  const at = menu.holdMenuAt(
    stripElement.offsetLeft + card.offsetLeft - stripShift * CARD_STRIDE,
    stripElement.offsetTop + card.offsetTop,
    menuElement.offsetHeight,
  );
  menuElement.style.setProperty('--menu-left', `${at.left}px`);
  menuElement.style.setProperty('--menu-top', `${at.top}px`);
}

function openHoldMenu(): void {
  const episode = episodes[episodeIndex];
  if (!episode || holding) return;

  holding = true;
  focusEpisodes();
  const card = episodesElement.querySelector('.sh-episode.on') as HTMLElement | null;
  if (!card) {
    holding = false;
    return;
  }

  menu.open({
    host: menuElement,
    head: { kicker: tag(episode), title: episodeName(episodeIndex) },
    tabs: [{ label: '', rows: () => holdRows(episode) }],
    onChoose: (value) => {
      chose(String(value), episode);
    },
    onClose: () => {
      holding = false;
      focusEpisodes();
    },
  });
  anchorMenu(card);
}

function chose(value: string, episode: PlexItem): void {
  if (value === 'watched') void setWatched([episode], true);
  else if (value === 'upto') void setWatched(episodes.slice(0, episodeIndex + 1), true);
  else if (value === 'restart') playFocused(0);
  else openCopies();
}

/* Every copy, because each server keeps its own watch state — the same reason
   the deck scrobbles each copy it clears rather than only the shown one. */
async function setWatched(list: PlexItem[], watched: boolean): Promise<void> {
  const write = watched ? plexScrobble : plexUnscrobble;
  const writes: Promise<unknown>[] = [];
  list.forEach((episode) => {
    merge.sources(episode).forEach((copy) => {
      const server = servers.of(copy);
      if (server) writes.push(write(server, copy.ratingKey));
    });
  });
  if (!writes.length) {
    toast('No server to mark it on');
    return;
  }
  const mine = generation;
  try {
    await Promise.all(writes);
  } catch (error) {
    debug(`scrobble: ${(error as Error).message}`);
    toast(watched ? 'Could not mark it watched' : 'Could not mark it unwatched');
    return;
  }
  if (mine !== generation) return;
  list.forEach((episode) => {
    episode.viewCount = watched ? 1 : 0;
    episode.viewOffset = 0;
  });
  renderEpisodes();
  if (!watched) toast('Marked unwatched');
  else toast(list.length === 1 ? 'Marked watched' : `Marked ${list.length} episodes watched`);
}

/** OK in the recaps zone is either the search or one of its results. */
function chooseRecap(): void {
  if (!recaps) {
    findRecaps();
    return;
  }
  const video = recaps[recapIndex];
  if (video) options.onRecap?.(video);
}

function seasonsKey(code: number): void {
  if (code === KEY.LEFT) {
    changeSeason(seasonIndex - 1);
  } else if (code === KEY.RIGHT) {
    changeSeason(seasonIndex + 1);
  } else if (code === KEY.DOWN || code === KEY.OK) {
    goZone('episodes');
  } else if (isBack(code)) {
    close();
  }
}

/* Reopened from a title the actor's page, or More like this, led to: the
   actor needs both the roles and the TMDB ids, which arrive separately. */
function resumeActor(): void {
  const want = options.actor;
  if (!want) return;
  if (want.more) {
    options.actor = undefined;
    const mine = generation;
    moreIndex = want.credit;
    void loadMore().then(() => {
      if (mine === generation && more.length) goZone('more');
    });
    return;
  }
  if (!cast.length || !castIds.length) return;
  options.actor = undefined;
  const at = cast.findIndex((role) => role.tag === want.name);
  if (at < 0) return;
  castIndex = at;
  zone = 'cast';
  paintZone();
  focusEpisodes();
  focusCast();
  void openPerson(want.credit);
}

function refuse(why: string): void {
  debug(`person: ${why}`);
  toast(why);
}

async function openPerson(credit = 0): Promise<void> {
  const role = cast[castIndex];
  if (!role?.tag) return refuse('No name for this actor');
  if (!castIds.length) return refuse('Still reading the cast, try again in a moment');
  const known = people.match(role.tag, castIds);
  if (!known) return refuse(`No credits found for ${role.tag}`);
  const mine = generation;
  const wanted = castIndex;
  let got: TmdbPerson;
  try {
    got = await people.person(known.id);
  } catch (error) {
    debug(`person: ${(error as Error).message}`);
    toast('Could not read their credits');
    return;
  }
  if (mine !== generation || zone !== 'cast' || castIndex !== wanted) {
    debug(`person: ${role.tag} arrived after the page had moved on`);
    return;
  }
  const credits = people.newestFirst(got.credits as tmdb.TmdbCredit[]);
  const strip = personView.creditStrip(credits);
  fill(personElement, personView.faceColumn(role.tag, faceOf(role)), strip.root);
  opened = {
    strip,
    name: role.tag,
    role: role.role ?? '',
    credits,
    entries: credits.map(() => undefined),
    facts: credits.map(() => undefined),
    index: personView.step(credit, 0, credits.length),
  };
  zone = 'person';
  paintZone();
  focusCredit();
}

/* The ring, the header and the hero follow the credit; whether the servers hold
   it is asked once the focus has rested. */
function focusCredit(): void {
  if (!opened) return;
  personView.focusCredit(opened.strip, opened.index);
  paintPane();
  paintHero();
  if (creditTimer) clearTimeout(creditTimer);
  creditTimer = setTimeout(askCredits, SETTLE);
}

/* The focused credit and the one either side: each is two searches, so the
   rest of a long career waits until it is walked to. */
function askCredits(): void {
  const here = opened;
  if (!here) return;
  const focused = here.credits[here.index];
  if (focused) {
    const at = here.index;
    void art.credit(focused).then((got) => {
      if (opened !== here || !got) return;
      here.facts[at] = got;
      if (at === here.index) paintHero();
    });
  }
  const first = Math.max(0, here.index - 1);
  const last = Math.min(here.credits.length - 1, here.index + 1);
  for (let at = first; at <= last; at++) {
    const credit = here.credits[at] as TmdbFilm;
    const entry = here.entries[at] ?? discovery.entry(credit);
    here.entries[at] = entry;
    void discovery.resolve(entry).then(() => {
      if (opened !== here) return;
      personView.markAbsent(here.strip, at, entry._availability === 'absent');
      if (at === here.index) paintHero();
    });
  }
}

function closePerson(): void {
  if (!opened) return;
  if (creditTimer) clearTimeout(creditTimer);
  fill(personElement);
  opened = null;
  zone = 'cast';
  paintZone();
  focusCast();
  paintHero();
}

function personKey(code: number): void {
  if (!opened) return;
  if (code === KEY.UP || isBack(code)) {
    closePerson();
  } else if (code === KEY.LEFT || code === KEY.RIGHT) {
    const delta = code === KEY.LEFT ? -1 : 1;
    opened.index = personView.step(opened.index, delta, opened.credits.length);
    focusCredit();
  } else if (code === KEY.OK) {
    const credit = opened.credits[opened.index];
    const episode = episodes[episodeIndex];
    if (credit) {
      options.onOpenTitle?.(credit, {
        name: opened.name,
        credit: opened.index,
        at: { season: episode?.parentIndex, episode: episode?.index },
      });
    }
  }
}

function castKey(code: number): void {
  if (code === KEY.OK) void openPerson();
  else if (code === KEY.UP) goZone('episodes');
  else if (code === KEY.DOWN) stepDown();
  else if (code === KEY.LEFT && castIndex > 0) {
    castIndex--;
    focusCast();
    paintHero();
  } else if (code === KEY.RIGHT && castIndex < cast.length - 1) {
    castIndex++;
    focusCast();
    paintHero();
  } else if (isBack(code)) {
    close();
  }
}

function moreKey(code: number): void {
  if (code === KEY.UP) {
    goZone('cast');
  } else if (code === KEY.DOWN) {
    stepDown();
  } else if (code === KEY.LEFT && moreIndex > 0) {
    moreIndex--;
    focusMore();
    paintHero();
  } else if (code === KEY.RIGHT && moreIndex < more.length - 1) {
    moreIndex++;
    focusMore();
    paintHero();
  } else if (code === KEY.OK) {
    const film = more[moreIndex];
    const episode = episodes[episodeIndex];
    if (film) {
      options.onOpenTitle?.(film, {
        name: '',
        credit: moreIndex,
        more: true,
        at: { season: episode?.parentIndex, episode: episode?.index },
      });
    }
  } else if (isBack(code)) {
    close();
  }
}

function recapsKey(code: number): void {
  if (code === KEY.UP) {
    goZone(more.length ? 'more' : cast.length ? 'cast' : 'episodes');
  } else if (code === KEY.LEFT && recapIndex > 0) {
    recapIndex--;
    renderRecaps();
  } else if (code === KEY.RIGHT && recaps && recapIndex < recaps.length - 1) {
    recapIndex++;
    renderRecaps();
  } else if (code === KEY.OK) {
    chooseRecap();
  } else if (isBack(code)) {
    close();
  }
}

export function key(code: number): boolean {
  if (okHold.swallow(code)) return true;
  if (code !== KEY.OK) okHold.cancel();
  if (menu.isOpen()) return menu.key(code);

  if (code === KEY.YELLOW) {
    toast('Lists are coming');
    return true;
  }
  if (zone === 'seasons') {
    seasonsKey(code);
    return true;
  }
  if (zone === 'cast') {
    castKey(code);
    return true;
  }
  if (zone === 'more') {
    moreKey(code);
    return true;
  }
  if (zone === 'person') {
    personKey(code);
    return true;
  }
  if (zone === 'recaps') {
    recapsKey(code);
    return true;
  }

  if (code === KEY.UP) goZone('seasons');
  else if (code === KEY.DOWN) stepDown();
  else if (code === KEY.LEFT && episodeIndex > 0) {
    episodeIndex--;
    focusEpisodes();
    scheduleCheck();
  } else if (code === KEY.RIGHT && episodeIndex < episodes.length - 1) {
    episodeIndex++;
    focusEpisodes();
    scheduleCheck();
  } else if (code === KEY.RED && episodes[episodeIndex]) {
    const episode = episodes[episodeIndex] as PlexItem;
    void setWatched([episode], !episode.viewCount);
  } else if (code === KEY.OK) okHold.down();
  else if (isBack(code)) close();
  return true; // this page swallows everything else
}

/** OK on an episode plays on release; a hold has already opened the menu. */
export function keyUp(code: number): void {
  if (code === KEY.OK) okHold.up();
}

export function current(): PlexItem | null {
  return show;
}
