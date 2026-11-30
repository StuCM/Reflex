/* The page between the rail and playback (MovieDetail): what a film is, and
   the buttons that decide what Resume actually plays.

   A copy is server × version — the same film sits on both servers, and one
   library item can hold several Media[]. The audio track sits on top of
   whichever is chosen, and every combination goes back through data/guard
   before it sticks. */
import {
  allVersions as plexAllVersions,
  scrobble as plexScrobble,
  unscrobble as plexUnscrobble,
} from '../api/plex/library';
import { photoUrl as plexPhotoUrl } from '../api/plex/images';
import { tmdbId } from '../api/plex/library';
import { probeFeatures } from '../core/panel';
import { KEY, clamp, debug, isBack, message, show as showView, toast } from '../core/ui';
import * as art from '../data/art';
import * as discovery from '../data/discovery';
import * as franchise from '../data/franchise';
import * as guard from '../data/guard';
import * as merge from '../data/merge';
import * as meta from '../data/meta';
import * as people from '../data/people';
import * as servers from '../data/servers';
import { audioMenuLabel, audioTracks } from '../rules/audio';
import { endsAt, hoursAndMinutes } from '../rules/clock';
import { episodeLabel } from '../rules/labels';
import { versionLabel } from '../rules/quality';
import * as glyphs from '../view/glyphs';
import { legend } from '../view/legend';
import type { LegendEntry } from '../view/legend';
import * as menu from '../view/menu';
import * as personView from '../view/person';
import { div, span, fill, put, must, svg } from '../view/dom';
import type { MenuHead, MenuTab } from '../view/menu';

const viewElement = must('detail');
const eyebrowElement = must('dt-eyebrow');
const titleElement = must('dt-title');
const serviceElement = must('dt-service');
const logoElement = must('dt-logo-img') as HTMLImageElement;
const serviceNameElement = must('dt-svc-name');
const metaElement = must('dt-meta');
const pillElement = must('dt-pill');
const summaryElement = must('dt-summary');
const legendElement = must('dt-legend');
const actionsElement = must('dt-actions');
const menuElement = must('dt-menu');
const extrasElement = must('dt-extras');
const extrasLabelElement = must('dt-extras-label');
const castLabelElement = must('dt-cast-label');
const castElement = must('dt-cast');
const trackElement = must('dt-cast-track');
const frHeadElement = must('dt-fr-head');
const frTitleElement = must('dt-fr-title');
const frSubElement = must('dt-fr-sub');
const frPosElement = must('dt-fr-pos');
const frElement = must('dt-fr');

/* Not in KEY, which is the core's; app.ts names it the same way. */
const BLUE = 406;
/* A cast column and the gap after it, in the cast state. */
const CAST_STEP = 278;
/* How many cast columns fit before the row has to slide. */
const CAST_SHOWN = 6;
/* A franchise column and the gap after it, and how many fit before it slides. */
const PART_STEP = 216;
const PARTS_SHOWN = 7;
const TICK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#1A1030" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';

interface Copy {
  item: PlexItem;
  server: PlexServer | null;
  versions: Source[] | null;
  metadata?: PlexItem;
}

interface Source {
  copy: Copy;
  media: PlexMedia;
  mediaIndex: number;
  server: PlexServer | null;
  verdict?: Verdict | null;
  provisional?: boolean;
  title?: string;
  kind?: string;
  isExtra?: boolean;
}

/** What a button on the action row would switch to. */
interface Choice {
  sel: number;
  audio?: PlexStream | null;
  forceStream?: boolean;
}

interface DetailOptions {
  onPlay?: (
    item: PlexItem,
    verdict: Verdict,
    isExtra?: boolean,
    language?: string | null,
    at?: number,
  ) => void;
  onExit?: () => void;
  onShow?: (item: PlexItem) => void;
  onTrailer?: (youtubeKey: string) => void;
  actor?: ActorState;
  onOpenTitle?: (credit: TmdbFilm, actor: ActorState) => void;
}

/** Enough to reopen the page on the same actor and credit. */
export interface ActorState {
  name: string;
  credit: number;
}

/** One button on the action row; only the first has words. */
interface Action {
  act: string;
  label?: string;
  sub?: string;
  glyph: string;
  run: () => void;
}

/** One card under Trailers and extras. */
interface Clip {
  title: string;
  shot: string;
  run: () => void;
}

