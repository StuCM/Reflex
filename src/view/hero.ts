/* The hero: eyebrow, title, service, meta, chips and synopsis over the focused title's picture. */
import * as art from '../data/art';
import { heroMeta } from '../rules/hero';
import { railSub, railTitle } from '../rules/labels';
import { applyDrift } from '../core/ui';
import { div, must, pick, put, span } from './dom';
import { heroHold, heroOn } from './hud';
import { legend } from './legend';

export type HeroLook = 'home' | 'board' | 'rail';

export interface HeroFrame {
  row: { title?: string; ranked?: true; focus?: number } | null;
  hasRows: boolean;
  /** Home below its first row: the hero shrinks to a band. */
  band: boolean;
  neighbours: (PlexItem | null)[];
}

function part(id: string, text = ''): HTMLDivElement {
  const element = div('', text);
  element.id = id;
  return element;
}

function chip(id: string, mark: HTMLElement, label: HTMLElement | string): HTMLDivElement {
  const element = part(id);
  put(element, mark, label);
  return element;
}

const masthead = must('masthead');
const rowElement = part('mh-row', '\u00a0');
const titleElement = part('mh-title', '\u00a0');
const metaElement = part('mh-meta');
const descriptionElement = part('mh-desc');
const availElement = part('mh-avail');
const castElement = part('mh-cast');
const serviceElement = part('mh-service');
const logoElement = document.createElement('img');
logoElement.id = 'mh-logo-img';
logoElement.alt = '';
const logoBox = span('');
logoBox.id = 'mh-logo';
put(logoBox, logoElement);
const serviceName = span('');
serviceName.id = 'mh-svc-name';
put(serviceElement, logoBox, serviceName);
const okLabel = span('', 'Details');
const infoElement = part('mh-info');
put(
  infoElement,
  serviceElement,
  metaElement,
  chip('mh-ok', span('mh-chip', 'OK'), okLabel),
  chip('mh-add', span('mh-dot'), 'Add to list'),
);
const keysElement = part('mh-keys');
legend(
  keysElement,
  [
    { key: 'ok', label: 'Details' },
    { key: 'yellow', label: 'Add to list' },
  ],
  true,
);
const okKeyLabel = pick(keysElement, 'lg-label');
put(
  masthead,
  rowElement,
  titleElement,
  infoElement,
  descriptionElement,
  availElement,
  castElement,
  keysElement,
);

const wrapper = must('hero-art');
const layers = [must('hero-art-a'), must('hero-art-b')];
const background = must('bg');
const stage = must('browse');
/* The build minifies 400ms to .4s, so the unit is read rather than assumed. */
const fadeOutToken = getComputedStyle(document.documentElement).getPropertyValue('--t-hero-out');
const fadeOut = parseFloat(fadeOutToken) * (/ms\s*$/.test(fadeOutToken) ? 1 : 1000);
let shown = 0;
let lastUrl = '';
let hiddenAt = 0;

let waiting = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let wanted: PlexItem | null = null;
let neighbours: (PlexItem | null)[] = [];

/* The picture comes back only on rest: facts landing mid-move also reach paintArt. */
function settle(): void {
  if (!waiting) stage.classList.remove('moving');
}

function clearArt(): void {
  lastUrl = '';
  layers.forEach((layer) => layer.classList.remove('on'));
  background.classList.remove('hero-on');
  requestAnimationFrame(settle);
}

/* The new picture is written into the hidden layer and given two frames to paint
   and decode before it shows: Chrome 53's onload means fetched, not decoded.
   After a move the layers cut, once the wrapper has faded out, and the wrapper
   returns a frame later: in the same frame the layers would crossfade from the
   old title while it faded in. */
function paintArt(): void {
  art.warm(wanted);
  const url = heroOn() ? art.hero(wanted) : '';
  if (!url) {
    clearArt();
    return;
  }
  if (url === lastUrl) {
    settle();
    return;
  }
  lastUrl = url;

  const next = layers[shown ? 0 : 1];
  const current = layers[shown];
  if (!next || !current) return;

  const fade = () => {
    if (lastUrl !== url) return;
    const cut = stage.classList.contains('moving');
    const left = hiddenAt - performance.now();
    if (cut && left > 0) {
      setTimeout(fade, left);
      return;
    }
    /* The fade began a frame or two after the class did, so the clock alone can land short of it. */
    if (cut && Number(getComputedStyle(wrapper).opacity) > 0) {
      requestAnimationFrame(fade);
      return;
    }
    current.classList.remove('on');
    next.classList.add('on');
    shown = shown ? 0 : 1;
    background.classList.add('hero-on');
    if (!cut) {
      settle();
      return;
    }
    current.style.removeProperty('--art');
    requestAnimationFrame(settle);
  };
  const swap = () => {
    if (lastUrl !== url) return;
    next.style.setProperty('--art', `url("${url}")`);
    requestAnimationFrame(() => requestAnimationFrame(fade));
  };
  const preload = new Image();
  preload.onload = swap;
  preload.onerror = swap;
  preload.src = url;
}

