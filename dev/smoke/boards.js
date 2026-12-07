'use strict';
/* boards: each built page, in the state its board draws, set beside that board
   at 1920×1080 box by box. Anything the app draws that the board does not,
   anything the board draws that the app does not, and anything drawn somewhere
   else fails it — save the differences dev/boards/allowed.json names, each with
   its reason, and those PENDING holds for Stuart. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ALLOWED = require('../boards/allowed.json');
const SLACK = 4;

const buildLibrary = require('../library').build;

/* The rail is ready: its focused tile has a picture and the masthead a title. */
const RAIL =
  '!!document.querySelector("#rows .row.on .tile.on:not(.hidden) img") &&' +
  ' !!document.getElementById("mh-title").textContent';

/* One entry per board: how to bring the app to the state its title names, on h.page.
   Not here, and not to be added by mistake:
   - not built yet, each added by its own task: Kids* (096), Collections*, List, MenuLists (097),
     Profile*, ProfileSwitch, Settings (Profiles), Player* (player), ComboModal (yellow on Home
     says "Lists are coming").
   - looks never chosen: Home, HomeMenu, HomeOxblood, HomePine, Gradient, Grad*, Backdrop,
     ComboNavy, Main, Tiles*, and Discover, DiscoverFilter, DiscoverPeople, DiscoverSearch,
     DiscoverResults: the Discover page is gone, and search is the keyboard and the rail.
   - SeriesMany: overruled 2026-12-06, every season reads "Season N". */
const PAGES = [
  /* Home's full-screen backdrop (Stuart's call) and Combo's theme gradient are
     both a screen-sized picture here, so this cannot tell one from the other. */
  { name: 'Home', board: 'Combo.dc.html', go: home },
  { name: 'Home, the legend', board: 'ComboLegend.dc.html', go: home },
  { name: 'Home, the badge', board: 'ComboBadge.dc.html', go: home },
  {
    name: 'the menu',
    board: 'ComboMenu.dc.html',
    go: async (h) => {
      await home(h);
      await h.openMenu();
      await h.waitFor('document.getElementById("browse").classList.contains("menu")', 'the menu');
    },
  },
  { name: 'Movies', board: 'Movies.dc.html', go: (h) => tile(h, 'Movies', 0) },
  { name: 'Movies, Top 10', board: 'MoviesHot.dc.html', go: (h) => tile(h, 'Movies', 1) },
  { name: 'TV', board: 'TvTrending.dc.html', go: (h) => tile(h, 'TV', 0) },
  { name: 'TV, Top 10', board: 'TvNext.dc.html', go: (h) => tile(h, 'TV', 1) },
  { name: 'a film', board: 'MovieDetail.dc.html', go: saga },
  {
    name: 'a film, its franchise',
    board: 'MovieFranchise.dc.html',
    go: async (h) => {
      const undo = await saga(h);
      await h.press('ArrowDown', 2);
      await h.waitFor(
        'document.getElementById("dt-fr-sub").textContent.indexOf("Seen") === 0',
        'the franchise row',
      );
      return undo;
    },
  },
  {
    name: 'a film, its servers',
    board: 'MovieServer.dc.html',
    go: async (h) => {
      const undo = await saga(h);
      await h.openChooser('source');
      return undo;
    },
  },
  {
    name: 'a series',
    board: 'Series.dc.html',
    go: async (h) => {
      await h.openShowPage(resuming(h));
    },
  },
  {
    name: 'a series, its seasons',
    board: 'SeriesSeason.dc.html',
    go: async (h) => {
      await h.openShowPage(resuming(h));
      await h.press('ArrowUp');
      const seasons = await h.page.evaluate('document.querySelectorAll(".sh-season").length');
      await h.press('ArrowRight', seasons - 1);
    },
  },
  {
    name: 'a series, its recaps',
    board: 'SeriesRecap.dc.html',
    go: async (h) => {
      await h.openShowPage(resuming(h));
      await h.intoRecaps();
      await h.waitFor(
        '!document.querySelector(".sh-recap-modal").classList.contains("hidden")',
        'the recap picker',
      );
    },
  },
  {
    name: 'a series, its cast',
    board: 'SeriesCast.dc.html',
    go: async (h) => {
      await h.openShowPage(buildLibrary({ films: h.FILMS }).shows[0].title);
      await h.press('ArrowDown');
      await h.waitFor(
        'document.querySelectorAll("#sh-more .sh-more-card").length > 0 &&' +
          ' /^Also in /.test(document.getElementById("sh-summary").textContent)',
        'the cast',
        15000,
      );
    },
  },
  {
    name: 'a series, an actor',
    board: 'SeriesActor.dc.html',
    go: async (h) => {
      await h.openShowPage(buildLibrary({ films: h.FILMS }).shows[0].title);
      await h.press('ArrowDown');
      await h.press('Enter');
      await h.waitFor(
        'document.getElementById("show").classList.contains("person") &&' +
          ' !!document.querySelector(".sh-credit.on")',
        'the actor',
        15000,
      );
    },
  },
];