/** The merged entry. */
let item: PlexItem | null = null;
/** A TMDB title neither server holds: no copies, so no guard and no Play. */
let unheld = false;
/** One per server that has it. */
let copies: Copy[] = [];
/** Flattened: one per server × version. */
let sources: Source[] = [];
/** The held copy's Plex extras, playable in their own right. */
let extras: Source[] = [];
/** Which source Play would use. */
let sel = 0;
const EXTRAS = 1;
const CAST = 2;
const PERSON = 3;
const FRANCHISE = 4;
/** 0 = the action row, EXTRAS, CAST, or PERSON: an actor open in place. */
let strip = 0;
let cast: PlexTag[] = [];
let castServer: PlexServer | null = null;
let opened: {
  panel: personView.PersonPanel;
  name: string;
  credits: TmdbFilm[];
  index: number;
  card: HTMLElement;
} | null = null;
/** Within that row. */
let index = 0;
/** The collection this film is in, once TMDB has said so and listed it. */
let saga: franchise.Franchise | null = null;
/** The collection id already asked for, so a repaint does not ask again. */
let sagaFor = '';
/** The first copy's metadata: what the header says. */
let headMetadata: PlexItem | null = null;
let options: DetailOptions = {};
let generation = 0;

/* The combination Resume would start: the guard's verdict for it, and what the
   buttons can change about it. */
let verdict: Verdict | null = null;
let chosenAudio: PlexStream | null = null;

export function open(entry: PlexItem | null, chosen?: DetailOptions) {
  if (!entry) return;
  item = entry;
  options = chosen ?? {};
  generation++;

  /* Merge already put the preferred server's copy first, so source 0 is the
     one the preference asks for. */
  unheld = discovery.isEntry(entry);
  /* merge.sources of an entry is the entry itself, which has no server. */
  copies = unheld
    ? []
    : merge.sources(entry).map((copy) => {
        return { item: copy, server: servers.of(copy), versions: null };
      });
  art.warm(entry);
  extras = [];
  cast = [];
  opened = null;
  saga = null;
  sagaFor = '';
  viewElement.classList.remove('person');
  strip = 0;
  index = 0;
  verdict = null;
  chosenAudio = null;
  rebuild();

  showView('detail');
  paintSkeleton();
  render();
  loadDetails();
}

art.onReady(() => {
  resumeActor();
  if (item) render();
});

function close() {
  /* Metadata and verdicts for the page we are leaving are still in flight;
     moving the generation on is what stops them drawing into an empty page. */
  generation++;
  menu.close();
  item = null;
  copies = [];
  sources = [];
  extras = [];
  cast = [];
  opened = null;
  saga = null;
  viewElement.classList.remove('person');
  verdict = null;
  if (options.onExit) options.onExit();
}

/* ---------- the copies ---------- */

/* Until a copy's metadata lands we know it has *a* version, from the list
   response, but not how many. So each copy contributes one provisional line
   that becomes one line per version once we know. */
function rebuild() {
  const chosen = sources[sel] || null;
  sources = [];
  copies.forEach((copy) => {
    if (copy.versions) {
      copy.versions.forEach((version) => {
        sources.push(version);
      });
      return;
    }
    sources.push({
      copy: copy,
      server: copy.server,
      mediaIndex: 0,
      media: (copy.item.Media && copy.item.Media[0]) || {},
      verdict: null,
      provisional: true,
    });
  });
  /* Keep the user's choice pinned across a rebuild. */
  sel = 0;
  if (chosen) {
    for (let i = 0; i < sources.length; i++) {
      const source = sources[i] as Source;
      if (source.copy === chosen.copy && source.mediaIndex === chosen.mediaIndex) {
        sel = i;
        break;
      }
    }
  }
}

/* The copies we started with came from the row, which only ever knew about
   one section. These libraries keep the 4K version of a film in a section of
   its own, so the other versions are separate library items and only a guid
   lookup across the whole server finds them. */
function addOtherVersions(metadata: PlexItem) {
  const mine = generation;
  const known: Record<string, boolean> = {};
  copies.forEach((copy) => {
    known[copy.item._server + ':' + copy.item.ratingKey] = true;
  });

  servers.all().forEach((server) => {
    plexAllVersions(server, metadata).then((found) => {
      if (mine !== generation || !found.length) return;
      let added = 0;
      found.forEach((other) => {
        const sourceKey = other._server + ':' + other.ratingKey;
        if (known[sourceKey]) return;
        known[sourceKey] = true;
        added++;
        copies.push({ item: other, server: servers.of(other), versions: null });
        meta.load(other).then((omd) => {
          if (mine !== generation || !omd) return;
          const landed = copies.find((copy) => copy.item === other);
          if (landed) expand(landed, omd);
        });
      });
      if (added) {
        debug(
          `found ${added} more version${added === 1 ? '' : 's'}` +
            ' of ' +
            metadata.title +
            ' on ' +
            server.name,
        );
        rebuild();
        render();
      }
    });
  });
}

