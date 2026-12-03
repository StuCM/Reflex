'use strict';
/* eslint-disable no-await-in-loop -- key presses and polls are sequential by nature */
/* clearing things out of Continue watching */
module.exports = function (h) {
  const {
    deckWrites,
    shot,
    press,
    waitFor,
    step,
    openSidebar,
    sidebarRows,
    sidebarPick,
    deckRow,
    focusDeck,
    onMain,
    onBackup,
    onBoth,
    waitForConfirm,
    takeConfirm,
    cachedRows,
    reloadDeck,
    backToLibrary,
    openTitle,
    actionRow,
    page,
    titles,
    hasFixture,
  } = h;

  const assertEqual = (got, want, what) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      throw new Error(what + ': got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
    }
  };

  /* The rows the rail holds, by label, with the title each opens on. */
  function railRows() {
    return page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#rows .row'), function (el) {
        const row = el._rowRef;
        const first = row && row.items && row.items[0];
        return {
          label: el.querySelector('.row-label').textContent.trim(),
          first: first ? first.grandparentTitle || first.title : null,
          viewedAt: first ? first.lastViewedAt || 0 : 0,
        };
      });
    });
  }

  /* Every row the rail holds: its label and the types of its items. */
  function homeRows() {
    return page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#rows .row'), function (el) {
        const row = el._rowRef;
        return {
          label: el.querySelector('.row-label').textContent.trim(),
          types: row && row.items ? row.items.map((m) => m.type) : [],
        };
      });
    });
  }

  /* Page-side, so it can be handed to waitFor: Continue watching is on screen
     and opens on this title. */
  function deckOpensOn(title, after) {
    return (
      '(function(){var r=document.querySelectorAll("#rows .row"),i,f;' +
      'for(i=0;i<r.length;i++){' +
      'if(r[i].querySelector(".row-label").textContent.trim()!=="Continue watching") continue;' +
      'f=r[i]._rowRef&&r[i]._rowRef.items&&r[i]._rowRef.items[0];' +
      'if(f&&(f.grandparentTitle||f.title)===' +
      JSON.stringify(title) +
      '&&(f.lastViewedAt||0)>' +
      (after || 0) +
      ') return true;}return false;})()'
    );
  }

  let currentFailing = '';

  function hubCalls(query) {
    return page.evaluate(function (q) {
      return fetch('/__plextv/hub-calls?' + q).then(function (r) {
        return r.json();
      });
    }, query);
  }

  function hubLabels() {
    return page.evaluate(function () {
      return Array.prototype.map.call(
        document.querySelectorAll('#rows .row .row-label'),
        function (l) {
          return l.textContent.trim();
        },
      );
    });
  }

  /* Reload onto the launch page with the counter reset and the named server's promoted hubs
     failing, wait for the hub rows, and return what the servers were asked. */
  function reloadForHubs(failing) {
    currentFailing = failing;
    return hubCalls('reset=1&fail=' + failing)
      .then(function () {
        return page.reload();
      })
      .then(function () {
        /* The cache paints a Recently Added row at once, so wait on the requests. */
        return waitForCalls();
      })
      .then(function () {
        return hubCalls('fail=');
      });
  }

  function waitForCalls() {
    const started = Date.now();
    const poll = function () {
      return hubCalls('fail=' + currentFailing).then(function (calls) {
        if (calls.length >= 2) return new Promise((r) => setTimeout(r, 1000));
        if (Date.now() - started > 12000) throw new Error('hubs never asked');
        return new Promise((r) => setTimeout(r, 200)).then(poll);
      });
    };
    return poll();
  }

  function slowHubs(ms) {
    return page.evaluate(function (n) {
      return fetch('/__plextv/slow-hubs?ms=' + n).then(function (r) {
        return r.json();
      });
    }, ms);
  }

  function writeRows(section, value) {
    return page.evaluate(
      function (args) {
        return new Promise(function (resolve, reject) {
          const req = indexedDB.open('reflex');
          req.onerror = function () {
            reject(new Error('no database'));
          };
          req.onsuccess = function () {
            const tx = req.result.transaction('kv', 'readwrite');
            tx.objectStore('kv').put(args.value, 'rows:section:' + args.section);
            tx.oncomplete = function () {
              resolve(true);
            };
          };
        });
      },
      { section: { Home: 'home', Movies: 'lib0', 'TV Shows': 'lib1' }[section], value: value },
    );
  }

  function titleOf(m) {
    return m.grandparentTitle || m.title;
  }

  function cachedDeckFirst(section) {
    return cachedRows(section).then(function (hit) {
      const row =
        hit &&
        hit.rows &&
        hit.rows.find(function (r) {
          return r.title === 'Continue watching';
        });
      return row && row.items.length ? titleOf(row.items[0]) : null;
    });
  }

  return (
    h
      .ready()

      /* ---- Continue watching is the servers' list, promptly ---- */

      .then(function () {
        return step('the deck lands before the hubs do', function () {
          let expected;
          /* Home is only cached when it is the page shown, so land on it fresh
             first: the hubs arriving means the cache now holds the servers' deck. */
          return page
            .reload()
            .then(function () {
              return h.ready();
            })
            .then(function () {
              return waitFor(
                '(function(){var l=document.querySelectorAll("#rows .row .row-label"),i;' +
                  'for(i=0;i<l.length;i++) if(l[i].textContent.trim()==="Recently Added") return true;' +
                  'return false;})()',
                'the hub row on a fresh Home',
                15000,
              );
            })
            .then(function () {
              return cachedRows('Home');
            })
            .then(function (hit) {
              const row = hit.rows.find(function (r) {
                return r.title === 'Continue watching';
              });
              if (!row || row.items.length < 3) throw new Error('no cached deck to make stale');
              expected = titleOf(row.items[0]);
              /* Stale: the same entries with the first one moved to the back, and
                 no hub rows at all, so a hub row can only have come from the
                 network. */
              const stale = row.items.slice(1).concat(row.items.slice(0, 1));
              if (titleOf(stale[0]) === expected) throw new Error('could not make a stale deck');
              return writeRows('Home', {
                rows: [{ id: 'watching', title: 'Continue watching', items: stale }],
              });
            })
            .then(function () {
              return slowHubs(5000);
            })
            .then(function () {
              return page.reload();
            })
            .then(function () {
              /* Well inside the 5s the hubs are held for. */
              return waitFor(
                deckOpensOn('' + expected),
                'the deck to refresh to ' + expected,
                3500,
              );
            })
            .then(railRows)
            .then(function (rows) {
              const hubs = rows.filter(function (r) {
                return r.label === 'Recently Added';
              });
              if (hubs.length) throw new Error('a hub row was already on screen');
              if (!rows.length) throw new Error('no rows read');
            })
            .then(function () {
              /* The control: the hubs do arrive, so the check above was looking
                 at a screen that had somewhere to put one. */
              return waitFor(
                '(function(){var l=document.querySelectorAll("#rows .row .row-label"),i;' +
                  'for(i=0;i<l.length;i++) if(l[i].textContent.trim()==="Recently Added") return true;' +
                  'return false;})()',
                'the hub row to arrive',
                12000,
              );
            })
            .then(
              function () {
                return slowHubs(0);
              },
              function (error) {
                return slowHubs(0).then(function () {
                  throw error;
                });
              },
            );
        });
      })

      /* ---- Home draws the deck as two rows ---- */

      .then(function () {
        return step(
          'Home draws films in Continue watching and episodes in Your next episodes',
          async function () {
            await page.reload();
            await h.ready();
            await waitFor(
              'document.querySelectorAll("#rows .row .row-label")[1].textContent.trim() === "Your next episodes"',
              'Your next episodes under Continue watching',
              15000,
            );
            const rows = await homeRows();
            assertEqual(
              [rows[0].label, rows[1].label],
              ['Continue watching', 'Your next episodes'],
            );
            assertEqual(rows[0].types.length > 0, true, 'films in Continue watching');
            assertEqual(
              rows[0].types.every((type) => type === 'movie'),
              true,
              'Continue watching holds only films: ' + rows[0].types,
            );
            assertEqual(rows[1].types.length > 0, true, 'episodes in Your next episodes');
            assertEqual(
              rows[1].types.every((type) => type === 'episode'),
              true,
              'Your next episodes holds only episodes: ' + rows[1].types,
            );
            const mixed = await reloadDeck();
            assertEqual(
              mixed.entries.length,
              rows[0].types.length + rows[1].types.length,
              'the sidebar pick still lists every entry',
            );
          },
        );
      })

      .then(function () {
        return step('a deck of films alone draws no Your next episodes', async function () {
          const filmsOnly = async (route) => {
            const response = await route.fetch();
            const body = await response.json();
            const held = body.MediaContainer.Metadata || [];
            body.MediaContainer.Metadata = held.filter((m) => m.type !== 'episode');
            body.MediaContainer.size = body.MediaContainer.Metadata.length;
            await route.fulfill({ response, json: body });
          };
          await page.route(/\/library\/onDeck/, filmsOnly);
          try {
            await page.reload();
            await h.ready();
            await waitFor(
              'document.querySelectorAll("#rows .row .row-label")[1] && ' +
                'document.querySelectorAll("#rows .row .row-label")[1].textContent.trim() === "Recently Added"',
              'the hubs straight under Continue watching',
              15000,
            );
            const rows = await homeRows();
            assertEqual(rows[0].label, 'Continue watching');
            assertEqual(rows[0].types.length > 0, true, 'films still in Continue watching');
            assertEqual(
              rows.some((row) => row.label === 'Your next episodes'),
              false,
              'no Your next episodes row',
            );
          } finally {
            await page.unroute(/\/library\/onDeck/, filmsOnly);
          }
          await page.reload();
          await h.ready();
        });
      })

      .then(function () {
        return step('a deck half landing above the focus does not move it', async function () {
          /* The reload before this one writes Home's rows when its load finishes,
             which ready() does not wait for. */
          let films;
          let hub;
          for (let i = 0; i < 100 && !(films && hub); i++) {
            if (i) await page.waitForTimeout(100);
            const hit = await cachedRows('Home');
            const rows = (hit && hit.rows) || [];
            films = rows.find((r) => r.id === 'watching');
            hub = rows.find((r) => r.title === 'Recently Added');
          }
          assertEqual(!!(films && hub), true, 'a cached deck and a hub to keep');
          await writeRows('Home', { rows: [films, hub] });
          /* Held until the focus is down, rather than for a time a slow load can outlast. */
          let release;
          const landed = new Promise((resolve) => {
            release = resolve;
          });
          const held = async (route) => {
            await landed;
            await route.continue();
          };
          const built = [];
          const note = (message) => {
            if (/Home: \d+ rows from \d/.test(message.text())) built.push(message.text());
          };
          const labels =
            'Array.prototype.map.call(document.querySelectorAll("#rows .row .row-label"), function (l) { return l.textContent.trim(); })';
          await page.route(/\/library\/onDeck/, held);
          try {
            await page.reload();
            await h.ready();
            await waitFor(labels + '[1] === "Recently Added"', 'the cached rows', 15000);
            await press('ArrowDown');
            const on = 'document.querySelector("#rows .row.on .row-label").textContent.trim()';
            assertEqual(await page.evaluate(on), 'Recently Added', 'the row focused first');
            page.on('console', note);
            release();
            /* Home's own load waits on the deck, so its line says both have landed. The
               labels cannot: the rail draws from the focused row down. */
            for (let i = 0; i < 150 && !built.length; i++) await page.waitForTimeout(100);
            assertEqual(
              built.length > 0,
              true,
              'Home built from the servers once the deck answered',
            );
            assertEqual(await page.evaluate(on), 'Recently Added', 'the row focused after');
            await press('ArrowUp');
            assertEqual(await page.evaluate(on), 'Your next episodes', 'the row that landed above');
          } finally {
            page.off('console', note);
            release();
            await page.unroute(/\/library\/onDeck/, held);
          }
        });
      })

      .then(function () {
        if (!hasFixture()) return;
        return step(
          'after a play, TV shows the new state of Your next episodes on return',
          async function () {
            const nextRow = () =>
              page.evaluate(function () {
                const el = Array.prototype.find.call(
                  document.querySelectorAll('#rows .row'),
                  (r) => r.querySelector('.row-label').textContent.trim() === 'Your next episodes',
                );
                const row = el && el._rowRef;
                return row && row.items
                  ? row.items.map((m) => m.grandparentTitle || m.title)
                  : null;
              });
            const rowLanded =
              'Array.prototype.some.call(document.querySelectorAll("#rows .row .row-label"), function (l) { return l.textContent.trim() === "Your next episodes"; })';
            const openTV = async () => {
              await h.topRow();
              await press('ArrowUp');
              for (let i = 0; i < 12; i++) {
                const on = await page.evaluate(
                  'document.querySelector("#menubar .mb-tile.on").textContent',
                );
                if (on === 'TV') break;
                await press('ArrowRight');
              }
              await press('ArrowDown');
              await waitFor(rowLanded, 'Your next episodes on TV', 15000);
            };
            await openTV();
            const before = await nextRow();
            assertEqual(before.length > 1, true, 'episodes to play and lose: ' + before);
            let dropShow = '';
            const lose = async (route) => {
              const response = await route.fetch();
              const body = await response.json();
              const held = body.MediaContainer.Metadata || [];
              body.MediaContainer.Metadata = held.filter((m) => m.grandparentTitle !== dropShow);
              body.MediaContainer.size = body.MediaContainer.Metadata.length;
              await route.fulfill({ response, json: body });
            };
            await page.route(/\/library\/onDeck/, lose);
            try {
              /* The mock has episodes that only transcode, which cannot play here:
                 take the first one on the row that does. */
              let played = false;
              for (let at = 0; at < before.length && !played; at++) {
                if (at) await openTV();
                dropShow = before[at];
                await press('ArrowDown', 2);
                await press('ArrowRight', at);
                await page.keyboard.press('Enter');
                await waitFor(
                  '!document.getElementById("show").classList.contains("hidden") && document.querySelectorAll(".sh-episode").length > 1',
                  'the show page',
                );
                await page.waitForTimeout(800);
                await page.keyboard.press('Enter');
                try {
                  await waitFor(
                    '(function(){var v=document.getElementById("video");' +
                      'return !v.classList.contains("hidden") && !v.paused && v.currentTime > 1;})()',
                    'the episode to be playing',
                    6000,
                  );
                  played = true;
                } catch (error) {
                  dropShow = '';
                }
                await press('Backspace');
                await page.waitForTimeout(300);
                await backToLibrary();
              }
              assertEqual(played, true, 'an episode on the row plays');
              await waitFor(rowLanded, 'Your next episodes back on TV');
              let gone = await nextRow();
              for (let i = 0; i < 40 && gone.length === before.length; i++) {
                await page.waitForTimeout(200);
                gone = await nextRow();
              }
              assertEqual(
                gone,
                before.filter((title) => title !== dropShow),
                'Your next episodes after the play',
              );
            } finally {
              await page.unroute(/\/library\/onDeck/, lose);
            }
          },
        );
      })

      .then(function () {
        return step(
          'green clears from Your next episodes, and Continue watching stays',
          async function () {
            await page.reload();
            await h.ready();
            await waitFor(
              'document.querySelectorAll("#rows .row .row-label")[1].textContent.trim() === "Your next episodes"',
              'Your next episodes under Continue watching',
              15000,
            );
            const before = await homeRows();
            const wrote = deckWrites.length;
            await press('ArrowDown');
            const entry = await focusDeck(onMain);
            await press('F3');
            await page.keyboard.press('Enter');
            await press('F3');
            await waitForConfirm('to hide ' + entry.title);
            await takeConfirm();
            await page.waitForTimeout(600);
            const asking = await page.evaluate(
              () => !document.getElementById('confirm').classList.contains('hidden'),
            );
            if (asking) await takeConfirm();
            await waitFor(
              '!/Select to remove/.test(document.getElementById("rows").textContent)',
              'select mode to end',
              10000,
            );
            await press('ArrowUp');
            await page.waitForTimeout(300);
            const after = await homeRows();
            const films = after.find((row) => row.label === 'Continue watching');
            const next = after.find((row) => row.label === 'Your next episodes');
            assertEqual(next.types.length, before[1].types.length - 1, 'episodes left');
            assertEqual(films.types.length, before[0].types.length, 'films left');
            assertEqual(
              deckWrites.slice(wrote).some((u) => u.indexOf('removeFromContinueWatching') >= 0),
              true,
              'the server was asked to hide it',
            );
          },
        );
      })

      /* ---- a section's rows are one request per server ---- */

      .then(function () {
        return step('opening Home asks each server once for its rows', function () {
          return reloadForHubs('').then(function (calls) {
            const promoted = calls.filter(function (c) {
              return c.indexOf('/hubs/promoted') >= 0;
            });
            if (promoted.length !== 2) throw new Error('promoted asked: ' + calls.join(', '));
            if (calls.length !== 2) throw new Error('other hub requests: ' + calls.join(', '));
            return hubLabels().then(function (labels) {
              const want = ['Recently Added', 'Recently Released'];
              const got = labels.filter(function (l) {
                return want.indexOf(l) >= 0;
              });
              if (got.join('|') !== want.join('|')) throw new Error('rows: ' + labels.join(', '));
            });
          });
        });
      })

      .then(function () {
        return step('a server whose promoted hubs fail is asked library by library', function () {
          return reloadForHubs('/__plex2').then(function (calls) {
            const sections = calls.filter(function (c) {
              return c.indexOf('/hubs/sections/') >= 0;
            });
            if (!sections.length) throw new Error('no fallback: ' + calls.join(', '));
            sections.forEach(function (c) {
              if (c.indexOf('/__plex2/') !== 0) throw new Error('wrong server fell back: ' + c);
            });
            return hubLabels().then(function (labels) {
              if (labels.indexOf('Recently Added') < 0)
                throw new Error('rows: ' + labels.join(', '));
            });
          });
        });
      })

      .then(function () {
        if (!hasFixture()) return;
        let watched, before;
        return step('what you watched comes first when you come back', function () {
          watched = titles.directPlays.title;
          return h
            .ready()
            .then(railRows)
            .then(function (rows) {
              const deck = rows.find(function (r) {
                return r.label === 'Continue watching';
              });
              if (!deck || !deck.first) throw new Error('no Continue watching to start from');
              /* It may already lead, if an earlier area played it: what must change
                 then is when it was watched, not where it sits. */
              before = deck.viewedAt;
              return openTitle(watched);
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                '(function(){var v=document.getElementById("video");' +
                  'return !v.classList.contains("hidden") && !v.paused && v.currentTime > 1;})()',
                'the film to be playing',
                15000,
              );
            })
            .then(function () {
              return press('Backspace');
            }) // stop: back on the detail page
            .then(function () {
              return page.waitForTimeout(300);
            })
            .then(function () {
              return backToLibrary();
            })
            .then(function () {
              return waitFor(
                deckOpensOn(watched, before),
                watched + ' to lead Continue watching, watched just now',
                8000,
              );
            });
        });
      })

      .then(function () {
        if (!hasFixture()) return;
        return step('the refreshed deck is what the cache holds', function () {
          const watched = titles.directPlays.title;
          return cachedDeckFirst('Home')
            .then(function (first) {
              if (first !== watched) {
                throw new Error('cache opens Continue watching on "' + first + '"');
              }
              /* Servers that never answer, so the only place the deck can come
                 from is what was stored. A held request logs no error when the
                 reload cancels it; a refused one would. */
              return page.route(/\/__plex/, function () {});
            })
            .then(function () {
              return page.reload();
            })
            .then(function () {
              return waitFor(deckOpensOn(watched), 'the cached deck to open on ' + watched, 8000);
            })
            .then(function () {
              return page.waitForTimeout(1500);
            })
            .then(railRows)
            .then(function (rows) {
              const deck = rows.find(function (r) {
                return r.label === 'Continue watching';
              });
              if (!deck || deck.first !== watched) {
                throw new Error(
                  'the unanswered servers changed the deck to ' + (deck && deck.first),
                );
              }
            })
            .then(function () {
              return page.unroute(/\/__plex/);
            })
            .then(function () {
              return page.reload();
            })
            .then(function () {
              return h.ready();
            });
        });
      })

      /* ---- getting things out of Continue watching ----

       Green turns the row into a multi-select, and nothing goes without a
       confirmation naming which of two different things is about to happen: the
       item hidden, watch state untouched, or marked watched, which is not the
       same and is not reversible. The mock's Backup server has no
       removeFromContinueWatching, so both paths are walked here rather than
       described. These steps come last because they shorten the row. */

      .then(function () {
        return step('a show held on two servers is one tile, its newest episode', function () {
          return page
            .evaluate(function () {
              const el = Array.prototype.find.call(
                document.querySelectorAll('#rows .row'),
                function (r) {
                  return r.querySelector('.row-label').textContent.trim() === 'Your next episodes';
                },
              );
              const row = el && el._rowRef;
              if (!row || !row.items) return null;
              return row.items
                .filter(function (m) {
                  return m.type === 'episode';
                })
                .map(function (m) {
                  return {
                    show: m.grandparentTitle,
                    when: m.lastViewedAt,
                    text: 'S' + m.parentIndex + 'E' + m.index,
                    folded: (m._folded || []).map(function (f) {
                      return 'S' + f.parentIndex + 'E' + f.index + '@' + f.lastViewedAt;
                    }),
                  };
                });
            })
            .then(function (eps) {
              if (!eps || !eps.length) throw new Error('no episodes in the deck to count');
              const seen = {};
              eps.forEach(function (e) {
                seen[e.show] = (seen[e.show] || 0) + 1;
              });
              Object.keys(seen).forEach(function (show) {
                if (seen[show] !== 1) throw new Error(show + ' has ' + seen[show] + ' tiles');
              });
              const folded = eps.filter(function (e) {
                return e.folded.length;
              });
              if (!folded.length) throw new Error('no show folded two servers into one tile');
              folded.forEach(function (e) {
                e.folded.forEach(function (f) {
                  if (Number(f.split('@')[1]) >= e.when) {
                    throw new Error(e.show + ' ' + e.text + ' kept over a newer ' + f);
                  }
                  if (f.split('@')[0] === e.text) {
                    throw new Error(e.show + ' folded the same episode ' + e.text);
                  }
                });
              });
            });
        });
      })

      .then(function () {
        return step(
          'green picks things off Continue watching, and BACK changes nothing',
          function () {
            let was;
            return (
              backToLibrary()
                .then(function () {
                  return sidebarPick('Continue watching');
                })
                .then(deckRow)
                .then(function (row) {
                  was = row;
                  if (row.label !== 'Continue watching') {
                    throw new Error('the rail is on "' + row.label + '"');
                  }
                  if (row.entries.length < 3) {
                    throw new Error('only ' + row.entries.length + ' part-watched entries');
                  }
                  if (row.hint) throw new Error('the select-mode hint is up before green');
                })
                .then(function () {
                  return press('F3');
                }) // green
                .then(deckRow)
                .then(function (row) {
                  if (row.label !== 'Select to remove — 0 picked') {
                    throw new Error('green left the row labelled "' + row.label + '"');
                  }
                  if (!row.hint) throw new Error('the select-mode hint never appeared');
                })
                .then(function () {
                  return page.keyboard.press('Enter');
                }) // pick this one
                .then(function () {
                  return press('ArrowRight');
                })
                .then(function () {
                  return page.keyboard.press('Enter');
                }) // and the next
                .then(deckRow)
                .then(function (row) {
                  if (row.label !== 'Select to remove — 2 picked') {
                    throw new Error('two picks read as "' + row.label + '"');
                  }
                  if (row.picked !== 2) throw new Error(row.picked + ' tiles are marked, not 2');
                })
                /* OK again unpicks, and up and down are ignored so the mode cannot
               be left by wandering out of it. */
                .then(function () {
                  return page.keyboard.press('Enter');
                })
                .then(function () {
                  return press('ArrowDown');
                })
                .then(deckRow)
                .then(function (row) {
                  if (row.label !== 'Select to remove — 1 picked') {
                    throw new Error('after unpicking and a down press: "' + row.label + '"');
                  }
                })
                .then(function () {
                  return shot('deck-picking');
                })
                .then(function () {
                  return press('Backspace');
                })
                .then(deckRow)
                .then(function (row) {
                  if (row.label !== 'Continue watching') {
                    throw new Error('BACK left the row labelled "' + row.label + '"');
                  }
                  if (row.picked || row.hint) throw new Error('BACK left the mode half up');
                  if (row.entries.length !== was.entries.length) {
                    throw new Error(
                      'BACK removed ' + (was.entries.length - row.entries.length) + ' entries',
                    );
                  }
                })
            );
          },
        );
      })

      .then(function () {
        return step(
          'the sidebar reaches select mode too, for a remote with no green key',
          function () {
            return (
              backToLibrary()
                .then(function () {
                  return sidebarPick('Continue watching');
                })
                /* Off the row entirely, so picking the entry has to land the focus
               back on it rather than arm a mode nobody can see. */
                .then(function () {
                  return press('ArrowDown');
                })
                .then(openSidebar)
                .then(sidebarRows)
                .then(function (rows) {
                  const listed = rows.map(function (r) {
                    return r.replace(/^[*-] /g, '').trim();
                  });
                  if (listed.indexOf('Clear from Continue watching') < 0) {
                    throw new Error('no clear entry in the sidebar: ' + rows.join(' | '));
                  }
                })
                .then(function () {
                  return press('ArrowLeft');
                }) // close it again
                .then(function () {
                  return sidebarPick('Clear from Continue watching');
                })
                .then(deckRow)
                .then(function (row) {
                  if (row.label !== 'Select to remove — 0 picked') {
                    throw new Error('the sidebar left the row labelled "' + row.label + '"');
                  }
                  if (!row.hint) throw new Error('the select-mode hint never appeared');
                })
                .then(function () {
                  return press('Backspace');
                })
                /* And it is not offered where there is no Continue watching row to
               clear — Kids builds its own rows. */
                .then(function () {
                  return sidebarPick('Kids');
                })
                .then(function () {
                  return page.waitForTimeout(400);
                })
                .then(openSidebar)
                .then(sidebarRows)
                .then(function (rows) {
                  if (rows.join(' | ').indexOf('Clear from Continue watching') >= 0) {
                    throw new Error('the clear entry is offered in Kids: ' + rows.join(' | '));
                  }
                  if (rows.join(' | ').indexOf('Devices') < 0) {
                    throw new Error(
                      'the sidebar is not even listing its modes: ' + rows.join(' | '),
                    );
                  }
                })
                .then(function () {
                  return press('ArrowLeft');
                })
                .then(backToLibrary)
            );
          },
        );
      })

      .then(function () {
        return step(
          "a deck title's own page offers Resume and leaves removal to the hold",
          function () {
            let film;
            return backToLibrary()
              .then(function () {
                return sidebarPick('Continue watching');
              })
              .then(function () {
                /* Past its first ten seconds: an earlier step may have played one from the start. */
                return focusDeck(function (e) {
                  return e.type === 'movie' && e.offset > 10000 && onMain(e);
                });
              })
              .then(function (entry) {
                film = entry;
                return page.keyboard.press('Enter');
              })
              .then(h.waitForVerdict)
              .then(actionRow)
              .then(function (row) {
                const acts = row
                  .map(function (a) {
                    return a.act;
                  })
                  .join(',');
                if (acts !== 'play,start,source,audio') {
                  throw new Error('the page for ' + film.title + ' offers: ' + acts);
                }
                if (row[0].label !== 'Resume' || !/^\d+:\d\d$/.test(row[0].sub)) {
                  throw new Error('the first button reads ' + row[0].label + ' ' + row[0].sub);
                }
              })
              .then(backToLibrary);
          },
        );
      })

      .then(function () {
        return step(
          'marking watched on the film page drops it from Continue watching',
          async function () {
            await reloadDeck();
            const film = await focusDeck(function (e) {
              return e.type === 'movie' && onMain(e);
            });
            await press('Enter');
            await waitFor(
              '!document.getElementById("detail").classList.contains("hidden")',
              'the film page',
            );
            const meta = await page.evaluate(function () {
              return document.getElementById('dt-meta').textContent;
            });
            if (!/\d+h \d\dm/.test(meta) || /\dh \dm/.test(meta)) {
              throw new Error('the film page runtime reads "' + meta + '"');
            }
            await press('F1');
            await waitFor(
              '(function(){var t=document.getElementById("toast");' +
                'return !t.classList.contains("hidden") && t.textContent === "Marked watched";})()',
              'the toast Marked watched',
              15000,
            );
            await backToLibrary();
            const row = await deckRow();
            const left = row.entries.filter(function (e) {
              return e.title === film.title;
            });
            if (left.length) throw new Error(film.title + ' is still in Continue watching');
          },
        );
      })

      .then(function () {
        return step('a picked entry is hidden, and stays gone after a reload', function () {
          let film;
          const before = deckWrites.length;
          /* Through a real reload first, so the rows cache is freshly written and
           the check below is about this removal rather than an earlier one. */
          return (
            reloadDeck()
              .then(function () {
                return focusDeck(function (e) {
                  return e.type === 'movie' && onMain(e);
                });
              })
              .then(function (entry) {
                film = entry;
                return cachedRows('Movies');
              })
              /* Read before as well as after: a check that the cache is empty
             afterwards proves nothing if the key was never the right one. */
              .then(function (cached) {
                if (!cached || !cached.rows) {
                  throw new Error('nothing cached under rows:Movies to begin with');
                }
              })
              .then(function () {
                return press('F3');
              })
              .then(function () {
                return page.keyboard.press('Enter');
              })
              .then(function () {
                return press('F3');
              })
              .then(function () {
                return waitForConfirm('for one picked film');
              })
              .then(function (box) {
                if (box.title !== 'Remove 1 from Continue watching') {
                  throw new Error('the confirmation says "' + box.title + '"');
                }
                if (box.note !== 'They stay part-watched.') {
                  throw new Error('the note says "' + box.note + '"');
                }
                /* Cancel is what it lands on: the action is a key away and never
               the default. */
                if (box.rows.join(' | ') !== 'Remove them | > Cancel') {
                  throw new Error('the confirmation rows are: ' + box.rows.join(' | '));
                }
              })
              .then(takeConfirm)
              .then(function () {
                const wrote = deckWrites.slice(before);
                const hid = wrote.filter(function (u) {
                  return /__plex\/actions\/removeFromContinueWatching/.test(u);
                });
                if (hid.length !== 1) {
                  throw new Error('the hide went: ' + (wrote.join(', ') || 'nowhere'));
                }
                /* Hiding leaves watch state alone, so nothing may have been
               scrobbled on the way. */
                const marked = wrote.filter(function (u) {
                  return /scrobble/.test(u);
                });
                if (marked.length) throw new Error('it scrobbled as well: ' + marked.join(', '));
              })
              .then(deckRow)
              .then(function (row) {
                if (
                  row.entries.filter(function (e) {
                    return e.title === film.title;
                  }).length
                ) {
                  throw new Error(film.title + ' is still in the row');
                }
              })
              /* The cached rows carry Continue watching too, in every section, so
             they have to go or a reload paints it straight back. */
              .then(function () {
                return Promise.all([
                  cachedRows('Home'),
                  cachedRows('Movies'),
                  cachedRows('TV Shows'),
                ]);
              })
              .then(function (cached) {
                const kept = cached.filter(Boolean);
                if (kept.length) {
                  throw new Error(
                    kept.length + ' section(s) still have cached rows after a removal',
                  );
                }
              })
              .then(reloadDeck)
              .then(function (row) {
                if (
                  row.entries.filter(function (e) {
                    return e.title === film.title;
                  }).length
                ) {
                  throw new Error(film.title + ' came back after a reload');
                }
              })
          );
        });
      })

      .then(function () {
        return step('clearing a folded show leaves no tile of it', function () {
          let entry;
          return backToLibrary()
            .then(function () {
              return sidebarPick('Continue watching');
            })
            .then(function () {
              return focusDeck(function (e) {
                return e.type === 'episode' && onBackup(e);
              });
            })
            .then(function (e) {
              entry = e;
              return press('F3');
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return press('F3');
            })
            .then(function () {
              return waitForConfirm('to hide the show');
            })
            .then(takeConfirm)
            .then(function () {
              return waitForConfirm('to mark the show watched');
            })
            .then(takeConfirm)
            .then(function () {
              return page.waitForTimeout(300);
            })
            .then(reloadDeck)
            .then(function (row) {
              const left = row.entries.filter(function (e) {
                return e.title === entry.title;
              });
              if (left.length) throw new Error(entry.title + ' still has a tile');
            });
        });
      })

      .then(function () {
        return step(
          'a server that cannot hide says so, and cancelling keeps the entry',
          function () {
            let entry;
            const before = deckWrites.length;
            return (
              backToLibrary()
                .then(function () {
                  return sidebarPick('Continue watching');
                })
                /* An episode, because marking one watched is the destructive case:
               it is the show that has to be scrobbled, and the confirmation
               says so before it happens. */
                .then(function () {
                  return focusDeck(function (e) {
                    return e.type === 'episode' && onBackup(e);
                  });
                })
                .then(function (e) {
                  entry = e;
                  return press('F3');
                })
                .then(function () {
                  return page.keyboard.press('Enter');
                })
                .then(function () {
                  return press('F3');
                })
                .then(function () {
                  return waitForConfirm('for the Backup copy');
                })
                .then(takeConfirm)
                /* Backup has no removeFromContinueWatching, so the app asks again —
               and says plainly that this one is not the same thing. */
                .then(function () {
                  return waitForConfirm('offering to mark it watched');
                })
                .then(function (box) {
                  if (box.title !== 'Mark 1 watched') {
                    throw new Error('the second confirmation says "' + box.title + '"');
                  }
                  if (!/cannot hide them/.test(box.note) || !/marks every episode/.test(box.note)) {
                    throw new Error(
                      'the note does not say what marking watched costs: ' + box.note,
                    );
                  }
                  if (box.rows.join(' | ') !== 'Mark them watched | > Cancel') {
                    throw new Error('the rows are: ' + box.rows.join(' | '));
                  }
                })
                /* Cancel is selected, so OK cancels — and nothing is marked. */
                .then(function () {
                  return page.keyboard.press('Enter');
                })
                .then(function () {
                  return page.waitForTimeout(200);
                })
                .then(function () {
                  const marked = deckWrites.slice(before).filter(function (u) {
                    return /scrobble/.test(u);
                  });
                  if (marked.length)
                    throw new Error('cancelling scrobbled anyway: ' + marked.join(', '));
                })
                .then(function () {
                  return press('Backspace');
                }) // out of the mode
                .then(reloadDeck)
                .then(function (row) {
                  if (
                    !row.entries.filter(function (e) {
                      return e.title === entry.title;
                    }).length
                  ) {
                    throw new Error(entry.title + ' left the row after a cancelled removal');
                  }
                })
            );
          },
        );
      })

      .then(function () {
        return step(
          'marking a part-watched series watched scrobbles the show, not the episode',
          function () {
            let entry;
            const before = deckWrites.length;
            return backToLibrary()
              .then(function () {
                return sidebarPick('Continue watching');
              })
              .then(function () {
                return focusDeck(function (e) {
                  return e.type === 'episode' && onBackup(e);
                });
              })
              .then(function (e) {
                entry = e;
                if (!e.showKey) throw new Error(e.title + ' carries no show to scrobble');
                return press('F3');
              })
              .then(function () {
                return page.keyboard.press('Enter');
              })
              .then(function () {
                return press('F3');
              })
              .then(function () {
                return waitForConfirm('to hide the episode');
              })
              .then(takeConfirm)
              .then(function () {
                return waitForConfirm('to mark the series watched');
              })
              .then(takeConfirm)
              .then(function () {
                return page.waitForTimeout(300);
              })
              .then(function () {
                const wrote = deckWrites.slice(before).filter(function (u) {
                  return u.indexOf('/:/scrobble') >= 0;
                });
                /* The episode's own key would only advance the deck to the next
                 episode and leave the series exactly where it was — which is
                 the thing the user says they are stuck in. */
                const onShow = wrote.filter(function (u) {
                  return u.indexOf('key=' + entry.showKey + '&') >= 0;
                });
                if (!onShow.length) {
                  throw new Error(
                    'nothing was scrobbled against show ' +
                      entry.showKey +
                      ': ' +
                      (wrote.join(', ') || 'no scrobble at all'),
                  );
                }
                const onEpisode = wrote.filter(function (u) {
                  return u.indexOf('key=' + entry.key + '&') >= 0;
                });
                if (onEpisode.length) {
                  throw new Error(
                    'the episode was scrobbled instead of its show: ' + onEpisode.join(', '),
                  );
                }
              })
              .then(reloadDeck)
              .then(function (row) {
                if (
                  row.entries.filter(function (e) {
                    return e.title === entry.title;
                  }).length
                ) {
                  throw new Error(entry.title + ' is still part-watched after the show was marked');
                }
              });
          },
        );
      })

      .then(function () {
        return step('an entry on both servers is cleared on each as that one allows', function () {
          let entry;
          const before = deckWrites.length;
          return (
            backToLibrary()
              .then(function () {
                return sidebarPick('Continue watching');
              })
              .then(function () {
                return focusDeck(onBoth);
              })
              .then(function (e) {
                entry = e;
                return press('F3');
              })
              .then(function () {
                return page.keyboard.press('Enter');
              })
              .then(function () {
                return press('F3');
              })
              .then(function () {
                return waitForConfirm('for the shared film');
              })
              .then(takeConfirm)
              /* Main hides it; Backup cannot, so the whole entry falls to the
             second question rather than half-vanishing. */
              .then(function () {
                return waitForConfirm('after Backup refused to hide it');
              })
              .then(takeConfirm)
              .then(function () {
                return page.waitForTimeout(300);
              })
              .then(function () {
                const wrote = deckWrites.slice(before);
                function went(path) {
                  return wrote.some(function (u) {
                    return u.indexOf(path) >= 0;
                  });
                }
                if (!went('/__plex/actions/removeFromContinueWatching')) {
                  throw new Error('Main was never asked to hide it: ' + wrote.join(', '));
                }
                if (!went('/__plex2/:/scrobble')) {
                  throw new Error('Backup was never marked watched: ' + wrote.join(', '));
                }
                /* Main had already hidden its copy, so it must not then be
               scrobbled: the fallback is for the copy that was refused, not for
               every copy of the entry. Hiding leaves watch state alone and that
               is the whole point of preferring it. */
                if (went('/__plex/:/scrobble')) {
                  throw new Error(
                    'Main was scrobbled after it had already hidden it: ' + wrote.join(', '),
                  );
                }
              })
              .then(reloadDeck)
              .then(function (row) {
                if (
                  row.entries.filter(function (e) {
                    return e.title === entry.title;
                  }).length
                ) {
                  throw new Error(entry.title + ' survived on one of the two servers');
                }
              })
          );
        });
      })
  );
};