/* Differences seen and sent to Stuart, neither fixed nor allowed: shaped as
   allowed.json's entries, printed on every run and not failed on, until his
   answer moves each to allowed.json or to a fix task. */
const PENDING = [
  {
    board: 'ComboLegend.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'ComboLegend.dc.html',
    what: "ComboLegend moves Home's OK Resume / Add to list out of the masthead into a key column (OK Resume, Watchlist, Add to list, Mark watched, Search); the app follows Combo, which keeps them inline. Which board stands?",
    rect: [400, 410, 1260, 260],
    app: ['.mh-chip', '.mh-dot', 'span', '#mh-add'],
    count: 5,
  },
  {
    board: 'ComboBadge.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'ComboBadge.dc.html',
    what: 'ComboBadge draws no OK Resume / Add to list in the masthead; the app follows Combo, which does. Its + badge sits inside a poster, where this collector compares only text, so it is not checked. Which board stands?',
    rect: [400, 550, 400, 45],
    app: ['.mh-chip', '.mh-dot', 'span', '#mh-add'],
    count: 5,
  },
  {
    board: 'ComboMenu.dc.html',
    what: "the menu's tiles: the app's are Home, Movies, TV, Collections, Kids, Search, Settings, Servers, opening on Home; the board's are Movies, TV, Collections, Discover, Streaming, Kids, Search, Settings, with the third focused. Sizes and spacing match",
    rect: [90, 215, 1560, 230],
    app: ['.mb-tile.on', '.mb-tile', '.mb-label'],
    count: 6,
  },
  {
    board: 'ComboMenu.dc.html',
    what: "a tenth poster peeks in at the right edge under the menu; the board's row stops at eight (data)",
    rect: [1900, 770, 20, 275],
    app: ['img'],
    count: 1,
  },
  {
    board: 'Movies.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'Movies.dc.html',
    what: "the masthead's line: the mock gives this film no service, so there is no logo or name and the meta, OK Details and Add to list sit left of the board's (data)",
    rect: [90, 305, 900, 55],
    app: ['.mh-chip', '.mh-dot', '#mh-meta', 'span', '#mh-add'],
    count: 6,
  },
  {
    board: 'Movies.dc.html',
    what: 'the row heading: the board has a trending icon before "Trending this week" and the app none; its sub-line ("Updated daily") is drawn by ::after, which this collector cannot see',
    rect: [90, 515, 500, 50],
    app: ['.row-label'],
    count: 1,
  },
  {
    board: 'Movies.dc.html',
    what: "a ninth poster peeks in at the right edge; the board's row stops at seven (data: the mock's row is longer)",
    rect: [1850, 615, 70, 275],
    app: ['img'],
    count: 1,
  },
  {
    board: 'Movies.dc.html',
    what: "poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)",
    rect: [100, 815, 1500, 60],
    app: [],
    count: 0,
  },
  {
    board: 'Movies.dc.html',
    what: "the next row's sub-line is drawn by .row-label::after, which this collector cannot see",
    rect: [280, 925, 350, 45],
    app: [],
    count: 0,
  },
  {
    board: 'MoviesHot.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'MoviesHot.dc.html',
    what: "the masthead's line: the mock gives this film no service, so there is no logo or name and the meta, OK Details and Add to list sit left of the board's (data)",
    rect: [90, 305, 900, 55],
    app: ['.mh-chip', '.mh-dot', '#mh-meta', 'span', '#mh-add'],
    count: 6,
  },
  {
    board: 'MoviesHot.dc.html',
    what: `the row heading's sub-line ("Most watched in your region") is drawn by ::after, which this collector cannot see`,
    rect: [280, 515, 350, 45],
    app: [],
    count: 0,
  },
  {
    board: 'MoviesHot.dc.html',
    what: "poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)",
    rect: [250, 815, 1620, 60],
    app: [],
    count: 0,
  },
  {
    board: 'MoviesHot.dc.html',
    what: "the next row's sub-line is drawn by .row-label::after, which this collector cannot see",
    rect: [580, 925, 220, 45],
    app: [],
    count: 0,
  },
  {
    board: 'TvTrending.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'TvTrending.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 305, 56, 56],
    app: ['#mh-logo-img'],
    count: 1,
  },
  {
    board: 'TvTrending.dc.html',
    what: 'the row heading: the board has a trending icon before "Trending this week" and the app none; its sub-line ("Updated daily") is drawn by ::after, which this collector cannot see',
    rect: [90, 515, 500, 50],
    app: ['.row-label'],
    count: 1,
  },
  {
    board: 'TvTrending.dc.html',
    what: "a ninth poster peeks in at the right edge; the board's row stops at seven (data: the mock's row is longer)",
    rect: [1850, 615, 70, 275],
    app: ['img'],
    count: 1,
  },
  {
    board: 'TvTrending.dc.html',
    what: "poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)",
    rect: [100, 815, 1500, 60],
    app: [],
    count: 0,
  },
  {
    board: 'TvTrending.dc.html',
    what: "the next row's sub-line is drawn by .row-label::after, which this collector cannot see",
    rect: [280, 925, 350, 45],
    app: [],
    count: 0,
  },
  {
    board: 'TvNext.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'TvNext.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 305, 56, 56],
    app: ['#mh-logo-img'],
    count: 1,
  },
  {
    board: 'TvNext.dc.html',
    what: `"Not on server" under the meta: the mock's top show is on neither server, the board's is (data)`,
    rect: [90, 410, 170, 45],
    app: ['#mh-avail'],
    count: 1,
  },
  {
    board: 'TvNext.dc.html',
    what: `the row heading's sub-line ("Most watched in your region") is drawn by ::after, which this collector cannot see`,
    rect: [280, 515, 350, 45],
    app: [],
    count: 0,
  },
  {
    board: 'TvNext.dc.html',
    what: "poster titles: the board writes each title on its poster; the app's TMDB rows draw none (a real poster carries its own)",
    rect: [250, 815, 1620, 60],
    app: [],
    count: 0,
  },
  {
    board: 'TvNext.dc.html',
    what: "the row below, Your next episodes: its sub-line is ::after, unseen here, and the mock's row has six posters where the board's runs off the edge (data)",
    rect: [370, 925, 1550, 160],
    app: [],
    count: 0,
  },
  {
    board: 'MovieDetail.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'MovieDetail.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#dt-logo-img'],
    count: 1,
  },
  {
    board: 'MovieDetail.dc.html',
    what: "the Resume button: the board's 32px play icon shrinks to about 10px, because its content is wider than the 248px button, so its label sits 13px left of the app's, which keeps the icon whole. Is the shrunken icon the design?",
    rect: [140, 485, 200, 45],
    app: ['.dt-act-label', '.dt-act-sub'],
    count: 2,
  },
  {
    board: 'MovieDetail.dc.html',
    what: "the cast faces: the mock has photos where the board draws initials, the first face is a flat fill where the board's is a gradient, the names are the mock's and an eighth face peeks in (data, and the gradient)",
    rect: [100, 640, 1820, 190],
    app: ['.dt-actor-blank', 'img', '.dt-actor-name'],
    count: 4,
  },
  {
    board: 'MovieDetail.dc.html',
    what: 'the dimmed franchise heading: the board says "Seen 2 of 5" before the row is reached; the app asks the servers only once it is, so the line is empty',
    rect: [430, 900, 140, 40],
    app: [],
    count: 0,
  },
  {
    board: 'MovieFranchise.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'MovieFranchise.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#dt-logo-img'],
    count: 1,
  },
  {
    board: 'MovieServer.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'MovieServer.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#dt-logo-img'],
    count: 1,
  },
  {
    board: 'MovieServer.dc.html',
    what: "behind the picker, the Resume label as on MovieDetail (the board's icon shrinks)",
    rect: [140, 485, 200, 45],
    app: ['.dt-act-label', '.dt-act-sub'],
    count: 2,
  },
  {
    board: 'MovieServer.dc.html',
    what: 'behind the picker the app hides the Source and Audio buttons; the board keeps all four',
    rect: [460, 475, 165, 65],
    app: [],
    count: 0,
  },
  {
    board: 'MovieServer.dc.html',
    what: "the cast faces: the mock has photos where the board draws initials, the first face is a flat fill where the board's is a gradient, the names are the mock's and an eighth face peeks in (data, and the gradient)",
    rect: [100, 640, 1820, 190],
    app: ['.dt-actor-blank', 'img', '.dt-actor-name'],
    count: 4,
  },
  {
    board: 'MovieServer.dc.html',
    what: "the picker: the mock's Saga film is on one server, the board's on three, so the panel is 200px shorter and its footer (OK Select, Back Close) sits under the one row (data)",
    rect: [455, 225, 1010, 575],
    app: ['#dt-menu', '.pick-key', '.pick-cap'],
    count: 5,
  },
  {
    board: 'Series.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'Series.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#sh-logo-img'],
    count: 1,
  },
  {
    board: 'Series.dc.html',
    what: "the season bar: the mock's show has four seasons and resumes in Season 1, the board's three and Season 2, so the current season, its underline and the arrows differ (data)",
    rect: [90, 515, 720, 70],
    app: ['.sh-season.cur', '.sh-season'],
    count: 4,
  },
  {
    board: 'Series.dc.html',
    what: "the episode strip: the mock resumes episode 3, the board episode 4, so the larger focused card is a place earlier and the titles under it are the mock's (data)",
    rect: [915, 585, 1005, 330],
    app: ['.sh-ep-still', '.sh-ep-num', '.sh-ep-title', '.sh-ep-sub'],
    count: 8,
  },
  {
    board: 'Series.dc.html',
    what: "the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)",
    rect: [90, 960, 1690, 120],
    app: ['.sh-actor-face'],
    count: 1,
  },
  {
    board: 'SeriesSeason.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'SeriesSeason.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#sh-logo-img'],
    count: 1,
  },
  {
    board: 'SeriesSeason.dc.html',
    what: "the season bar: the mock's show has four seasons, the board's three, so the last is Season 4 and the right arrow sits a season further on (data)",
    rect: [500, 515, 440, 70],
    app: ['.sh-season.cur.on', 'svg', '.sh-season'],
    count: 4,
  },
  {
    board: 'SeriesSeason.dc.html',
    what: "the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)",
    rect: [90, 960, 1690, 120],
    app: ['.sh-actor-face'],
    count: 1,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#sh-logo-img'],
    count: 1,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: "the season bar: the mock's show has four seasons and resumes in Season 1, the board's three and Season 2, so the current season, its underline and the arrows differ (data)",
    rect: [90, 515, 720, 70],
    app: ['.sh-season.cur', '.sh-season'],
    count: 4,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: "the episode strip: the mock resumes episode 3, the board episode 4, so the larger focused card is a place earlier and the titles under it are the mock's (data)",
    rect: [915, 585, 1005, 330],
    app: ['.sh-ep-still', '.sh-ep-num', '.sh-ep-title', '.sh-ep-sub', '.sh-recap-channel'],
    count: 10,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: "the cast peek: the mock's faces are flat fills with photos, the board's gradients with initials (data, and the gradient)",
    rect: [90, 960, 1690, 120],
    app: ['.sh-actor-face'],
    count: 1,
  },
  {
    board: 'SeriesRecap.dc.html',
    what: "the recap picker: the mock's show has four seasons, so the panel lists four and is 184px taller, and its caption and keys sit lower; the board's focuses Season 2, the mock's Season 1 (data)",
    rect: [575, 225, 770, 720],
    app: ['.sh-recap-box', '.sh-recap-label', '.sh-recap-caption', '.sh-recap-pill', 'span'],
    count: 8,
  },
  {
    board: 'SeriesCast.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'SeriesCast.dc.html',
    what: "the actor's part and line: the mock's (data)",
    rect: [90, 290, 860, 100],
    app: ['#sh-meta', '#sh-summary'],
    count: 2,
  },
  {
    board: 'SeriesCast.dc.html',
    what: 'the count, "1 of 12": the app sets the total in its own span and the mock has four actors (data, and how it is split)',
    rect: [1700, 525, 130, 45],
    app: ['#sh-pane-count', '#sh-pane-at', '#sh-pane-of'],
    count: 3,
  },
  {
    board: 'SeriesCast.dc.html',
    what: "the cast: the mock has four actors, the first a flat fill where the board's faces are gradients with initials (data, and the gradient)",
    rect: [95, 590, 1830, 280],
    app: ['.sh-actor-face'],
    count: 1,
  },
  {
    board: 'SeriesActor.dc.html',
    what: 'the tab bar: Discover is gone, so every label moves. Combo has this in allowed.json (095); the same answer is wanted here',
    rect: [540, 50, 840, 60],
    app: ['.tab.on', '.tab'],
    count: 6,
  },
  {
    board: 'SeriesActor.dc.html',
    what: "the service badge: the app draws the service's logo picture, the board a placeholder glyph on a tile (data)",
    rect: [90, 290, 56, 56],
    app: ['#sh-logo-img'],
    count: 1,
  },
  {
    board: 'SeriesActor.dc.html',
    what: `the pill after the meta: the board says "On your server", the app nothing (the mock's credit is not on a server)`,
    rect: [510, 295, 210, 45],
    app: [],
    count: 0,
  },
  {
    board: 'SeriesActor.dc.html',
    what: 'the count, "1 of 38": the app sets the total in its own span and the mock has sixteen credits (data, and how it is split)',
    rect: [1700, 525, 130, 45],
    app: ['#sh-pane-count', '#sh-pane-at', '#sh-pane-of'],
    count: 3,
  },
  {
    board: 'SeriesActor.dc.html',
    what: "the actor's face: a flat fill where the board's is a gradient",
    rect: [95, 590, 200, 200],
    app: ['.sh-actor-face'],
    count: 1,
  },
  {
    board: 'SeriesActor.dc.html',
    what: "the credits: the mock has no posters, so each is a flat fill under a shade where the board's are pictures; its years, TV and Not on server badges and the peeking ninth are the mock's (data)",
    rect: [345, 585, 1580, 360],
    app: [
      '.sh-credit-poster',
      '.sh-credit-shade',
      '.sh-credit-tv',
      '.sh-credit-off',
      '.sh-credit-year',
      '.sh-credit-title',
    ],
    count: 25,
  },
];

