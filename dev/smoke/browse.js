'use strict';
/* the rail: artwork, paging, the All row, kids */
module.exports = function (h) {
  const {
    FILMS,
    artLookups,
    tilePosters,
    shot,
    debugLine,
    press,
    waitFor,
    step,
    sidebarPick,
    topRow,
    backToLibrary,
    searchFor,
    actionRow,
    pictures,
    openTitle,
    openChooser,
    sourceRows,
    detailFace,
    dottedParts,
    page,
    titles,
  } = h;

  const ageOut = () => page.evaluate(h.AGE_PAGES);

  /* What every tile of the focused row is showing, against what Art says that
     tile's own item should show: fresh is its own picture, stale is one that
     belongs to another film, blank is waiting on the settle. Blank and stale
     tiles are named by their title, which is never deferred and so is there
     whatever the picture is doing.

     The reading is taken in the page rather than over a round trip, because a
     round trip is slower than the 160ms settle: by the time it lands the rail
     has stopped and every tile is its own again. Recording it from a keydown
     listener — registered after the app's, so it runs after the render — is
     what catches the rail actually moving. */
  function installTileArt() {
    return page.evaluate(function () {
      if (window.__tileArt) return;
      /* Where the app has just put something, which is not where it is being
         drawn: the strip transitions into place, so a rect read from a keydown
         is the position it is leaving rather than the one it is taking. */
      function xOf(el) {
        var m = /translate\((-?[\d.]+)px/.exec(
          el.style.transform || el.style.webkitTransform || '',
        );
        return m ? parseFloat(m[1]) : 0;
      }
      window.__tileArt = function () {
        var out = { focused: 'none', fresh: 0, stale: [], blank: [] };
        var row = document.querySelector('#rows .row.on');
        if (!row) return out;
        var base = xOf(row.querySelector('.strip'));
        var tiles = row.querySelectorAll('.tile');
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          if (t.classList.contains('hidden') || !t._item) continue;
          var x = base + xOf(t);
          if (x + 176 <= 0 || x >= 1920) continue; // wound off the side
          var title = t.querySelector('.tile-title').textContent.trim();
          var got = t.querySelector('img').getAttribute('src') || '';
          var state = !got ? 'blank' : got === Art.tile(t._item, 176, 264) ? 'fresh' : 'stale';
          if (t.classList.contains('on')) out.focused = state;
          if (state === 'fresh') out.fresh++;
          else out[state].push(title || '(no title)');
        }
        return out;
      };
      document.addEventListener(
        'keydown',
        function () {
          if (window.__sweep) window.__sweep.push(window.__tileArt());
        },
        false,
      );
    });
  }

  /* The rows on screen in order, each with the items of its tiles. */
  function railRows() {
    return page.evaluate(function () {
      const out = [];
      Array.prototype.forEach.call(document.querySelectorAll('#rows .row'), function (el) {
        if (el.classList.contains('hidden') || el._row < 0) return;
        out.push({
          at: el._row,
          label: el.querySelector('.row-label').textContent.trim(),
          items: Array.prototype.filter
            .call(el.querySelectorAll('.tile'), function (t) {
              return !t.classList.contains('hidden') && t._item;
            })
            .map(function (t) {
              return {
                title: t._item.title,
                type: t._item.type,
                section: t._item.librarySectionTitle || '',
              };
            }),
        });
      });
      out.sort(function (a, b) {
        return a.at - b.at;
      });
      return out;
    });
  }

  function tileArt() {
    return installTileArt().then(function () {
      return page.evaluate(function () {
        return window.__tileArt();
      });
    });
  }

  /* Every reading taken during the presses fn makes, one per key, each as the
     app left the rail at that moment. */
  function sweepReadings(fn) {
    return installTileArt()
      .then(function () {
        return page.evaluate(function () {
          window.__sweep = [];
        });
      })
      .then(fn)
      .then(function () {
        return page.evaluate(function () {
          var got = window.__sweep;
          window.__sweep = null;
          return got;
        });
      });
  }

  /* How many of the focused row's twelve tiles were handed a different film by
     each press. Taken page-side for the same reason as the readings above, and
     the items are compared by reference in the page rather than serialised out:
     what matters is which slot changed identity, not what is in it. */
  function installChurn() {
    return page.evaluate(function () {
      if (window.__churn) return;
      window.__churn = { last: null, counts: [] };
      window.__churnSnap = function () {
        var row = document.querySelector('#rows .row.on');
        if (!row) return null;
        var tiles = row.querySelectorAll('.tile');
        var now = [];
        for (var i = 0; i < tiles.length; i++) now.push(tiles[i]._item || null);
        return now;
      };
      document.addEventListener(
        'keydown',
        function () {
          var now = window.__churnSnap();
          var last = window.__churn.last;
          if (now && last && last.length === now.length) {
            var changed = 0;
            for (var n = 0; n < now.length; n++) if (now[n] !== last[n]) changed++;
            window.__churn.counts.push(changed);
          }
          window.__churn.last = now;
        },
        false,
      );
    });
  }

  /* One count per press fn makes, starting from where the rail is now. */
  function churnReadings(fn) {
    return installChurn()
      .then(function () {
        return page.evaluate(function () {
          window.__churn.counts = [];
          window.__churn.last = window.__churnSnap();
        });
      })
      .then(fn)
      .then(function () {
        return page.evaluate(function () {
          return window.__churn.counts;
        });
      });
  }

  return h
    .ready()

    .then(function () {
      return step('posters load', function () {
        return waitFor(
          '(function(){var i=document.querySelectorAll("#rows img");' +
            'for(var n=0;n<i.length;n++) if(i[n].naturalWidth>0) return true;' +
            'return false;})()',
          'a loaded poster',
        );
      });
    })

    .then(function () {
      return step(
        'artwork is looked up once per title, and only for what is on screen',
        function () {
          let first;
          return (
            backToLibrary()
              .then(function () {
                return topRow();
              })
              .then(function () {
                return page.waitForTimeout(1200);
              })
              .then(function () {
                if (!artLookups.length) throw new Error('no artwork was looked up at all');
                /* Four rows of twelve tiles is the whole pool; anything near the
               library's size would mean the deferred rows were fetched too. */
                if (artLookups.length > 60) {
                  throw new Error(artLookups.length + ' lookups for one screen of tiles');
                }
              })
              /* Walk the row to its end once, so every tile in it has been drawn,
             then walk it again: the second pass must cost nothing. */
              .then(function () {
                return press('ArrowRight', 8);
              })
              .then(function () {
                return page.waitForTimeout(1200);
              })
              .then(function () {
                first = artLookups.length;
              })
              .then(function () {
                return press('ArrowLeft', 8);
              })
              .then(function () {
                return page.waitForTimeout(600);
              })
              .then(function () {
                return press('ArrowRight', 8);
              })
              .then(function () {
                return page.waitForTimeout(1200);
              })
              .then(function () {
                if (artLookups.length !== first) {
                  throw new Error(
                    'walking the row again cost ' + (artLookups.length - first) + ' more lookups',
                  );
                }
              })
          );
        },
      );
    })

    .then(function () {
      return step(
        'a moving rail fetches only what has the focus, and fills in when it stops',
        function () {
          /* Sweeping used to cost a poster and a lookup per tile passed, every one
           of them for a tile already gone by. A tile that has not paid yet
           waits on the surface colour; what it must never do is fetch while the
           rail is moving, and what it must never show is another film. */
          const SWEEP = 10;
          let before;
          let sweepDuring = -1;
          return (
            backToLibrary()
              .then(function () {
                return topRow();
              })
              .then(function () {
                return page.waitForTimeout(1500);
              })
              /* Seven rows down in one movement, onto Recently added, below the fold
             and long enough to sweep: none of its tiles has had a picture of its own. */
              .then(function () {
                return sweepReadings(function () {
                  return press('ArrowDown', 7);
                });
              })
              .then(function (readings) {
                const st = readings[readings.length - 1];
                if (st.focused !== 'fresh') {
                  throw new Error('the focused tile is ' + st.focused + ', not its own poster');
                }
                if (st.blank.length < 5) {
                  throw new Error(
                    'only ' +
                      st.blank.length +
                      ' of ' +
                      (st.blank.length + st.fresh + st.stale.length) +
                      ' tiles waited — the rail is still fetching while it moves',
                  );
                }
              })
              .then(function () {
                return page.waitForTimeout(1500);
              })
              .then(tileArt)
              .then(function (st) {
                if (st.blank.length) {
                  throw new Error('after resting, no poster on: ' + st.blank.join(', '));
                }
              })
              /* Well inside the row and settled, so from here every press winds
             exactly one new tile into the strip. */
              .then(function () {
                return press('ArrowRight', 4);
              })
              .then(function () {
                return page.waitForTimeout(1500);
              })
              .then(function () {
                before = tilePosters.length;
              })
              .then(function () {
                return press('ArrowRight', SWEEP);
              })
              .then(function () {
                /* One request per tile passed is what the old code cost; anything
               near that means the sweep is still fetching what it goes by. */
                const during = tilePosters.length - before;
                sweepDuring = during;
                if (during * 2 >= SWEEP) {
                  throw new Error(
                    during + ' poster requests while sweeping past ' + SWEEP + ' tiles',
                  );
                }
              })
              .then(function () {
                return page.waitForTimeout(1500);
              })
              .then(tileArt)
              .then(function (st) {
                if (st.blank.length) {
                  throw new Error('after the sweep settled, no poster on: ' + st.blank.join(', '));
                }
              })
              /* The control: the counter above sees the same collector, so once
               the rail has stopped it must have counted the settled posters. */
              .then(function () {
                if (tilePosters.length - before <= sweepDuring) {
                  throw new Error('the poster counter saw nothing after the sweep settled');
                }
              })
          );
        },
      );
    })

    .then(function () {
      return step(
        'the hero picture is gone while the focus moves and returns on rest',
        function () {
          var read = function () {
            return page.evaluate(function () {
              var art = document.getElementById('hero-art');
              var s = getComputedStyle(art);
              var lit = document.querySelector('#hero-art .hero-layer.on');
              return {
                opacity: Number(s.opacity),
                visibility: s.visibility,
                art: lit ? getComputedStyle(lit).backgroundImage : '',
              };
            });
          };
          var rested = [];
          var control = Promise.resolve();
          for (var i = 0; i < 3; i++) {
            control = control
              .then(function () {
                return press('ArrowLeft', 1);
              })
              .then(function () {
                return page.waitForTimeout(600);
              })
              .then(read)
              .then(function (st) {
                rested.push(st);
              });
          }
          return control
            .then(function () {
              return press('ArrowRight', 12);
            })
            .then(read)
            .then(function (moving) {
              if (moving.opacity !== 0 || moving.visibility !== 'hidden') {
                throw new Error('picture still drawn mid-move: ' + JSON.stringify(moving));
              }
              return page.waitForTimeout(1200).then(read);
            })
            .then(function (rest) {
              rested.push(rest);
              if (rested.length !== 4)
                throw new Error('control collected ' + rested.length + ' readings');
              rested.forEach(function (st) {
                if (st.visibility !== 'visible' || st.opacity < 0.4 || st.art.indexOf('url(') < 0) {
                  throw new Error('picture did not return on rest: ' + JSON.stringify(st));
                }
              });
              return press('ArrowLeft', 15);
            });
        },
      );
    })

    .then(function () {
      return step(
        "the hero never fades back in on the previous title's picture",
        async function () {
          const lit = () =>
            page.evaluate(function () {
              var on = document.querySelector('#hero-art .hero-layer.on');
              return on ? getComputedStyle(on).backgroundImage : '';
            });
          await backToLibrary();
          await topRow();
          await press('ArrowRight');
          await page.waitForTimeout(1800);
          const old = await lit();
          if (old.indexOf('url(') < 0) throw new Error('no picture rested on: ' + old);
          /* Page-side: a Playwright round trip is slower than the fade it must catch. */
          await page.evaluate(function () {
            var log = (window.__heroFrames = []);
            var wrapper = document.getElementById('hero-art');
            var layers = document.querySelectorAll('#hero-art .hero-layer');
            (function sample() {
              if (window.__heroFrames !== log) return;
              var drawn = [];
              layers.forEach(function (layer) {
                var st = getComputedStyle(layer);
                if (Number(st.opacity) > 0.01) drawn.push(st.backgroundImage);
              });
              log.push({ wrapper: Number(getComputedStyle(wrapper).opacity), drawn: drawn });
              requestAnimationFrame(sample);
            })();
          });
          await press('ArrowRight');
          await page.waitForTimeout(2400);
          const frames = await page.evaluate(function () {
            var log = window.__heroFrames;
            window.__heroFrames = null;
            return log;
          });
          const now = await lit();
          if (now.indexOf('url(') < 0 || now === old) {
            throw new Error('the next title has no picture of its own: ' + old + ' then ' + now);
          }
          if (frames.length < 60) throw new Error('only ' + frames.length + ' frames sampled');
          let low = 0;
          frames.forEach(function (frame, i) {
            if (frame.wrapper < frames[low].wrapper) low = i;
          });
          if (frames[low].wrapper > 0.05) {
            throw new Error('the picture never went away: lowest opacity ' + frames[low].wrapper);
          }
          const last = frames[frames.length - 1];
          if (last.wrapper < 0.99 || last.drawn.indexOf(now) < 0) {
            throw new Error('the new picture is not fully back: ' + JSON.stringify(last));
          }
          const back = frames.slice(low).filter(function (frame) {
            return frame.wrapper > 0 && frame.drawn.indexOf(old) >= 0;
          });
          if (back.length) {
            throw new Error(
              back.length +
                ' frames show the previous picture as the hero returns, at ' +
                back.map((frame) => frame.wrapper.toFixed(2)).join(' '),
            );
          }
          if (now.indexOf('/w1280/') < 0) throw new Error('the hero is not w1280: ' + now);
          await press('ArrowLeft', 2);
          await page.waitForTimeout(900);
        },
      );
    })

    .then(function () {
      return step('the hero shows the focused title in v2 type after the focus moves', function () {
        return press('ArrowRight', 2)
          .then(function () {
            return page.waitForTimeout(800);
          })
          .then(function () {
            return page.evaluate(function () {
              var t = document.getElementById('mh-title');
              var s = getComputedStyle(t);
              var on = document.querySelector('.tile.on .tile-title');
              return {
                text: t.textContent.trim(),
                tile: on ? on.textContent.trim() : '',
                font: s.fontFamily,
                transform: s.textTransform,
                opacity: Number(s.opacity),
              };
            });
          })
          .then(function (st) {
            if (!st.text || st.text !== st.tile) {
              throw new Error('hero title "' + st.text + '" is not the focused "' + st.tile + '"');
            }
            if (st.font.indexOf('Space Grotesk') < 0 || st.transform !== 'uppercase') {
              throw new Error('hero title is not v2 type: ' + st.font + ' ' + st.transform);
            }
          });
      });
    })

    .then(function () {
      return step('the focused poster is 210x315 and the next row peeks', function () {
        /* The rail look's: a library from the sidebar. Home draws one tray (095). */
        return backToLibrary()
          .then(function () {
            return h.sidebarPick('Movies');
          })
          .then(function () {
            return topRow();
          })
          .then(function () {
            return page.waitForTimeout(800);
          })
          .then(function () {
            return page.evaluate(function () {
              var b = document.querySelector('.tile.on .tile-inner').getBoundingClientRect();
              var tops = Array.prototype.map.call(
                document.querySelectorAll('#rows .row:not(.hidden)'),
                function (r) {
                  return Math.round(r.getBoundingClientRect().top);
                },
              );
              return { w: Math.round(b.width), h: Math.round(b.height), tops: tops };
            });
          })
          .then(function (st) {
            if (Math.abs(st.w - 210) > 2 || Math.abs(st.h - 315) > 2) {
              throw new Error('the focused poster is ' + st.w + '×' + st.h + ', not 210×315');
            }
            const next = st.tops.filter(function (t) {
              return t > 900 && t < 1040;
            });
            if (next.length < 1) {
              throw new Error('no next row top on screen: ' + JSON.stringify(st.tops));
            }
          })
          .then(h.goHome);
      });
    })

    .then(function () {
      return step('a tile carries no picture but its own while the row sweeps', function () {
        /* The pool hands each element the item its neighbour was showing, so a
           picture kept across that reassignment is another film's, travelling
           with the tile and swapping when the settle catches up. Every press is
           read as the app leaves it: nothing may be stale, a tile still waiting
           shows the surface colour, and its title is there throughout.

           Two rows down first, and well into that one: Continue watching is
           short enough that the strip stops winding, and a strip that does not
           wind never hands a tile anything new. */
        return backToLibrary()
          .then(function () {
            return topRow();
          })
          .then(function () {
            return press('ArrowDown', 2);
          })
          .then(function () {
            return press('ArrowRight', 4);
          })
          .then(function () {
            return page.waitForTimeout(1500);
          })
          .then(function () {
            return sweepReadings(function () {
              return press('ArrowRight', 6);
            });
          })
          .then(function (readings) {
            if (readings.length !== 6) {
              throw new Error('read ' + readings.length + ' of 6 presses');
            }
            readings.forEach(function (st, n) {
              if (st.stale.length) {
                throw new Error(
                  'press ' + (n + 1) + " left another film's poster on: " + st.stale.join(', '),
                );
              }
              if (st.focused !== 'fresh') {
                throw new Error(
                  'press ' +
                    (n + 1) +
                    ': the focused tile is ' +
                    st.focused +
                    ', not its own poster',
                );
              }
              if (st.blank.indexOf('(no title)') >= 0) {
                throw new Error('press ' + (n + 1) + ': a waiting tile has no title either');
              }
            });
          })
          .then(function () {
            return page.waitForTimeout(1500);
          })
          .then(tileArt)
          .then(function (st) {
            if (st.stale.length || st.blank.length) {
              throw new Error('after the sweep settled: ' + st.stale.concat(st.blank).join(', '));
            }
          });
      });
    })

    .then(function () {
      return step('a row walked twice keeps its pictures while it moves', function () {
        /* Cover the ground first — a settle paints every tile in the pool, not
           only the seven on screen — then walk back over it. Going back hands
           every element a different index, which is the recycling the settle
           used to blank; by then the browser holds all of those pictures and
           there is nothing left to wait for.

           Two rows down, as above: Continue watching is short enough that the
           strip never winds, and a strip that does not wind never recycles. */
        return backToLibrary()
          .then(function () {
            return topRow();
          })
          .then(function () {
            return press('ArrowDown', 2);
          })
          .then(function () {
            return page.waitForTimeout(1500);
          })
          .then(function () {
            return press('ArrowRight', 5);
          })
          .then(function () {
            return page.waitForTimeout(1500);
          })
          .then(function () {
            return sweepReadings(function () {
              return press('ArrowLeft', 5);
            });
          })
          .then(function (readings) {
            if (readings.length !== 5) {
              throw new Error('read ' + readings.length + ' of 5 presses');
            }
            readings.forEach(function (st, n) {
              const seen = st.fresh + st.stale.length + st.blank.length;
              /* Not "most of them": the settle painted every tile in the pool on
                 the way out, so on the way back there is nothing left to fetch
                 and a single blank is the bug this step exists for. A threshold
                 here would pass with half the row grey. */
              if (st.blank.length) {
                throw new Error(
                  'press ' +
                    (n + 1) +
                    ': ' +
                    st.blank.length +
                    ' of ' +
                    seen +
                    ' tiles went blank on a second pass: ' +
                    st.blank.join(', '),
                );
              }
              if (st.stale.length) {
                throw new Error(
                  'press ' + (n + 1) + ": another film's poster on: " + st.stale.join(', '),
                );
              }
            });
          });
      });
    })

    .then(function () {
      return step('one press along a row hands exactly one tile a different film', function () {
        /* The pool is exactly the window, so a step retires one index and adds
           one: the tile the retired index owned is the one the new index owns
           too, and the other eleven keep the film they had. Assigning the pool
           in window order instead gives every tile a new film on every press,
           which is what this reports as twelve.

           Seven rows down, onto Recently added, and four in: the deck rows and
           the Top 10 are shorter than the pool, and a strip that holds every
           tile at once never recycles anything. */
        return backToLibrary()
          .then(function () {
            return topRow();
          })
          .then(function () {
            return press('ArrowDown', 7);
          })
          .then(function () {
            return press('ArrowRight', 4);
          })
          .then(function () {
            return page.waitForTimeout(1500);
          })
          .then(function () {
            return churnReadings(function () {
              return press('ArrowRight', 5);
            });
          })
          .then(function (counts) {
            if (counts.length !== 5) {
              throw new Error('read ' + counts.length + ' of 5 presses');
            }
            counts.forEach(function (changed, n) {
              if (changed !== 1) {
                throw new Error(
                  'press ' + (n + 1) + ' handed ' + changed + ' of 12 tiles a different film',
                );
              }
            });
          });
      });
    })

    .then(function () {
      return step('the tile is a poster and the hero behind it is a backdrop', function () {
        /* The whole point of the feature: the tile asks for a different kind of
           picture from the hero, so the two can never be the same image. Same
           title, both from TMDB, one portrait and one wide. */
        return searchFor(titles.manyShots.title)
          .then(function () {
            return page.waitForTimeout(900);
          })
          .then(pictures)
          .then(function (st) {
            if (!st.tile.shot) throw new Error('the tile is not a TMDB picture: ' + st.tile.url);
            if (!st.hero.shot) throw new Error('the hero is not a TMDB picture: ' + st.hero.url);
            if (st.tile.shot.title !== st.hero.shot.title) {
              throw new Error(
                'the hero is title ' +
                  st.hero.shot.title +
                  ' while the tile is ' +
                  st.tile.shot.title,
              );
            }
            if (st.tile.shot.kind !== 'poster') {
              throw new Error('the tile drew a ' + st.tile.shot.kind + ': ' + st.tile.url);
            }
            if (st.hero.shot.kind !== 'backdrop') {
              throw new Error('the hero drew a ' + st.hero.shot.kind + ': ' + st.hero.url);
            }
            if (!st.tile.painted) throw new Error('the tile drew nothing');
          })
          .then(function () {
            return shot('artwork');
          })
          .then(function () {
            return press('Backspace');
          });
      });
    })

    .then(function () {
      return step('a title with no TMDB poster falls back to a Plex one', function () {
        /* TMDB has a backdrop for this title and no poster at all, so the tile
           must fall back to Plex rather than go blank or borrow the hero's — a
           16:9 picture in the 2:3 box is the smear the whole shape exists to
           stop. */
        return searchFor(titles.oneShot.title)
          .then(function () {
            return page.waitForTimeout(900);
          })
          .then(pictures)
          .then(function (st) {
            if (!st.hero.shot) throw new Error('the hero is not a TMDB picture: ' + st.hero.url);
            if (st.tile.shot) {
              throw new Error('the tile took TMDB art there was none of: ' + st.tile.url);
            }
            if (st.tile.url.indexOf('/photo/:/transcode') < 0) {
              throw new Error('the tile did not fall back to Plex: ' + st.tile.url);
            }
            /* Plex's own poster, never its wide `art`: the box is 2:3. */
            if (st.tile.url.indexOf('%2Fthumb%2F') < 0) {
              throw new Error(
                'the tile fell back to something other than a poster: ' + st.tile.url,
              );
            }
            if (!st.tile.painted) throw new Error('the tile drew nothing');
          })
          .then(function () {
            return press('Backspace');
          });
      });
    })

    .then(function () {
      return step('masthead follows the focused tile', function () {
        let first;
        return page
          .textContent('#mh-title')
          .then(function (t) {
            first = t;
            return press('ArrowRight', 3);
          })
          .then(function () {
            return page.textContent('#mh-title');
          })
          .then(function (t) {
            if (t === first) throw new Error('title did not change after three rights');
          })
          .then(function () {
            return shot('browse');
          });
      });
    })

    .then(function () {
      return step('the header carries the description and the cast, on both screens', function () {
        /* The one TMDB request that fetched the backdrops carries the overview
           and the billing too, so the header can say what the film is without
           a Plex metadata fetch per tile. The mock's overview names itself, and
           its actors are named after the title, so neither can be confused with
           the Plex summary that stands in until TMDB answers. */
        let head;
        return (
          searchFor(titles.manyShots.title)
            .then(function () {
              return page.waitForTimeout(1200);
            })
            .then(function () {
              return page.evaluate(function () {
                return {
                  desc: document.getElementById('mh-desc').textContent.trim(),
                  cast: document.getElementById('mh-cast').textContent.trim(),
                };
              });
            })
            .then(function (st) {
              if (!st.desc.startsWith('TMDB overview')) {
                throw new Error('the header description is not TMDB\'s: "' + st.desc + '"');
              }
              if (!st.cast.startsWith('Actor ')) {
                throw new Error('the key actors did not come from TMDB: "' + st.cast + '"');
              }
              head = st;
            })
            /* And OK opens a page that says the same things, not a second
             description of the same film. */
            .then(function () {
              return openTitle(titles.manyShots.title);
            })
            .then(detailFace)
            .then(function (st) {
              if (st.summary !== head.desc) {
                throw new Error('the detail page describes it differently: "' + st.summary + '"');
              }
            })
            .then(function () {
              return shot('header');
            })
            .then(backToLibrary)
        );
      });
    })

    .then(function () {
      return step('a film says what it is in one meta line, with no gaps', function () {
        return openTitle(titles.directPlays.title)
          .then(function () {
            /* The genre only exists once metadata lands, the score once TMDB has. */
            return waitFor(
              'document.getElementById("dt-eyebrow").textContent.trim() !== "" &&' +
                ' /★/.test(document.getElementById("dt-meta").textContent)',
              'the eyebrow and the score to fill in',
              15000,
            );
          })
          .then(detailFace)
          .then(function (st) {
            if (dottedParts(st.eyebrow).length !== 1) {
              throw new Error(
                'a film not yet started is headed by its genre: "' + st.eyebrow + '"',
              );
            }
            /* Year, certificate, run time and TMDB's score, each only if we have it. */
            const parts = dottedParts(st.meta);
            const has = (pattern, what) => {
              if (!parts.some((p) => pattern.test(p)))
                throw new Error('no ' + what + ': ' + st.meta);
            };
            has(/^\d{4}$/, 'year');
            /* Every mock film runs an hour or more, so the minutes are always two digits. */
            has(/^\d+h \d\dm$/, 'run time');
            if (/\dh \dm/.test(st.meta)) throw new Error('unpadded minutes: ' + st.meta);
            has(/^★ 7\.5$/, "TMDB's score");
            /* We have no IMDb and no Plex percentages on this page. */
            if (/IMDb|%/.test(st.page)) throw new Error('a score we never fetched: ' + st.meta);
            if (!/^Ends \d\d:\d\d$/.test(st.pill)) throw new Error('the pill reads ' + st.pill);
          })
          .then(function () {
            return shot('detail-face');
          })
          .then(backToLibrary);
      });
    })

    .then(function () {
      return step('a cast member with no photograph shows initials', function () {
        /* The mock gives the top billing no thumb, which is what a real server
           does often enough — so the row holds both branches at once and the
           disc is checked against the name beside it rather than in isolation. */
        return openTitle(titles.directPlays.title)
          .then(function () {
            return waitFor(
              'document.querySelectorAll("#dt-cast .dt-actor").length > 0',
              'the cast row',
              15000,
            );
          })
          .then(function () {
            return page.evaluate(function () {
              return Array.prototype.map.call(
                document.querySelectorAll('#dt-cast .dt-actor'),
                function (actor) {
                  const disc = actor.querySelector('.dt-actor-blank');
                  return {
                    name: actor.querySelector('.dt-actor-name').textContent.trim(),
                    letters: disc ? disc.textContent.trim() : null,
                    picture: !!actor.querySelector('img'),
                  };
                },
              );
            });
          })
          .then(function (row) {
            if (!row.length) throw new Error('no cast');
            const discs = row.filter(function (a) {
              return a.letters !== null;
            });
            if (discs.length !== 1) {
              throw new Error(discs.length + ' discs, expected exactly the top billing');
            }
            const first = row[0];
            if (first.picture) throw new Error('an img with no picture behind it');
            const want = first.name
              .split(/\s+/)
              .slice(0, 2)
              .map(function (w) {
                return w.charAt(0).toUpperCase();
              })
              .join('');
            if (first.letters !== want) {
              throw new Error('"' + first.name + '" is shown as "' + first.letters + '"');
            }
            /* The control: everyone else still gets a photograph, so a change
               that blanked the whole row would fail here rather than pass. */
            const missing = row.slice(1).filter(function (a) {
              return !a.picture;
            });
            if (missing.length) throw new Error(missing.length + ' actors lost their picture');
          })
          .then(backToLibrary);
      });
    })

    .then(function () {
      return step('the All row knows its size without crawling it', function () {
        /* The menu pages carry no All row; it is the server-controls fallback
           behind Servers. */
        return sidebarPick('Movies')
          .then(function () {
            return waitFor(
              'document.querySelectorAll("#rows .tile:not(.hidden)").length > 0',
              'the Movies library from Servers',
            );
          })
          .then(function () {
            return press('ArrowDown', 5);
          })
          .then(function () {
            return waitFor(
              '/All films\\s+\\(\\d+\\)/.test(document.querySelector("#rows").textContent)',
              'the All row count',
            );
          })
          .then(function () {
            return page.evaluate(function () {
              const m = document.querySelector('#rows').textContent.match(/All films\s+\((\d+)\)/);
              return m ? Number(m[1]) : 0;
            });
          })
          .then(function (count) {
            /* Every film is on at least one server and many are on both, so the
               estimate starts at the sum of the two and settles down towards the
               true count as the walk finds duplicates. It must never claim fewer
               than the library holds. */
            if (count < FILMS) throw new Error('claims only ' + count + ' films of ' + FILMS);
            if (count > FILMS * 2)
              throw new Error('claims ' + count + ', more than both servers hold');
          });
      });
    })

    .then(function () {
      return step('paging fills tiles deep into the library', function () {
        return press('ArrowRight', 40)
          .then(function () {
            return page.waitForTimeout(600);
          })
          .then(function () {
            return waitFor(
              '(function(){var t=document.querySelector("#rows .row.on .tile.on");' +
                'return t && t.textContent.trim().length > 0;})()',
              'the focused tile to fill after paging',
            );
          })
          .then(debugLine)
          .then(function (line) {
            if (line.indexOf('JS ERROR') >= 0) throw new Error(line);
          });
      });
    })

    .then(function () {
      return step('the All row spans every movie library, deduplicated', function () {
        /* Main splits its films across two libraries and Backup has a third, so
           the count proves both halves of the fold: more than any one library
           holds, and fewer than all three added up. The walk above has already
           found duplicates, which is what brings it down off the sum. */
        return page
          .evaluate(function () {
            const m = document.querySelector('#rows').textContent.match(/All films\s+\((\d+)\)/);
            return m ? Number(m[1]) : 0;
          })
          .then(function (count) {
            if (count <= titles.movies.biggest) {
              throw new Error(
                'All films claims ' +
                  count +
                  ', no more than the biggest library (' +
                  titles.movies.biggest +
                  '): the libraries were not merged',
              );
            }
            if (count >= titles.movies.sum) {
              throw new Error(
                'All films claims ' +
                  count +
                  ' of ' +
                  titles.movies.sum +
                  ' copies: nothing was deduplicated',
              );
            }
          });
      });
    })

    .then(function () {
      return step("a film in two of one server's libraries keeps both copies", function () {
        /* Main holds 4K remuxes of films it also has at 1080, in a library of
           their own. Folded into one Movies section they are one entry — but
           two copies, and only one of them plays. Reached by walking the All
           row rather than by searching: search folds per server, which is
           right for a hub and would hide the second copy here. */
        function findTwin(left) {
          return page
            .evaluate(function () {
              const tile = document.querySelector('#rows .row.on .tile.on');
              const item = tile && tile._item;
              if (!item) return null;
              const copies = Merge.sources(item);
              const here = copies.filter(function (c) {
                return c._server === item._server;
              });
              return {
                title: item.title,
                copies: copies.length,
                sameServer: here.length,
              };
            })
            .then(function (st) {
              if (st && st.sameServer > 1) return st;
              if (left <= 0)
                throw new Error('no film with two copies on one server in the All row');
              return press('ArrowRight').then(function () {
                return findTwin(left - 1);
              });
            });
        }
        let entry;
        return findTwin(60)
          .then(function (st) {
            entry = st;
            return page.keyboard.press('Enter');
          })
          .then(function () {
            return h.waitForVerdict();
          })
          .then(function () {
            return openChooser('source');
          })
          .then(function () {
            /* Every copy has to be checked before the notes mean anything. */
            return waitFor(
              '(function(){var r=document.querySelectorAll(' +
                '"#dt-menu:not(.hidden) .menu-row");' +
                'if (!r.length) return false;' +
                'for (var i=0;i<r.length;i++) if (/checking/i.test(r[i].textContent)) return false;' +
                'return true;})()',
              'every copy of ' + entry.title + ' checked',
              20000,
            );
          })
          .then(sourceRows)
          .then(function (src) {
            /* The chooser lists exactly what the merge holds — a copy dropped in
               the fold would show up as one row fewer. */
            if (src.length !== entry.copies) {
              throw new Error(
                src.length +
                  ' copies listed for ' +
                  entry.title +
                  ' but the merge holds ' +
                  entry.copies,
              );
            }
            const names = {};
            src.forEach(function (s) {
              names[s.server] = (names[s.server] || 0) + 1;
            });
            const twice = Object.keys(names).filter(function (n) {
              return names[n] > 1;
            });
            if (!twice.length)
              throw new Error(
                'no server listed twice: ' +
                  src
                    .map(function (s) {
                      return s.server;
                    })
                    .join(' | '),
              );
            const media = src
              .filter(function (s) {
                return s.server === twice[0];
              })
              .map(function (s) {
                return s.version;
              });
            if (media[0] === media[1]) {
              throw new Error("the same server's two copies read alike: " + media[0]);
            }
            /* And they differ where it counts: one plays, one is refused. */
            const text = src
              .map(function (s) {
                return s.verdict;
              })
              .join(' | ');
            if (!/direct play/.test(text) || !/4K/.test(text)) {
              throw new Error('expected a playable copy and a refused 4K one: ' + text);
            }
          })
          .then(function () {
            return press('Backspace');
          })
          .then(function () {
            return shot('detail-two-libraries');
          })
          .then(backToLibrary);
      });
    })

    .then(function () {
      return step(
        'kids opens Continue watching, then the TMDB rows with only held titles',
        function () {
          const lib = require('../library').build({ films: FILMS });
          const heldTitles = lib.films
            .filter(function (f, i) {
              return i % 7 === 0 || i % 5 === 0;
            })
            .map(function (f) {
              return f.title;
            });
          const kidsFilms = [0, 7, 14, 21].map(function (i) {
            return lib.films[i].title;
          });
          let libraryDeck;
          return sidebarPick('Continue watching')
            .then(railRows)
            .then(function (rows) {
              libraryDeck = rows.find(function (r) {
                return r.label === 'Continue watching';
              });
              if (!libraryDeck)
                throw new Error(
                  'no library deck: ' +
                    JSON.stringify(
                      rows.map(function (r) {
                        return r.label;
                      }),
                    ),
                );
              return sidebarPick('Kids');
            })
            .then(function () {
              return waitFor(
                'document.querySelectorAll("#rows .row:not(.hidden) .row-label").length >= 4 &&' +
                  ' /On Netflix/.test(document.querySelector("#rows").textContent)',
                'the kids rows',
                20000,
              );
            })
            .then(railRows)
            .then(function (rows) {
              const labels = rows.slice(0, 4).map(function (r) {
                return r.label;
              });
              const want = [
                'Continue watching',
                'New and coming',
                'Popular kids films',
                'On Netflix',
              ];
              if (labels.join(' | ') !== want.join(' | ')) {
                throw new Error('kids rows were: ' + labels.join(' | '));
              }
              const watching = rows[0];
              const episodes = watching.items.filter(function (i) {
                return i.type === 'episode' && /Kids/.test(i.section);
              });
              if (!episodes.length)
                throw new Error('no Kids-library episode: ' + JSON.stringify(watching.items));
              watching.items.forEach(function (i) {
                const kidsEpisode = i.type === 'episode' && /Kids/.test(i.section);
                if (!kidsEpisode && heldTitles.indexOf(i.title) < 0) {
                  throw new Error('kids Continue watching holds ' + i.title);
                }
              });
              const adult = libraryDeck.items.filter(function (i) {
                return i.type === 'movie' && heldTitles.indexOf(i.title) < 0;
              });
              if (!adult.length) throw new Error('control: the library deck has no adult film');
              adult.forEach(function (i) {
                if (
                  watching.items.some(function (k) {
                    return k.title === i.title;
                  })
                ) {
                  throw new Error('an adult film is in kids Continue watching: ' + i.title);
                }
              });
              const popular = rows[2].items.map(function (i) {
                return i.title;
              });
              if (popular.length < 2 || popular.some((t) => kidsFilms.indexOf(t) < 0)) {
                throw new Error('Popular kids films held ' + popular.join(' | '));
              }
              return shot('kids');
            });
        },
      );
    })

    .then(function () {
      return step('New and coming opens the page for a title nobody holds', function () {
        return press('ArrowDown')
          .then(function () {
            return page.waitForTimeout(400);
          })
          .then(function () {
            return press('Enter');
          })
          .then(function () {
            return waitFor(
              '!document.getElementById("detail").classList.contains("hidden") &&' +
                ' document.getElementById("dt-title").textContent.trim() === "Coming Soon Kids Film"',
              'the page for the upcoming film',
              20000,
            );
          })
          .then(actionRow)
          .then(function (row) {
            if (
              !row.some(function (a) {
                return a.act === 'trailer';
              })
            ) {
              throw new Error('no Trailer on the upcoming film');
            }
            return press('Backspace');
          });
      });
    })

    .then(function () {
      return step('back leaves kids for the library', function () {
        return press('Backspace').then(function () {
          return waitFor(
            '!/Popular kids films/.test(document.querySelector("#rows").textContent)',
            'the library rows back',
          );
        });
      });
    })

    .then(function () {
      function kidsIndex(ms, fail) {
        return page.evaluate(
          function (a) {
            return fetch('/__plextv/kids-index?ms=' + a[0] + '&fail=' + a[1]).then(function (r) {
              return r.json();
            });
          },
          [ms, fail],
        );
      }
      function indexReads() {
        return page.evaluate(function () {
          return fetch('/__plextv/kids-index-reads').then(function (r) {
            return r.json();
          });
        });
      }
      /* The held index is cached a week, so each step starts from none. */
      function forgetIndex() {
        return page.evaluate(function () {
          return new Promise(function (resolve) {
            const req = indexedDB.open('reflex');
            req.onsuccess = function () {
              const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
              const cursor = store.openCursor();
              cursor.onsuccess = function () {
                const at = cursor.result;
                if (!at) return resolve(true);
                if (String(at.key).startsWith('kids:')) at.delete();
                at.continue();
              };
            };
          });
        });
      }
      const rowText = 'document.querySelector("#rows").textContent';
      const newAndComing = '/New and coming/.test(' + rowText + ')';
      const popular = '/Popular kids films/.test(' + rowText + ')';
      return step('a slow index does not hold back New and coming', function () {
        return forgetIndex()
          .then(function () {
            return kidsIndex(2500, 0);
          })
          .then(function () {
            return ageOut().then(function () {
              return press('F4');
            });
          })
          .then(function () {
            return waitFor(newAndComing, 'New and coming before the index', 20000);
          })
          .then(function () {
            return page.evaluate(popular);
          })
          .then(function (early) {
            if (early) throw new Error('a held row was drawn before the index landed');
            return indexReads();
          })
          .then(function (reads) {
            if (!reads.length) throw new Error('no index read was made');
            reads.forEach(function (r) {
              if (r.indexOf('/all') > 0 && r.indexOf('excludeElements=') < 0) {
                throw new Error('index page without excludeElements: ' + r);
              }
            });
            return waitFor(popular, 'the held rows once the index lands', 90000);
          })
          .then(function () {
            return kidsIndex(0, 0);
          })
          .then(function () {
            return press('Backspace');
          })
          .then(function () {
            return waitFor('!' + popular, 'the library back');
          });
      }).then(function () {
        return step('a failing index leaves New and coming reachable', function () {
          return forgetIndex()
            .then(function () {
              return kidsIndex(0, 1);
            })
            .then(function () {
              return ageOut().then(function () {
                return press('F4');
              });
            })
            .then(function () {
              return waitFor(newAndComing, 'New and coming with the index failing', 20000);
            })
            .then(function () {
              return page.waitForTimeout(1500);
            })
            .then(railRows)
            .then(function (rows) {
              const labels = rows.map(function (r) {
                return r.label;
              });
              if (labels.join(' | ') !== 'Continue watching | New and coming') {
                throw new Error('kids rows with a failed index: ' + labels.join(' | '));
              }
              return indexReads();
            })
            .then(function (reads) {
              if (!reads.length) throw new Error('the failing index was never asked');
              return press('ArrowDown');
            })
            .then(function () {
              return page.waitForTimeout(400);
            })
            .then(function () {
              return press('Enter');
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("detail").classList.contains("hidden") &&' +
                  ' document.getElementById("dt-title").textContent.trim() === "Coming Soon Kids Film"',
                'down from Continue watching reaching New and coming',
                20000,
              );
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return kidsIndex(0, 0);
            })
            .then(function () {
              return waitFor('!' + popular, 'the library back');
            });
        }).then(function () {
          return step(
            'the kids index reads two servers side by side and one server a request at a time',
            function () {
              /* The browser's own clock: Playwright's request events arrive late enough to make serial reads look together. */
              const reads = function () {
                return page.evaluate(function () {
                  const index =
                    /(\/__plex\d*)\/library\/sections\/\d+\/(genre|all\?.*excludeElements=)/;
                  return performance
                    .getEntriesByType('resource')
                    .filter(function (e) {
                      return index.test(e.name);
                    })
                    .map(function (e) {
                      return {
                        prefix: index.exec(e.name)[1],
                        from: e.startTime,
                        to: e.responseEnd,
                      };
                    });
                });
              };
              return forgetIndex()
                .then(function () {
                  return page.evaluate(function () {
                    performance.clearResourceTimings();
                    performance.setResourceTimingBufferSize(5000);
                  });
                })
                .then(function () {
                  return kidsIndex(250, 0);
                })
                .then(function () {
                  return ageOut().then(function () {
                    return press('F4');
                  });
                })
                .then(function () {
                  return waitFor(popular, 'the held rows from a slow index', 90000);
                })
                .then(reads)
                .then(function (spans) {
                  const prefixes = [];
                  spans.forEach(function (x) {
                    if (prefixes.indexOf(x.prefix) < 0) prefixes.push(x.prefix);
                  });
                  if (prefixes.length < 2) {
                    throw new Error('the index read ' + prefixes.join(',') + ', not two servers');
                  }
                  let across = 0;
                  spans.forEach(function (a) {
                    spans.forEach(function (b) {
                      if (a === b || a.from >= b.to || b.from >= a.to) return;
                      if (a.prefix === b.prefix) {
                        throw new Error('two index requests to ' + a.prefix + ' ran together');
                      }
                      across++;
                    });
                  });
                  if (!across) throw new Error('the servers were read one after the other');
                  return kidsIndex(0, 0);
                })
                .then(function () {
                  return press('Backspace');
                })
                .then(function () {
                  return waitFor('!' + popular, 'the library back');
                });
            },
          );
        });
      });
    })

    .then(function () {
      const kidsUp =
        'document.querySelectorAll("#rows .row:not(.hidden) .row-label").length >= 4 &&' +
        ' /Popular kids films/.test(document.querySelector("#rows").textContent)';
      return step('yellow opens Kids from the library', function () {
        return ageOut()
          .then(function () {
            return press('F4');
          })
          .then(function () {
            return waitFor(kidsUp, 'the kids rows after yellow', 20000);
          })
          .then(railRows)
          .then(function (rows) {
            if (rows[0].label !== 'Continue watching') {
              throw new Error('kids first row was ' + rows[0].label);
            }
            return press('Backspace');
          })
          .then(function () {
            return waitFor(
              '!/Popular kids films/.test(document.querySelector("#rows").textContent)',
              'the library back',
            );
          });
      }).then(function () {
        /* The film page's legend gives yellow to Add to list. */
        return step('yellow on a film page says lists are coming, and stays there', function () {
          return press('Enter')
            .then(function () {
              return waitFor(
                '!document.getElementById("detail").classList.contains("hidden")',
                'a film page',
                20000,
              );
            })
            .then(function () {
              return press('F4');
            })
            .then(function () {
              return waitFor(
                '(function(){var t=document.getElementById("toast");' +
                  'return !t.classList.contains("hidden") && t.textContent === "Lists are coming" &&' +
                  ' !document.getElementById("detail").classList.contains("hidden");})()',
                'the lists toast over the film page',
              );
            })
            .then(function () {
              return press('Backspace');
            });
        });
      });
    })

    .then(function () {
      const writes = [];
      page.on('request', function (r) {
        if (/\/:\/(un)?scrobble\?|removeFromContinueWatching/.test(r.url())) writes.push(r.url());
      });
      function confirmRows(hostId) {
        return page.evaluate(function (which) {
          const box = document.getElementById(which);
          if (!box || box.classList.contains('hidden')) return null;
          return Array.prototype.map.call(box.querySelectorAll('.menu-label'), function (r) {
            return r.textContent.trim();
          });
        }, hostId || 'hold-menu');
      }
      function rowsOf(rowNumber) {
        return topRow()
          .then(function () {
            return press('ArrowDown', rowNumber);
          })
          .then(function () {
            return page.waitForTimeout(300);
          })
          .then(function () {
            return h.holdOk();
          })
          .then(confirmRows);
      }
      function same(got, want, what) {
        if (JSON.stringify(got) !== JSON.stringify(want)) {
          throw new Error(what + ': ' + JSON.stringify(got) + ' not ' + JSON.stringify(want));
        }
      }
      return step(
        'holding OK on a film offers watched, unwatched and, on the deck, removal',
        async function () {
          const count = (pattern) => writes.filter((u) => pattern.test(u)).length;
          const scrobbles = () => count(/\/:\/scrobble\?/);
          const unscrobbles = () => count(/\/:\/unscrobble\?/);

          /* Continue watching: the film there is held by both servers. */
          same(
            await rowsOf(0),
            ['Mark watched', 'Mark unwatched', 'Remove from Continue watching'],
            'the deck',
          );
          const look = await page.evaluate(function () {
            const box = document.getElementById('hold-menu').getBoundingClientRect();
            const tile = document.querySelector('.tile.on').getBoundingClientRect();
            const title = document.querySelector('#hold-menu .menu-head-title');
            return {
              title: title && title.textContent,
              icons: document.querySelectorAll('#hold-menu .menu-icon svg').length,
              scrim: document.getElementById('browse').classList.contains('holding'),
              box: [box.left, box.top, box.right, box.bottom],
              apart: Math.abs(box.left - tile.left),
              tileTop: tile.top,
              boxTop: box.top,
              focused: document.querySelector('.tile.on .tile-title').textContent.trim(),
            };
          });
          if (!look.title || look.title !== look.focused) {
            throw new Error('hold menu head ' + look.title + ' is not the tile ' + look.focused);
          }
          same([look.icons, look.scrim], [3, true], 'icons and scrim');
          if (look.box[0] < 32 || look.box[1] < 32 || look.box[2] > 1888 || look.box[3] > 1048) {
            throw new Error('hold menu off screen: ' + look.box);
          }
          if (look.apart > 300) throw new Error('hold menu is ' + look.apart + 'px from its tile');
          await press('ArrowDown');
          await press('Enter');
          await page.waitForTimeout(400);
          same([scrobbles(), unscrobbles()], [0, 2], 'Mark unwatched writes, one per copy');

          /* The remote repeats keydown while OK is held; Playwright sends one, so
             the repeats come from the page. They must not choose the open menu's row. */
          await page.keyboard.down('Enter');
          await page.waitForTimeout(700);
          await page.evaluate(function () {
            for (let i = 0; i < 8; i++) {
              const e = document.createEvent('Event');
              e.initEvent('keydown', true, true);
              Object.defineProperty(e, 'keyCode', { get: () => 13 });
              document.dispatchEvent(e);
            }
          });
          await page.waitForTimeout(300);
          const stillOpen = await confirmRows();
          await page.keyboard.up('Enter');
          same(stillOpen.length, 3, 'rows in the menu under a held OK');
          same([scrobbles(), unscrobbles()], [0, 2], 'writes after a held OK');
          await press('Backspace');

          await h.holdOk();
          await press('ArrowDown', 2);
          await press('Enter');
          await page.waitForTimeout(300);
          same(
            (await confirmRows('confirm')).slice(0, 2),
            ['Remove them', 'Cancel'],
            'the confirmation',
          );
          /* Cancelled: the mock's deck is shared with the deck area, which clears it. */
          await press('Backspace');
          await page.waitForTimeout(200);
          /* A row that is not the deck: no removal, and one copy, one write. */
          same(await rowsOf(2), ['Mark watched', 'Mark unwatched'], 'a film row');
          await press('Enter');
          await page.waitForTimeout(400);
          same([scrobbles(), unscrobbles()], [1, 2], 'Mark watched writes');

          await press('Enter');
          await waitFor(
            '!document.getElementById("detail").classList.contains("hidden")',
            'a tap opening the film',
          );
          await backToLibrary();
        },
      )
        .then(function () {
          return step('a key during the 500ms window cancels the hold', async function () {
            await topRow();
            await page.waitForTimeout(300);
            await page.keyboard.down('Enter');
            await page.keyboard.press('ArrowRight');
            await page.waitForTimeout(700);
            await page.keyboard.up('Enter');
            await page.waitForTimeout(300);
            const open = await page.evaluate(function () {
              return !document.getElementById('hold-menu').classList.contains('hidden');
            });
            if (open) throw new Error('the menu opened on a press another key interrupted');
          });
        })
        .then(function () {
          return step('a hold on a show opens it and the next tap still works', async function () {
            await sidebarPick('TV Shows');
            await waitFor(
              '!document.getElementById("sidebar").classList.contains("open")',
              'the shows section',
              20000,
            );
            await page.waitForTimeout(800);
            await press('ArrowDown', 2);
            await waitFor(
              '/\\d+ series/.test(document.querySelector("#mh-meta").textContent)',
              'a show in the masthead',
              15000,
            );
            const shown = '!document.getElementById("show").classList.contains("hidden")';
            await h.holdOk();
            await waitFor(shown, 'a hold opening the show', 20000);
            await press('Backspace');
            await waitFor(
              'document.getElementById("show").classList.contains("hidden")',
              'back on the rail',
            );
            await page.waitForTimeout(300);
            await press('Enter');
            await waitFor(shown, 'a tap opening the show after a hold', 20000);
            await backToLibrary();
          });
        });
    });
};
