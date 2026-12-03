/* A browse page built from its definition: every row through rowFetch, landed in the definition's order. */
import type { PageDefinition, RowDefinition } from '../core/pagedefs';
import { debug } from '../core/ui';
import * as cached from '../data/cached';
import { inOrder } from '../data/discovery';
import { rowFetch, type Fetched, type Pager } from '../data/rowsources';
import * as rowModel from '../rules/rows';
import { buildDeck, fetchDeck, serversOf, type Page } from './pages';

export interface PageState extends Page {
  definition: PageDefinition;
  /** The browse generation it was loaded under; a later one makes it stale. */
  generation: number;
}

/** A paged row's later pages, whichever page it is on. */
export const pagers = new WeakMap<PagedRow, Pager>();

/** The rail's row for what a source fetched. */
export function rowOf(id: string, title: string, sub: string | undefined, got: Fetched): Row {
  if (got.ranked) return rowModel.ranked(id, title, got.items, sub);
  if (!got.more) return rowModel.list(id, title, got.items, sub);
  const row = rowModel.paged(id, title, got.items, 2, got.pages, sub);
  pagers.set(row, got.more);
  return row;
}

/** A defined row's rail row, from items fetched now or saved last time. */
export function definedRow(definition: RowDefinition, title: string, got: Fetched): Row {
  const row = rowOf(definition.id, title, definition.sub, got);
  if (definition.tile === 'wide' && row.kind === 'list') row.wide = true;
  return row;
}

/** The cache key a page's rows are kept under. */
export const rowsKey = (definition: PageDefinition): string => `page:${definition.id}`;

/** Puts a page's rows by as its next cold open paints them. */
export function saveRows(definition: PageDefinition, rows: Row[]): void {
  const kept: { id: string; title: string; items: PlexItem[] }[] = [];
  rows.forEach((row) => {
    if (row.kind !== 'merge') kept.push({ id: row.id, title: row.title, items: row.items });
  });
  void cached.rows.put(rowsKey(definition), { rows: kept });
}

async function fill(
  page: PageState,
  parts: MergePart[],
  isCurrent: () => boolean,
  land: (page: PageState) => void,
): Promise<void> {
  try {
    page.deckItems = buildDeck(await fetchDeck(serversOf(parts), false));
  } catch (error) {
    debug(`deck: ${(error as Error).message}`);
  }
  if (!isCurrent()) return;
  const context = { deck: page.deckItems, parts };
  const definitions = page.definition.rows;
  await inOrder(
    definitions.length,
    (at) => rowFetch(definitions[at]!.source, context),
    (got, at) => {
      const definition = definitions[at]!;
      if (!got || !isCurrent()) return;
      const title = got.title ?? definition.title;
      page.rows.push(definedRow(definition, title, got));
      debug(`${title}: ${got.items.length} from ${definition.source.from}`);
      land(page);
    },
    isCurrent,
  );
  if (!isCurrent()) return;
  page.loadedAt = Date.now();
  saveRows(page.definition, page.rows);
  land(page);
}

/** Starts loading `definition`; `land` is called as each row arrives and once more when all have. Rows only ever append, so the focus never moves. */
export function loadPage(
  definition: PageDefinition,
  parts: MergePart[],
  generation: () => number,
  land: (page: PageState) => void,
): PageState {
  const page: PageState = {
    definition,
    generation: generation(),
    rows: [],
    rowIndex: 0,
    deckItems: [],
    loadedAt: 0,
  };
  void fill(page, parts, () => generation() === page.generation, land);
  return page;
}