async function home(h) {
  await h.goHome();
  await h.waitFor(RAIL, 'Home');
}

/* A page off the menu, with its row'th row focused. */
async function tile(h, label, row) {
  await h.topRow();
  await h.openMenu();
  for (let i = 0; i < 12; i++) {
    // eslint-disable-next-line no-await-in-loop -- one key at a time
    const on = await h.page.evaluate('document.querySelector("#menubar .mb-tile.on").textContent');
    if (on === label) break;
    // eslint-disable-next-line no-await-in-loop -- one key at a time
    await h.press('ArrowRight');
  }
  await h.press('ArrowDown');
  await h.waitFor(
    `document.querySelector("#tab-list .tab.on").textContent === ${JSON.stringify(label)} &&` +
      ` document.querySelectorAll("#rows .row").length > ${row + 1} && ${RAIL}`,
    label,
    20000,
  );
  await h.press('ArrowDown', row);
  await h.waitFor(RAIL, `${label}, row ${row}`);
}

/* The film page of the mock's Saltwater Saga film, the one detail.js reaches
   its franchise row from, part-watched as the boards have it, with the two
   before it seen. Resolves to what takes that back. */
async function saga(h) {
  const lib = buildLibrary({ films: h.FILMS });
  const seen = [lib.films[2].title, lib.films[4].title];
  const here = lib.films[3].title;
  async function mark(route) {
    const response = await route.fetch();
    const body = await response.json();
    for (const hub of (body.MediaContainer || {}).Hub || []) {
      for (const m of hub.Metadata || []) {
        if (seen.indexOf(m.title) >= 0) m.viewCount = 1;
        if (m.title === here) m.viewOffset = Math.floor(m.duration * 0.57);
      }
    }
    await route.fulfill({ response, json: body });
  }
  await h.page.route(/\/hubs\/search/, mark);
  await h.openTitle(here);
  return () => h.page.unroute(/\/hubs\/search/, mark);
}

