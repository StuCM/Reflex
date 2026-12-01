'use strict';
/* the recap picker Blue opens on a series page */
module.exports = function (h) {
  const {
    timelines,
    ytCalls,
    ytSearches,
    shot,
    press,
    waitFor,
    step,
    sidebarPick,
    backToLibrary,
    openShowPage,
    reopenShowPage,
    recapPicker,
    intoRecaps,
    page,
    titles,
  } = h;

  function eq(got, want, what) {
    if (got !== want)
      throw new Error(what + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
  }

  function overlayUp() {
    return waitFor(
      '!document.getElementById("recap").classList.contains("hidden")',
      'the recap overlay',
      10000,
    );
  }

  return h
    .ready()

    .then(function () {
      return step('no recap picker at all without a YouTube key', function () {
        /* Youtube.enabled() reads the key at call time, so clearing it is what
           a shipped build without one looks like. */
        let key;
        return openShowPage(titles.recapShow)
          .then(function () {
            return page.evaluate(function () {
              const had = Config.youtubeKey;
              Config.youtubeKey = '';
              return had;
            });
          })
          .then(function (had) {
            key = had;
            if (!key) throw new Error('the harness set no YouTube key to clear');
          })
          .then(intoRecaps)
          .then(function (st) {
            if (st.open) throw new Error('a picker with no key');
            if (ytCalls.length) throw new Error('asked YouTube anyway: ' + ytCalls.join(', '));
          })
          .then(function () {
            return page.evaluate(function (k) {
              Config.youtubeKey = k;
            }, key);
          });
      });
    })

    .then(function () {
      return step('Blue opens the picker to the board, having asked nothing', function () {
        return reopenShowPage(titles.recapShow)
          .then(intoRecaps)
          .then(function (st) {
            if (!st.open) throw new Error('the picker did not open');
            eq(st.headText, 'Recap', 'heading');
            eq(st.showText, titles.recapShow, 'show name');
            if (st.rows.length < 3) throw new Error('seasons listed: ' + st.rows.join(' | '));
            eq(st.rows[0], 'Season 1', 'first row');
            eq(st.focused, 'Season 1', 'the focused season');
            eq(
              st.scrim.left + ',' + st.scrim.top + ',' + st.scrim.width + ',' + st.scrim.height,
              '0,0,1920,1080',
              'scrim rect',
            );
            eq(st.scrimCss.backgroundColor, 'rgba(8, 5, 18, 0.78)', 'scrim');
            eq(st.box.left + ',' + st.box.top + ',' + st.box.width, '580,230,760', 'modal rect');
            eq(st.boxCss.borderTopLeftRadius, '36px', 'modal radius');
            eq(st.boxCss.paddingTop + ' ' + st.boxCss.paddingLeft, '44px 48px', 'modal padding');
            eq(st.head.fontSize, '44px', 'heading size');
            eq(st.show.fontSize, '26px', 'show name size');
            eq(st.show.color, 'rgba(255, 255, 255, 0.7)', 'show name colour');
            eq(st.row.height, 84, 'row height');
            eq(st.rowCss.borderTopLeftRadius, '18px', 'row radius');
            eq(st.onCss.backgroundColor, 'rgba(255, 255, 255, 0.16)', 'selected row');
            eq(st.icon.width + 'x' + st.icon.height, '30x30', 'play icon');
            eq(st.label.fontSize + ' ' + st.label.fontWeight, '32px 600', 'season label');
            eq(st.channel.fontSize, '24px', 'channel size');
            eq(st.channelRight, 24, 'channel sits at the row padding');
            eq(st.captionCss.fontSize, '22px', 'caption size');
            eq(
              st.caption,
              'Opens YouTube and searches \u201c' +
                titles.recapShow +
                ' season 1 recap Man of Recaps\u201d. Change channels in Settings.',
              'caption',
            );
            if (!/OK\s*Open\s*Back\s*Close/.test(st.keys)) throw new Error('legend: ' + st.keys);
            if (ytCalls.length)
              throw new Error('YouTube was asked before OK: ' + ytCalls.join(', '));
          })
          .then(function () {
            return shot('recap-picker');
          });
      });
    })

    .then(function () {
      return step('Down moves the season and the caption, and Back closes it', function () {
        return press('ArrowDown')
          .then(recapPicker)
          .then(function (st) {
            eq(st.focused, 'Season 2', 'the focused season');
            if (st.caption.indexOf('season 2 recap Man of Recaps') < 0) throw new Error(st.caption);
            return press('Backspace');
          })
          .then(recapPicker)
          .then(function (st) {
            if (st.open) throw new Error('Back left the picker open');
            if (ytCalls.length) throw new Error('asked YouTube: ' + ytCalls.join(', '));
          });
      });
    })

    .then(function () {
      return step('OK searches once and plays that season in an overlay', function () {
        const reported = timelines.length;
        return intoRecaps()
          .then(function () {
            return press('ArrowDown');
          })
          .then(function () {
            return page.keyboard.press('Enter');
          })
          .then(overlayUp)
          .then(function () {
            return page.evaluate(function () {
              return {
                src: document.getElementById('recap-frame').getAttribute('src'),
                video: !document.getElementById('video').classList.contains('hidden'),
                picker: !document.querySelector('.sh-recap-modal').classList.contains('hidden'),
              };
            });
          })
          .then(function (st) {
            if (!/\/__ytembed\/.+-s2\?autoplay=1$/.test(st.src)) {
              throw new Error('the overlay is showing "' + st.src + '"');
            }
            if (st.picker) throw new Error('the picker stayed up behind the recap');
            /* A recap is not library content: nothing about it may reach the
               player, the guard or a Plex session. */
            if (st.video) throw new Error('a recap started the video element');
            if (timelines.length !== reported) {
              throw new Error('a recap reported to Plex: ' + timelines.slice(-1)[0]);
            }
            if (ytSearches.length !== 1)
              throw new Error(ytSearches.length + ' searches for one OK');
          })
          .then(function () {
            return shot('recap-playing');
          })
          .then(function () {
            return press('Backspace');
          })
          .then(function () {
            return waitFor(
              'document.getElementById("recap").classList.contains("hidden")',
              'the overlay to close',
            );
          });
      });
    })

    .then(function () {
      return step('the same show a second time is answered from the cache', function () {
        const before = ytSearches.length;
        return reopenShowPage(titles.recapShow)
          .then(intoRecaps)
          .then(function () {
            return page.keyboard.press('Enter');
          })
          .then(overlayUp)
          .then(function () {
            return page.evaluate(function () {
              return document.getElementById('recap-frame').getAttribute('src');
            });
          })
          .then(function (src) {
            if (!src.endsWith('-s1?autoplay=1'))
              throw new Error('the overlay is showing "' + src + '"');
            if (ytSearches.length !== before) {
              throw new Error('searched again: ' + ytSearches.slice(before).join(', '));
            }
          })
          .then(function () {
            return press('Backspace');
          });
      });
    })

    .then(function () {
      return step('an embed that loads and never plays offers the app too', function () {
        /* Season 1's page loads in the mock and nothing ever plays — which is
           what the panel does with the real embed, and what iframe.onload
           cannot tell you. Nothing is pressed after OK, because a keypress is
           the signal that stands the offer down. */
        const began = Date.now();
        return intoRecaps()
          .then(function () {
            return page.keyboard.press('Enter');
          })
          .then(overlayUp)
          .then(function () {
            return page.evaluate(function () {
              return document.getElementById('recap-frame').getAttribute('src');
            });
          })
          .then(function (src) {
            if (/-stall\?/.test(src)) throw new Error('that card never loads: ' + src);
          })
          .then(function () {
            return waitFor(
              '!document.getElementById("message").classList.contains("hidden")',
              'the offer of the YouTube app',
              10000,
            );
          })
          .then(function () {
            return page.evaluate(function () {
              return {
                title: document.getElementById('message-title').textContent,
                body: document.getElementById('message-body').textContent,
                overlay: !document.getElementById('recap').classList.contains('hidden'),
              };
            });
          })
          .then(function (st) {
            const took = Date.now() - began;
            if (took > 8000) throw new Error('the offer took ' + took + 'ms');
            if (st.overlay) throw new Error('the overlay is still up over the offer');
            if (!/cannot play YouTube/.test(st.title)) {
              throw new Error('a different failure: ' + st.title);
            }
            if (!/YouTube app/.test(st.body)) {
              throw new Error('the offer does not mention the app: ' + st.body);
            }
          })
          .then(function () {
            return press('Backspace');
          })
          .then(function () {
            return waitFor(
              '!document.getElementById("show").classList.contains("hidden")',
              'the show page behind the offer',
            );
          });
      });
    })

    .then(function () {
      return step(
        'an embed that never loads offers the YouTube app instead of hanging',
        function () {
          /* Season 3 is the one the mock never answers for. Chromium 53 is
             nine years old and YouTube drops old browsers over time, so this is
             an outcome to expect rather than a fault to debug. */
          return intoRecaps()
            .then(function () {
              return press('ArrowDown', 2);
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("message").classList.contains("hidden")',
                'the offer of the YouTube app',
                20000,
              );
            })
            .then(function () {
              return page.evaluate(function () {
                return {
                  title: document.getElementById('message-title').textContent,
                  body: document.getElementById('message-body').textContent,
                  overlay: !document.getElementById('recap').classList.contains('hidden'),
                };
              });
            })
            .then(function (st) {
              if (st.overlay) throw new Error('the overlay is still up over the offer');
              if (!/YouTube app/.test(st.body)) {
                throw new Error(
                  'the offer does not mention the app: ' + st.title + ' / ' + st.body,
                );
              }
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return waitFor(
                '!document.getElementById("show").classList.contains("hidden")',
                'the show page behind the offer',
              );
            });
        },
      );
    })

    .then(function () {
      return step('a show the channel has nothing for says so', function () {
        return (
          openShowPage(titles.noRecapShow)
            .then(intoRecaps)
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                '(function(){var t=document.getElementById("toast");' +
                  'return !t.classList.contains("hidden") && t.textContent === "No recap found for season 1";})()',
                'the empty answer',
                15000,
              );
            })
            .then(backToLibrary)
            /* Searching for these shows left the rail in Movies; the steps after
             this one expect what the show steps left — the shows section, one
             row down from Continue watching. */
            .then(function () {
              return sidebarPick('TV Shows');
            })
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(function () {
              return press('ArrowDown');
            })
        );
      });
    });
};
