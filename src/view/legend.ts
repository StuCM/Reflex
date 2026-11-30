/* The row of remote colour keys on a v2 page: a dot and what the key does.
   Drawing only — the page wires the keys. */
import { div, fill, span } from './dom';

export interface LegendEntry {
  key: 'ok' | 'red' | 'yellow' | 'blue';
  label: string;
}

/** Draws the keys into `host`; `column` stacks them at the board's place, right 96 and top 190. */
export function legend(host: HTMLElement, entries: LegendEntry[], column = false): void {
  host.classList.toggle('lg-col', column);
  fill(
    host,
    ...entries.map((entry) => {
      const item = div('lg-item');
      item.appendChild(
        column && entry.key === 'ok' ? span('lg-pill', 'OK') : span(`lg-dot lg-${entry.key}`),
      );
      item.appendChild(span('lg-label', entry.label));
      return item;
    }),
  );
}