/* Main's first show sits on its deck part-watched, as show.js's resume state has it. */
function resuming(h) {
  const lib = buildLibrary({ films: h.FILMS });
  return lib.shows[lib.servers[0].items['3'][0]._show].title;
}

/* Page-side. The visible leaf boxes, of three kinds: text, picture (an img, an
   svg, any background image) and fill (a solid background or a border). With
   `words` — the board's text boxes — each text the app draws where the board
   has one is first given the board's words, so what follows a title is placed
   after the same title. */
function boxes(words) {
  const alpha = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return 0;
    const p = m[1].split(',');
    return p.length < 4 ? 1 : parseFloat(p[3]);
  };
  const up = (e) => e.parentElement || (e.parentNode && e.parentNode.host) || null;
  const near = (a, b) => Math.abs(a - b) <= 4;
  const name = (el) => {
    if (el.id) return '#' + el.id;
    const c = typeof el.className === 'string' ? el.className.trim() : '';
    return c ? '.' + c.split(/\s+/).join('.') : el.tagName.toLowerCase();
  };
  /* What is left of r once every overflow-clipping ancestor and the screen have cut it. */
  const clip = (el, r) => {
    let [l, t, rt, b] = [r.left, r.top, r.right, r.bottom];
    let o = 1;
    for (let e = el; e; e = up(e)) {
      const s = getComputedStyle(e);
      o *= parseFloat(s.opacity);
      if (e !== el && s.overflow !== 'visible') {
        const c = e.getBoundingClientRect();
        [l, t, rt, b] = [
          Math.max(l, c.left),
          Math.max(t, c.top),
          Math.min(rt, c.right),
          Math.min(b, c.bottom),
        ];
      }
    }
    [l, t, rt, b] = [
      Math.max(l, 0),
      Math.max(t, 0),
      Math.min(rt, innerWidth),
      Math.min(b, innerHeight),
    ];
    return o < 0.05 || rt - l < 1 || b - t < 1 ? null : [l, t, rt - l, b - t].map(Math.round);
  };
  const elements = [];
  const texts = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el.ownerSVGElement || getComputedStyle(el).visibility === 'hidden') continue;
      /* dev/shim.js's corner marker: the harness, never packaged. */
      if (el.parentNode === document.body && el.textContent === 'DEV · ? for keys') continue;
      elements.push(el);
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.textContent.trim()) texts.push({ el, n });
      }
    }
  };
  walk(document);
  /* A text's lines, less any its own overflow hides: a clamped synopsis is the lines it shows. */
  const textBox = (t) => {
    /* The words only: a space either side is no part of what is drawn. */
    const v = t.n.textContent;
    const range = document.createRange();
    range.setStart(t.n, v.search(/\S/));
    range.setEnd(t.n, v.replace(/\s+$/, '').length);
    const own = t.el.getBoundingClientRect();
    const cut = getComputedStyle(t.el).overflow !== 'visible';
    const lines = Array.prototype.filter.call(
      range.getClientRects(),
      (l) => !cut || (l.top + l.bottom) / 2 <= own.bottom,
    );
    if (!lines.length) return null;
    return clip(t.el, {
      left: Math.min.apply(
        null,
        lines.map((l) => l.left),
      ),
      top: Math.min.apply(
        null,
        lines.map((l) => l.top),
      ),
      right: Math.max.apply(
        null,
        lines.map((l) => l.right),
      ),
      bottom: Math.max.apply(
        null,
        lines.map((l) => l.bottom),
      ),
    });
  };
  /* Given back before this returns, so the app never draws the board's words. */
  const own = [];
  if (words) {
    const before = texts.map(textBox).filter(Boolean);
    /* Not a board text the app draws as several, as "1 of 12" is three: each would take all its words. */
    const one = (w) =>
      before.filter(
        (b) =>
          near(b[1], w.rect[1]) &&
          b[0] >= w.rect[0] - 4 &&
          b[0] + b[2] <= w.rect[0] + w.rect[2] + 4,
      ).length < 2;
    for (const t of texts) {
      const r = textBox(t);
      if (!r) continue;
      const v = t.n.textContent;
      const level = (w) =>
        (near(w.rect[1], r[1]) || near(w.rect[1] + w.rect[3], r[1] + r[3])) && one(w);
      const same =
        words.find((w) => level(w) && near(w.rect[0], r[0])) ||
        words.find((w) => level(w) && near(w.rect[0] + w.rect[2], r[0] + r[2])) ||
        words.find((w) => level(w) && near(w.rect[0] + w.rect[2] / 2, r[0] + r[2] / 2));
      if (same) {
        own.push([t.n, v]);
        t.n.textContent = v.replace(v.trim(), same.text);
      }
    }
  }
  const raw = [];
  for (const el of elements) {
    const s = getComputedStyle(el);
    const border = ['Top', 'Right', 'Bottom', 'Left'].some(
      (side) =>
        parseFloat(s[`border${side}Width`]) > 0 &&
        s[`border${side}Style`] !== 'none' &&
        alpha(s[`border${side}Color`]) > 0,
    );
    let kind = null;
    if (el.tagName === 'IMG' || el.tagName.toLowerCase() === 'svg' || s.backgroundImage !== 'none')
      kind = 'picture';
    else if (alpha(s.backgroundColor) > 0 || border) kind = 'fill';
    const rect = kind && clip(el, el.getBoundingClientRect());
    if (rect) raw.push({ kind, rect, label: name(el), el });
  }
  for (const t of texts) {
    const rect = textBox(t);
    if (rect)
      raw.push({ kind: 'text', rect, label: name(t.el), text: t.n.textContent.trim(), el: t.el });
  }
  const inside = (a, b) =>
    a.rect[0] >= b.rect[0] - 1 &&
    a.rect[1] >= b.rect[1] - 1 &&
    a.rect[0] + a.rect[2] <= b.rect[0] + b.rect[2] + 1 &&
    a.rect[1] + a.rect[3] <= b.rect[1] + b.rect[3] + 1;
  const screen = (b) => b.rect[2] * b.rect[3] >= innerWidth * innerHeight;
  /* A fill the size of a picture, the screen's included, is the ground under
     it and never seen. What is screen-sized, and the app's glows in #bg, are one
     backdrop: the board draws its glows inside one gradient, so where either
     side's fall cannot be compared. */
  const ground = (b) =>
    b.kind === 'fill' &&
    raw.some((f) => f !== b && f.kind === 'picture' && inside(b, f) && inside(f, b));
  /* Inside a smaller picture, and in its tile, only text counts, on both sides:
     the board's boxes there are its placeholder art, so an icon on a button, a
     badge or a progress bar on a poster has nothing on the board to be compared
     with. In its tile, or a glow behind the whole page would count as one. */
  const art = (b) =>
    raw.some(
      (p) =>
        p !== b &&
        p.kind === 'picture' &&
        !screen(p) &&
        inside(b, p) &&
        !inside(p, b) &&
        up(p.el).contains(b.el),
    );
  const kept = [];
  let backdrop = false;
  for (const b of raw) {
    if (b.kind === 'text') kept.push(b);
    else if (ground(b) || art(b)) continue;
    else if (!screen(b) && !b.el.closest('#bg')) kept.push(b);
    else if (!backdrop) {
      backdrop = true;
      kept.push({ kind: 'picture', rect: [0, 0, innerWidth, innerHeight], label: b.label });
    }
  }
  for (const [n, text] of own) n.textContent = text;
  return kept.map(({ kind, rect, label, text }) => ({ kind, rect, label, text }));
}

