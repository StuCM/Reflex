/* Search: the on-screen keyboard, and the results page that parks the library rows. */
import { search as plexSearch } from '../api/plex/library';
import { KEY, isBack, message, show as showView, toast, debug } from '../core/ui';
import * as merge from '../data/merge';
import * as servers from '../data/servers';
import * as rowModel from '../rules/rows';
import { must } from '../view/dom';

interface Host {
  rows: () => Row[];
  /** Shows these rows from the first one. */
  show: (rows: Row[]) => void;
  render: () => void;
  guard: () => () => boolean;
}

const searchInput = must('search-input') as HTMLInputElement;
const RESULTS_PER_ROW = 10;

let host: Host;
/** Rows parked while showing search results. */
let savedRows: Row[] | null = null;
/** Non-null while the results page is showing. */
let searchQuery: string | null = null;

export function init(given: Host) {
  host = given;
  /* Enter from the on-screen keyboard arrives on the input, not the document.
     It must not go on to reach the browse key handler: run switches
     back to the browse view synchronously, so by the time the event bubbled
     up it would read as OK on whatever was focused before the search. */
  searchInput.addEventListener(
    'keydown',
    (event) => {
      if (event.keyCode !== KEY.OK) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    },
    false,
  );
}

/** The results page is showing. */
export function active(): boolean {
  return searchQuery !== null;
}

/** The library rows parked behind the results, or null. */
export function parkedRows(): Row[] | null {
  return savedRows;
}

export function open() {
  showView('search');
  searchInput.value = '';
  /* webOS raises its own on-screen keyboard when an input takes focus —
     no need to build a letter grid. */
  setTimeout(() => {
    searchInput.focus();
  }, 50);
}

function close() {
  searchInput.blur();
  showView('browse');
  host.render();
}

/* Results land on their own page, not back on the library rows — laid out as
   a grid of RESULTS_PER_ROW using the same row machinery. Both servers are
   asked, and a film on both appears once. */
function run() {
  const query = searchInput.value.trim();
  if (!query) {
    close();
    return;
  }
  searchInput.blur();
  showView('browse');
  toast('Searching…');
  const isCurrent = host.guard();
  Promise.all(
    servers.all().map((server) => {
      return plexSearch(server, query);
    }),
  )
    .then((perServer) => {
      if (!isCurrent()) return;
      const found = merge.lists(perServer);
      if (!savedRows) savedRows = host.rows();
      searchQuery = query;
      const noun = countNoun(found);
      /* The results page has no chips to head it any more, so the first row's
       own title carries what was asked, what came back, and the way out. */
      const header = query + '  ·  ' + found.length + ' ' + noun + '  ·  BACK to library';
      const results: Row[] = [];
      for (let i = 0; i < found.length; i += RESULTS_PER_ROW) {
        results.push(
          rowModel.list(`search:${i}`, i === 0 ? header : '', found.slice(i, i + RESULTS_PER_ROW)),
        );
      }
      if (!results.length) results.push(rowModel.list('search:0', header, []));
      host.show(results);
      debug(`search "${query}": ${found.length} ${noun}`);
    })
    .catch((error: Error) => {
      message('Search failed', error.message);
    });
}

/* "3 films", "1 show", or "7 results" when it is both. Saying "films" over a
   list that is half shows is the kind of small lie that makes a screen feel
   untrustworthy. */
function countNoun(found: PlexItem[]): string {
  const shows = found.filter((item) => item.type === 'show').length;
  const films = found.length - shows;
  if (shows && films) return 'results';
  if (shows) return `show${shows === 1 ? '' : 's'}`;
  return `film${films === 1 ? '' : 's'}`;
}

/* Back out of a results list to the rows we parked. */
export function back(): boolean {
  if (!savedRows) return false;
  const parked = savedRows;
  savedRows = null;
  searchQuery = null;
  host.show(parked);
  return true;
}

/* The search view: the system keyboard owns every key, OK included — pressing
   OK picks a letter. Only Back is ours; Enter is handled on the input.
   Backspace passes `isBack` but is the keyboard's delete key here. */
export function key(code: number): boolean {
  if (code === KEY.BACKSPACE) return false;
  if (isBack(code)) {
    close();
    return true;
  }
  return false;
}
