/* What a browse page is, as data: src/pages/<id>.json, checked once at load. */
import home from '../pages/home.json';
import movies from '../pages/movies.json';
import tvShows from '../pages/tv.json';
import { debug } from './ui';

export type Look = 'home' | 'board' | 'rail';

export type TmdbSource = { from: 'tmdb' } & Omit<DiscoveryCategory, 'title' | 'sub' | 'seed'>;
export type DeckSource = { from: 'deck'; cut: 'films' | 'episodes' };
/** A server hub by Plex's own id, folded into one row across every library and server. */
export type HubsSource = { from: 'hubs'; hub: string };
export type RowSource = TmdbSource | DeckSource | HubsSource;

export interface RowDefinition {
  id: string;
  title: string;
  sub?: string;
  source: RowSource;
  tile?: 'poster' | 'wide';
}

export interface PageDefinition {
  id: string;
  title: string;
  look: Look;
  rows: RowDefinition[];
}

const LOOKS = ['home', 'board', 'rail'];
const TMDB_KINDS = [
  'trending',
  'provider',
  'genre',
  'recommended',
  'because',
  'discover',
  'upcoming',
  'now_playing',
  'trailers',
];
const CUTS = ['films', 'episodes'];

type Loose = Record<string, unknown>;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isObject = (value: unknown): value is Loose => !!value && typeof value === 'object';

function sourceProblem(source: unknown): string {
  if (!isObject(source)) return 'no source';
  if (source.from === 'tmdb') {
    return TMDB_KINDS.indexOf(source.kind as string) >= 0 ? '' : `tmdb kind ${String(source.kind)}`;
  }
  if (source.from === 'deck') {
    return CUTS.indexOf(source.cut as string) >= 0 ? '' : `deck cut ${String(source.cut)}`;
  }
  if (source.from === 'hubs') return isText(source.hub) ? '' : 'hubs without a hub';
  return `source from ${String(source.from)}`;
}

function rowProblem(row: unknown): string {
  if (!isObject(row)) return 'not a row';
  if (!isText(row.id) || !isText(row.title)) return 'no id or title';
  return sourceProblem(row.source);
}

/** A page definition checked: a bad row is dropped and named, a bad page is null. */
export function validate(raw: unknown): { definition: PageDefinition | null; errors: string[] } {
  if (!isObject(raw) || !isText(raw.id) || !isText(raw.title)) {
    return { definition: null, errors: ['a page needs an id and a title'] };
  }
  const name = raw.id;
  if (LOOKS.indexOf(raw.look as string) < 0) {
    return { definition: null, errors: [`${name}: look ${String(raw.look)}`] };
  }
  if (!Array.isArray(raw.rows)) return { definition: null, errors: [`${name}: no rows`] };
  const errors: string[] = [];
  const rows: RowDefinition[] = [];
  raw.rows.forEach((row: unknown, at: number) => {
    const problem = rowProblem(row);
    if (problem) errors.push(`${name} row ${at}: ${problem}`);
    else rows.push(row as unknown as RowDefinition);
  });
  return { definition: { id: name, title: raw.title, look: raw.look as Look, rows }, errors };
}

const definitions: PageDefinition[] = [];
[home, movies, tvShows].forEach((raw) => {
  const checked = validate(raw);
  checked.errors.forEach((error) => debug(`page: ${error}`));
  if (checked.definition) definitions.push(checked.definition);
});

/** The page with this id, if one is defined. */
export function pageDefinition(id: string): PageDefinition | undefined {
  return definitions.find((definition) => definition.id === id);
}

/** Every defined page, in menu order. */
export function menuPages(): PageDefinition[] {
  return definitions;
}