function fits(a, b) {
  if (a.kind !== b.kind) return false;
  /* A continuation's text has its own words, not the board's, so its width is its own. */
  return a.rect.every(
    (v, i) => (a.continued && a.kind === 'text' && i === 2) || Math.abs(v - b.rect[i]) <= SLACK,
  );
}

function overlap(a, b) {
  const w = Math.min(a.rect[0] + a.rect[2], b.rect[0] + b.rect[2]) - Math.max(a.rect[0], b.rect[0]);
  const hh =
    Math.min(a.rect[1] + a.rect[3], b.rect[1] + b.rect[3]) - Math.max(a.rect[1], b.rect[1]);
  if (w <= 0 || hh <= 0) return 0;
  return (w * hh) / Math.max(a.rect[2] * a.rect[3], b.rect[2] * b.rect[3]);
}

/* A board draws a sample of a list. A picture one stride past the last of a
   run of equal pictures continues the run, and it and what is inside it are
   matched as if they were that last one. One stride, because the next is off
   the screen. */
function continuation(box, board) {
  const run = board
    .filter(
      (b) =>
        b.kind === 'picture' &&
        Math.abs(b.rect[1] - box.rect[1]) <= SLACK &&
        Math.abs(b.rect[3] - box.rect[3]) <= SLACK &&
        Math.abs(b.rect[2] - box.rect[2]) <= SLACK,
    )
    .map((b) => b.rect[0])
    .sort((x, y) => x - y);
  if (run.length < 3) return 0;
  const stride = run[1] - run[0];
  for (let i = 2; i < run.length; i++) if (run[i] - run[i - 1] !== stride) return 0;
  const last = run[run.length - 1];
  return Math.abs(box.rect[0] - last - stride) <= SLACK ? stride : 0;
}