/* Only pictures art already holds: a neighbour is never looked up, which is the
   per-rest cost 099 removed. The browser's memory cache keeps what this fetched. */
function preloadNeighbours(): void {
  if (!heroOn()) return;
  neighbours.forEach((item) => {
    const url = art.heldHero(item);
    if (url) new Image().src = url;
  });
}

/* Asks for the facts of the item rested on, debounced so a sweep costs one lookup. */
function showFacts(item: PlexItem | null): void {
  wanted = item;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    reveal();
    applyDrift();
    paintArt();
    preloadNeighbours();
  }, heroHold());
}

/** The look last shown; facts paint after it, on a timer. */
let shownLook: HeroLook = 'home';

/* Home wears the board's meta and chips, in Combo's places. */
function onBoard(): boolean {
  return shownLook !== 'rail';
}

/* Board hero: year, certificate, run time or seasons, rating — whatever is known. */
function boardMeta(item: PlexItem, facts: ArtFacts | null): string {
  const copy = (item as DiscoveryEntry)._resolved ?? item;
  const lead = item.type === 'episode' ? railSub(item) : item.year;
  return heroMeta(copy, facts, lead).join('  ·  ');
}

/* What the line under the synopsis says about whether we hold a Discovery title. */
function availability(item: PlexItem, board: boolean): string {
  const entry = item as DiscoveryEntry;
  if (entry._availability === 'absent') return board ? 'Not on server' : 'Not in your library';
  if (entry._availability !== 'held' || board) return '';
  const sub = railSub(entry._resolved);
  return sub ? `In your library  ·  ${sub}` : 'In your library';
}

/* The description, the top of the billing and the hero's own line, out of the one
   TMDB request the backdrop already cost. Plex's own summary stands in until it
   lands, so the header never blanks, and an empty cast draws no line at all. */
function paintFacts(item: PlexItem): void {
  const facts = art.factsFor(item);
  const board = onBoard();
  descriptionElement.textContent = facts?.overview || item.summary || '';
  castElement.textContent = facts?.cast.length ? facts.cast.join('  ·  ') : '';
  metaElement.textContent = board ? boardMeta(item, facts) : railSub(item);
  availElement.textContent = availability(item, board);
  const service = board ? facts?.service : null;
  serviceElement.classList.toggle('hidden', !service);
  serviceName.textContent = service?.name ?? '';
  logoElement.classList.toggle('hidden', !service?.logo);
  if (service?.logo) logoElement.src = art.url(service.logo, 'w92');
}

/* Facts that land after the debounce fired belong on screen only if the item
   they belong to is still the one being rested on. */
art.onReady((id) => {
  if (!wanted || art.keyOf(wanted) !== id) return;
  paintArt();
  paintFacts(wanted);
});

let shownText = '';

/* A new title's text waits hidden while the focus moves, and fades in once on rest:
   a fade restarted per key repaints every layer under the masthead. */
function reveal(): void {
  if (!waiting) return;
  waiting = false;
  masthead.classList.remove('wait');
  masthead.classList.add('fade');
}

/* Combo's eyebrow: the row, and where an episode sits in its show. */
function eyebrow(row: HeroFrame['row'], item: PlexItem | null, look: HeroLook): string {
  if (row?.ranked && item) return `#${(row.focus ?? 0) + 1} in the top 10 today`;
  const title = row?.title ?? '';
  if (look !== 'home' || item?.type !== 'episode') return title;
  return `${title} · S${item.parentIndex ?? '?'} · E${item.index ?? '?'}`;
}

/** Draws `item` in `look` now, and its picture, facts and neighbours' pictures once the focus rests. */
export function show(item: PlexItem | null, look: HeroLook, frame: HeroFrame): void {
  const { row, hasRows } = frame;
  shownLook = look;
  neighbours = frame.neighbours;
  showFacts(item);
  rowElement.textContent = eyebrow(row, item, look);
  okLabel.textContent = item?.viewOffset ? 'Resume' : 'Details';
  okKeyLabel.textContent = okLabel.textContent;
  masthead.classList.toggle('hero--home', look === 'home');
  masthead.classList.toggle('hero--rail', look === 'rail');
  masthead.classList.toggle('hero--board', look === 'board');
  masthead.classList.toggle('hero--band', frame.band);
  const text = item
    ? `${railTitle(item)}|${(item as DiscoveryEntry)._availability ?? railSub(item)}`
    : `|${hasRows}`;
  if (text !== shownText && !waiting) {
    waiting = true;
    masthead.classList.remove('fade');
    masthead.classList.add('wait');
    stage.classList.add('moving');
    hiddenAt = performance.now() + fadeOut;
  }
  shownText = text;

  if (!item) {
    titleElement.textContent = hasRows ? '…' : (row?.title ?? '');
    metaElement.textContent = '';
    descriptionElement.textContent = '';
    castElement.textContent = '';
    availElement.textContent = '';
    serviceElement.classList.add('hidden');
    return;
  }

  titleElement.textContent = railTitle(item);
  paintFacts(item);
}
