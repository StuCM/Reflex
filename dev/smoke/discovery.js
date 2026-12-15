'use strict';
/* Home: Discover's rows folded into it (095). Its rows in Stuart's order from
   src/pages/home.json, the Combo hero over one tray, New trailers as 16:9
   cards that play, and TMDB titles asking the servers only when one is
   actually rested on or opened. */
module.exports = function (h) {
  const makeShow = require('../library').makeShow;
  const {
    shot,
    press,
    waitFor,
    step,
    backToLibrary,
    page,
    pictures,
    actionRow,
    trailerLengths,
    hasFixture,
  } = h;

  /* A trailer comes from plex.tv's trailer service and never from a media
     server; the mock serves the one under /__plextv and the others under
     /__plex/ and /__plex2/. */
  const serverAsks = [];
  const trailerAsks = [];
  page.on('request', function (r) {
    if (/\/__plex2?\//.test(r.url())) serverAsks.push(r.url());
    if (/\/__plextv\/library\//.test(r.url())) trailerAsks.push(r.url());
  });

  /* Every title any server was searched for. This is the cost the TMDB rows
     exist to avoid: one per title you stop on, and never one per title drawn.
     Counted by title — a title costs one search per server, two here. The
     control is the step that asserts exactly one after resting on a tile. */
  const guids = [];
  page.on('request', function (r) {
    const query = r.url().match(/\/hubs\/search\?(.*)$/);
    if (!query) return;
    const term = /(?:^|&)query=([^&]+)/.exec(query[1]);
    if (term) guids.push(decodeURIComponent(term[1]));
  });

  /* Every page of Trending TMDB was asked for, off the wire — the control for
     the paging step is that this collector is not empty. */
  const trendingPages = [];
  /* In cinemas now, as asked of TMDB: the region is the point. */
  const cinemaCalls = [];
  page.on('request', function (r) {
    const m = /\/trending\/movie\/week\?(.*)$/.exec(r.url());
    const n = m && /(?:^|&)page=(\d+)/.exec(m[1]);
    if (n) trendingPages.push(Number(n[1]));
    if (/\/__tmdb\/movie\/now_playing\?/.test(r.url())) cinemaCalls.push(r.url());
  });

  function asked(n) {
    return trendingPages.filter(function (p) {
      return p === n;
    }).length;
  }

  function titlesAsked(from) {
    const seen = [];
    guids.slice(from).forEach(function (g) {
      if (seen.indexOf(g) < 0) seen.push(g);
    });
    return seen;
  }

  /* Every Plex metadata read: an unheld page must make none, and the held
     film's page is the control that this collector sees them at all. */
  const metadataReads = [];
  page.on('request', function (r) {
    if (/\/__plex2?\/library\/metadata\//.test(r.url())) metadataReads.push(r.url());
  });

  /* src/pages/home.json, in order. */
  const ORDER = [
    'watching',
    'next',
    'top10',
    'trailers',
    'cinemas',
    'trending',
    'trending-tv',
    'recent',
  ];

  /* A page held under two minutes comes back without asking; this ages it. */
  const AGE_PAGES =
    'window.__realNow = window.__realNow || Date.now;' +
    'window.__skew = (window.__skew || 0) + 180000;' +
    'Date.now = function () { return window.__realNow.call(Date) + window.__skew; };';

  function focusedRow() {
    return page.evaluate(function () {
      const row = document.querySelector('#rows .row.on');
      return row ? row.getAttribute('data-row') : null;
    });
  }

  /* The focused tile's item, as the rail holds it. */
  function focusedItem() {
    return page.evaluate(function () {
      const tile = document.querySelector('#rows .row.on .tile.on');
      const item = tile && tile._item;
      return item
        ? { title: item.title, availability: item._availability || '', type: item.type }
        : null;
    });
  }

  /* Down the page from wherever the focus is to the row with this id. */
  async function toRow(id) {
    const want = ORDER.indexOf(id);
    if (want < 0) throw new Error('no Home row ' + id);
    const at = ORDER.indexOf(await focusedRow());
    await press(want > at ? 'ArrowDown' : 'ArrowUp', Math.abs(want - at));
    await waitFor(
      'document.querySelector("#rows .row.on").getAttribute("data-row") === ' + JSON.stringify(id),
      'the ' + id + ' row',
    );
  }

  /* Long enough that every debounced lookup the page was going to make has been
     made — the assertions are about what did NOT happen, so they have to be
     asked after the app has had every chance to do it. */
  function settle() {
    return page.waitForTimeout(1500);
  }

  /* OK on a title neither server holds: its TMDB page, no Play, a Trailer that
     plays Plex's in the player, and nothing asked of a media server. Leaves the
     rail focused. */
  async function unheldPage(title) {
    await settle();
    const reads = metadataReads.length;
    await page.keyboard.press('Enter');
    await waitFor(
      '!document.getElementById("detail").classList.contains("hidden") &&' +
        ' document.getElementById("dt-title").textContent.trim() === ' +
        JSON.stringify(title) +
        ' && document.getElementById("dt-pill").textContent' +
        '.indexOf("Not available on the server") >= 0' +
        ' && document.getElementById("dt-summary").textContent' +
        '.indexOf("TMDB overview for") >= 0' +
        ' && !!document.querySelector("#dt-actions [data-act=trailer]")',
      'the page for ' + title + ' with its TMDB overview and trailer',
      20000,
    );
    const row = await actionRow();
    if (
      row.some(function (a) {
        return a.act === 'play';
      })
    ) {
      throw new Error('a title nobody holds has a Play button');
    }
    /* TMDB's trailers need no copy, so an unheld title has them too. */
    await waitFor(
      'Array.prototype.map.call(document.querySelectorAll("#dt-extras .dt-extra"),' +
        ' function (e) { return e.textContent; }).join("|") === "Official Trailer|Teaser"',
      "the unheld title's TMDB trailer and teaser",
    );
    await page.keyboard.press('Enter');
    await waitFor(
      '/\\/__plextv\\/library\\/parts\\/\\w+-2\\/file\\.mp4\\?/.test(' +
        'document.getElementById("video").getAttribute("src"))',
      "the Trailer button to play Plex's trailer",
    );
    await press('Backspace');
    await waitFor(
      '!document.getElementById("detail").classList.contains("hidden") &&' +
        ' document.getElementById("dt-title").textContent.trim() === ' +
        JSON.stringify(title),
      'BACK to the page the trailer was played from',
    );
    if (metadataReads.length !== reads) {
      throw new Error('an unheld page read Plex metadata: ' + metadataReads.slice(reads));
    }
    await press('Backspace');
  }

  /* TMDB's lists are kept for the day, so an earlier area has usually asked already; this makes Home ask again. */
  async function forgetTmdb() {
    await page.evaluate(AGE_PAGES);
    await page.evaluate(function () {
      return new Promise(function (resolve) {
        const req = indexedDB.open('reflex');
        req.onsuccess = function () {
          const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
          const cursor = store.openCursor();
          cursor.onsuccess = function () {
            const at = cursor.result;
            if (!at) return resolve(true);
            if (String(at.key).startsWith('disc:')) at.delete();
            at.continue();
          };
        };
      });
    });
  }

  /* Along New trailers to the card with this title; the cards step asserts their order. */
  async function toCard(title) {
    const cards = ['Trailer Film 1', 'Trailer Film 2', 'Trailer Film 4', 'Trailer Film 5'];
    const focused = 'document.querySelector("#rows .row.on .tile.on")._item.title';
    const moves = cards.indexOf(title) - cards.indexOf(await page.evaluate(focused));
    await press(moves > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(moves));
    await waitFor(focused + ' === ' + JSON.stringify(title), 'the card ' + title);
  }

  function same(got, want, what) {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      throw new Error(what + ': ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
    }
  }

  let mark = 0;
  let held = '';

  return h
    .ready()

    .then(function () {
      return step(
        "Home is its rows in Stuart's order, from config, and painting it asks the servers nothing",
        async function () {
          mark = guids.length;
          await backToLibrary();
          await forgetTmdb();
          /* Away and back, so Home loads again rather than repainting. */
          await h.sidebarPick('TV Shows');
          await page.waitForTimeout(500);
          await h.goHome();
          await settle();
          const spent = titlesAsked(mark).length;
          if (spent) throw new Error('painting Home cost ' + spent + ' searches');
          await h.topRow();
          const seen = [];
          for (let n = 0; n < ORDER.length + 2; n++) {
            // eslint-disable-next-line no-await-in-loop -- one row at a time
            const id = await focusedRow();
            if (seen[seen.length - 1] === id) break;
            seen.push(id);
            // eslint-disable-next-line no-await-in-loop -- one row at a time
            await press('ArrowDown');
          }
          same(seen, ORDER, 'Home rows, top to bottom');
          await h.topRow();
          await shot('home');
        },
      );
    })

    .then(function () {
      return step(
        'Home wears the Combo hero over one tray, as the board measures it',
        async function () {
          await h.topRow();
          await waitFor(
            'document.getElementById("mh-title").textContent.trim().length > 0 &&' +
              ' getComputedStyle(document.querySelector("#rows .row.on .tile.on .tile-inner")).transform !== "none"',
            'the hero on Continue watching',
          );
          await page.waitForTimeout(800);
          const got = await page.evaluate(function () {
            const rect = function (el) {
              const b = el.getBoundingClientRect();
              return [
                Math.round(b.left),
                Math.round(b.top),
                Math.round(b.width),
                Math.round(b.height),
              ];
            };
            const byId = function (id) {
              return document.getElementById(id);
            };
            const css = function (el) {
              return getComputedStyle(el);
            };
            const row = document.querySelector('#rows .row.on');
            const inners = row.querySelectorAll('.tile:not(.hidden) .tile-inner');
            const titles = row.querySelectorAll('.tile:not(.hidden) .tile-title');
            const started = row.querySelector('.tile.started:not(.on) .tile-progress');
            const others = Array.prototype.filter.call(
              document.querySelectorAll('#rows .row:not(.hidden)'),
              function (r) {
                return r !== row && Number(css(r).opacity) > 0;
              },
            );
            return {
              eyebrow: rect(byId('mh-row'))
                .slice(0, 2)
                .concat(
                  css(byId('mh-row')).fontSize,
                  css(byId('mh-row')).fontWeight,
                  css(byId('mh-row')).letterSpacing,
                ),
              title: rect(byId('mh-title'))
                .slice(0, 2)
                .concat(css(byId('mh-title')).fontSize, css(byId('mh-title')).lineHeight),
              meta: rect(byId('mh-meta')).concat(css(byId('mh-meta')).fontSize),
              ok: rect(byId('mh-keys').querySelector('.lg-pill')),
              okText: byId('mh-keys').querySelector('.lg-item').textContent,
              desc: rect(byId('mh-desc'))
                .slice(0, 3)
                .concat(css(byId('mh-desc')).fontSize, css(byId('mh-desc')).lineHeight),
              focused: rect(inners[0]),
              second: rect(inners[1]),
              third: rect(inners[2]),
              restTitle: [
                css(titles[1]).fontSize,
                css(titles[1]).fontWeight,
                css(titles[1]).letterSpacing,
                css(titles[1]).textTransform,
                Math.round(
                  titles[1].getBoundingClientRect().left - inners[1].getBoundingClientRect().left,
                ),
                Math.round(
                  inners[1].getBoundingClientRect().bottom -
                    titles[1].getBoundingClientRect().bottom,
                ),
              ],
              focusTitle: css(titles[0]).fontSize,
              progress: started
                ? [rect(started)[3], Math.round(started.getBoundingClientRect().bottom)]
                : null,
              labels: css(row.querySelector('.row-label')).display,
              others: others.length,
              avail: css(byId('mh-avail')).display + ' ' + css(byId('mh-cast')).display,
            };
          });
          same(got.eyebrow, [96, 390, '24px', '600', '3px'], 'eyebrow');
          same(got.title, [96, 429, '112px', '112px'], 'title');
          same([got.meta[0], got.meta[1], got.meta[4]], [96, 557, '28px'], 'meta');
          same([got.ok[0], got.ok[1], got.ok[3]], [1400, 420, 37], 'OK in the key column');
          same(got.okText, 'OKResume', 'the key on a part-watched film');
          same(got.desc, [96, 602, 780, '30px', '42px'], 'synopsis');
          same(got.focused, [96, 724, 210, 315], 'focused poster');
          same(got.second, [332, 775, 176, 264], 'second poster');
          same(got.third, [534, 775, 176, 264], 'third poster');
          same(got.restTitle, ['18px', '700', '2px', 'uppercase', 14, 16], 'a poster title');
          same(got.focusTitle, '22px', 'the focused poster title');
          if (!got.progress) throw new Error('no part-watched poster beside the focus to measure');
          same(got.progress, [6, 1039], 'progress bar');
          same(got.labels, 'none', 'row labels');
          same(got.others, 0, 'rows drawn besides the tray');
          same(got.avail, 'none none', 'availability and cast lines');
        },
      );
    })

    .then(function () {
      return step(
        'Up from the first row opens the menu, and Down comes back to it',
        async function () {
          await h.topRow();
          same(await h.menuIsOpen(), false, 'the menu at rest');
          await press('ArrowUp');
          same(await h.menuIsOpen(), true, 'Up from the first row opens the menu');
          await press('ArrowDown');
          same(await h.menuIsOpen(), false, 'Down closes it');
          same(await focusedRow(), 'watching', 'and lands on the first row');
        },
      );
    })

    .then(function () {
      return step(
        'New trailers are 16:9 cards from the shared pool, captioned, and play on OK',
        async function () {
          await toRow('trailers');
          await page.waitForTimeout(800);
          const got = await page.evaluate(function () {
            const rect = function (el) {
              const b = el.getBoundingClientRect();
              return [b.left, b.top, b.width, b.height].map(Math.round);
            };
            const row = document.querySelector('#rows .row.on');
            const tiles = Array.prototype.slice.call(row.querySelectorAll('.tile:not(.hidden)'));
            const first = tiles[0];
            const inner = first.querySelector('.tile-inner');
            const play = getComputedStyle(inner, '::before');
            const chip = first.querySelector('.tile-length');
            const chipCss = getComputedStyle(chip);
            const card = inner.getBoundingClientRect();
            return {
              pool: document.querySelectorAll('#rows .tile').length,
              cards: tiles.map(function (t) {
                return t._name.textContent;
              }),
              captions: tiles.map(function (t) {
                return t._sub.textContent;
              }),
              lengths: tiles.map(function (t) {
                return t._length.textContent;
              }),
              boxes: tiles.slice(0, 2).map(function (t) {
                return rect(t.querySelector('.tile-inner'));
              }),
              radius: getComputedStyle(inner).borderTopLeftRadius,
              ring:
                getComputedStyle(inner).boxShadow.indexOf(
                  'rgba(255, 255, 255, 0.95) 0px 0px 0px 3px',
                ) >= 0,
              play: [play.width, play.height, play.left, play.top, play.backgroundColor],
              chip: [
                Math.round(card.right - chip.getBoundingClientRect().right),
                Math.round(card.bottom - chip.getBoundingClientRect().bottom),
                chipCss.fontSize,
                chipCss.fontWeight,
                chipCss.paddingTop + ' ' + chipCss.paddingLeft,
                chipCss.borderTopLeftRadius,
              ],
              title: [
                getComputedStyle(first.querySelector('.tile-title')).fontSize,
                getComputedStyle(first.querySelector('.tile-title')).fontWeight,
                Math.round(
                  first.querySelector('.tile-title').getBoundingClientRect().left - card.left,
                ),
              ],
              caption: [
                getComputedStyle(first.querySelector('.tile-sub')).fontSize,
                getComputedStyle(first.querySelector('.tile-sub')).color,
                Math.round(
                  card.bottom - first.querySelector('.tile-sub').getBoundingClientRect().bottom,
                ),
              ],
              picture: first.querySelector('img').getAttribute('src'),
            };
          });
          same(got.pool, 48, 'tiles in the pool: four rows of twelve');
          same(
            got.cards,
            ['Trailer Film 1', 'Trailer Film 2', 'Trailer Film 4', 'Trailer Film 5'],
            'cards, the one with no trailer left out',
          );
          same(
            got.captions,
            ['In cinemas Fri 20 Nov', 'Coming 2 Dec', 'Coming 4 Dec', 'Coming 5 Dec'],
            'date captions',
          );
          same(got.lengths, ['8:10', '9:11', '10:12', '11:13'], 'lengths from YouTube');
          same(trailerLengths.length > 0, true, 'YouTube was asked for the lengths');
          same(
            got.boxes,
            [
              [96, 724, 560, 315],
              [696, 724, 560, 315],
            ],
            'cards, 40 apart',
          );
          same(got.radius, '16px', 'card corners');
          same(got.ring, true, 'the focused card is ringed');
          same(got.play, ['76px', '76px', '242px', '119px', 'rgb(255, 255, 255)'], 'play button');
          same(got.chip, [14, 12, '22px', '600', '3px 12px', '8px'], 'length chip');
          same(got.title, ['30px', '600', 24], 'card title, inside the card');
          same(got.caption, ['24px', 'rgb(244, 200, 182)', 16], 'card date');
          if (!/\/w780\/backdrop\/970001\//.test(got.picture)) {
            throw new Error('the card is not the film backdrop: ' + got.picture);
          }
          await shot('home-trailers');

          if (!serverAsks.length) throw new Error('the media server collector has seen nothing');
          const servers = serverAsks.length;
          const asks = trailerAsks.length;
          await page.keyboard.press('Enter');
          await waitFor(
            '/\\/__plextv\\/library\\/parts\\/trailerfilm1-2\\/file\\.mp4\\?X-Plex-Token=/' +
              '.test(document.getElementById("video").getAttribute("src"))',
            "OK to play Plex's trailer in the player",
          );
          if (hasFixture()) {
            await waitFor(
              '!document.getElementById("video").paused &&' +
                ' document.getElementById("video").currentTime > 0',
              'the trailer to be playing',
            );
          }
          same(
            await page.evaluate('document.getElementById("detail").classList.contains("hidden")'),
            true,
            'no film page on the way',
          );
          if (trailerAsks.length - asks < 3) {
            throw new Error('the trailer service was asked ' + (trailerAsks.length - asks) + 'x');
          }
          same(serverAsks.slice(servers), [], 'media server requests for a Plex trailer');
          await press('Backspace');
          await waitFor(
            'document.getElementById("video").classList.contains("hidden") &&' +
              ' !document.getElementById("browse").classList.contains("hidden") &&' +
              ' document.querySelector("#rows .row.on .tile.on")._item.title === "Trailer Film 1"',
            'BACK to the card it was played from',
          );
        },
      );
    })

    .then(function () {
      return step(
        'no trailer searches YouTube for the title, year and "trailer", and stays on Home',
        async function () {
          await toCard('Trailer Film 2');
          await page.keyboard.press('Enter');
          await waitFor(
            '(function(){var t=document.getElementById("toast");' +
              'return !t.classList.contains("hidden") && t.textContent === "No trailer for this one";})()',
            'the toast where there is no YouTube app',
          );
          /* The TV's Luna bus, stubbed only for this press: it records the launch. */
          await page.evaluate(function () {
            window.__launches = [];
            window.webOS = {
              service: {
                request: function (uri, call) {
                  window.__launches.push({ uri: uri, call: call });
                },
              },
            };
          });
          await page.keyboard.press('Enter');
          await waitFor('window.__launches.length === 1', 'the YouTube app to be launched');
          const launch = await page.evaluate(function () {
            const out = window.__launches[0];
            delete window.webOS;
            return out;
          });
          same(
            launch,
            {
              uri: 'luna://com.webos.applicationManager',
              call: {
                method: 'launch',
                parameters: {
                  id: 'youtube.leanback.v4',
                  params: {
                    contentTarget:
                      'https://www.youtube.com/tv#/results?search_query=Trailer%20Film%202%202099%20trailer',
                  },
                },
              },
            },
            'the YouTube search',
          );
          same(
            await page.evaluate('document.getElementById("browse").classList.contains("hidden")'),
            false,
            'still on Home',
          );
        },
      );
    })

    .then(function () {
      return step(
        'a trailer that fails comes back to Home with its rows and the card focused',
        async function () {
          await toCard('Trailer Film 4');
          await page.keyboard.press('Enter');
          /* The old YouTube overlay took four seconds to give up, then offered its app. */
          await waitFor(
            'document.getElementById("video").classList.contains("hidden") &&' +
              ' document.getElementById("recap").classList.contains("hidden") &&' +
              ' (!document.getElementById("browse").classList.contains("hidden") ||' +
              '  !document.getElementById("message").classList.contains("hidden"))',
            'the trailer to fail',
            15000,
          );
          if (await page.isVisible('#message')) await press('Backspace');
          await waitFor(
            '!document.getElementById("browse").classList.contains("hidden") &&' +
              ' document.querySelectorAll("#rows .row:not(.hidden) .tile:not(.hidden)").length > 8 &&' +
              ' document.querySelector("#rows .row.on").getAttribute("data-row") === "trailers" &&' +
              ' document.querySelector("#rows .row.on .tile.on")._item.title === "Trailer Film 4"',
            'Home as it was, rows drawn and the failed card focused',
          );
          await press('ArrowLeft', 2);
        },
      );
    })

    .then(function () {
      return step('In cinemas now lists what TMDB says is showing in GB', async function () {
        await toRow('cinemas');
        await waitFor(
          'document.getElementById("mh-row").textContent === "In cinemas now"',
          'the eyebrow to name the row',
        );
        const item = await focusedItem();
        same(item && item.title, 'Cinema Film 1', 'the first film in cinemas');
        if (!cinemaCalls.length) throw new Error('TMDB was never asked what is in cinemas');
        cinemaCalls.forEach(function (u) {
          if (!/[?&]region=GB(&|$)/.test(u)) throw new Error('asked outside GB: ' + u);
        });
      });
    })

    .then(function () {
      return step(
        'resting on a title costs one lookup and sweeping past costs none',
        async function () {
          await toRow('trending');
          mark = guids.length;
          await settle();
          let spent = titlesAsked(mark);
          if (spent.length !== 1) {
            throw new Error(
              'resting on one tile asked about ' + spent.length + ': ' + spent.join(', '),
            );
          }
          mark = guids.length;
          await press('ArrowRight', 5);
          await settle();
          spent = titlesAsked(mark);
          if (spent.length !== 1) {
            throw new Error(
              'sweeping five tiles asked about ' +
                spent.length +
                ' titles; only the one it rests on should be',
            );
          }
          const item = await focusedItem();
          same(item.availability, 'held', 'a title both servers hold');
          held = item.title;
        },
      );
    })

    .then(function () {
      return step('a title neither server has says so before OK is pressed', async function () {
        await toRow('cinemas');
        await waitFor(
          'document.querySelector("#rows .row.on .tile.on")._item._availability === "absent"',
          'the cinema film to be known as not held',
        );
        const item = await focusedItem();
        await shot('home-unheld');
        await unheldPage(item.title);
      });
    })

    .then(function () {
      return step('a title we do hold opens the ordinary film page', async function () {
        await toRow('trending');
        await waitFor(
          'document.getElementById("mh-title").textContent.trim() === ' + JSON.stringify(held),
          'the focus back on ' + held,
        );
        await page.keyboard.press('Enter');
        await waitFor(
          '!document.getElementById("detail").classList.contains("hidden") &&' +
            ' document.getElementById("dt-title").textContent.trim() === ' +
            JSON.stringify(held),
          'the film page for ' + held,
          20000,
        );
        await h.waitForVerdict();
        const row = await actionRow();
        const play = row.find(function (a) {
          return a.act === 'play';
        });
        if (!play) throw new Error('no Play button on the page');
        if (!play.verdict || /checking/.test(play.verdict)) {
          throw new Error('no verdict on the copy Play would use: ' + play.verdict);
        }
        if (!metadataReads.length) throw new Error('a held page read no Plex metadata');
        await press('Backspace');
      });
    })

    .then(function () {
      return step(
        'a TV row opens the held show and tells a show from a film with its number',
        async function () {
          const first = makeShow(0).title;
          const clash = makeShow(1).title;
          const seriesPage = function (title) {
            return waitFor(
              '!document.getElementById("show").classList.contains("hidden") &&' +
                ' document.getElementById("sh-title").textContent.trim() === ' +
                JSON.stringify(title),
              'the series page for ' + title,
              20000,
            );
          };
          const resting = function (title, availability) {
            return waitFor(
              '(function(){var t=document.querySelector("#rows .row.on .tile.on");' +
                'return !!t && !!t._item && t._item.title === ' +
                JSON.stringify(title) +
                ' && t._item._availability === ' +
                JSON.stringify(availability) +
                ';})()',
              title + ' to be ' + availability,
            );
          };
          await toRow('trending-tv');
          await resting(first, 'held');
          await page.keyboard.press('Enter');
          await seriesPage(first);
          await press('Backspace');
          /* Its TMDB number is a film's, and that film was resolved first, on
             the Trending row: the show has to read its own cache entry. */
          await press('ArrowRight');
          await resting(clash, 'held');
          await page.keyboard.press('Enter');
          await seriesPage(clash);
          await press('Backspace');
          await press('ArrowRight');
          await resting('TV 0 Show 3', 'absent');
          await unheldPage('TV 0 Show 3');
        },
      );
    })

    .then(function () {
      return step('a Trending row asks for its next page and stops at the last', async function () {
        const total = function () {
          return page.evaluate(function () {
            const el = document.querySelector('#rows .row.on');
            return el && el._rowRef ? el._rowRef.total : -1;
          });
        };
        await toRow('trending');
        await press('ArrowRight', 40);
        await settle();
        const grown = await total();
        /* ROW is 12 in the mock: more than that is a second page arriving. */
        if (grown <= 12) throw new Error('Trending still holds ' + grown + ' titles at its end');
        /* The control: the same collector saw page 1, so a zero for page 4
           means the app did not ask rather than that nothing was counted. */
        if (asked(1) < 1) throw new Error('no page=1 request counted; the collector sees nothing');
        if (asked(2) !== 1) throw new Error('page 2 was requested ' + asked(2) + ' times');
        if (asked(3) !== 1) throw new Error('page 3 was requested ' + asked(3) + ' times');
        await press('ArrowRight', 20);
        await settle();
        const after = await total();
        if (after !== grown) throw new Error('the row grew from ' + grown + ' to ' + after);
        if (asked(4) !== 0) throw new Error('page 4 was requested ' + asked(4) + ' times');
        await h.topRow();
      });
    })

    .then(function () {
      const DELAY = 300;
      return step(
        'a cold Home asks TMDB four rows at once and still draws them in order',
        async function () {
          let live = 0;
          let most = 0;
          let began = 0;
          let last = 0;
          let first = 0;
          const isCatalogue = function (r) {
            return /\/__tmdb\//.test(r.url()) && /[?&]page=1(&|$)/.test(r.url());
          };
          const onStart = function (r) {
            if (!isCatalogue(r)) return;
            live++;
            if (!first) first = Date.now();
            most = Math.max(most, live);
          };
          const onEnd = function (r) {
            if (!isCatalogue(r)) return;
            live--;
            last = Date.now();
          };
          const slow = function (route) {
            if (!isCatalogue(route.request())) return route.continue();
            began++;
            /* The first is slowest, so a row published as it lands would be out of order. */
            return setTimeout(
              function () {
                route.continue();
              },
              began === 1 ? DELAY + 200 : DELAY,
            );
          };
          const quiet = function () {
            if (live === 0 && Date.now() - last > 500) return Promise.resolve();
            return page.waitForTimeout(100).then(quiet);
          };
          await backToLibrary();
          await forgetTmdb();
          await page.route(/\/__tmdb\//, slow);
          page.on('request', onStart);
          page.on('requestfinished', onEnd);
          /* Away and back, so Home loads again rather than repainting. */
          await h.sidebarPick('TV Shows');
          await page.waitForTimeout(500);
          await h.goHome();
          await waitFor(
            '!!document.querySelector("#rows .row[data-row=trailers]:not(.hidden)")',
            'Home down to New trailers',
            20000,
          );
          await quiet();
          page.removeListener('request', onStart);
          page.removeListener('requestfinished', onEnd);
          const listed = began;
          await page.unroute(/\/__tmdb\//, slow);
          const order = await page.evaluate(function () {
            return Array.prototype.map
              .call(document.querySelectorAll('#rows .row:not(.hidden)'), function (r) {
                return { at: r._row, id: r.getAttribute('data-row') };
              })
              .sort(function (a, b) {
                return a.at - b.at;
              })
              .map(function (r) {
                return r.id;
              });
          });
          same(order, ORDER.slice(0, order.length), 'rows drawn in order');
          if (listed < 4) throw new Error('only ' + listed + ' TMDB list requests were seen');
          if (most < 2 || most > 4) {
            throw new Error(most + ' TMDB requests were in flight at once, wanted 2 to 4');
          }
          const serial = (listed - 1) * DELAY + DELAY + 200;
          if (last - first > serial * 0.5) {
            throw new Error('Home took ' + (last - first) + 'ms of a serial ' + serial + 'ms');
          }
          await backToLibrary();
        },
      );
    })

    .then(function () {
      return step('the tile on a TMDB row is TMDB poster, not a Plex one', async function () {
        await h.goHome();
        await toRow('cinemas');
        await waitFor(
          '(function(){var i=document.querySelector("#rows .row.on .tile.on img");' +
            'return !!i && i.naturalWidth > 0;})()',
          'a TMDB poster on the tile',
        );
        const pic = await pictures();
        if (!pic.tile.shot || pic.tile.shot.kind !== 'poster') {
          throw new Error('the tile is not showing a TMDB poster: ' + pic.tile.url);
        }
        await h.topRow();
      });
    });
};