/* The entry of `list` that excuses the box: the board's inside its rect, and
   the app's inside it with one of its labels, no more of them than its count. */
function excuser(page, list) {
  const used = new Map();
  return function (box, side) {
    const entry = list.find(
      (a) =>
        a.board === page.board &&
        box.rect[0] >= a.rect[0] &&
        box.rect[1] >= a.rect[1] &&
        box.rect[0] + box.rect[2] <= a.rect[0] + a.rect[2] &&
        box.rect[1] + box.rect[3] <= a.rect[1] + a.rect[3] &&
        (side === 'board' || a.app.indexOf(box.label) >= 0),
    );
    if (!entry || side === 'board') return entry;
    used.set(entry, (used.get(entry) || 0) + 1);
    return used.get(entry) <= entry.count ? entry : null;
  };
}

/* Every difference between the app's boxes and the board's, as lines to print. */
function compare(app, board, page) {
  const shifted = app.map(function (a) {
    if (board.some((b) => fits(a, b))) return a;
    const frame = app.find(
      (p) =>
        p.kind === 'picture' &&
        continuation(p, board) &&
        a.rect[0] >= p.rect[0] - 1 &&
        a.rect[1] >= p.rect[1] - 1 &&
        a.rect[0] + a.rect[2] <= p.rect[0] + p.rect[2] + 1 &&
        a.rect[1] + a.rect[3] <= p.rect[1] + p.rect[3] + 1,
    );
    if (!frame) return a;
    const dx = continuation(frame, board);
    const rect = [a.rect[0] - dx, a.rect[1], a.rect[2], a.rect[3]];
    /* The run's last picture is whole; its continuation may be cut by the screen's edge. */
    if (a === frame)
      rect[2] = board.find(
        (b) =>
          b.kind === 'picture' && b.rect[0] === rect[0] && Math.abs(b.rect[1] - rect[1]) <= SLACK,
      ).rect[2];
    return Object.assign({}, a, { rect, continued: true });
  });
  const show = (b) =>
    `${b.kind} ${b.label}${b.text ? ` "${b.text}"` : ''} at [${b.rect.join(', ')}]`;
  const allowed = excuser(page, ALLOWED);
  const pending = excuser(page, PENDING);
  const waiting = new Map();
  const hold = (entry, line) => waiting.set(entry, (waiting.get(entry) || []).concat(line));
  /* One to one: a board box answers for one app box, so a duplicate is extra. */
  const unmatched = board.slice();
  const extra = [];
  for (const a of shifted) {
    const i = unmatched.findIndex((b) => fits(a, b));
    /* A continuation repeats the run's last picture, which answers for its own as well. */
    if (a.continued ? board.some((b) => fits(a, b)) : i >= 0) {
      if (!a.continued) unmatched.splice(i, 1);
    } else if (!allowed(a, 'app')) {
      const entry = pending(a, 'app');
      if (entry) hold(entry, `extra: app ${show(a)}`);
      else extra.push(a);
    }
  }
  const missing = [];
  for (const b of unmatched) {
    if (allowed(b, 'board')) continue;
    const entry = pending(b, 'board');
    if (entry) hold(entry, `missing: board ${show(b)}`);
    else missing.push(b);
  }
  const lines = [];
  for (const a of extra) {
    const near = missing.find((b) => b.kind === a.kind && overlap(a, b) > 0.3);
    if (near) {
      lines.push(`misplaced: app ${show(a)}, board ${show(near)}`);
      missing.splice(missing.indexOf(near), 1);
    } else lines.push(`extra: app ${show(a)}`);
  }
  for (const b of missing) lines.push(`missing: board ${show(b)}`);
  return { lines, waiting };
}

