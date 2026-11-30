/* An actor's titles as the Series board draws them: a face, and their work
   as posters with a year over each, newest first. Owns no state; the page says
   which credit is focused. */
import * as art from '../data/art';
import { div, put, span } from './dom';

/** The focused row moved by `by`, held inside the list. */
export function step(index: number, delta: number, length: number): number {
  return Math.min(Math.max(index + delta, 0), Math.max(0, length - 1));
}

/** Credits across the strip before it has to wind. */
const VISIBLE = 6;
const LEAD = 2;

/** The offset of the strip's first credit: the focus sits LEAD in until the credits run out. */
export function shift(index: number, length: number): number {
  return Math.min(Math.max(index - LEAD, 0), Math.max(0, length - VISIBLE));
}

/** A face: the photograph when there is a url, else the name's first letters. */
export function face(name: string, url: string): HTMLSpanElement {
  const disc = span('sh-actor-face');
  if (url) disc.style.setProperty('--face', `url("${url}")`);
  else disc.textContent = initials(name);
  return disc;
}

function initials(name: string): string {
  return name
    .split(/\s+/, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** The face at the left of the actor page, with their name under it. */
export function faceColumn(name: string, disc: HTMLElement): HTMLDivElement {
  const column = div('sh-pface');
  put(column, disc, div('sh-pface-name', name));
  return column;
}

export interface ActorPage {
  root: HTMLDivElement;
  strip: CreditStrip;
  at: HTMLElement;
}

/** The whole actor page for a screen with no header of its own: head, face and credits. */
export function actorPage(name: string, disc: HTMLElement, credits: TmdbFilm[]): ActorPage {
  const strip = creditStrip(credits);
  const at = span('ap-at');
  const count = div('ap-count');
  put(count, at, ` of ${credits.length}`);
  const title = div('ap-title');
  put(title, `${name} `, span('ap-sub', '\u00a0Newest first'));
  const head = div('ap-head');
  put(head, title, count);
  const root = div('ap');
  put(root, head, faceColumn(name, disc), strip.root);
  return { root, strip, at };
}

/** Rings the credit at `index` and counts it in the page's own head. */
export function focusPage(page: ActorPage, index: number): void {
  focusCredit(page.strip, index);
  page.at.textContent = page.strip.items.length ? String(index + 1) : '0';
}

/** One credit's pitch on the series page's actor strip: 176 wide and 36 between. */
export const CREDIT_STRIDE = 212;

export interface CreditStrip {
  root: HTMLDivElement;
  track: HTMLDivElement;
  items: HTMLElement[];
}

function creditTile(entry: TmdbFilm): HTMLElement {
  const poster = div('sh-credit-poster');
  if (entry.poster_path) {
    const image = document.createElement('img');
    image.src = art.url(entry.poster_path, 'w342');
    image.alt = '';
    put(poster, image);
  }
  put(poster, div('sh-credit-shade'), div('sh-credit-title', entry.title));
  if (entry.media === 'tv') put(poster, div('sh-credit-tv', 'TV'));
  put(poster, div('sh-credit-off', 'Not on server'));
  const root = div('sh-credit');
  put(root, div('sh-credit-year', entry.year ? String(entry.year) : ''), poster);
  return root;
}

/** The actor's titles as the Series board draws them: a year over each poster. */
export function creditStrip(credits: TmdbFilm[]): CreditStrip {
  const items = credits.map(creditTile);
  const track = div('sh-credits-track');
  put(track, ...items);
  const root = div('sh-credits');
  put(root, track);
  return { root, track, items };
}

/** Rings the credit at `index` and winds the strip to keep it in view. */
export function focusCredit(strip: CreditStrip, index: number): void {
  strip.items.forEach((one, at) => one.classList.toggle('on', at === index));
  strip.track.style.setProperty(
    '--strip-x',
    `${-shift(index, strip.items.length) * CREDIT_STRIDE}px`,
  );
}

/** Dims a credit the servers do not hold. */
export function markAbsent(strip: CreditStrip, index: number, absent: boolean): void {
  strip.items[index]?.classList.toggle('off', absent);
}