/* Trailers and behind-the-scenes clips come nested in the film's metadata,
   carrying their own media. They are ordinary parts on the same server, so
   they go through the same guard as the film — a clip that would transcode
   is still a transcode on someone else's hardware. */
function addExtras(metadata: PlexItem) {
  if (extras.length || !metadata.Extras || !metadata.Extras.Metadata) return;
  extras = metadata.Extras.Metadata.slice(0, 5).map((clip) => {
    return {
      copy: { item: clip, server: servers.of(clip), versions: null },
      server: servers.of(clip),
      mediaIndex: 0,
      media: (clip.Media && clip.Media[0]) || {},
      title: clip.title || 'Extra',
      kind: clip.subtype || clip.extraType || '',
      verdict: null,
      isExtra: true,
    };
  });
  render();
  extras.forEach(check);
}

function expand(copy: Copy, metadata: PlexItem) {
  const list = metadata.Media && metadata.Media.length ? metadata.Media : [null];
  copy.versions = list.map((media, at) => {
    return {
      copy: copy,
      server: copy.server,
      mediaIndex: at,
      media: media || {},
      verdict: null,
      provisional: false,
    };
  });
  rebuild();
  render();
  copy.versions.forEach(check);
}

/* Every version of every copy is checked as the page opens. hasMDE=1 opens no
   session, so asking about one you end up not playing costs a query and
   nothing else. */
function check(source: Source) {
  const mine = generation;
  guard.check(source.copy.item, source.mediaIndex).then((checked) => {
    if (mine !== generation) return;
    source.verdict = checked;
    render();
  });
}

/* Nobody has chosen anything yet, so the selected copy's own verdict is what
   Play would use — including a refusal, which Play then explains in full. */
function adoptDefault() {
  const src = sources[sel];
  if (verdict || !src || !src.verdict) return;
  verdict = src.verdict;
  chosenAudio = src.verdict.audio || null;
}

/* ---------- choosing ----------

   Every button on the row is the same move: ask the guard about the new
   combination, and keep it unless the answer is no. Losing your place to
   deliver a message is a worse answer than not switching, so a refusal is a
   toast and the page does not move. A 4K transcode is kept: OK warns. */
function choose(next: Choice) {
  const mine = generation;
  const src = sources[next.sel];
  if (!src) return;
  guard
    .check(src.copy.item, src.mediaIndex, (next.audio && next.audio.id) || undefined, {
      forceStream: next.forceStream,
    })
    .then((checked) => {
      if (mine !== generation) return;
      if (!checked.ok && !checked.overridable) {
        toast(`Kept as it was — ${guard.label(checked)}`);
        debug(`choice refused: ${guard.refusal(item as PlexItem, checked)[1]}`);
        return;
      }
      sel = next.sel;
      chosenAudio = next.audio || checked.audio || null;
      verdict = checked;
      render();
    });
}

/* ---------- the action row ---------- */

/* The track the guard picks for a copy on its own — anything else is the
   user's, and costs direct play unless the panel can select it. */
function defaultAudio() {
  const source = sources[sel];
  return (source && source.verdict && source.verdict.audio) || null;
}

/* Whether this pipeline exposes audioTracks, which is the whole difference
   between switching a track for nothing and asking the server to mux one. */
function panelOwnsAudio() {
  return probeFeatures().audioTracks !== 'no';
}

function part() {
  return verdict && verdict.part;
}

