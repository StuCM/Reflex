/* Which view is showing, the toast, the debug line, and the keycodes. */
import { request } from '../api/http';
import settings from './config';

/* Every full-screen view in index.html. show() hides all of them and reveals
   one; show('player') reveals none, since the video sits above the lot. */
const VIEWS = ['browse', 'show', 'detail', 'link', 'message', 'search', 'devices'] as const;

/* The TV sends 461 for Back; a desktop browser sends 8 or 27, which is what
   lets the whole app be driven from a keyboard in dev. */
export const KEY = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  OK: 13,
  RED: 403,
  YELLOW: 405,
  CH_UP: 427,
  CH_DOWN: 428,
  BACK: 461,
  ESC: 27,
  BACKSPACE: 8,
};

function must(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`index.html has no #${id}`);
  return element;
}

const views: Record<string, HTMLElement> = {};
VIEWS.forEach((name) => {
  views[name] = must(name);
});

const toastElement = must('toast');
const debugElement = must('debug');

let current: string = 'browse';
let toastTimer: ReturnType<typeof setTimeout> | null = null;
const bootedAt = Date.now();

export function isBack(code: number): boolean {
  return code === KEY.BACK || code === KEY.ESC || code === KEY.BACKSPACE;
}

/* The v2 background sits behind these only once their scrims are v2 too. */
const BARE = ['player'];
const TABBED = ['browse', 'detail', 'show'];
const shown: Array<(name: string) => void> = [];

/** Calls `listener` with the name of each view as it is shown. */
export function onShow(listener: (name: string) => void): void {
  shown.push(listener);
}

export function show(name: string): void {
  current = name;
  document.body.classList.toggle('on-browse', name === 'browse');
  document.body.classList.toggle('no-bg', BARE.indexOf(name) >= 0);
  document.body.classList.toggle('with-tabs', TABBED.indexOf(name) >= 0);
  VIEWS.forEach((each) => {
    views[each]?.classList.toggle('hidden', each !== name);
  });
  shown.forEach((listener) => listener(name));
}

const GLOW_SHIFTS = [
  ['g1', -260, 70],
  ['g2', 220, -90],
  ['g3', -160, 110],
] as const;

/* Moves the background glows to page `index`; the CSS transition does the glide. */
export function setPage(index: number): void {
  GLOW_SHIFTS.forEach(([id, across, down]) => {
    const style = must(id).style;
    style.setProperty('--gx', `${across * index}px`);
    style.setProperty('--gy', `${down * index}px`);
  });
}

let drift = { column: 0, row: 0 };
let drifted = '';

/** Notes the focused column and row for the glows' drift; applyDrift moves them. */
export function setDrift(column: number, row: number): void {
  drift = { column, row };
}

/* On rest only: even on #bg, never the root, a changed custom property repaints the full-screen glows. */
export function applyDrift(): void {
  const at = `${drift.column},${drift.row}`;
  if (!document.body.classList.contains('drift') || at === drifted) return;
  drifted = at;
  const background = must('bg');
  background.style.setProperty('--f', String(drift.column));
  background.style.setProperty('--r', String(drift.row));
}

export function view(): string {
  return current;
}

/* The bottom line of the screen. WAM does not forward console.log anywhere
   readable on this set, so the same text can be posted to a listener on the dev
   machine — see settings.beacon and dev/beacon.js. Stamped with the time since
   launch, which is the only way to tell a slow server from a slow panel without
   a profiler. */
export function debug(line: string): void {
  const stamped = `${Date.now() - bootedAt}ms  ${line}`;
  debugElement.textContent = stamped;
  console.log(`REFLEX ${stamped}`);
  if (!settings.beacon) return;
  /* Never let logging break the app: the answer is thrown away, and so is any
     failure to deliver it. */
  request(`${settings.beacon}?m=${encodeURIComponent(line)}`, { label: 'beacon' }).then(
    null,
    () => {},
  );
}

export function toast(text: string): void {
  toastElement.textContent = text;
  toastElement.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastElement.classList.add('hidden');
  }, 4000);
}

export function message(title: string, body: string): void {
  must('message-title').textContent = title;
  must('message-body').textContent = body;
  show('message');
}

export function escapeHtml(text: string | null | undefined): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}