module.exports = function (h) {
  const { step, page } = h;
  const origin = new URL(page.url()).origin;

  const faces = fs
    .readFileSync(path.join(__dirname, '../../css/base.css'), 'utf8')
    .match(/@font-face\s*\{[^}]*\}/g)
    .join('\n')
    .replace(/url\("fonts\//g, `url("${origin}/css/fonts/`);

  /* The board's runtime fetches React from unpkg and its type from Google.
     The type is the app's own files, so the two are set in the same faces;
     React is fetched once and kept. */
  async function openBoard(design) {
    const board = await page.context().newPage();
    const cache = path.join(os.tmpdir(), 'reflex-boards');
    await board.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.fulfill({ contentType: 'text/css', body: faces }),
    );
    await board.route(/^https:\/\/unpkg\.com\//, async (route) => {
      const file = path.join(cache, encodeURIComponent(route.request().url()));
      if (!fs.existsSync(file)) {
        const got = await route.fetch();
        if (!got.ok()) throw new Error(`${route.request().url()} answered ${got.status()}`);
        fs.mkdirSync(cache, { recursive: true });
        fs.writeFileSync(file, await got.body());
      }
      await route.fulfill({
        path: file,
        contentType: 'text/javascript',
        headers: { 'access-control-allow-origin': '*' },
      });
    });
    await board.goto(`${origin}/designs/v2/${design}`);
    await board.waitForFunction(
      '!!window.__dcRegistry && document.body.innerText.trim().length > 0 &&' +
        ' document.body.innerText.indexOf("{{") < 0',
      null,
      { timeout: 30000 },
    );
    await board.evaluate('document.fonts.ready');
    await board.waitForTimeout(500);
    return board;
  }

  const kinds = (list) =>
    ['text', 'picture', 'fill'].map((k) => list.filter((b) => b.kind === k).length).join('/');

  return PAGES.reduce(function (p, want) {
    return p.then(function () {
      return step(
        `${want.name} matches ${want.board}: nothing extra, missing or moved`,
        async function () {
          const board = await openBoard(want.board);
          const drawn = await board.evaluate(boxes);
          await board.close();
          const undo = await want.go(h);
          await page.evaluate('document.fonts.ready');
          await h.waitFor(
            'document.getElementById("toast").classList.contains("hidden")',
            'no toast',
          );
          /* The hero fades and the rail settles; what is measured is where they come to rest. */
          await page.waitForTimeout(1500);
          await h.shot(`board-${want.board.replace('.dc.html', '')}`);
          const words = drawn.filter((b) => b.kind === 'text');
          const got = await page.evaluate(boxes, words);
          if (undo) await undo();
          await h.backToLibrary();

          console.log(
            `        ${want.board}: ${drawn.length} boxes (text/picture/fill ${kinds(drawn)});` +
              ` the app: ${got.length} (${kinds(got)})`,
          );
          if (drawn.length < 20 || words.length < 10)
            throw new Error(`the board yielded only ${drawn.length} boxes`);
          if (got.length < 20) throw new Error(`the app yielded only ${got.length} boxes`);
          const { lines, waiting } = compare(got, drawn, want);
          for (const [entry, held] of waiting) {
            console.log(`        pending: ${entry.what}\n          ${held.join('\n          ')}`);
          }
          /* Said, not failed: what the rail holds depends on the areas run before this one. */
          for (const entry of PENDING) {
            if (entry.board === want.board && !waiting.has(entry))
              console.log(`        pending, but nothing differs there now: ${entry.what}`);
          }
          if (lines.length) {
            throw new Error(`${lines.length} differences:\n        ${lines.join('\n        ')}`);
          }
        },
      );
    });
  }, h.ready());
};