function sizeLabel(media: PlexMedia | null | undefined): string {
  const bytes = media?.Part?.[0]?.size ?? 0;
  if (!bytes) return '';
  return bytes >= 1e9 ? `${Math.round(bytes / 1e9)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/** The board's radio: empty ring, or a check on the chosen row. */
const RADIO_CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#1A1030" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function sourceRows() {
  return sources.map((source, at) => {
    let name = (source.server && source.server.name) || 'server';
    if (servers.count() > 1 && servers.isPreferred(source.server)) name += ' · preferred';
    const said = guard.label(source.verdict);
    return {
      label: name,
      note: [versionLabel(source.media), sizeLabel(source.media)].filter(Boolean).join(' · '),
      tag: said.charAt(0).toUpperCase() + said.slice(1),
      accent: said === 'direct play',
      icon: at === sel ? RADIO_CHECK : '',
      on: at === sel,
      value: at,
    };
  });
}

/* The picker's footer: the board's two keycaps. */
function pickerKeys(): HTMLElement {
  const keys = div('pick-keys');
  [
    ['OK', 'Select'],
    ['Back', 'Close'],
  ].forEach(([cap, what]) => {
    const entry = div('pick-key');
    put(entry, span('pick-cap', cap), what);
    put(keys, entry);
  });
  return keys;
}

/* Would choosing this track mean giving up direct play? Only when the panel
   cannot select tracks out of the file itself and this is not the track the
   guard picks anyway — the note and the guard call are both this, so what the
   row says before OK is what OK does. */
function needsMux(stream: PlexStream): boolean {
  if (panelOwnsAudio()) return false;
  const base = defaultAudio();
  return !(base && String(base.id) === String(stream.id));
}

function audioRows() {
  return audioTracks(part()).map((stream) => {
    const chosen = !!(chosenAudio && String(chosenAudio.id) === String(stream.id));
    return {
      label: audioMenuLabel(stream),
      note: chosen
        ? ''
        : needsMux(stream)
          ? 'costs direct play — the server would mux it'
          : 'keeps direct play',
      on: chosen,
      value: stream,
    };
  });
}

/* Where Play would pick up, in seconds, and 0 when there is nothing worth
   resuming — the first ten seconds of a film are not a position. */
function resumeAt() {
  const at = (item && item.viewOffset) || 0;
  return at > 10000 ? Math.floor(at / 1000) : 0;
}

/* The best trailer: TMDB's, else the held copy's own. */
function playTrailer() {
  const youtube = art.factsFor(item)?.trailerKey;
  const onTrailer = options.onTrailer;
  if (youtube && onTrailer) onTrailer(youtube);
  else if (extras[0]) start(extras[0].verdict, true);
  else toast('No trailer for this one');
}

function hasTrailer(): boolean {
  return !!((art.factsFor(item)?.trailerKey && options.onTrailer) || extras.length);
}

/* Resume, or Play when there is nothing to resume, then starting again where
   there is, the copy and the audio track. A title neither server holds has
   only its trailer to offer. */
function actions(): Action[] {
  if (unheld) {
    return hasTrailer()
      ? [
          {
            act: 'trailer',
            label: 'Trailer',
            glyph: glyphs.resumeLine,
            run: playTrailer,
          },
        ]
      : [];
  }
  const at = resumeAt();
  const out: Action[] = [
    {
      act: 'play',
      label: at ? 'Resume' : 'Play',
      sub: at ? hoursAndMinutes(at) : '',
      glyph: glyphs.resumeLine,
      run: () => start(verdict, false),
    },
  ];
  if (at)
    out.push({
      act: 'start',
      glyph: glyphs.restartLine,
      run: () => start(verdict, false, 0),
    });
  out.push({ act: 'source', glyph: glyphs.serverLine, run: openSource });
  out.push({ act: 'audio', glyph: glyphs.audioLine, run: openAudio });
  return out;
}

function renderActions() {
  fill(
    actionsElement,
    ...actions().map((action, at) => {
      const button = div(
        `dt-act${action.label ? ' primary' : ''}${strip === 0 && at === index ? ' on' : ''}`,
      );
      button.dataset.act = action.act;
      put(button, svg(action.glyph));
      if (action.label) {
        put(button, span('dt-act-label', action.label), span('dt-act-sub', action.sub || ''));
        /* Read by the smoke: what the guard said about this combination. */
        button.dataset.verdict = verdict ? guard.label(verdict) : '';
      }
      return button;
    }),
  );
}

function isWatched(): boolean {
  return !!(item && item.viewCount);
}

/* Every copy, because each server keeps its own watch state. */
async function toggleWatched() {
  if (!item || unheld) return;
  const watched = !isWatched();
  const writes: Promise<unknown>[] = [];
  copies.forEach((copy) => {
    if (!copy.server) return;
    const write = watched ? plexScrobble : plexUnscrobble;
    writes.push(write(copy.server, copy.item.ratingKey));
  });
  if (!writes.length) return toast('No server to mark it on');
  const mine = generation;
  try {
    await Promise.all(writes);
  } catch (error) {
    debug(`watched: ${(error as Error).message}`);
    return toast('Could not change it');
  }
  if (mine !== generation || !item) return;
  item.viewCount = watched ? 1 : 0;
  item.viewOffset = 0;
  index = 0;
  render();
  toast(watched ? 'Marked watched' : 'Marked unwatched');
}

function legendEntries(): LegendEntry[] {
  const out: LegendEntry[] = [];
  const first = actions()[0];
  if (first && first.label) out.push({ key: 'ok', label: first.label });
  out.push({ key: 'yellow', label: 'Add to list' });
  if (!unheld)
    out.push({
      key: 'red',
      label: isWatched() ? 'Mark unwatched' : 'Mark watched',
    });
  if (hasTrailer()) out.push({ key: 'blue', label: 'Trailer' });
  return out;
}

/* The chooser sits under the button that opened it, clamped so a button near
   the end of the row does not push it off the screen. */
function openChooser<T>(tab: MenuTab, onChoose: (value: T) => void, head?: MenuHead) {
  menuElement.classList.toggle('picker', !!head);
  const button = actionsElement.children[index] as HTMLElement | undefined;
  menuElement.style.setProperty(
    '--menu-left',
    clamp(96 + (button ? button.offsetLeft : 0), 96, 964) + 'px',
  );
  menu.open({
    host: menuElement,
    tabs: [tab],
    head,
    onChoose: (value) => onChoose(value as T),
    onClose: render,
  });
}

function openSource() {
  const names = new Set(sources.map((source) => source.server && source.server.name));
  const where = names.size > 1 ? `on ${names.size} of your servers` : 'on one server';
  openChooser<number>(
    { label: 'Play from', rows: sourceRows, note: pickerKeys() },
    (at) => {
      if (at === sel) return;
      choose({ sel: at, audio: null, forceStream: false });
    },
    {
      kicker: `${(item && item.title) || 'This film'} is ${where}`,
      title: 'Play from which server?',
    },
  );
}

function openAudio() {
  openChooser<PlexStream>({ label: 'Audio', icon: glyphs.audioLine, rows: audioRows }, (stream) => {
    if (chosenAudio && String(chosenAudio.id) === String(stream.id)) return;
    /* A direct play hands the panel the whole file and the panel picks its own
       track, so a choice it cannot make itself means asking the server to mux
       — which on a 4K file the guard refuses, and rightly. */
    choose({ sel, audio: stream, forceStream: needsMux(stream) });
  });
}

/* ---------- trailers and extras ---------- */

/* TMDB's trailers and teasers first, which an unheld title has too, then the
   held copy's own extras. A TMDB clip has no still of its own, so it wears the
   film's backdrop. */
function clips(): Clip[] {
  const out: Clip[] = [];
  const onTrailer = options.onTrailer;
  const videos = art.factsFor(item)?.videos ?? [];
  if (onTrailer) {
    const backdrop = art.hero(item);
    videos.forEach((video) => {
      out.push({
        title: video.name,
        shot: backdrop,
        run: () => onTrailer(video.key),
      });
    });
  }
  extras.forEach((extra) => {
    out.push({
      title: extra.title || '',
      shot: plexPhotoUrl(extra.server, extra.copy.item.thumb, 480, 270),
      run: () => start(extra.verdict, true),
    });
  });
  return out;
}

function clipCard(clip: Clip, focused: boolean): HTMLElement {
  const card = div(`dt-extra${focused ? ' on' : ''}`);
  if (clip.shot) card.style.setProperty('--shot', `url("${clip.shot}")`);
  put(card, div('dt-extra-title', clip.title));
  return card;
}

function render() {
  adoptDefault();
  renderHead();
  renderActions();
  legend(legendElement, legendEntries(), true);
  const shown = clips();
  fill(extrasElement, ...shown.map((clip, at) => clipCard(clip, strip === EXTRAS && at === index)));
  extrasLabelElement.classList.toggle('hidden', shown.length === 0);
  focusCast();
  watchFranchise();
  renderFranchise();
  viewElement.classList.toggle('down', strip === EXTRAS);
  viewElement.classList.toggle('fran', strip === FRANCHISE);
  viewElement.classList.toggle('fr', hasParts());
  viewElement.classList.toggle('cast', strip === CAST || strip === PERSON);
}

/* ---------- the rest of the page ---------- */

/* Everything the rail already knows, so the page is never blank while the
   metadata requests are in flight. */
function paintSkeleton() {
  if (!item) return;
  headMetadata = null;
  titleElement.textContent = item.title || '';
  fill(trackElement);
  /* Drops an actor's panel left open by the page this one replaces. */
  fill(castElement, trackElement);
  castLabelElement.classList.add('hidden');
}

/* The eyebrow, the service, the meta line and its pill, and the synopsis, from
   whatever we have so far. */
function renderHead() {
  const facts = art.factsFor(item);
  eyebrowElement.textContent = eyebrow();
  const service = (facts && facts.service) || null;
  serviceElement.classList.toggle('hidden', !service);
  serviceNameElement.textContent = service ? service.name : '';
  logoElement.classList.toggle('hidden', !(service && service.logo));
  const logo = service && service.logo ? art.url(service.logo, 'w92') : '';
  if (logo && logoElement.getAttribute('src') !== logo) logoElement.src = logo;
  metaElement.textContent = metaLine(facts);
  const pill = unheld ? 'Not available on the server' : endsLine(facts);
  pillElement.textContent = pill;
  pillElement.classList.toggle('hidden', !pill);
  summaryElement.textContent = description(headMetadata);
}

/* The header says what the rail's header said, which means TMDB's overview
   when the rail already fetched one and Plex's summary otherwise — the two
   screens must not describe the same film differently. */
function description(metadata: PlexItem | null): string {
  const got = art.factsFor(item);
  if (got && got.overview) return got.overview;
  return (metadata && metadata.summary) || (item && item.summary) || '';
}

/* How much of the copy is left, in minutes, when there is a place to resume. */
function minutesLeft(): number {
  const total = (item && item.duration) || 0;
  return resumeAt() && total ? Math.max(1, Math.round(total / 60000 - resumeAt() / 60)) : 0;
}

/* "Resume · 48 min left"; an episode leads with its show. Nothing to resume
   says the genre instead, once the metadata has it. */
function eyebrow(): string {
  if (!item) return '';
  const parts: string[] = [];
  if (item.type === 'episode' && item.grandparentTitle) parts.push(item.grandparentTitle);
  const left = minutesLeft();
  const genre = headMetadata && headMetadata.Genre && headMetadata.Genre[0];
  if (left) parts.push(`Resume · ${left} min left`);
  else if (genre && genre.tag && item.type !== 'episode') parts.push(genre.tag);
  return parts.join(' · ');
}

/* episodeLabel leads with the show, which the eyebrow already says. */
function episodeChip() {
  const label = episodeLabel(item);
  const at = label.lastIndexOf('·');
  return at < 0 ? '' : label.slice(at + 1).trim();
}

/* TMDB's run time when we have it — it is the film's, where the item's
   duration is this copy's file. */
function runtimeMinutes(facts: ArtFacts | null): number {
  return (
    (facts && facts.runtime) || (item && item.duration ? Math.round(item.duration / 60000) : 0)
  );
}

/* "2023 · 15 · 1h 52m · ★ 7.8", anything we do not have left out. */
function metaLine(facts: ArtFacts | null): string {
  if (!item) return '';
  const mins = runtimeMinutes(facts);
  const parts: (string | number | undefined)[] = [
    episodeChip(),
    item.year,
    item.contentRating,
    mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : mins ? `${mins}m` : '',
    facts && facts.rating ? `★ ${facts.rating}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

/* When it would finish if started now: from the resume point, else the whole run. */
function endsLine(facts: ArtFacts | null): string {
  const left = minutesLeft() || runtimeMinutes(facts);
  const at = endsAt(new Date(), left * 60);
  return at ? `Ends ${at}` : '';
}

/* Metadata for every copy: each one tells us its versions, and the first to
   arrive also fills in the cast and crew, which are the same whichever server
   you end up playing from. */
function loadDetails() {
  const mine = generation;
  let filled = false;
  copies.forEach((copy) => {
    meta.load(copy.item).then((metadata) => {
      if (mine !== generation || !metadata) return;
      copy.metadata = metadata;
      expand(copy, metadata);
      if (filled) return;
      filled = true;
      headMetadata = metadata;
      cast = (metadata.Role || []).slice(0, 8);
      castServer = servers.of(metadata);
      fill(trackElement, ...castNodes());
      castLabelElement.classList.toggle('hidden', !cast.length);
      render();
      resumeActor();
      addExtras(metadata);
      addOtherVersions(metadata);
    });
  });
}

/* The first letters of the first two words: "Ada Lovelace" is AL. */
function initials(name: string): string {
  const words = String(name || '')
    .trim()
    .split(/\s+/);
  let out = '';
  for (let i = 0; i < words.length && out.length < 2; i++) {
    const word = words[i];
    if (word) out += word.charAt(0).toUpperCase();
  }
  return out;
}

function castNodes(): HTMLElement[] {
  return cast.map((role) => {
    const name = role.tag || '';
    const url = plexPhotoUrl(castServer, role.thumb, 240, 240);
    const actor = div('dt-actor');
    let face;
    if (url) {
      face = document.createElement('img');
      face.src = url;
      face.alt = '';
    } else {
      face = div('dt-actor-blank', initials(name));
    }
    put(actor, face, div('dt-actor-name', name), div('dt-actor-role', role.role || ''));
    return actor;
  });
}

/* Past the sixth column the row slides so the focused face stays on screen. */
function focusCast(): void {
  const faces = trackElement.children;
  for (let at = 0; at < faces.length; at++) {
    (faces[at] as HTMLElement).classList.toggle('on', strip === CAST && at === index);
  }
  const past = strip === CAST ? Math.max(0, index - CAST_SHOWN + 1) : 0;
  trackElement.style.setProperty('--cast-x', `${-past * CAST_STEP}px`);
}

/* ---------- the franchise ---------- */

function hasParts(): boolean {
  return !!saga && saga.parts.length > 1;
}

function hereAt(): number {
  const mine = tmdbId(item);
  return saga ? saga.parts.findIndex((member) => member.film.id === mine) : -1;
}

/* The collection is one TMDB request, made as soon as the facts name it. */
function watchFranchise(): void {
  const ref = art.factsFor(item)?.collection;
  if (!ref || sagaFor === ref.id) return;
  sagaFor = ref.id;
  const mine = generation;
  franchise.load(ref).then(
    (got) => {
      if (mine !== generation) return;
      saga = got;
      render();
    },
    (error: Error) => debug(`franchise: ${error.message}`),
  );
}

/* The servers are asked only now, when the row has the focus. */
function askFranchise(): void {
  if (!saga || !item || saga.asked) return;
  const mine = generation;
  void franchise.ask(saga, item, !unheld).then(() => {
    if (mine === generation) render();
  });
}

function isSeen(member: franchise.Part, here: boolean): boolean {
  return here ? isWatched() : (member.found?.viewCount ?? 0) > 0;
}

function partNode(member: franchise.Part, at: number, today: string): HTMLElement {
  const here = at === hereAt();
  const focused = strip === FRANCHISE && at === index;
  const coming = !franchise.released(member, today);
  const off = !here && (coming || member.found === null);
  const node = div(`dt-part${focused ? ' on' : ''}${here ? ' here' : ''}${off ? ' off' : ''}`);
  if (isSeen(member, here)) node.classList.add('seen');
  const tile = div('dt-part-tile');
  if (member.film.poster_path) {
    tile.style.setProperty('--shot', `url("${art.url(member.film.poster_path, 'w185')}")`);
  }
  const tick = div('dt-part-tick');
  put(tick, svg(TICK));
  const tag = div('dt-part-tag', coming ? 'Coming soon' : 'Not on server');
  put(tile, div('dt-part-name', member.film.title), tick, tag);
  let caption = '';
  if (here) caption = 'You are here';
  else if (isSeen(member, here)) caption = 'Watched';
  put(node, div('dt-part-year', member.date.slice(0, 4)), tile, div('dt-part-cap', caption));
  return node;
}

function renderFranchise(): void {
  const shown = hasParts() ? saga : null;
  frHeadElement.classList.toggle('hidden', !shown);
  if (!shown) {
    fill(frElement);
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const here = hereAt();
  const seen = shown.parts.filter((member, at) => isSeen(member, at === here)).length;
  const count = shown.asked ? `Seen ${seen} of ${shown.parts.length}` : '';
  const focused = strip === FRANCHISE;
  frTitleElement.textContent = focused ? shown.name : `Part of ${shown.name}`;
  frSubElement.textContent = focused
    ? [count, 'in release order'].filter(Boolean).join(' · ')
    : count;
  const place = document.createElement('b');
  place.textContent = String(index + 1);
  fill(frPosElement, place, ` of ${shown.parts.length}`);
  fill(frElement, ...shown.parts.map((member, at) => partNode(member, at, today)));
  const past = focused ? Math.max(0, index - PARTS_SHOWN + 1) : 0;
  frElement.style.setProperty('--fr-x', `${-past * PART_STEP}px`);
}

/* ---------- an actor, open in place ---------- */

/* Reopened from a title the actor's page led to: needs the roles and the TMDB
   ids, which arrive separately. */
function resumeActor(): void {
  const want = options.actor;
  if (!want || !cast.length || !castIds().length) return;
  options.actor = undefined;
  const at = cast.findIndex((role) => role.tag === want.name);
  if (at < 0) return;
  strip = CAST;
  index = at;
  render();
  void openPerson(want.credit);
}

function castIds(): CastId[] {
  return art.factsFor(item)?.castIds ?? [];
}

function refuse(why: string): void {
  debug(`person: ${why}`);
  toast(why);
}

async function openPerson(credit = 0): Promise<void> {
  const role = cast[index];
  const card = trackElement.children[index] as HTMLElement | undefined;
  if (!role?.tag || !card) return refuse('No name for this actor');
  const ids = castIds();
  if (!ids.length) {
    return refuse('Still reading the cast, try again in a moment');
  }
  const known = people.match(role.tag, ids);
  if (!known) return refuse(`No credits found for ${role.tag}`);
  const mine = generation;
  const wanted = index;
  let got: TmdbPerson;
  try {
    got = await people.person(known.id);
  } catch (error) {
    debug(`person: ${(error as Error).message}`);
    toast('Could not read their credits');
    return;
  }
  if (mine !== generation || strip !== CAST || index !== wanted) {
    debug(`person: ${role.tag} arrived after the page had moved on`);
    return;
  }
  const credits = people.newestFirst(got.credits);
  const panel = personView.build(got, role.tag, credits);
  opened = {
    panel,
    name: role.tag,
    credits,
    index: personView.step(credit, 0, credits.length),
    card,
  };
  personView.focus(panel, opened.index);
  card.style.setProperty('--face-x', `${-card.offsetLeft}px`);
  card.classList.add('open');
  put(castElement, panel.root);
  viewElement.classList.add('person');
  strip = PERSON;
  render();
}

function closePerson(): void {
  if (!opened) return;
  castElement.removeChild(opened.panel.root);
  opened.card.classList.remove('open');
  opened = null;
  viewElement.classList.remove('person');
  strip = CAST;
  render();
}

function personKey(code: number): void {
  if (!opened) return;
  const K = KEY;
  if (code === K.UP || isBack(code)) {
    closePerson();
  } else if (code === K.LEFT || code === K.RIGHT) {
    const delta = code === K.LEFT ? -1 : 1;
    opened.index = personView.step(opened.index, delta, opened.credits.length);
    personView.focus(opened.panel, opened.index);
  } else if (code === K.OK) {
    const credit = opened.credits[opened.index];
    if (credit)
      options.onOpenTitle?.(credit, {
        name: opened.name,
        credit: opened.index,
      });
  }
}

/* ---------- keys ---------- */

/* Hand a verdict to the caller, or say why there is nothing to hand over. A
   refusal is the long form on the message screen: this is the one moment the
   user has asked for the whole story. `at` is seconds to begin at, left out
   to pick up wherever the item says. Subtitles are the player's to choose. */
function start(chosenVerdict: Verdict | null | undefined, isExtra?: boolean, at?: number) {
  if (!chosenVerdict) {
    toast('Still checking that copy…');
    return;
  }
  if (!chosenVerdict.ok && !chosenVerdict.overridable) {
    const why = guard.refusal(item as PlexItem, chosenVerdict);
    message(why[0], why[1]);
    return;
  }
  if (options.onPlay && item) {
    options.onPlay(item, chosenVerdict, isExtra, null, at);
  }
}

/* Top to bottom: the buttons, the cast, the franchise, the trailers. */
function lanesShown(clipCount: number): number[] {
  const out = [0];
  if (cast.length) out.push(CAST);
  if (hasParts()) out.push(FRANCHISE);
  if (clipCount) out.push(EXTRAS);
  return out;
}

function laneSize(lane: number, clipCount: number): number {
  if (lane === 0) return actions().length;
  if (lane === EXTRAS) return clipCount;
  if (lane === FRANCHISE) return saga?.parts.length ?? 0;
  return cast.length;
}

/* OK on another film opens it, held or not; the open one has nothing to open. */
function openPart(): void {
  const member = saga?.parts[index];
  if (!member || index === hereAt()) return;
  options.onOpenTitle?.(member.film, { name: '', credit: 0 });
}

export function key(code: number): boolean {
  const K = KEY;
  if (menu.isOpen()) return menu.key(code);
  if (strip === PERSON) {
    personKey(code);
    return true;
  }
  if (code === KEY.YELLOW) {
    toast('Lists are coming');
    return true;
  }
  if (code === KEY.RED) {
    void toggleWatched();
    return true;
  }
  if (code === BLUE) {
    playTrailer();
    return true;
  }
  const shown = clips();
  const last = laneSize(strip, shown.length) - 1;

  if (code === K.LEFT && index > 0) {
    index--;
    render();
    return true;
  }
  if (code === K.RIGHT && index < last) {
    index++;
    render();
    return true;
  }
  if (code === K.DOWN || code === K.UP) {
    const lanes = lanesShown(shown.length);
    const next = lanes[lanes.indexOf(strip) + (code === K.DOWN ? 1 : -1)];
    if (next !== undefined) {
      strip = next;
      index = next === FRANCHISE ? Math.max(0, hereAt()) : 0;
      if (next === FRANCHISE) askFranchise();
      render();
    }
    return true;
  }
  if (code === K.OK) {
    const action = strip === 0 ? actions()[index] : null;
    if (action) action.run();
    else if (strip === CAST) void openPerson();
    else if (strip === FRANCHISE) openPart();
    else if (strip === EXTRAS) shown[index]?.run();
    return true;
  }
  if (isBack(code)) {
    close();
    return true;
  }
  return true; // this page swallows everything else
}

/* The film currently open, so the message screen knows to come back here
   rather than dropping to the rail. */
export function current(): PlexItem | null {
  return item;
}
