'use strict';
/* the film page: what it says, and what Play would do */
const buildLibrary = require('../library').build;

module.exports = function (h) {
  const {
    hasFixture,
    trace,
    tracedThat,
    shot,
    press,
    waitFor,
    step,
    menuLabels,
    menuChoose,
    shown,
    backToLibrary,
    openTitle,
    actionRow,
    pressButton,
    openChooser,
    sourceRows,
    sidebarPick,
    page,
    titles,
    transcodeStarts,
    waitForConfirm,
    pageChrome,
    expectChrome,
  } = h;

  return (
    h
      .ready()

      .then(function () {
        return step(
          'the film page wears the tab bar with Movies underlined, the glows and the clock',
          function () {
            return openTitle(titles.shared.title)
              .then(pageChrome)
              .then(function (got) {
                expectChrome(got, 'Movies');
              });
          },
        );
      })

      .then(function () {
        /* A 4K remux whose only tracks are TrueHD and DTS-HD MA. Neither can cross
         plain ARC, so the film's own track is offered to the server for
         re-encoding — and re-encoding anything on a 4K file is what the admin's
         kill-stream fires on. The decision call learns that without opening a
         session (hasMDE=1); what it costs is said, and the choice is the
         viewer's. */
        return step('warns about a 4K remux whose only audio would be re-encoded', function () {
          const mark = transcodeStarts.length;
          return openTitle(titles.truehdOnly.title)
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitForConfirm('warning of a 4K transcode');
            })
            .then(function (box) {
              if (box.title !== '4K transcode')
                throw new Error('the warning is titled ' + box.title);
              if (box.note.indexOf(titles.truehdOnly.title) !== 0) {
                throw new Error('the warning does not name the film: ' + box.note);
              }
              if (!/re-encode the audio, TRUEHD/.test(box.note)) {
                throw new Error('the warning does not name the audio it costs: ' + box.note);
              }
              if (box.rows.join(' | ') !== '> Play anyway | Back') {
                throw new Error('the warning offers ' + box.rows.join(' | '));
              }
              if (!tracedThat(/decision: transcode/)) {
                throw new Error('the verdict was reached without asking the server');
              }
            })
            .then(function () {
              return shot('warn-truehd');
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return waitFor(
                'document.getElementById("confirm").classList.contains("hidden") &&' +
                  ' !document.getElementById("detail").classList.contains("hidden")',
                'Back to leave the film page as it was',
              );
            })
            .then(function () {
              if (transcodeStarts.length !== mark) {
                throw new Error('Back asked the server for a transcode');
              }
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitForConfirm('warning, a second time');
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              return waitFor(
                'document.getElementById("detail").classList.contains("hidden")',
                'Play anyway to leave the film page',
                15000,
              );
            })
            .then(function () {
              return page.waitForTimeout(1000);
            })
            .then(function () {
              if (transcodeStarts.length !== mark + 1) {
                throw new Error(
                  'Play anyway made ' + (transcodeStarts.length - mark) + ' transcode requests',
                );
              }
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('plays sub-4K content the server has to convert', function () {
          /* Below 4K a transcode is ordinary server work, and refusing it is what
           made every awkward file unplayable. */
          return openTitle(titles.transcodes.title)
            .then(function () {
              return waitFor(
                '/transcode/.test(' +
                  'document.querySelector("#dt-actions .dt-act-cap").textContent)',
                "a transcode verdict on Play's caption",
                15000,
              );
            })
            .then(function () {
              return page.keyboard.press('Enter');
            })
            .then(function () {
              if (!tracedThat(/decision: transcode/)) {
                throw new Error('expected a transcode verdict in: ' + trace.slice(-3).join(' | '));
              }
            })
            .then(function () {
              if (!hasFixture()) return page.waitForTimeout(500);
              return waitFor(
                '(function(){var v=document.getElementById("video");' +
                  'return !v.classList.contains("hidden") && !v.error;})()',
                'the converted stream to start',
                15000,
              );
            })
            .then(function () {
              if (!tracedThat(/server converting/)) {
                throw new Error('played the original file rather than the converted stream');
              }
            })
            .then(function () {
              return shot('transcode-play');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('a film on both servers is one entry with two copies', function () {
          return openTitle(titles.shared.title)
            .then(function () {
              /* One search result, not two — that is the whole point. The count
               is in the results header the search left in the hero. */
              return page.evaluate(function () {
                const m = document.getElementById('mh-row').textContent.match(/(\d+) films?/);
                return m ? Number(m[1]) : -1;
              });
            })
            .then(function (n) {
              if (n !== 1) throw new Error('the same film appeared ' + n + ' times');
            })
            .then(function () {
              return openChooser('source');
            })
            .then(function () {
              return waitFor(
                '(function(){var r=document.querySelectorAll(' +
                  '"#dt-menu:not(.hidden) .menu-row");' +
                  'if (r.length !== 2) return false;' +
                  'return !/checking/.test(r[0].textContent) &&' +
                  ' !/checking/.test(r[1].textContent);})()',
                'both copies checked',
                15000,
              );
            })
            .then(sourceRows)
            .then(function (src) {
              /* The two copies must not read the same, and exactly one of them
               must be playable — that is the case this whole feature exists
               for: a 4K TrueHD remux on one server, a passable copy on the
               other. */
              const plays = src.filter(function (s) {
                return /direct play/.test(s.verdict);
              });
              const refused = src.filter(function (s) {
                return /4K transcode — may be stopped/.test(s.verdict);
              });
              if (plays.length !== 1 || refused.length !== 1) {
                throw new Error(
                  'expected one playable and one refused copy, got:\n        ' +
                    src
                      .map(function (s) {
                        return s.server + ' ' + s.version + ' — ' + s.verdict;
                      })
                      .join('\n        '),
                );
              }
              if (!src[0].preferred) throw new Error('the preferred server should be listed first');
              if (!src[0].on) throw new Error('the preferred copy should be selected');
            })
            .then(function () {
              return shot('detail-shared');
            });
        });
      })

      .then(function () {
        return step('a 4K transcode copy is kept when chosen, and Play warns', function () {
          /* The chooser is still up from the step before. A copy that would be a
           4K transcode is the viewer's to choose: the page takes it, and the
           cost is on Play's caption before anything starts. */
          let label;
          return sourceRows()
            .then(function (src) {
              const uhd = src.find(function (s) {
                return /4K transcode/.test(s.verdict);
              });
              if (!uhd) throw new Error('no 4K transcode copy to choose');
              if (uhd.on) throw new Error('the 4K transcode copy was already chosen');
              /* By the whole label: two copies of the same film routinely differ
               only in bitrate, so half of one matches the other as well. */
              label = uhd.version + ' \u00b7 ' + uhd.server;
              return menuChoose(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
            })
            .then(function () {
              return waitFor(
                '/4K transcode — may be stopped/.test(' +
                  'document.querySelector("#dt-actions .dt-act-cap").textContent)',
                "the warning on Play's caption",
                15000,
              );
            })
            .then(function () {
              return openChooser('source');
            })
            .then(sourceRows)
            .then(function (src) {
              const on = src.find(function (s) {
                return s.on;
              });
              if (!on || on.version + ' \u00b7 ' + on.server !== label) {
                throw new Error(
                  'the 4K copy was not kept: ' + (on ? on.server + ' ' + on.version : 'nothing'),
                );
              }
            })
            .then(function () {
              return press('Backspace');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('a copy the guard refuses toasts and leaves the last one chosen', function () {
          /* Every copy of this film is served with no audio at all, so each is
           a hard refusal: choosing one says why in a line and keeps the copy
           that was there, and Play explains rather than offering to go on. */
          const mark = transcodeStarts.length;
          let was;
          return openTitle(titles.silent.title)
            .then(function () {
              return openChooser('source');
            })
            .then(function () {
              return waitFor(
                '(function(){var r=document.querySelectorAll(' +
                  '"#dt-menu:not(.hidden) .menu-row");' +
                  'return r.length === 2 && /no passable audio/.test(r[0].textContent) &&' +
                  ' /no passable audio/.test(r[1].textContent);})()',
                'both copies refused for want of audio',
                15000,
              );
            })
            .then(sourceRows)
            .then(function (src) {
              was = src.find(function (s) {
                return s.on;
              });
              const other = src.find(function (s) {
                return !s.on;
              });
              if (!was || !other) throw new Error('expected one chosen copy and one other');
              const label = other.version + ' \u00b7 ' + other.server;
              return menuChoose(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
            })
            .then(function () {
              return waitFor(
                '(function(){var t=document.getElementById("toast");' +
                  'return !t.classList.contains("hidden") &&' +
                  ' /Kept as it was — no passable audio/.test(t.textContent);})()',
                'the refusal toast',
                15000,
              );
            })
            .then(function () {
              return openChooser('source');
            })
            .then(sourceRows)
            .then(function (src) {
              const on = src.find(function (s) {
                return s.on;
              });
              if (!on || on.version !== was.version || on.server !== was.server) {
                throw new Error(
                  'the refused copy was selected anyway: ' +
                    (on ? on.server + ' ' + on.version : 'nothing'),
                );
              }
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return pressButton('play');
            })
            .then(function () {
              return waitFor(
                shown('No usable audio track', titles.silent.title),
                'the refusal, naming ' + titles.silent.title,
              );
            })
            .then(function () {
              return page.evaluate(function () {
                return !document.getElementById('confirm').classList.contains('hidden');
              });
            })
            .then(function (warned) {
              if (warned) throw new Error('a hard refusal offered to play anyway');
              if (transcodeStarts.length !== mark) {
                throw new Error('a refused film asked the server for a transcode');
              }
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('the film page opens on Play, with a button per choice', function () {
          return openTitle(titles.directPlays.title)
            .then(actionRow)
            .then(function (row) {
              /* Play, Trailer, Quality, Source, Audio, Subtitles — and Play has
               the focus, so OK is still one press. */
              if (row.length !== 6) {
                throw new Error(
                  'the action row is: ' +
                    row
                      .map(function (a) {
                        return a.button || a.caption;
                      })
                      .join(' | '),
                );
              }
              if (!row[0].primary || !row[0].on || row[0].button !== 'Play') {
                throw new Error('Play is not the focused primary: ' + JSON.stringify(row[0]));
              }
              /* Every caption names what is chosen now, and none of them is
               still saying "checking". */
              const blank = row.filter(function (a) {
                return !a.caption || /checking/.test(a.caption);
              });
              if (blank.length) {
                throw new Error(
                  'a button with nothing chosen: ' +
                    row
                      .map(function (a) {
                        return a.caption;
                      })
                      .join(' | '),
                );
              }
              /* Play says what it will do and what the server will make of it. */
              if (
                !/from start|resume at/.test(row[0].caption) ||
                !/direct play/.test(row[0].caption)
              ) {
                throw new Error("Play's caption is: " + row[0].caption);
              }
            })
            .then(function () {
              return shot('detail-actions');
            });
        });
      })

      .then(function () {
        return step('an audio track says what it costs, and the caption follows it', function () {
          return openChooser('audio')
            .then(menuLabels)
            .then(function (labels) {
              /* The h264-eac3 profile: E-AC3 5.1, AC3 5.1 and a French AAC
               stereo, all three named by language. */
              if (labels.length !== 3) throw new Error('audio rows: ' + labels.join(' | '));
              /* What a row says has to be what OK does. Desktop Chrome exposes no
               audioTracks, so every track but the one already chosen costs
               direct play — and the one already chosen must not be warned
               about, because choosing it costs nothing at all. */
              const on = labels.filter(function (l) {
                return l.startsWith('* ');
              });
              if (on.length !== 1) throw new Error('audio rows: ' + labels.join(' | '));
              if (/\[/.test(on[0])) {
                throw new Error('the track already chosen is warned about: ' + on[0]);
              }
              const others = labels.filter(function (l) {
                return !l.startsWith('* ');
              });
              const quiet = others.filter(function (l) {
                return !/costs direct play/.test(l);
              });
              if (quiet.length) {
                throw new Error(
                  'a row that does not say it costs direct play: ' + labels.join(' | '),
                );
              }
            })
            .then(function () {
              return menuChoose(/French/);
            })
            .then(function () {
              return waitFor(
                '/AAC/.test(document.querySelectorAll(' +
                  '"#dt-actions .dt-act-cap")[4].textContent)',
                'the audio button to name the chosen track',
                15000,
              );
            })
            .then(actionRow)
            .then(function (row) {
              /* Choosing a track the panel cannot select gives up direct play, so
               Play must now say so rather than still promising one. */
              if (/direct play/.test(row[0].caption)) {
                throw new Error('the audio choice cost nothing: ' + row[0].caption);
              }
            })
            .then(function () {
              return shot('detail-audio');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        if (!hasFixture()) return;
        return step('a subtitle language chosen on the film page is what plays', function () {
          return (
            openTitle(titles.directPlays.title)
              .then(function () {
                return openChooser('subtitles');
              })
              .then(menuLabels)
              .then(function (labels) {
                if (!/Off/.test(labels[0])) throw new Error('subtitle rows: ' + labels.join(' | '));
              })
              .then(function () {
                return menuChoose(/French/);
              })
              .then(function () {
                return waitFor(
                  '/French/.test(document.querySelectorAll(' +
                    '"#dt-actions .dt-act-cap")[5].textContent)',
                  'the subtitles button to name French',
                  15000,
                );
              })
              /* And Play starts on it: the language crosses into the player, which
             fetches that track and draws it over the video. */
              .then(function () {
                return pressButton('play');
              })
              .then(function () {
                return waitFor(
                  '/fran\u00e7ais/.test(document.getElementById("subtitle").textContent)',
                  'the chosen subtitle track drawn over the video',
                  15000,
                );
              })
              .then(function () {
                return shot('detail-subtitles');
              })
              .then(backToLibrary)
          );
        });
      })

      /* ---- the page's own shape ----

       Read off the live page rather than off the stylesheet: what is asserted
       is where things actually land on a 1920 screen. */

      .then(function () {
        return step('the page uses the whole 1920 rather than half of it', function () {
          return openTitle(titles.directPlays.title)
            .then(boxes)
            .then(function (b) {
              if (b.body.width < 1600 || b.extras.width < 1600) {
                throw new Error(
                  'the body is ' +
                    b.body.width +
                    'px and the extras strip ' +
                    b.extras.width +
                    'px wide on a 1920 screen',
                );
              }
              /* The one margin the browse screen and this page used to disagree
               about, which is most of what read as cramped. */
              if (b.body.left !== 96 || b.title.left !== 96) {
                throw new Error(
                  'the page margin is ' +
                    b.body.left +
                    '/' +
                    b.title.left +
                    'px, not the 96 the browse screen uses',
                );
              }
              if (b.body.left + b.body.width > 1920) {
                throw new Error(
                  'the body runs ' + (b.body.left + b.body.width - 1920) + 'px off the screen',
                );
              }
            })
            .then(function () {
              return shot('detail-width');
            });
        });
      })

      .then(function () {
        return step('Play is a pill sized by what it says, not a slab', function () {
          return buttonSizes().then(function (s) {
            /* 280×88 was the fault: three round buttons wide, and the reason
               everything beside it read as too small. A pill of the design's
               27px in 44px of padding lands near 150. */
            if (s.play.width > 200) {
              throw new Error('Play is still ' + s.play.width + 'px wide');
            }
            if (s.play.width <= s.round.width) {
              throw new Error(
                'Play is ' +
                  s.play.width +
                  'px and a round button ' +
                  s.round.width +
                  'px — the primary has to lead',
              );
            }
            /* One row, one height: the pill and the round buttons share a
               baseline, so the captions under them line up. */
            if (s.play.height !== s.round.height) {
              throw new Error(
                'Play is ' + s.play.height + 'px tall and a round button ' + s.round.height + 'px',
              );
            }
            if (s.round.width !== s.round.height) {
              throw new Error(
                'the round buttons are ' +
                  s.round.width +
                  '×' +
                  s.round.height +
                  ' — the pill rules have leaked into them',
              );
            }
          });
        });
      })

      .then(function () {
        return step('every icon on the row is a painted SVG, not just markup', function () {
          /* An icon built in the wrong namespace still reads correctly as text
             — it is an element with the right tag name and the right children
             — and paints nothing at all. So this measures, and only a reading
             taken from the box the browser laid out can tell the difference. */
          return page
            .evaluate(function () {
              return Array.prototype.map.call(
                document.querySelectorAll('#dt-actions .dt-act'),
                function (act) {
                  const icon = act.querySelector('.dt-act-btn > *');
                  return {
                    act: act.getAttribute('data-act'),
                    tag: icon ? icon.tagName.toLowerCase() : null,
                    svg: !!icon && icon instanceof SVGElement,
                    width: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
                  };
                },
              );
            })
            .then(function (row) {
              const icons = row.filter(function (a) {
                return a.tag === 'svg';
              });
              /* The control: Play is a word, the other five are icons. A change
                 that stopped drawing icons entirely would empty this and fail
                 here rather than pass on nothing. */
              if (icons.length < 4) {
                throw new Error(icons.length + ' icons on the row, expected at least 4');
              }
              icons.forEach(function (a) {
                if (!a.svg) {
                  throw new Error(a.act + "'s icon is a <svg> tag but not an SVGElement");
                }
                if (a.width < 20) {
                  throw new Error(a.act + "'s icon paints " + a.width + 'px wide');
                }
              });
            });
        });
      })

      .then(function () {
        return step('the extras are a row you step down to, and step back up from', function () {
          let peek;
          return waitFor(
            '(function(){var e=document.querySelectorAll("#dt-extras .dt-extra");' +
              'return e.length > 0;})()',
            'the extras strip',
            15000,
          )
            .then(extrasBox)
            .then(function (r) {
              peek = r;
              /* Only its top: the label and a slice of the cards, exactly as the
               rail shows the row after the one you are on. */
              if (r.top > 1080) throw new Error('the extras strip is off the screen entirely');
              if (r.bottom <= 1080) {
                throw new Error(
                  'the extras strip is fully on screen at rest — it ends at ' +
                    r.bottom +
                    ', so there is nothing to step down to',
                );
              }
              if (1080 - r.top > 160) {
                throw new Error(
                  1080 -
                    r.top +
                    'px of the extras strip shows before it is ' +
                    'reached; the rail shows a label and a sliver',
                );
              }
            })
            .then(function () {
              return press('ArrowDown', 2);
            })
            .then(function () {
              return waitFor(
                '!!document.querySelector("#dt-extras .dt-extra.on")',
                'focus to reach the extras',
              );
            })
            .then(function () {
              return waitFor(
                'document.getElementById("dt-extras").getBoundingClientRect().bottom' + ' <= 1080',
                'the extras strip to come up whole',
                5000,
              );
            })
            .then(extrasBox)
            .then(function (r) {
              if (r.top >= peek.top) {
                throw new Error(
                  'stepping down moved the extras strip to ' +
                    r.top +
                    ', which is no higher than the ' +
                    peek.top +
                    ' it was at',
                );
              }
            })
            .then(function () {
              return shot('detail-extras-down');
            })
            .then(function () {
              return press('ArrowUp', 2);
            })
            .then(function () {
              return waitFor(
                '!!document.querySelector("#dt-actions .dt-act.on") &&' +
                  ' !document.querySelector("#dt-extras .dt-extra.on")',
                'the focus to return to the action row',
              );
            })
            .then(function () {
              return waitFor(
                'document.getElementById("dt-extras").getBoundingClientRect().bottom' + ' > 1080',
                'the extras strip to drop back to its peek',
                5000,
              );
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('the cast is a row you step down to, and an actor opens in place', function () {
          const film = buildLibrary({ films: h.FILMS }).films.find(function (f) {
            return f.title === titles.directPlays.title;
          });
          const stub = JSON.stringify({ Guid: [{ id: 'tmdb://' + film.tmdb }] });
          let actor = '';
          let credit = '';

          function look() {
            return page.evaluate(function () {
              const cast = document.getElementById('dt-cast');
              const root = document.querySelector('#dt-cast .pp');
              const faces = document.querySelectorAll('#dt-cast .dt-actor');
              const face = document.querySelector(
                '#dt-cast .dt-actor img, #dt-cast .dt-actor-blank',
              );
              const last = faces.length ? faces[faces.length - 1] : null;
              const still = document.querySelector('#dt-extras .dt-extra-shot');
              const lastExtra = document.querySelector('#dt-extras .dt-extra:last-child');
              const extras = document.getElementById('dt-extras');
              function text(sel) {
                const found = root && root.querySelector(sel);
                return found ? found.textContent.trim() : '';
              }
              return {
                faces: faces.length,
                on: Array.prototype.map.call(faces, function (f) {
                  return f.classList.contains('on');
                }),
                faceWidth: face ? face.offsetWidth : 0,
                roleInside: last
                  ? last.querySelector('.dt-actor-role').getBoundingClientRect().bottom <=
                    cast.getBoundingClientRect().bottom
                  : false,
                nameLast: faces.length
                  ? faces[faces.length - 1].querySelector('.dt-actor-name').textContent
                  : '',
                shot: still
                  ? [still.getBoundingClientRect().width, still.getBoundingClientRect().height]
                  : [0, 0],
                extraInside: lastExtra
                  ? lastExtra.getBoundingClientRect().bottom <=
                      extras.getBoundingClientRect().bottom &&
                    lastExtra.getBoundingClientRect().right <= extras.getBoundingClientRect().right
                  : false,
                extrasOn: !!document.querySelector('#dt-extras .dt-extra.on'),
                open: !!root,
                name: text('.pp-name'),
                about: text('.pp-bio'),
                tiles: root ? root.querySelectorAll('.tile').length : 0,
                firstTitle: text('.tile .tile-title'),
                focused: text('.tile.on .tile-title'),
                faded: Array.prototype.filter.call(faces, function (f) {
                  return !f.classList.contains('open') && getComputedStyle(f).opacity === '0';
                }).length,
                others: Array.prototype.filter.call(faces, function (f) {
                  return !f.classList.contains('open');
                }).length,
                faceLeft: document.querySelector('#dt-cast .dt-actor.open')
                  ? document.querySelector('#dt-cast .dt-actor.open').getBoundingClientRect().left -
                    cast.getBoundingClientRect().left
                  : -1,
                aboutInside: root
                  ? root.querySelector('.pp-bio').getBoundingClientRect().bottom <=
                      Math.min(cast.getBoundingClientRect().bottom, 1080) &&
                    root.querySelector('.pp-count').getBoundingClientRect().bottom <=
                      Math.min(cast.getBoundingClientRect().bottom, 1080)
                  : false,
                tilesInside: root
                  ? root.querySelector('.tile .tile-sub').getBoundingClientRect().bottom <=
                    root.querySelector('.pp-strip').getBoundingClientRect().bottom
                  : false,
                extrasShown: extras.offsetParent !== null,
                pageShown: !document.getElementById('detail').classList.contains('hidden'),
              };
            });
          }

          return openTitle(titles.directPlays.title)
            .then(function () {
              return waitFor(
                'document.querySelectorAll("#dt-cast .dt-actor").length > 1 &&' +
                  ' document.querySelectorAll("#dt-extras .dt-extra").length > 0',
                'the cast and the extras',
                15000,
              );
            })
            .then(look)
            .then(function (st) {
              if (st.faceWidth !== 160) throw new Error('a cast face is ' + st.faceWidth + 'px');
              if (!st.roleInside) throw new Error('the last role line is clipped by the cast row');
              if (st.shot[0] !== 320 || st.shot[1] !== 180) {
                throw new Error('an extra measures ' + st.shot.join('x'));
              }
              actor = st.nameLast;
              /* Opened by search, so no rail ever looked the film up: the page
                 has to ask for the TMDB ids itself, and we wait for them. */
              return page.evaluate(
                'new Promise(function (r) {setInterval(function () {' +
                  'if (Art.factsFor(' +
                  stub +
                  ')) r(true);}, 50);})',
              );
            })
            .then(function () {
              return press('ArrowDown');
            })
            .then(look)
            .then(function (st) {
              if (!st.on[0] || st.extrasOn) throw new Error('▼ did not land on the first actor');
              if (st.faces !== 8) throw new Error(st.faces + ' actors in the row, not 8');
              return press('ArrowRight', 7);
            })
            .then(look)
            .then(function (st) {
              if (!st.on[7]) throw new Error('seven ▶ did not land on the last actor');
              return press('Enter');
            })
            .then(function () {
              return waitFor('!!document.querySelector("#dt-cast .pp")', 'the last actor', 5000);
            })
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(look)
            .then(function (st) {
              if (st.name !== actor) throw new Error('the page names "' + st.name + '"');
              if (st.others !== 7 || st.faded !== 7) {
                throw new Error(st.faded + ' of ' + st.others + ' other faces have faded out');
              }
              if (Math.abs(st.faceLeft) > 2) {
                throw new Error('the face is ' + st.faceLeft + 'px from the row start');
              }
              if (st.tiles !== 16 || st.firstTitle !== 'Credit N') {
                throw new Error(st.tiles + ' poster tiles, the first "' + st.firstTitle + '"');
              }
              if (!st.focused) throw new Error('no poster is focused');
              if (st.about.indexOf('Born 12 May 1962, London, England') !== 0) {
                throw new Error('the about line reads "' + st.about + '"');
              }
              if (!st.aboutInside) throw new Error('the about block is outside the cast area');
              if (!st.tilesInside) throw new Error('a poster is clipped by its strip');
              if (st.extrasShown) throw new Error('the extras still show beside the actor');
              return shot('detail-person');
            })
            .then(function () {
              return press('ArrowRight');
            })
            .then(look)
            .then(function (st) {
              credit = st.focused;
              if (!credit || credit === 'Credit N') throw new Error('▶ did not move the poster');
              return press('Enter');
            })
            .then(function () {
              return waitFor(
                'document.getElementById("dt-title").textContent.trim() === ' +
                  JSON.stringify(credit),
                'the page for ' + credit,
                20000,
              );
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return waitFor(
                '(document.querySelector("#dt-cast .tile.on .tile-title") || {}).textContent === ' +
                  JSON.stringify(credit),
                'the actor again, on ' + credit,
                20000,
              );
            })
            .then(function () {
              return press('ArrowUp');
            })
            .then(look)
            .then(function (st) {
              if (st.open || !st.pageShown) throw new Error('▲ left the page or the actor open');
              if (!st.on[7]) throw new Error('no actor is focused after ▲');
              return press('ArrowDown');
            })
            .then(look)
            .then(function (st) {
              if (!st.extrasOn) throw new Error('▼ from the cast did not reach the extras');
              if (!st.extraInside) throw new Error('the last extra overflows its strip');
              return press('ArrowUp');
            })
            .then(look)
            .then(function (st) {
              if (!st.on[0]) throw new Error('▲ from the extras did not return to the cast');
              return page.evaluate(function () {
                return new Promise(function (resolve) {
                  const open = indexedDB.open('reflex');
                  open.onsuccess = function () {
                    const tx = open.result.transaction('kv', 'readwrite');
                    tx.objectStore('kv').openCursor().onsuccess = function (event) {
                      const cursor = event.target.result;
                      if (!cursor) return;
                      if (String(cursor.key).indexOf('tmdb2:') === 0) cursor.delete();
                      cursor.continue();
                    };
                    tx.oncomplete = resolve;
                  };
                });
              });
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step(
          'a part-watched film offers play from the start, and it starts at 0',
          function () {
            let mark;
            return (
              backToLibrary()
                .then(function () {
                  return sidebarPick('Continue watching');
                })
                .then(focusResumableFilm)
                .then(function () {
                  return page.keyboard.press('Enter');
                })
                .then(function () {
                  return waitFor(
                    '(function(){var c=document.querySelector("#dt-actions .dt-act-cap");' +
                      'return !document.getElementById("detail").classList.contains("hidden")' +
                      ' && c && !/checking/.test(c.textContent);})()',
                    'the film page for a part-watched film',
                    20000,
                  );
                })
                .then(actionRow)
                .then(function (row) {
                  const acts = row.map(function (a) {
                    return a.act;
                  });
                  if (acts.indexOf('start') < 0) {
                    throw new Error(
                      'no play-from-start button on a part-watched film: ' + acts.join(', '),
                    );
                  }
                  if (!/resume at \d+:\d\d/.test(row[0].caption)) {
                    throw new Error('Play does not offer to resume: ' + row[0].caption);
                  }
                })
                /* The position the player is handed, not merely that something
             played: the fixture is 30 seconds long, far too short to resume
             into, so the video element itself cannot tell the two plays
             apart. */
                .then(function () {
                  mark = trace.length;
                })
                .then(function () {
                  return pressButton('play');
                })
                .then(function () {
                  return startedAt(mark);
                })
                .then(function (at) {
                  if (at === '0s') {
                    throw new Error('Play started a part-watched film from the beginning');
                  }
                })
                .then(function () {
                  return press('Backspace');
                })
                .then(function () {
                  return waitFor(
                    '(function(){var c=document.querySelector("#dt-actions .dt-act-cap");' +
                      'return !document.getElementById("detail").classList.contains("hidden")' +
                      ' && c && !/checking/.test(c.textContent);})()',
                    'the film page back after stopping',
                    20000,
                  );
                })
                .then(function () {
                  mark = trace.length;
                })
                .then(function () {
                  return pressButton('start');
                })
                .then(function () {
                  return startedAt(mark);
                })
                .then(function (at) {
                  if (at !== '0s') throw new Error('play from start began at ' + at);
                })
                .then(function () {
                  return shot('detail-from-start');
                })
                .then(backToLibrary)
            );
          },
        );
      })
  );

  /* ---- what the page measures ---- */

  function boxes() {
    return page.evaluate(function () {
      function box(id) {
        const r = document.getElementById(id).getBoundingClientRect();
        return { left: Math.round(r.left), width: Math.round(r.width) };
      }
      return { body: box('dt-body'), extras: box('dt-extras'), title: box('dt-title') };
    });
  }

  function extrasBox() {
    return page.evaluate(function () {
      const r = document.getElementById('dt-extras').getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });
  }

  /* The primary and the first round button beside it. Their laid-out size, not
     their painted one: the focused button is scaled up, and comparing a scaled
     pill with an unscaled circle proves nothing about either. */
  function buttonSizes() {
    return page.evaluate(function () {
      function size(sel) {
        const el = document.querySelector(sel);
        return { width: el.offsetWidth, height: el.offsetHeight };
      }
      return {
        play: size('#dt-actions .dt-act.primary .dt-act-btn'),
        round: size('#dt-actions .dt-act:not(.primary) .dt-act-btn'),
      };
    });
  }

  /* Where the app says it started playing, out of the trace it has written
     since `mark`. One line or it is not an answer: two plays would mean the
     step cannot say which of them it is reading. */
  function startedAt(mark) {
    const said = trace
      .slice(mark)
      .filter(function (l) {
        return /starting at \d+s/.test(l);
      })
      .map(function (l) {
        return l.replace(/^.*starting at /, '');
      });
    if (said.length !== 1) {
      throw new Error(
        'the app reported ' + said.length + ' start positions: ' + (said.join(' | ') || 'none'),
      );
    }
    return said[0];
  }

  /* A film in Continue watching that is part way through and is not 4K, so the
     guard has something to say yes to and Play has something to resume. */
  function focusResumableFilm() {
    return page
      .evaluate(function () {
        const el = document.querySelector('#rows .row.on');
        const row = el && el._rowRef;
        if (!row || !row.items) return null;
        let to = -1;
        for (let i = 0; i < row.items.length; i++) {
          const m = row.items[i];
          const media = (m.Media && m.Media[0]) || {};
          if (
            to < 0 &&
            m.type === 'movie' &&
            m.viewOffset > 10000 &&
            String(media.videoResolution || '').toLowerCase() !== '4k'
          )
            to = i;
        }
        return { focus: row.focus, to: to, n: row.items.length };
      })
      .then(function (row) {
        if (!row) throw new Error('the Continue watching row is not the focused one');
        if (row.to < 0) {
          throw new Error('nothing part-watched and playable in the ' + row.n + ' entries');
        }
        return press(row.to > row.focus ? 'ArrowRight' : 'ArrowLeft', Math.abs(row.to - row.focus));
      });
  }
};
