'use strict';
/* a series page: seasons, episodes, their copies, its theme tune */
const buildLibrary = require('../library').build;
const hasTheme = require('../mock-plex').hasTheme;

module.exports = function (h) {
  const {
    shot,
    press,
    waitFor,
    step,
    sidebarPick,
    backToLibrary,
    openShowPage,
    openSidebar,
    sidebarRows,
    playEpisode,
    detailFace,
    episodeDetails,
    holdOk,
    dottedParts,
    page,
    pageChrome,
    expectChrome,
  } = h;

  /* Two shows to open by name: one TheTVDB gave a theme tune to and one it did
     not, picked out of the same generated library the mock serves — the way
     dev/smoke.js picks its own titles. The themed one must also direct play, or
     OK on its first episode opens the copy chooser instead of playing. */
  const themed = pickShow(true),
    silent = pickShow(false);

  const ACCENT = 'rgb(244, 200, 182)';
  const WHITE = 'rgb(255, 255, 255)';
  const RING = 'rgba(255, 255, 255, 0.95) 0px 0px 0px 3px, rgba(0, 0, 0, 0.55) 0px 20px 50px 0px';
  const REST = 'rgba(0, 0, 0, 0.35) 0px 10px 24px 0px';

  function pickShow(want, profile) {
    const lib = buildLibrary({ films: h.FILMS });
    const holders = {};
    lib.servers.forEach(function (srv) {
      srv.items['3'].forEach(function (m) {
        (holders[m._show] = holders[m._show] || []).push(m);
      });
    });

    /* Search matches on a substring, so a title another one contains is not
       safe to open by name. */
    function unambiguous(title) {
      const inShows = lib.shows.filter(function (sh) {
        return sh.title.indexOf(title) >= 0;
      });
      const inFilms = lib.films.filter(function (f) {
        return f.title.indexOf(title) >= 0;
      });
      return inShows.length === 1 && inFilms.length === 0;
    }

    /* One copy only, or the two servers each bring their own encode and which
       one the page shows is not this step's to decide. */
    const wanted = profile || (want ? 'h264-eac3' : '');
    const hit = lib.shows.find(function (sh) {
      const copies = holders[sh.i] || [];
      if (hasTheme(sh.i) !== want || !copies.length) return false;
      if (wanted && (copies.length !== 1 || copies[0]._profile !== wanted)) return false;
      return unambiguous(sh.title);
    });
    if (!hit) {
      throw new Error(
        'no unambiguous show ' +
          (want ? 'with' : 'without') +
          ' a theme' +
          (profile ? ' on ' + profile : ''),
      );
    }
    return hit.title;
  }

  /* The audio element the theme plays on, and whether the show on screen even
     has one to play. */
  function themeState() {
    return page.evaluate(function () {
      const a = document.getElementById('theme');
      const show = ShowPage.current();
      return {
        src: a.getAttribute('src') || '',
        paused: a.paused,
        loop: a.loop,
        volume: a.volume,
        offered: !!(show && show.theme),
      };
    });
  }

  /* ---- holding OK on an episode, per 6e ---- */

  /** The card the menu was opened against, so the header can be checked against
      what the list actually says. */
  let held = null;

  function holdMenu() {
    return page.evaluate(function () {
      function text(host, selector) {
        const found = host.querySelector(selector);
        return found ? found.textContent.trim() : '';
      }
      const box = document.querySelector('#sh-menu');
      const open = !!box && !box.classList.contains('hidden');
      return {
        open: open,
        holding: document.getElementById('show').classList.contains('holding'),
        kicker: open ? text(box, '.menu-kicker') : '',
        title: open ? text(box, '.menu-head-title') : '',
        rows: open
          ? Array.prototype.map.call(box.querySelectorAll('.menu-row'), function (r) {
              return {
                label: text(r, '.menu-label'),
                note: text(r, '.menu-row-note'),
                icon: !!r.querySelector('.menu-icon svg'),
                sel: r.classList.contains('sel'),
              };
            })
          : [],
        box: open
          ? {
              left: box.offsetLeft,
              top: box.offsetTop,
              width: box.offsetWidth,
              height: box.offsetHeight,
            }
          : null,
        cards: Array.prototype.map.call(document.querySelectorAll('.sh-episode'), function (c) {
          return {
            on: c.classList.contains('on'),
            opacity: Number(getComputedStyle(c).opacity),
            ring: getComputedStyle(c).boxShadow,
          };
        }),
      };
    });
  }

  function selected(st) {
    const row = st.rows.find(function (r) {
      return r.sel;
    });
    return row ? row.label : 'nothing';
  }

  function focusedEpisodeRow() {
    return page.evaluate(function () {
      const on = document.querySelector('.sh-episode.on');
      if (!on) return null;
      function text(host, selector) {
        const found = host.querySelector(selector);
        return found ? found.textContent.trim() : '';
      }
      return {
        num: text(on, '.sh-ep-num'),
        title: text(on, '.sh-ep-title'),
        seen: on.classList.contains('seen') ? 'watched' : '',
      };
    });
  }

  /* The strip slides for --t-move; a rect read before that is over reports the
     position it is leaving. */
  function settle() {
    return page.waitForTimeout(500);
  }

  /* What is actually on screen, read from committed positions: a card is on
     screen when it sits wholly inside the strip that clips it. */
  function stripShape() {
    return page.evaluate(function () {
      const strip = document.getElementById('sh-strip');
      const box = strip.getBoundingClientRect();
      const cards = Array.prototype.map.call(
        document.querySelectorAll('.sh-episode'),
        function (c) {
          const r = c.getBoundingClientRect();
          const still = c.querySelector('.sh-ep-still');
          return {
            left: Math.round(r.left),
            width: Math.round(r.width),
            whole: r.left >= box.left - 1 && r.right <= Math.min(box.right, 1920) + 1,
            on: c.classList.contains('on'),
            still: still
              ? Math.round(still.offsetWidth) + 'x' + Math.round(still.offsetHeight)
              : null,
            title: (c.querySelector('.sh-ep-title') || {}).textContent || '',
          };
        },
      );
      return {
        pageHeight: document.documentElement.scrollHeight,
        stripBottom: Math.round(box.bottom),
        /* The committed offset, not a rect: a rect read mid-slide is where the
           strip is leaving, not where it is going. */
        offset: document.getElementById('sh-episodes').style.getPropertyValue('--strip-x'),
        cards: cards,
      };
    });
  }

  function castRow() {
    return page.evaluate(function () {
      return {
        label: !document.getElementById('show').classList.contains('no-cast'),
        faces: Array.prototype.map.call(document.querySelectorAll('.sh-actor'), function (a) {
          function text(sel) {
            const found = a.querySelector(sel);
            return found ? found.textContent.trim() : '';
          }
          return {
            name: text('.sh-actor-name'),
            role: text('.sh-actor-role'),
            on: a.classList.contains('on'),
          };
        }),
        episodeStillOn: !!document.querySelector('.sh-episode.on'),
      };
    });
  }

  function episodeRows() {
    return page.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.sh-episode'), function (r) {
        function text(selector) {
          const found = r.querySelector(selector);
          return found ? found.textContent.trim() : '';
        }
        return { num: text('.sh-ep-num'), seen: r.classList.contains('seen') ? 'watched' : '' };
      });
    });
  }

  /* Along to the end of the series, stopping when the focus stops moving or
     steps off the strip. */
  function toLastEpisode(left) {
    const tries = left === undefined ? 40 : left;
    if (!tries) throw new Error('never reached the end of the episode list');
    return focusedEpisodeRow().then(function (before) {
      return press('ArrowRight')
        .then(focusedEpisodeRow)
        .then(function (after) {
          if (!after) return press('ArrowLeft');
          if (before && after.num === before.num) return undefined;
          return toLastEpisode(tries - 1);
        });
    });
  }

  function onScreen(st, where) {
    if (!st.box) throw new Error('no menu box ' + where);
    if (st.box.top < 0 || st.box.top + st.box.height > 1080) {
      throw new Error(
        'the menu runs off the screen ' +
          where +
          ': top ' +
          st.box.top +
          ', ' +
          st.box.height +
          'px tall',
      );
    }
    if (st.box.left < 0 || st.box.left + st.box.width > 1920) {
      throw new Error(
        'the menu runs off the side ' +
          where +
          ': left ' +
          st.box.left +
          ', ' +
          st.box.width +
          'px wide',
      );
    }
  }

  const suite = h
    .ready()

    .then(function () {
      return step(
        'the series page wears the tab bar with TV underlined, the glows and the clock',
        function () {
          return openShowPage(themed)
            .then(pageChrome)
            .then(function (got) {
              expectChrome(got, 'TV');
            });
        },
      );
    })

    .then(function () {
      return step('a show section drills into series and episodes', function () {
        return backToLibrary()
          .then(function () {
            return sidebarPick('TV Shows');
          })
          .then(function () {
            /* The All shows row is below the visible pool, so wait on the hero
             naming the section and on the rows having been rebuilt. */
            return waitFor(
              '!document.getElementById("sidebar").classList.contains("open")',
              'the shows section',
              20000,
            );
          })
          .then(function () {
            return page.waitForTimeout(800);
          })
          .then(function () {
            return press('ArrowDown', 2);
          }) // off Continue watching
          .then(function () {
            /* Shows are not films: no runtime, no audio verdict, a series count
             instead. */
            return waitFor(
              '/\\d+ series/.test(document.querySelector("#mh-meta").textContent)',
              'a show in the masthead',
              15000,
            );
          })
          .then(function () {
            return page.keyboard.press('Enter');
          })
          .then(function () {
            return waitFor(
              '!document.getElementById("show").classList.contains("hidden") &&' +
                ' document.querySelectorAll(".sh-season").length > 0 &&' +
                ' document.querySelectorAll(".sh-episode").length > 1',
              'the show page with seasons and episodes',
              20000,
            );
          })
          .then(function () {
            return page.evaluate(function () {
              return {
                title: document.getElementById('sh-title').textContent,
                seasons: document.querySelectorAll('.sh-season').length,
                episodes: Array.prototype.map.call(
                  document.querySelectorAll('.sh-episode'),
                  function (e) {
                    return e.textContent.replace(/\s+/g, ' ');
                  },
                ),
              };
            });
          })
          .then(function (st) {
            if (!st.title) throw new Error('the show page has no title');
            /* Episode cards must carry their number and a runtime, or the list is
             just a wall of titles. */
            if (!/^\s*1/.test(st.episodes[0])) {
              throw new Error(
                'first episode row does not start with its number: ' + st.episodes[0],
              );
            }
            if (!/\d+ min/.test(st.episodes[0])) {
              throw new Error('no runtime on the episode row: ' + st.episodes[0]);
            }
          })
          .then(function () {
            return shot('show');
          })
          .then(function () {
            /* The focused episode is checked in place, so OK means something. */
            return waitFor(
              '(function(){var e=document.querySelector(".sh-episode.on");' +
                'return e && /direct play|transcode|no passable/.test(e.getAttribute("data-verdict"));})()',
              'a verdict on the focused episode',
              20000,
            );
          });
      });
    })

    .then(function () {
      /* The mock's show 1 and film 0 both have TMDB number 1000; the mock gives
         a show's pictures the number 5001000. */
      return step('a show and a film sharing a TMDB number wear their own pictures', function () {
        return page
          .evaluate(function () {
            const film = {
              type: 'movie',
              title: 'Same number',
              Guid: [{ id: 'tmdb://1000' }],
            };
            const show = {
              type: 'show',
              title: 'Same number',
              Guid: [{ id: 'tmdb://1000' }],
            };
            Art.warm(film);
            Art.warm(show);
            return new Promise(function (resolve, reject) {
              const started = Date.now();
              (function poll() {
                if (Art.heldHero(film) && Art.heldHero(show)) {
                  resolve({
                    filmTile: Art.tile(film, 176, 264),
                    showTile: Art.tile(show, 176, 264),
                    filmHero: Art.heldHero(film),
                    showHero: Art.heldHero(show),
                  });
                } else if (Date.now() - started > 15000) {
                  reject(new Error('art never landed for both'));
                } else {
                  setTimeout(poll, 100);
                }
              })();
            });
          })
          .then(function (got) {
            if (got.filmTile.indexOf('/poster/1000/') < 0)
              throw new Error('film tile ' + got.filmTile);
            if (got.filmHero.indexOf('/backdrop/1000/') < 0)
              throw new Error('film hero ' + got.filmHero);
            if (got.showTile.indexOf('/poster/5001000/') < 0)
              throw new Error('show tile ' + got.showTile);
            if (got.showHero.indexOf('/backdrop/5001000/') < 0)
              throw new Error('show hero ' + got.showHero);
          });
      });
    })

    .then(function () {
      return step('every episode row carries its still, present or not', function () {
        /* The still moved here off the rail tile. It is a picture per visible
         row on a page you drilled into, not one per tile in a 30,000 item
         walk, which is why it is affordable here and was not there. */
        return page
          .evaluate(function () {
            var rows = Array.prototype.slice.call(
              document.querySelectorAll('.sh-episode:not(.on)'),
            );
            function shape() {
              return rows.map(function (r) {
                var s = r.querySelector('.sh-ep-still');
                return {
                  height: r.offsetHeight,
                  box: s ? Math.round(s.offsetWidth) + 'x' + Math.round(s.offsetHeight) : null,
                  art: s ? getComputedStyle(s).backgroundImage : 'none',
                };
              });
            }
            var before = shape();
            /* An episode with no thumb differs from one with it only in the
           picture, so taking the picture away is that episode. */
            var blanked = rows[0] && rows[0].querySelector('.sh-ep-still');
            if (blanked) blanked.style.backgroundImage = 'none';
            var after = shape();
            if (blanked) blanked.style.backgroundImage = '';
            return { before: before, after: after };
          })
          .then(function (st) {
            if (st.before.length < 2) throw new Error('too few episode rows to judge');
            st.before.forEach(function (r, i) {
              if (r.box !== '380x214') {
                throw new Error('episode ' + i + ' has a ' + r.box + ' still box');
              }
              if (r.art === 'none') throw new Error('episode ' + i + ' drew no still');
              if (r.height !== st.before[0].height) {
                throw new Error(
                  'episode ' + i + ' is ' + r.height + 'px, not ' + st.before[0].height,
                );
              }
            });
            if (st.after[0].art !== 'none') throw new Error('the still would not blank');
            if (st.after[0].height !== st.before[0].height) {
              throw new Error(
                'an episode with no still is ' +
                  st.after[0].height +
                  'px, not ' +
                  st.before[0].height,
              );
            }
          });
      });
    })

    .then(function () {
      return step('a series with more than one season can be switched', function () {
        return page
          .evaluate(function () {
            return document.querySelectorAll('.sh-season').length;
          })
          .then(function (n) {
            if (n < 2) return; // this show has one season; nothing to switch
            return press('ArrowUp') // up off the strip, to the season bar
              .then(function () {
                /* The mock airs season N in 2000 + N, and the season's hero
                   leads its line with the year. */
                return waitFor(
                  'document.querySelector(".sh-season.on") !== null &&' +
                    ' document.getElementById("sh-meta").textContent.indexOf("2001") === 0',
                  'season 1 and its year in the hero',
                  5000,
                );
              })
              .then(function () {
                return press('ArrowRight');
              })
              .then(function () {
                return waitFor(
                  'document.getElementById("sh-meta").textContent.indexOf("2002") === 0 &&' +
                    ' document.querySelectorAll(".sh-episode .sh-ep-num").length > 0',
                  'season 2 and its episodes',
                  15000,
                );
              });
          });
      });
    })

    .then(function () {
      return step("an episode's copy chooser is reached through the series page", function () {
        return (
          page
            .evaluate(function () {
              /* Make sure we are back on the strip before holding OK. */
              return !!document.querySelector('.sh-episode');
            })
            .then(function () {
              return press('ArrowDown');
            })
            /* ◀ ▶ run along the strip now, so Episode details in the hold menu is
             the way to an episode's copies. */
            .then(episodeDetails)
            .then(function () {
              return waitFor(
                '!document.getElementById("detail").classList.contains("hidden") &&' +
                  ' document.querySelectorAll("#dt-actions .dt-act").length > 0',
                'the action row for an episode',
                20000,
              );
            })
            .then(detailFace)
            .then(function (st) {
              /* An episode has to say which show and which number it is: the show
             leads the eyebrow, the number leads the meta line. */
              const parts = dottedParts(st.eyebrow);
              if (!parts.length) throw new Error('an episode with no eyebrow at all');
              const meta = dottedParts(st.meta);
              if (!/^S\d+E\d+$/.test(meta[0])) {
                throw new Error('no season/episode leading the meta line: ' + st.meta);
              }
              /* TMDB is never asked about an episode, so there is no score to show. */
              if (/★/.test(st.meta))
                throw new Error('an episode with a score from nowhere: ' + st.meta);
            })
            .then(function () {
              return shot('episode-copies');
            })
            .then(backToLibrary)
        );
      });
    })

    .then(function () {
      return step('a series with a theme plays it, quietly and looping', function () {
        return openShowPage(themed)
          .then(function () {
            return waitFor(
              '(function(){var a=document.getElementById("theme");' +
                'return !a.paused && a.volume > 0.3;})()',
              'the theme playing, faded up',
              10000,
            );
          })
          .then(themeState)
          .then(function (st) {
            if (!st.offered) throw new Error(themed + ' was picked for its theme and has none');
            if (st.src.indexOf('http://localhost:') !== 0 || st.src.indexOf('/theme/') < 0) {
              throw new Error("the theme is not the server's theme file: " + st.src);
            }
            if (!st.loop) throw new Error('the theme does not loop');
            if (st.volume > 0.4)
              throw new Error('the theme plays at ' + st.volume + ', not quietly');
          });
      });
    })

    .then(function () {
      return step('BACK off the show page stops the theme', function () {
        return press('Backspace')
          .then(function () {
            return page.waitForTimeout(150);
          })
          .then(themeState)
          .then(function (st) {
            if (!st.paused) throw new Error('the theme followed us off the page');
            if (st.src) throw new Error('the theme still holds a source: ' + st.src);
          });
      });
    })

    .then(function () {
      return step(
        'yellow on a playing series goes to Kids, silences it, and BACK is Home',
        function () {
          const kidsUp = '/Popular kids films/.test(document.querySelector("#rows").textContent)';
          return openShowPage(themed)
            .then(function () {
              return waitFor(
                '!document.getElementById("theme").paused',
                'the theme playing',
                10000,
              );
            })
            .then(function () {
              return press('F4');
            })
            .then(function () {
              return waitFor(
                kidsUp + ' && document.getElementById("show").classList.contains("hidden")',
                'the kids rows over the series page',
                20000,
              );
            })
            .then(themeState)
            .then(function (st) {
              if (!st.paused || st.src) throw new Error('the theme followed us to Kids: ' + st.src);
              return press('Backspace');
            })
            .then(function () {
              return waitFor(
                '!' + kidsUp + ' && document.getElementById("show").classList.contains("hidden")',
                'the library, not the series',
              );
            });
        },
      );
    })

    .then(function () {
      return step('a series without a theme is silent', function () {
        return openShowPage(silent)
          .then(function () {
            return page.waitForTimeout(400);
          })
          .then(themeState)
          .then(function (st) {
            if (st.offered) throw new Error(silent + ' was picked for having no theme and has one');
            if (st.src || !st.paused) throw new Error('something played anyway: ' + st.src);
          });
      });
    })

    .then(function () {
      return step('starting an episode stops the theme dead', function () {
        return (
          openShowPage(themed)
            .then(function () {
              return waitFor(
                '!document.getElementById("theme").paused',
                'the theme playing again',
                10000,
              );
            })
            /* Episode 1 of this show direct plays, so OK plays it rather than
           opening the copy chooser. */
            .then(function () {
              return playEpisode(1, 1);
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("video").classList.contains("hidden")',
                'playback to start',
                20000,
              );
            })
            .then(themeState)
            .then(function (st) {
              if (!st.paused) throw new Error('the theme is still playing over the episode');
              /* A paused element with a source still holds the pipeline, which on
             ARC is the whole problem. */
              if (st.src) throw new Error('the theme still holds a source: ' + st.src);
            })
            .then(backToLibrary)
        );
      });
    })

    .then(function () {
      return step('theme music can be turned off, and off survives a reload', function () {
        return (
          sidebarPick('Theme music: on')
            .then(function () {
              return openShowPage(themed);
            })
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(themeState)
            .then(function (st) {
              if (!st.offered) throw new Error(themed + ' lost its theme');
              if (st.src || !st.paused)
                throw new Error('turned off and it played anyway: ' + st.src);
            })
            .then(function () {
              return page.reload();
            })
            .then(h.ready)
            .then(openSidebar)
            .then(sidebarRows)
            .then(function (rows) {
              if (rows.indexOf('Theme music: off') < 0) {
                throw new Error('off did not survive the reload: ' + rows.join(' | '));
              }
            })
            .then(function () {
              return press('Backspace');
            })
            /* Leave it as it was found: everything after this expects the default. */
            .then(function () {
              return sidebarPick('Theme music: off');
            })
            .then(backToLibrary)
        );
      });
    });

  /* Two chains, not one: past this length oxfmt parenthesises the whole thing
     and re-indents every step above, so joining them is a 600-line diff. */
  return (
    suite

      .then(function () {
        return step('holding OK on an episode opens its menu against the card', function () {
          return openShowPage(themed)
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(focusedEpisodeRow)
            .then(function (ep) {
              if (!ep) throw new Error('no focused episode to hold OK on');
              held = ep;
            })
            .then(holdOk)
            .then(holdMenu)
            .then(function (st) {
              if (!st.open) throw new Error('holding OK opened no menu');
              if (!st.holding) throw new Error('the page never went behind the scrim');

              const labels = st.rows.map(function (r) {
                return r.label;
              });
              const want = [
                'Mark as watched',
                'Mark all up to here',
                'Play from start',
                'Episode details',
              ];
              if (labels.join(' | ') !== want.join(' | ')) {
                throw new Error('the menu reads "' + labels.join(' | ') + '"');
              }
              st.rows.forEach(function (r) {
                if (!r.icon) throw new Error('the row "' + r.label + '" drew no icon');
              });

              /* The header names *this* episode, which is the whole point of
             anchoring the menu to a card rather than centring it. */
              if (!new RegExp('^S\\d+ E' + held.num + '$').test(st.kicker)) {
                throw new Error('the kicker reads "' + st.kicker + '" for episode ' + held.num);
              }
              if (st.title !== held.title) {
                throw new Error(
                  'the menu heads "' + st.title + '", the card says "' + held.title + '"',
                );
              }
              if (st.rows[1].note.indexOf('E' + held.num) < 0) {
                throw new Error(
                  '"Mark all up to here" spans "' + st.rows[1].note + '", not up to E' + held.num,
                );
              }
              if (!/\d+ min/.test(st.rows[2].note)) {
                throw new Error('"Play from start" has no runtime: "' + st.rows[2].note + '"');
              }

              /* The held card keeps full brightness; everything else drops. */
              const on = st.cards.filter(function (c) {
                return c.on;
              });
              const rest = st.cards.filter(function (c) {
                return !c.on;
              });
              if (on.length !== 1) throw new Error(on.length + ' cards are held at once');
              if (rest.length < 2) throw new Error('only ' + rest.length + ' other cards to judge');
              if (on[0].opacity !== 1) throw new Error('the held card sits at ' + on[0].opacity);
              rest.forEach(function (c, i) {
                if (c.opacity > 0.5) throw new Error('card ' + i + ' did not dim: ' + c.opacity);
              });
              if (!/rgb/.test(on[0].ring)) {
                throw new Error('the held card has no ring: ' + on[0].ring);
              }
            })
            .then(function () {
              return shot('episode-hold-menu');
            });
        });
      })

      .then(function () {
        return step('▲ ▼ walk the menu rows, and ◀ closes it', function () {
          return holdMenu()
            .then(function (st) {
              if (!st.open) throw new Error('the menu closed itself between steps');
              if (!st.rows[0].sel) throw new Error('the menu landed on "' + selected(st) + '"');
            })
            .then(function () {
              return press('ArrowDown', 2);
            })
            .then(holdMenu)
            .then(function (st) {
              if (!st.rows[2].sel) throw new Error('two downs landed on "' + selected(st) + '"');
            })
            .then(function () {
              return press('ArrowUp');
            })
            .then(holdMenu)
            .then(function (st) {
              if (!st.rows[1].sel) throw new Error('one up landed on "' + selected(st) + '"');
            })
            .then(function () {
              return press('ArrowLeft');
            })
            .then(holdMenu)
            .then(function (st) {
              if (st.open) throw new Error('◀ left the menu up');
              if (st.holding) throw new Error('the scrim outlived the menu');
              if (!st.cards.length) throw new Error('the episode list went with it');
              st.cards.forEach(function (c, i) {
                if (c.opacity !== 1) throw new Error('card ' + i + ' stayed dim: ' + c.opacity);
              });
            });
        });
      })

      /* The step that matters. A long press that quietly breaks ordinary playback
     is the expensive way to get this wrong, and OK moving to keyup is exactly
     the change that could do it. */
      .then(function () {
        return step('a normal OK press still plays the episode', function () {
          return playEpisode(1, 1)
            .then(function () {
              return waitFor(
                '!document.getElementById("video").classList.contains("hidden")',
                'playback from a short OK press',
                20000,
              );
            })
            .then(holdMenu)
            .then(function (st) {
              if (st.open) throw new Error('a short press opened the hold menu as well');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('the menu is clamped on screen at both ends of the list', function () {
          let first = null;
          return openShowPage(themed)
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(function () {
              return press('ArrowUp'); // to the season bar, above the strip
            })
            .then(function () {
              return press('ArrowDown'); // and back onto the strip
            })
            .then(function () {
              return press('ArrowLeft', 30); // and along to the first episode
            })
            .then(holdOk)
            .then(holdMenu)
            .then(function (st) {
              if (!st.open) throw new Error('no menu on the first episode');
              onScreen(st, 'on the first episode');
              first = st.box;
            })
            .then(function () {
              return press('Backspace');
            })
            .then(toLastEpisode)
            .then(holdOk)
            .then(holdMenu)
            .then(function (st) {
              if (!st.open) throw new Error('no menu on the last episode');
              onScreen(st, 'on the last episode');
              /* Without this the clamp could be a constant position and both
             readings would pass. Every card in a strip shares a top, so it is
             the left that has to have moved. */
              if (st.box.left === first.left) {
                throw new Error('the menu did not follow the card: both at left ' + first.left);
              }
            })
            .then(function () {
              return press('Backspace');
            });
        });
      })

      .then(function () {
        /* The remote repeats keydown for as long as OK is held. Playwright's
           keyboard.down() sends exactly one, so holdOk() above cannot produce
           the stream the panel produces — and the bug this catches shipped to
           the TV precisely because no step could see it. Dispatch the repeats
           page-side instead. */
        return step('a held OK is one gesture, not a stream of confirmations', function () {
          const before = h.deckWrites.length;
          return page
            .evaluate(function () {
              function ok(repeat) {
                const e = document.createEvent('Event');
                e.initEvent('keydown', true, true);
                Object.defineProperty(e, 'keyCode', { get: () => 13 });
                Object.defineProperty(e, 'repeat', { get: () => repeat });
                document.dispatchEvent(e);
              }
              ok(false);
              for (let i = 0; i < 8; i++) ok(true);
            })
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(holdMenu)
            .then(function (st) {
              if (!st.open) {
                throw new Error('eight repeats of a held OK left no menu open');
              }
              const wrote = h.deckWrites.slice(before).filter(function (u) {
                return u.indexOf('/:/scrobble') >= 0;
              });
              if (wrote.length) {
                throw new Error(
                  'holding OK confirmed the focused row ' +
                    wrote.length +
                    ' time(s) without a release: ' +
                    wrote.join(', '),
                );
              }
            })
            .then(function () {
              return page.keyboard.up('Enter');
            })
            .then(function () {
              return page.keyboard.press('Backspace');
            })
            .then(function () {
              return page.waitForTimeout(250);
            });
        });
      })

      .then(function () {
        return step('Mark as watched scrobbles the episode and the row says so', function () {
          const before = h.deckWrites.length;
          return holdOk()
            .then(holdMenu)
            .then(function (st) {
              if (!st.open || !st.rows[0].sel) {
                throw new Error('the menu did not open on Mark as watched: ' + selected(st));
              }
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return page.waitForTimeout(700);
            })
            .then(function () {
              const wrote = h.deckWrites.slice(before).filter(function (u) {
                return u.indexOf('/:/scrobble') >= 0;
              });
              if (!wrote.length) throw new Error('OK on Mark as watched scrobbled nothing');
              if (wrote.length !== 1) {
                throw new Error(
                  'one copy of this episode, ' + wrote.length + ' scrobbles: ' + wrote.join(', '),
                );
              }
            })
            .then(focusedEpisodeRow)
            .then(function (ep) {
              if (ep.seen !== 'watched') throw new Error('the row still reads "' + ep.seen + '"');
            });
        });
      })

      .then(function () {
        return step('Play from start plays the episode from the menu', function () {
          return holdOk()
            .then(function () {
              return press('ArrowDown', 2);
            })
            .then(holdMenu)
            .then(function (st) {
              if (selected(st) !== 'Play from start') {
                throw new Error('two downs landed on "' + selected(st) + '"');
              }
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("video").classList.contains("hidden")',
                'playback from the hold menu',
                20000,
              );
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('Episode details opens the film page for that episode', function () {
          return openShowPage(themed)
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(focusedEpisodeRow)
            .then(function (ep) {
              held = ep;
            })
            .then(holdOk)
            .then(function () {
              return press('ArrowDown', 3);
            })
            .then(holdMenu)
            .then(function (st) {
              if (selected(st) !== 'Episode details') {
                throw new Error('three downs landed on "' + selected(st) + '"');
              }
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("detail").classList.contains("hidden") &&' +
                  ' document.querySelectorAll("#dt-actions .dt-act").length > 0',
                'the film page for the episode',
                20000,
              );
            })
            .then(function () {
              return page.evaluate(function () {
                return document.getElementById('dt-title').textContent.trim();
              });
            })
            .then(function (title) {
              if (title !== held.title) {
                throw new Error('the film page opened on "' + title + '", not ' + held.title);
              }
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('Mark all up to here marks that stretch and no more', function () {
          let before = 0;
          return openShowPage(themed)
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(function () {
              return press('ArrowUp'); // to the season bar
            })
            .then(function () {
              return press('ArrowDown'); // and back onto the strip
            })
            .then(function () {
              return press('ArrowLeft', 30); // along to the first episode
            })
            .then(function () {
              return press('ArrowRight', 2); // and on to the third
            })
            .then(focusedEpisodeRow)
            .then(function (ep) {
              if (ep.num !== '3') throw new Error('landed on episode ' + ep.num + ', wanted 3');
              before = h.deckWrites.length;
            })
            .then(holdOk)
            .then(holdMenu)
            .then(function (st) {
              if (!/^S\d+ E1–E3$/.test(st.rows[1].note)) {
                throw new Error('the row spans "' + st.rows[1].note + '", not E1 to E3');
              }
            })
            .then(function () {
              return press('ArrowDown');
            })
            .then(holdMenu)
            .then(function (st) {
              if (selected(st) !== 'Mark all up to here') {
                throw new Error('one down landed on "' + selected(st) + '"');
              }
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return page.waitForTimeout(900);
            })
            .then(function () {
              /* One copy of this show, so one scrobble an episode: three
                 episodes, three writes, and a fourth would mean the slice runs
                 past the card that was held. */
              const wrote = h.deckWrites.slice(before).filter(function (u) {
                return u.indexOf('/:/scrobble') >= 0;
              });
              if (wrote.length !== 3) {
                throw new Error(
                  'E1 to E3 scrobbled ' + wrote.length + ' times: ' + (wrote.join(', ') || 'never'),
                );
              }
            })
            .then(episodeRows)
            .then(function (rows) {
              const seen = {};
              rows.forEach(function (r) {
                seen[r.num] = r.seen;
              });
              ['1', '2', '3'].forEach(function (n) {
                if (seen[n] !== 'watched') {
                  throw new Error('episode ' + n + ' reads "' + seen[n] + '", not watched');
                }
              });
              /* The control: the stretch stops at the card that was held. */
              if (seen['4'] === undefined) throw new Error('no fourth episode to check against');
              if (seen['4'] === 'watched') throw new Error('episode 4 was marked as well');
            })
            .then(backToLibrary);
        });
      })

      /* ---- 6d ---- */

      .then(function () {
        return step('a whole row of landscape stills sits on screen unscrolled', function () {
          return openShowPage(themed)
            .then(function () {
              return page.waitForTimeout(500);
            })
            .then(stripShape)
            .then(function (st) {
              if (st.cards.length < 4) {
                throw new Error('only ' + st.cards.length + ' episode cards drawn');
              }
              const whole = st.cards.filter(function (c) {
                return c.whole;
              });
              if (whole.length < 4) {
                throw new Error(whole.length + ' cards fit the screen whole, wanted at least 4');
              }
              st.cards.forEach(function (c, i) {
                const size = c.on ? '440x248' : '380x214';
                if (c.width !== Number(size.split('x')[0])) {
                  throw new Error('card ' + i + ' is ' + c.width + 'px wide');
                }
                if (c.still !== size) {
                  throw new Error('card ' + i + ' has a ' + c.still + ' still, not ' + size);
                }
                if (!c.title) throw new Error('card ' + i + ' has no title');
              });
              /* 32px after each card, read off the cards rather than assumed. */
              const stride = st.cards[2].left - st.cards[1].left;
              const after = st.cards[1].on ? 472 : 412;
              if (stride !== after) {
                throw new Error('the cards step by ' + stride + 'px, not ' + after);
              }
              /* The point of the compressed header: no scrolling to see them. */
              if (st.stripBottom > 1080) {
                throw new Error('the strip runs to ' + st.stripBottom + 'px, past the screen');
              }
              if (st.pageHeight > 1080) {
                throw new Error('the page scrolls: ' + st.pageHeight + 'px tall');
              }
            })
            .then(function () {
              return shot('show-6d');
            });
        });
      })

      .then(function () {
        return step('◀ ▶ run along the strip and it winds to follow', function () {
          return stripShape()
            .then(function (st) {
              const at = st.cards.findIndex(function (c) {
                return c.on;
              });
              if (at < 0) throw new Error('no focused card to start from');
              return press('ArrowLeft', 30); // back to the first
            })
            .then(settle)
            .then(stripShape)
            .then(function (st) {
              if (!st.cards[0].on) throw new Error('◀ did not reach the first card');
              if (st.offset !== '0px') {
                throw new Error('the strip sits at ' + st.offset + ' on the first card');
              }
              if (!st.cards[0].whole) throw new Error('the first card is not wholly on screen');
              return press('ArrowRight', 3);
            })
            .then(settle)
            .then(stripShape)
            .then(function (st) {
              if (!st.cards[3].on) {
                const at = st.cards.findIndex(function (c) {
                  return c.on;
                });
                throw new Error('three ▶ landed on card ' + at + ', not 3');
              }
              /* The board's focused card is the fourth, so the strip has not
                 wound yet; one more and it winds by a card. */
              if (st.offset !== '0px') {
                throw new Error('the strip wound to ' + st.offset + ' on the fourth card');
              }
              if (!st.cards[3].whole) throw new Error('the focused card is not wholly on screen');
              return press('ArrowRight');
            })
            .then(settle)
            .then(stripShape)
            .then(function (st) {
              if (!st.cards[4].on) throw new Error('a fourth ▶ did not reach card 4');
              if (st.offset !== '-412px') {
                throw new Error('the strip wound to ' + st.offset + ', not -412px');
              }
              if (!st.cards[4].whole) throw new Error('the focused card is not wholly on screen');
            });
        });
      })

      .then(function () {
        return step('▼ off the strip reaches the cast, and ◀ ▶ run along it', function () {
          return castRow()
            .then(function (st) {
              if (!st.faces.length) throw new Error('the show drew no cast at all');
              if (!st.label) throw new Error('the cast row is labelled as absent');
              const named = st.faces.filter(function (f) {
                return f.name && f.role;
              });
              if (named.length !== st.faces.length) {
                throw new Error(
                  named.length + ' of ' + st.faces.length + ' faces carry a name and a part',
                );
              }
              if (
                st.faces.some(function (f) {
                  return f.on;
                })
              ) {
                throw new Error('the cast is focused before ▼ was pressed');
              }
              return press('ArrowDown');
            })
            .then(castRow)
            .then(function (st) {
              if (!st.faces[0].on) throw new Error('▼ did not land on the first cast member');
              if (st.episodeStillOn) throw new Error('the episode kept its ring as well');
              return press('ArrowRight', 2);
            })
            .then(castRow)
            .then(function (st) {
              if (!st.faces[2].on) {
                const at = st.faces.findIndex(function (f) {
                  return f.on;
                });
                throw new Error('two ▶ landed on face ' + at + ', not 2');
              }
              return press('ArrowUp');
            })
            .then(castRow)
            .then(function (st) {
              if (!st.episodeStillOn) throw new Error('▲ did not go back to the episodes');
              if (
                st.faces.some(function (f) {
                  return f.on;
                })
              ) {
                throw new Error('the cast kept its ring');
              }
            })
            .then(function () {
              return shot('show-cast');
            });
        });
      })

      .then(function () {
        return step(
          'fourteen series sit on one line and the focused one stays in the bar',
          function () {
            return openShowPage(pickLong())
              .then(function () {
                return press('ArrowUp');
              })
              .then(function () {
                return waitFor(
                  'document.querySelectorAll(".sh-season").length === 14',
                  'fourteen seasons in the bar',
                  15000,
                );
              })
              .then(function () {
                return waitFor(
                  'Array.prototype.every.call(document.querySelectorAll(".sh-season"), function (c, i) { return c.textContent === "Season " + (i + 1); })',
                  'fourteen seasons each named Season N',
                );
              })
              .then(function () {
                return page.evaluate(function () {
                  const chips = document.querySelectorAll('.sh-season');
                  /* By the middle: the shown one is larger, and the bar centres them. */
                  const middles = {};
                  Array.prototype.forEach.call(chips, function (c) {
                    const r = c.getBoundingClientRect();
                    middles[Math.round((r.top + r.bottom) / 2)] = true;
                  });
                  return Object.keys(middles).length;
                });
              })
              .then(function (lines) {
                if (lines !== 1) throw new Error('the seasons sit on ' + lines + ' lines');
                let walk = Promise.resolve();
                for (let n = 0; n < 13; n++) {
                  walk = walk.then(function () {
                    return press('ArrowRight');
                  });
                }
                return walk;
              })
              .then(function () {
                return waitFor(
                  'document.querySelectorAll(".sh-season")[13].classList.contains("on")',
                  'the last series focused',
                );
              })
              .then(function () {
                /* Read page-side once the 180ms slide has settled. */
                return page.evaluate(function () {
                  return new Promise(function (resolve) {
                    setTimeout(function () {
                      const chip = document.querySelector('.sh-season.on').getBoundingClientRect();
                      const bar = document
                        .getElementById('sh-seasons-window')
                        .getBoundingClientRect();
                      const strip = document
                        .querySelector('.sh-episode .sh-ep-still')
                        .getBoundingClientRect();
                      resolve({
                        /* offsetWidth rounds, so a chip can overhang by a fraction. */
                        inside: chip.left >= bar.left - 1 && chip.right <= bar.right + 1,
                        above: chip.bottom <= strip.top,
                        right: Math.round(chip.right),
                      });
                    }, 600);
                  });
                });
              })
              .then(function (st) {
                if (!st.inside) throw new Error('the focused season is outside the bar');
                if (!st.above) throw new Error('the focused season is under the episode strip');
                if (!(st.right > 0)) throw new Error('no chip was measured');
              })
              .then(backToLibrary);
          },
        );
      })

      /* ---- the Series board: resume, season and many ---- */

      .then(function () {
        return step('the resume state is the board: hero, season bar and cards', function () {
          return openShowPage(resumeShow().title)
            .then(function () {
              return waitFor(
                '/ · Resume$/.test(document.getElementById("sh-eyebrow").textContent) &&' +
                  ' !document.getElementById("sh-pill").classList.contains("hidden") &&' +
                  ' document.querySelectorAll(".sh-actor").length > 0',
                'the resume hero with its pill and the cast',
                20000,
              );
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              const head = b.head;
              same(head.eyebrow.box.left, 96, 'eyebrow left');
              same(head.eyebrow.box.top, 150, 'eyebrow top');
              same(head.eyebrow.size, '24px', 'eyebrow size');
              same(head.eyebrow.weight, '600', 'eyebrow weight');
              same(head.eyebrow.spacing, '3px', 'eyebrow letter spacing');
              same(head.eyebrow.color, ACCENT, 'eyebrow colour');
              matches(head.eyebrow.text, /^Season 1 · Episode \d+ · Resume$/i, 'eyebrow');
              same(head.title.text, resumeShow().title, 'title');
              same(head.title.box.top, 187, 'title top');
              same(head.title.size, '92px', 'title size');
              same(head.title.weight, '700', 'title weight');
              same(head.title.spacing, '-1px', 'title letter spacing');
              same(head.title.transform, 'uppercase', 'title case');
              matches(head.title.family, /Space Grotesk/, 'title family');
              same(head.logo.box.width + 'x' + head.logo.box.height, '44x44', 'service box');
              same(head.logo.radius, '12px', 'service box radius');
              same(head.service.size, '26px', 'service name size');
              same(head.service.weight, '600', 'service name weight');
              same(head.service.box.left - head.logo.box.right, 12, 'service name gap');
              same(head.meta.size, '28px', 'meta size');
              same(head.meta.color, 'rgba(255, 255, 255, 0.78)', 'meta colour');
              matches(head.meta.text, /^.+ · \d+ min$/, 'meta line');
              same(head.meta.box.left - head.serviceBox.box.right, 28, 'meta gap');
              same(head.pill.text, 'New season', 'pill');
              same(head.pill.border, '1px ' + ACCENT, 'pill border');
              same(head.pill.size, '22px', 'pill size');
              same(head.pill.weight, '600', 'pill weight');
              same(head.pill.padding, '4px 16px', 'pill padding');
              same(head.pill.box.left - head.meta.box.right, 28, 'pill gap');
              same(head.summary.size, '28px', 'synopsis size');
              same(head.summary.line, '39.2px', 'synopsis line height');
              same(head.summary.box.width, 860, 'synopsis width');
              same(head.summary.color, 'rgba(255, 255, 255, 0.88)', 'synopsis colour');
              if (!head.summary.text) throw new Error('the episode has no synopsis');

              same(b.legend.box.right, 1824, 'legend right');
              same(b.legend.box.top, 190, 'legend top');
              same(
                b.legend.items.join(' | '),
                'OKResume | Add to list | Mark watched | Recap',
                'legend',
              );

              same(b.bar.box.top, 520, 'season bar top');
              same(b.bar.box.left, 96, 'season bar left');
              same(b.bar.box.width, 1728, 'season bar width');
              const cur = b.seasons.filter((one) => one.cur);
              same(cur.length, 1, 'shown seasons');
              same(cur[0].text, 'Season 1', 'shown season');
              same(cur[0].size, '40px', 'shown season size');
              same(cur[0].border, '4px ' + ACCENT, 'shown season underline');
              same(cur[0].box.top, 520, 'shown season top');
              same(cur[0].box.height, 61, 'shown season height');
              same(b.window.box.bottom >= cur[0].box.bottom, true, 'the underline inside the bar');
              b.seasons.forEach(function (one, at) {
                matches(one.family, /Space Grotesk/, 'season ' + at + ' family');
                same(one.weight, '600', 'season ' + at + ' weight');
                if (one.cur) return;
                same(one.size, '32px', 'season ' + at + ' size');
                same(one.color, 'rgba(255, 255, 255, 0.42)', 'season ' + at + ' colour');
              });
              if (b.seasons.length < 2) throw new Error('one season, no gap to measure');
              same(b.seasons[1].box.left - b.seasons[0].box.right, 36, 'season gap');
              same(b.arrows.filter((one) => one.shown).length, 0, 'arrows off the bar');
              same(b.count.box.right, 1824, 'counter right');
              same(b.count.size, '26px', 'counter size');
              same(b.count.box.top, 535, 'counter top');
              const focused = b.cards.findIndex((card) => card.on);
              same(b.count.text, focused + 1 + ' of ' + b.cards.length, 'counter');

              const first = b.cards[0];
              same(first.still.box.top, 590, 'first card top');
              same(first.still.box.left, 96, 'first card left');
              const visible = b.cards.filter((card) => card.still.box.left < 1920);
              visible.forEach(function (card, at) {
                const size = card.on ? '440x248' : '380x214';
                same(card.still.box.width + 'x' + card.still.box.height, size, 'card ' + at);
                same(card.still.radius, '14px', 'card ' + at + ' radius');
                same(card.still.shadow, card.on ? RING : REST, 'card ' + at + ' shadow');
                same(card.num.size, '46px', 'card ' + at + ' number size');
                same(card.num.weight, '700', 'card ' + at + ' number weight');
                matches(card.num.family, /Space Grotesk/, 'card ' + at + ' number family');
                same(card.num.box.left - card.still.box.left, 18, 'card ' + at + ' number left');
                same(
                  card.still.box.bottom - card.num.box.bottom,
                  10,
                  'card ' + at + ' number bottom',
                );
                same(card.title.size, '28px', 'card ' + at + ' title size');
                same(card.title.weight, '600', 'card ' + at + ' title weight');
                same(
                  card.title.color,
                  card.on ? WHITE : 'rgba(255, 255, 255, 0.72)',
                  'card ' + at + ' title colour',
                );
                same(card.title.box.top - card.still.box.bottom, 14, 'card ' + at + ' title gap');
                same(card.sub.size, '22px', 'card ' + at + ' sub size');
                same(card.sub.box.top - card.title.box.bottom, 2, 'card ' + at + ' sub gap');
                if (at > 0) {
                  same(card.still.box.left - visible[at - 1].still.box.right, 32, 'card gap ' + at);
                }
              });
              same(focused, 2, 'the resume episode is focused');

              const seen = b.cards.filter((card) => card.seen);
              if (seen.length !== 2) throw new Error(seen.length + ' watched cards, want 2');
              seen.forEach(function (card) {
                same(card.tick.shown, true, 'a tick on a watched card');
                same(card.tick.box.width + 'x' + card.tick.box.height, '40x40', 'tick size');
                same(card.tick.box.top - card.still.box.top, 12, 'tick top');
                same(card.still.box.right - card.tick.box.right, 12, 'tick right');
              });
              same(b.cards[3].tick.shown, false, 'a tick on an unwatched card');

              const resumed = b.cards[2];
              same(resumed.bar.shown, true, 'the progress bar');
              same(resumed.bar.box.height, 6, 'progress height');
              same(resumed.bar.bg, 'rgba(255, 255, 255, 0.3)', 'progress track');
              same(resumed.barFill.bg, WHITE, 'progress fill');
              if (!(resumed.barFill.box.width > 0)) throw new Error('the progress fill is empty');
              matches(resumed.sub.text, /^\d+ min left$/, 'resume sub');
              same(resumed.sub.color, ACCENT, 'resume sub colour');

              /* The next one keeps its title; the ones after it do not. */
              const next = b.cards[3];
              same(next.hid, false, 'the next episode hidden');
              matches(next.sub.text, /^\d+ min$/, 'next sub');
              same(next.sub.color, 'rgba(255, 255, 255, 0.55)', 'sub colour');
              const after = b.cards.slice(4);
              if (!after.length) throw new Error('no episodes past the next to hide');
              after.forEach(function (card) {
                same(card.hid, true, 'episode ' + card.num.text + ' hidden');
                same(card.title.text, 'Episode ' + card.num.text, 'hidden title');
                same(card.sub.text, 'Hidden until watched', 'hidden sub');
                same(card.veil.shown, true, 'hidden veil');
                same(card.veil.bg, 'rgba(11, 9, 18, 0.62)', 'hidden veil colour');
              });

              castPeek(b);
            })
            .then(function () {
              return shot('series-resume');
            });
        });
      })

      .then(function () {
        return step('▲ is the season state, and a later season hides its titles', function () {
          return press('ArrowUp')
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.atSeasons, true, 'the page in its season state');
              same(b.strip.opacity, '0.5', 'episodes behind the bar');
              same(b.cards.filter((card) => card.on).length, 0, 'focused cards');
              const arrows = b.arrows.filter((one) => one.shown);
              same(arrows.length, 2, 'arrows either side');
              arrows.forEach(function (one) {
                same(one.box.width + 'x' + one.box.height, '30x30', 'arrow size');
              });
              same(arrows[0].box.left, 96, 'first arrow');
              same(arrows[0].box.top, 536, 'arrow top');
              same(b.seasons[0].box.left - arrows[0].box.right, 36, 'arrow gap');
              matches(b.head.eyebrow.text, /^Season 1 · \d+ episodes$/i, 'season eyebrow');
              matches(b.head.meta.text, /^2001 · (.+ · )?Returning$/, 'season line');
              same(b.head.pill.text, 'New season', 'season pill');
              same(b.legend.items[0], 'OKOpen season', 'OK on a season');
              same(b.count.text, '1 of ' + b.seasons.length, 'season counter');
              castPeek(b);
              return press('ArrowRight');
            })
            .then(function () {
              return waitFor(
                '/^Season 2/i.test(document.getElementById("sh-eyebrow").textContent) &&' +
                  ' document.querySelectorAll(".sh-episode .sh-ep-num").length > 1',
                'season 2 and its episodes',
                15000,
              );
            })
            .then(board)
            .then(function (b) {
              same(b.seasons[1].cur, true, 'season 2 shown');
              same(b.count.text, '2 of ' + b.seasons.length, 'season counter');
              b.cards.forEach(function (card) {
                same(card.hid, true, 'episode ' + card.num.text + ' of a later season hidden');
                same(card.title.text, 'Episode ' + card.num.text, 'hidden title');
              });
            })
            .then(function () {
              return shot('series-season');
            })
            .then(function () {
              return press('ArrowLeft');
            })
            .then(function () {
              return waitFor(
                '/^Season 1/i.test(document.getElementById("sh-eyebrow").textContent) &&' +
                  ' document.querySelectorAll(".sh-episode .sh-ep-num").length > 1',
                'season 1 again',
                15000,
              );
            })
            .then(function () {
              return press('ArrowDown');
            });
        });
      })

      .then(function () {
        return step('red marks the focused episode watched, and back', function () {
          const writes = [];
          function watch(request) {
            if (/\/:\/(un)?scrobble\?/.test(request.url())) writes.push(request.url());
          }
          page.on('request', watch);
          return settle()
            .then(board)
            .then(function (b) {
              const at = b.cards.findIndex((card) => card.on);
              same(at, 2, 'back on the resume episode');
              return press('ArrowRight');
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.cards[3].on, true, 'the next episode focused');
              same(b.cards[4].hid, true, 'the one after it hidden');
              same(b.legend.items[2], 'Mark watched', 'red before');
              return press('F1');
            })
            .then(function () {
              return waitFor(
                'document.querySelectorAll(".sh-episode")[3].classList.contains("seen")',
                'the tick on the marked episode',
              );
            })
            .then(board)
            .then(function (b) {
              same(writes.filter((url) => url.indexOf('/:/scrobble?') >= 0).length, 1, 'scrobbles');
              same(b.cards[3].tick.shown, true, 'the tick');
              same(b.cards[4].hid, false, 'the one after it once this is watched');
              same(b.legend.items[2], 'Mark unwatched', 'red after');
              return press('F1');
            })
            .then(function () {
              return waitFor(
                '!document.querySelectorAll(".sh-episode")[3].classList.contains("seen")',
                'the tick gone again',
              );
            })
            .then(board)
            .then(function (b) {
              same(
                writes.filter((url) => url.indexOf('/:/unscrobble?') >= 0).length,
                1,
                'unscrobbles',
              );
              same(b.cards[4].hid, true, 'the one after it hidden again');
            })
            .then(
              function () {
                page.off('request', watch);
              },
              function (error) {
                page.off('request', watch);
                throw error;
              },
            )
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('many seasons all read Season N, and asked for once they settle', function () {
          const long = buildLibrary({ films: h.FILMS }).shows.find(
            (show) => show.seasons.length === 14,
          );
          const asked = [];
          function watch(request) {
            const hit = /\/library\/metadata\/(\d+)\/children/.exec(request.url());
            if (hit) asked.push(Number(hit[1]));
          }
          return openShowPage(pickLong())
            .then(function () {
              return press('ArrowUp');
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              const arrow = b.arrows.find((one) => one.shown);
              same(b.seasons[0].box.left - arrow.box.right, 36, 'arrow to season');
              same(
                b.seasons.map((one) => one.text).join(','),
                Array.from({ length: 14 }, (_, at) => 'Season ' + (at + 1)).join(','),
                'the seasons',
              );
              b.seasons.forEach(function (one, at) {
                if (one.cur) {
                  same(one.size, '40px', 'shown season size');
                  same(one.border, '4px ' + ACCENT, 'shown season underline');
                  same(b.window.box.bottom >= one.box.bottom, true, 'the underline inside the bar');
                } else {
                  same(one.size, '32px', 'season ' + at + ' size');
                }
                if (at) same(one.box.left - b.seasons[at - 1].box.right, 36, 'gap ' + at);
              });
              same(b.count.text, '1 of 14', 'counter');
              castPeek(b);
              page.on('request', watch);
              return press('ArrowRight', 3);
            })
            .then(function () {
              return page.waitForTimeout(1500);
            })
            .then(
              function () {
                page.off('request', watch);
              },
              function (error) {
                page.off('request', watch);
                throw error;
              },
            )
            .then(board)
            .then(function (b) {
              same(b.count.text, '4 of 14', 'counter after three');
              matches(b.head.eyebrow.text, /^Season 4 · \d+ episodes$/i, 'eyebrow after three');
              /* The control: the settled season was asked for at all. */
              if (!asked.length) throw new Error('the settled season was never asked for');
              const which = asked.map((key) => (key % 1000000) - 600000 - long.i * 10);
              which.forEach(function (season) {
                same(season, 4, 'a season asked for on the way');
              });
              if (asked.length > 2)
                throw new Error(asked.length + ' asks for one season on two servers');
            })
            .then(function () {
              return shot('series-many');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step(
          '▼ off the episodes is the Cast board, with More like this under it',
          function () {
            const lib = buildLibrary({ films: h.FILMS });
            const first = lib.shows[0];
            return openShowPage(first.title)
              .then(function () {
                return press('ArrowDown');
              })
              .then(function () {
                return waitFor(
                  'document.querySelectorAll("#sh-more .sh-more-card").length > 0 &&' +
                    ' /^Also in /.test(document.getElementById("sh-summary").textContent)',
                  'More like this and the first actor read',
                  15000,
                );
              })
              .then(settle)
              .then(board)
              .then(function (b) {
                const faces = b.actors;
                if (faces.length < 2) throw new Error(faces.length + ' faces in the cast state');
                same(b.castState, true, 'the page in its cast state');
                same(b.bar.shown, false, 'the season bar in the cast state');
                same(b.strip.shown, false, 'the episodes in the cast state');
                same(b.pane.box.top, 520, 'cast header top');
                same(b.pane.box.left, 96, 'cast header left');
                same(b.pane.box.width, 1728, 'cast header width');
                same(b.paneName.text, 'Cast', 'cast header');
                same(b.paneName.size, '36px', 'cast header size');
                same(b.paneName.weight, '700', 'cast header weight');
                same(
                  b.paneAt.text + ' of ' + b.paneOf.text,
                  '1 of ' + faces.length,
                  'cast counter',
                );
                same(b.paneCount.size, '26px', 'cast counter size');
                same(b.paneAt.color, WHITE, 'cast counter position');
                same(b.paneAt.weight, '600', 'cast counter position weight');
                faces.forEach(function (face, at) {
                  const circle = at === 0 ? 220 : 190;
                  same(face.card.box.width, 230, 'column ' + at + ' width');
                  same(face.card.box.top, 596, 'column ' + at + ' top');
                  same(
                    face.face.box.width + 'x' + face.face.box.height,
                    circle + 'x' + circle,
                    'circle ' + at,
                  );
                  same(face.face.radius, '50%', 'circle ' + at + ' radius');
                  same(face.name.size, '28px', 'name ' + at + ' size');
                  same(face.name.weight, '600', 'name ' + at + ' weight');
                  same(
                    face.name.color,
                    at === 0 ? WHITE : 'rgba(255, 255, 255, 0.72)',
                    'name ' + at,
                  );
                  same(face.name.box.top - face.face.box.bottom, 16, 'name ' + at + ' gap');
                  same(face.role.size, '22px', 'role ' + at + ' size');
                  same(face.role.color, 'rgba(255, 255, 255, 0.55)', 'role ' + at + ' colour');
                  same(face.role.box.top - face.name.box.bottom, 2, 'role ' + at + ' gap');
                  same(face.face.shadow, at === 0 ? RING : REST, 'circle ' + at + ' ring');
                  if (at)
                    same(face.card.box.left - faces[at - 1].card.box.right, 48, 'column gap ' + at);
                });
                same(faces[0].card.box.left, 96, 'first column');
                same(b.moreLabel.text, 'More like this', 'more label');
                same(b.moreLabel.box.top, 920, 'more label top');
                same(b.moreLabel.box.left, 96, 'more label left');
                same(b.moreLabel.size, '30px', 'more label size');
                same(b.moreLabel.weight, '700', 'more label weight');
                same(b.moreLabel.opacity, '0.6', 'more label opacity');
                same(b.more.opacity, '0.6', 'more opacity');
                if (b.moreCards.length < 2)
                  throw new Error(b.moreCards.length + ' posters under the cast');
                b.moreCards.forEach(function (card, at) {
                  same(card.box.width + 'x' + card.box.height, '176x264', 'poster ' + at);
                  same(card.box.top, 966, 'poster ' + at + ' top');
                  same(card.radius, '14px', 'poster ' + at + ' radius');
                  if (at)
                    same(card.box.left - b.moreCards[at - 1].box.right, 40, 'poster gap ' + at);
                });
                same(b.moreCards[0].box.left, 96, 'first poster');
                same(b.head.title.text, first.cast[0].name, 'hero is the focused actor');
                same(b.head.eyebrow.text, 'Cast · 1 of ' + faces.length, 'hero eyebrow');
                same(b.head.meta.text, faces[0].role.text, 'hero line is the part');
                matches(b.head.summary.text, /^Also in .+ and .+$/, 'hero synopsis');
                same(b.head.serviceBox.shown, false, 'service on the cast hero');
                same(b.head.pill.shown, false, 'pill on the cast hero');
                same(b.legend.items[0], 'OKSee their titles', 'OK on an actor');
                return press('ArrowRight');
              })
              .then(settle)
              .then(board)
              .then(function (b) {
                same(b.head.title.text, first.cast[1].name, 'hero follows ▶');
                same(b.paneAt.text, '2', 'counter follows ▶');
                same(b.actors[1].face.box.width, 220, 'the second circle is the focused one');
                same(b.actors[0].face.box.width, 190, 'the first has let go');
                return shot('series-cast');
              });
          },
        );
      })

      .then(function () {
        return step('▼ again puts More like this in play, and OK opens a poster', function () {
          return press('ArrowDown')
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.moreState, true, 'the page in its More like this state');
              same(b.more.opacity, '1', 'the posters in play');
              same(b.moreCards[0].shadow, RING, 'the first poster ring');
              same(b.moreCards[0].opacity, '1', 'the focused poster');
              same(b.moreCards[1].opacity, '0.6', 'a poster waiting');
              if (!(b.moreCards[0].box.bottom <= 1080)) throw new Error('the posters are cut off');
              return press('ArrowRight', 2);
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.moreCards[2].shadow, RING, 'two ▶ rang the third poster');
              const title = b.head.title.text;
              if (!title) throw new Error('the hero named no title');
              return press('Enter').then(function () {
                return waitFor(
                  '!document.getElementById("detail").classList.contains("hidden") &&' +
                    ' document.getElementById("dt-title").textContent.trim() === ' +
                    JSON.stringify(title),
                  'the page for ' + title,
                  20000,
                );
              });
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return waitFor(
                'document.getElementById("show").classList.contains("at-more") &&' +
                  ' document.querySelectorAll(".sh-more-card").length > 2',
                'More like this again',
                20000,
              );
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.moreCards[2].shadow, RING, 'BACK returned to the poster');
              return press('ArrowUp');
            })
            .then(settle)
            .then(board)
            .then(function (b) {
              same(b.moreState, false, 'the posters let go');
              /* The page was kept, not reopened: ▲ lands on the actor it left. */
              same(b.actors[1].face.box.width, 220, '▲ returned to the second actor');
              return press('ArrowUp');
            })
            .then(settle)
            .then(function () {
              return page.evaluate(function () {
                return !!document.querySelector('.sh-episode.on');
              });
            })
            .then(function (on) {
              if (!on) throw new Error('▲ from the cast did not return to the episodes');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step(
          'OK on an actor is their titles, newest first, as the Actor board draws them',
          function () {
            const lib = buildLibrary({ films: h.FILMS });
            const first = lib.shows[0];
            const film = lib.films[0];
            /* The mock's person: the same credits whoever it is. Years are unsorted
             there, with ties and one undated; equal years keep that order. */
            const credits = [
              ['Credit A', 2001, 0],
              ['Credit B', 2019, 0],
              ['Credit C', 2019, 0],
              [film.title, film.year, 0],
              ['Credit D', 2019, 0],
              [first.title, first.year, 1],
              ['Credit E', 1998, 0],
              ['Credit F', 2012, 0],
              ['Credit G', 2012, 1],
              ['Credit H', 2019, 0],
              ['Credit I', 2001, 0],
              ['Credit J', 0, 0],
              ['Credit K', 2005, 0],
              ['Credit L', 2008, 0],
              ['Credit M', 2016, 0],
              ['Credit N', 2021, 1],
            ];
            const shown = Math.min(first.cast.length, 9);
            const last = shown - 1;
            const expected = credits
              .map(function (c, at) {
                return { title: c[0], year: c[1], tv: c[2], at: at };
              })
              .sort(function (a, b) {
                return b.year - a.year || a.at - b.at;
              });
            const titles = expected.map(function (c) {
              return c.title;
            });
            const searches = [];
            const detailAsks = [];
            function watch(request) {
              if (/\/(movie|tv)\/\d+\?/.test(request.url())) detailAsks.push(request.url());
              const hit = /\/hubs\/search\?.*query=([^&]+)/.exec(request.url());
              if (hit) searches.push(decodeURIComponent(hit[1].replace(/\+/g, ' ')));
            }

            function onCredit(title) {
              return waitFor(
                '(document.querySelector(".sh-credit.on .sh-credit-title") || {}).textContent' +
                  ' === ' +
                  JSON.stringify(title),
                'the credit ' + title + ' focused',
                20000,
              );
            }

            function moveTo(title) {
              return board().then(function (b) {
                const at = b.credits.findIndex(function (c) {
                  return c.on;
                });
                const by = titles.indexOf(title) - at;
                return press(by < 0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(by));
              });
            }

            function openCredit(title, check) {
              return moveTo(title)
                .then(function () {
                  return onCredit(title);
                })
                .then(function () {
                  return press('Enter');
                })
                .then(function () {
                  return waitFor(
                    '!document.getElementById("detail").classList.contains("hidden") &&' +
                      ' document.getElementById("dt-title").textContent.trim() === ' +
                      JSON.stringify(title),
                    'the page for ' + title,
                    20000,
                  );
                })
                .then(check)
                .then(function () {
                  return press('Backspace');
                })
                .then(function () {
                  return onCredit(title);
                });
            }

            return clearLookups()
              .then(function () {
                return openShowPage(first.title);
              })
              .then(function () {
                return press('ArrowDown');
              })
              .then(function () {
                return press('ArrowRight', last);
              })
              .then(function () {
                page.on('request', watch);
                return press('Enter');
              })
              .then(function () {
                return waitFor(
                  'document.getElementById("show").classList.contains("person")',
                  'the actor',
                  8000,
                );
              })
              .then(function () {
                return page.waitForTimeout(1200);
              })
              .then(function () {
                page.off('request', watch);
                /* The control: the lookups happened at all, and only for the
                 focused credit and the one after it. */
                same(
                  Array.from(new Set(searches)).join(' | '),
                  titles.slice(0, 2).join(' | '),
                  'the credits asked about at rest',
                );
                same(searches.length, 2 * lib.servers.length, 'searches for those two credits');
              })
              .then(board)
              .then(function (b) {
                const name = first.cast[last].name;
                same(b.personState, true, 'the page in its actor state');
                same(b.actorsShown, false, 'the cast row in the actor state');
                same(b.pane.box.top, 520, 'actor header top');
                same(b.paneName.text, name, 'actor header');
                same(b.paneName.size, '36px', 'actor header size');
                same(b.paneName.weight, '700', 'actor header weight');
                same(b.paneSub.text, 'Newest first', 'actor header note');
                same(b.paneSub.size, '26px', 'actor header note size');
                same(b.paneSub.weight, '400', 'actor header note weight');
                same(b.paneSub.color, 'rgba(255, 255, 255, 0.6)', 'actor header note colour');
                same(
                  b.paneAt.text + ' of ' + b.paneOf.text,
                  '1 of ' + titles.length,
                  'credit counter',
                );
                same(b.pfaceBox.box.left, 96, 'face column left');
                same(b.pfaceBox.box.top, 596, 'face column top');
                same(b.pface.box.width + 'x' + b.pface.box.height, '190x190', 'face');
                same(b.pface.radius, '50%', 'face radius');
                same(b.pface.shadow, REST, 'face shadow');
                same(b.pfaceName.text, name, 'face name');
                same(b.pfaceName.size, '26px', 'face name size');
                same(b.pfaceName.weight, '600', 'face name weight');
                same(b.pfaceName.box.top - b.pface.box.bottom, 14, 'face name gap');
                same(b.credits.length, titles.length, 'credits drawn');
                b.credits.forEach(function (c, at) {
                  const on = at === 0;
                  same(c.title.text, titles[at], 'credit ' + at);
                  same(c.box.left > 0, true, 'credit ' + at + ' drawn');
                  same(
                    c.poster.box.width + 'x' + c.poster.box.height,
                    on ? '210x315' : '176x264',
                    'poster ' + at,
                  );
                  same(c.poster.radius, '14px', 'poster ' + at + ' radius');
                  same(c.poster.shadow, on ? RING : REST, 'poster ' + at + ' ring');
                  same(c.year.box.height, 36, 'year ' + at + ' height');
                  same(c.year.size, '28px', 'year ' + at + ' size');
                  same(c.year.weight, '700', 'year ' + at + ' weight');
                  same(
                    c.year.color,
                    on ? WHITE : 'rgba(255, 255, 255, 0.6)',
                    'year ' + at + ' colour',
                  );
                  same(
                    c.year.text,
                    expected[at].year ? String(expected[at].year) : '',
                    'year ' + at,
                  );
                  same(c.title.size, on ? '22px' : '18px', 'title ' + at + ' size');
                  same(c.title.spacing, '2px', 'title ' + at + ' tracking');
                  same(c.title.transform, 'uppercase', 'title ' + at + ' case');
                  same(!!c.tv, !!expected[at].tv, 'TV tag on ' + titles[at]);
                });
                same(b.credits[0].box.left, 350, 'first credit left');
                same(b.credits[0].box.top, 590, 'first credit top');
                /* Credits 0 and 1 have been asked about, and neither is held. */
                same(b.credits[0].offTag.shown, true, 'Not on server on the first credit');
                same(b.credits[0].offTag.text, 'Not on server', 'the tag');
                same(b.credits[0].poster.opacity, '0.45', 'an absent credit dims');
                same(b.credits[1].offTag.shown, true, 'Not on server on the second credit');
                same(b.credits[2].offTag.shown, false, 'an unasked credit says nothing');
                same(b.credits[2].poster.opacity, '1', 'an unasked credit is not dimmed');
                /* The tags sit 10px in from their corners of the poster. */
                same(b.credits[0].tv.box.top - b.credits[0].poster.box.top, 10, 'TV tag top');
                same(b.credits[0].poster.box.right - b.credits[0].tv.box.right, 10, 'TV tag right');
                same(
                  b.credits[0].offTag.box.left - b.credits[0].poster.box.left,
                  10,
                  'off tag left',
                );
                same(b.credits[0].offTag.box.top - b.credits[0].poster.box.top, 10, 'off tag top');
                for (let at = 1; at < b.credits.length; at++) {
                  same(
                    b.credits[at].box.left - b.credits[at - 1].box.right,
                    36,
                    'credit gap ' + at,
                  );
                }
                same(b.head.title.text, titles[0], 'hero is the focused credit');
                same(
                  b.head.eyebrow.text.toLowerCase(),
                  (name + ' · Part of ' + titles[0] + ' · 2021').toLowerCase(),
                  'hero eyebrow',
                );
                matches(b.head.meta.text, /^2021 · 15 · \d+h \d\dm$/, 'hero line');
                same(/\dh \dm/.test(b.head.meta.text), false, 'minutes padded to two digits');
                same(b.head.serviceBox.shown, true, 'service on the credit hero');
                same(b.head.service.text, 'Apple TV+', 'the credit service');
                same(detailAsks.length, 1, 'detail requests on opening an actor');
                same(b.head.summary.text, 'About ' + titles[0] + '.', 'hero synopsis');
                same(b.legend.items[0], 'OKOpen', 'OK on a credit');
                return shot('series-actor');
              })
              .then(function () {
                /* Three at once, wherever the focus came from: walking four along
                 asks about the three there, not the four passed. */
                searches.length = 0;
                detailAsks.length = 0;
                page.on('request', watch);
                return press('ArrowRight', 4);
              })
              .then(function () {
                return page.waitForTimeout(1200);
              })
              .then(function () {
                page.off('request', watch);
                if (detailAsks.length > 1) {
                  throw new Error(detailAsks.length + ' detail requests for one rest');
                }
                same(
                  Array.from(new Set(searches)).join(' | '),
                  titles.slice(3, 6).join(' | '),
                  'the credits asked about after resting on the fifth',
                );
                if (searches.length > 3 * lib.servers.length) {
                  throw new Error(searches.length + ' searches for three credits');
                }
              })
              .then(function () {
                return page.evaluate(function () {
                  const wound = document.querySelector('.sh-credit.on .sh-credit-poster');
                  const r = wound.getBoundingClientRect();
                  return { left: Math.round(r.left), right: Math.round(r.right) };
                });
              })
              .then(function (box) {
                if (box.left < 350 || box.right > 1920) {
                  throw new Error('the focused credit is off the strip: ' + JSON.stringify(box));
                }
                return press('ArrowLeft', 4);
              })
              .then(function () {
                const seen = [];
                let walk = Promise.resolve();
                for (let n = 0; n < titles.length; n++) {
                  walk = walk
                    .then(function () {
                      return board();
                    })
                    .then(function (now) {
                      seen.push(
                        now.credits.find(function (c) {
                          return c.on;
                        }).title.text,
                      );
                      return press('ArrowRight');
                    });
                }
                return walk.then(function () {
                  if (seen.join(' | ') !== titles.join(' | ')) {
                    throw new Error('credits ran "' + seen.join(' | ') + '"');
                  }
                  if (seen.indexOf('Hardly Seen') >= 0)
                    throw new Error('a low-vote credit is listed');
                });
              })
              .then(function () {
                return openCredit(film.title, function () {
                  return page
                    .evaluate(function () {
                      return document.getElementById('dt-pill').textContent;
                    })
                    .then(function (chips) {
                      if (chips.indexOf('Not available on the server') >= 0) {
                        throw new Error('the held film opened as not available');
                      }
                    });
                });
              })
              .then(function () {
                return page.waitForTimeout(800);
              })
              .then(board)
              .then(function (b) {
                same(b.head.pill.text, 'On your server', 'a held credit says so');
                same(b.head.pill.shown, true, 'the held credit pill shows');
                const heldOne = b.credits.find(function (c) {
                  return c.on;
                });
                same(heldOne.offTag.shown, false, 'a held credit is not marked absent');
              })
              .then(function () {
                return openCredit('Credit A', function () {
                  return page
                    .evaluate(function () {
                      return document.getElementById('dt-pill').textContent;
                    })
                    .then(function (chips) {
                      if (chips.indexOf('Not available on the server') < 0) {
                        throw new Error('an unheld credit did not open as not available');
                      }
                    });
                });
              })
              .then(board)
              .then(function (b) {
                same(b.personState, true, 'BACK from a title did not return to the actor');
                same(b.paneName.text, first.cast[last].name, 'BACK returned to the same actor');
                return press('Backspace');
              })
              .then(settle)
              .then(board)
              .then(function (b) {
                same(b.personState, false, 'BACK left the actor open');
                same(b.castState, true, 'BACK did not return to the cast');
                same(b.actors[last].face.box.width, 220, 'no cast member is focused after BACK');
                return press('Enter');
              })
              .then(function () {
                return waitFor(
                  'document.getElementById("show").classList.contains("person")',
                  'the actor again',
                  5000,
                );
              })
              .then(function () {
                return press('ArrowUp');
              })
              .then(settle)
              .then(board)
              .then(function (b) {
                same(b.personState, false, '▲ left the actor open');
                same(
                  b.actors[last].face.box.width,
                  220,
                  '▲ from the top did not return to the cast',
                );
              })
              .then(clearLookups)
              .then(backToLibrary);
          },
        );
      })
  );

  /* Main's first show sits on its deck with its third episode part-watched, so
     the mock hands it over with the two before it watched. */
  function resumeShow() {
    const lib = buildLibrary({ films: h.FILMS });
    const hit = lib.shows[lib.servers[0].items['3'][0]._show];
    if (hit.seasons.length < 2 || hit.seasons.length > 6) {
      throw new Error(hit.title + ' has ' + hit.seasons.length + ' seasons, the step wants 2 to 6');
    }
    return hit;
  }

  function same(got, want, what) {
    if (got !== want)
      throw new Error(what + ' is ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
  }

  function matches(got, pattern, what) {
    if (!pattern.test(got)) throw new Error(what + ' reads "' + got + '"');
  }

  /* The dimmed peek: "Cast" at 920, then 150px faces 40 apart from 966. */
  function castPeek(b) {
    same(b.castLabel.text, 'Cast', 'cast label');
    same(b.castLabel.box.top, 920, 'cast label top');
    same(b.castLabel.box.left, 96, 'cast label left');
    same(b.castLabel.size, '30px', 'cast label size');
    same(b.castLabel.weight, '700', 'cast label weight');
    same(b.castLabel.opacity, '0.6', 'cast label opacity');
    same(b.cast.opacity, '0.6', 'cast opacity');
    if (b.faces.length < 2) throw new Error(b.faces.length + ' faces in the peek');
    b.faces.forEach(function (face, at) {
      same(face.box.top, 966, 'face ' + at + ' top');
      same(face.box.width + 'x' + face.box.height, '150x150', 'face ' + at);
      if (at) same(face.box.left - b.faces[at - 1].box.right, 40, 'face gap ' + at);
    });
    same(b.faces[0].box.left, 96, 'first face');
  }

  /* Everything the board states, read off the page. */
  function board() {
    return page.evaluate(function () {
      function info(el) {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          text: el.textContent.trim(),
          shown: cs.display !== 'none' && r.width > 0,
          box: {
            left: Math.round(r.left),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            width: Math.round(r.width),
            height: Math.round(r.height),
          },
          size: cs.fontSize,
          weight: cs.fontWeight,
          family: cs.fontFamily,
          color: cs.color,
          opacity: cs.opacity,
          spacing: cs.letterSpacing,
          transform: cs.textTransform,
          line: cs.lineHeight,
          shadow: cs.boxShadow,
          radius: cs.borderTopLeftRadius,
          border: cs.borderBottomWidth + ' ' + cs.borderBottomColor,
          padding: cs.padding,
          bg: cs.backgroundColor,
        };
      }
      function one(sel) {
        return info(document.querySelector(sel));
      }
      function all(sel, host) {
        return Array.prototype.map.call((host || document).querySelectorAll(sel), info);
      }
      const view = document.getElementById('show');
      return {
        atSeasons: view.classList.contains('at-seasons'),
        head: {
          eyebrow: one('#sh-eyebrow'),
          title: one('#sh-title'),
          serviceBox: one('#sh-service'),
          logo: one('#sh-logo'),
          service: one('#sh-svc-name'),
          meta: one('#sh-meta'),
          pill: one('#sh-pill'),
          summary: one('#sh-summary'),
        },
        legend: Object.assign(one('#sh-legend'), {
          items: all('#sh-legend .lg-item').map((item) => item.text),
        }),
        bar: one('#sh-seasons'),
        window: one('#sh-seasons-window'),
        arrows: all('.sh-season-arrow'),
        seasons: Array.prototype.map.call(document.querySelectorAll('.sh-season'), function (el) {
          return Object.assign(info(el), { cur: el.classList.contains('cur') });
        }),
        count: one('#sh-count'),
        strip: one('#sh-strip'),
        cards: Array.prototype.map.call(document.querySelectorAll('.sh-episode'), function (el) {
          function part(name) {
            return info(el.querySelector('.' + name));
          }
          return {
            on: el.classList.contains('on'),
            seen: el.classList.contains('seen'),
            hid: el.classList.contains('hid'),
            still: part('sh-ep-still'),
            num: part('sh-ep-num'),
            tick: part('sh-ep-tick'),
            bar: part('sh-ep-bar'),
            barFill: info(el.querySelector('.sh-ep-bar span')),
            veil: part('sh-ep-veil'),
            title: part('sh-ep-title'),
            sub: part('sh-ep-sub'),
          };
        }),
        castLabel: one('#sh-cast-label'),
        cast: one('#sh-cast'),
        faces: all('.sh-actor-face'),
        castState: view.classList.contains('at-cast'),
        moreState: view.classList.contains('at-more'),
        personState: view.classList.contains('person'),
        actorsShown: document.getElementById('sh-cast').offsetParent !== null,
        pane: one('#sh-pane'),
        paneName: one('#sh-pane-name'),
        paneSub: one('#sh-pane-sub'),
        paneCount: one('#sh-pane-count'),
        paneAt: one('#sh-pane-at'),
        paneOf: one('#sh-pane-of'),
        actors: Array.prototype.map.call(document.querySelectorAll('.sh-actor'), function (el) {
          return {
            on: el.classList.contains('on'),
            card: info(el),
            face: info(el.querySelector('.sh-actor-face')),
            name: info(el.querySelector('.sh-actor-name')),
            role: info(el.querySelector('.sh-actor-role')),
          };
        }),
        moreLabel: one('#sh-more-label'),
        more: one('#sh-more'),
        moreCards: all('.sh-more-card'),
        pfaceBox: one('.sh-pface'),
        pface: one('.sh-pface .sh-actor-face'),
        pfaceName: one('.sh-pface-name'),
        credits: Array.prototype.map.call(document.querySelectorAll('.sh-credit'), function (el) {
          function part(name) {
            return info(el.querySelector('.' + name));
          }
          return {
            on: el.classList.contains('on'),
            box: info(el).box,
            year: part('sh-credit-year'),
            poster: part('sh-credit-poster'),
            title: part('sh-credit-title'),
            tv: part('sh-credit-tv'),
            offTag: part('sh-credit-off'),
          };
        }),
      };
    });
  }

  /* Which titles the servers hold is cached, so a step that counts the lookups
     needs them gone first, and the discovery steps need them gone after. */
  function clearLookups() {
    return page.evaluate(function () {
      return new Promise(function (resolve) {
        const open = indexedDB.open('reflex');
        open.onsuccess = function () {
          const tx = open.result.transaction('kv', 'readwrite');
          const store = tx.objectStore('kv');
          store.openCursor().onsuccess = function (event) {
            const cursor = event.target.result;
            if (!cursor) return;
            if (String(cursor.key).indexOf('tmdb2:') === 0) cursor.delete();
            cursor.continue();
          };
          tx.oncomplete = resolve;
        };
      });
    });
  }

  function pickLong() {
    const hit = buildLibrary({ films: h.FILMS }).shows.find(function (sh) {
      return sh.seasons.length === 14;
    });
    if (!hit) throw new Error('the mock has no fourteen-series show');
    return hit.title;
  }
};
