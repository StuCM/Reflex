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
                  'document.querySelector("#dt-actions .dt-act.primary").getAttribute("data-verdict"))',
                'a transcode verdict on the copy Play would use',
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
        return step("the server picker is the board's modal", function () {
          return openTitle(titles.shared.title)
            .then(function () {
              return openChooser('source');
            })
            .then(function () {
              return waitFor(
                '(function(){var r=document.querySelectorAll("#dt-menu:not(.hidden) .menu-row");' +
                  'return r.length === 2 && !/checking/i.test(r[0].textContent + r[1].textContent);})()',
                'both copies checked',
                15000,
              );
            })
            .then(function () {
              return page.evaluate(function () {
                const q = (sel, root) => (root || document).querySelector(sel);
                const box = (el) => {
                  const r = el.getBoundingClientRect();
                  return [Math.round(r.left), Math.round(r.top), Math.round(r.width)];
                };
                const css = (el, prop) => getComputedStyle(el)[prop];
                const m = q('#dt-menu');
                const row = q('#dt-menu .menu-row');
                const on = q('#dt-menu .menu-row.on');
                const tag = q('.menu-tag', row);
                return {
                  scrim: css(q('#glass-scrim'), 'backgroundColor'),
                  panel: box(m),
                  padding: css(m, 'padding'),
                  radius: css(m, 'borderRadius'),
                  border: css(m, 'borderTopWidth'),
                  title: [
                    q('.menu-head-title', m).textContent,
                    css(q('.menu-head-title', m), 'fontSize'),
                  ],
                  sub: [q('.menu-kicker', m).textContent, css(q('.menu-kicker', m), 'fontSize')],
                  rowH: Math.round(row.getBoundingClientRect().height),
                  rowRadius: css(row, 'borderTopLeftRadius'),
                  radio: [css(q('.menu-icon', row), 'width'), css(q('.menu-icon', row), 'height')],
                  checked: !!q('.menu-icon svg', on),
                  name: [
                    q('.menu-label', row).textContent,
                    css(q('.menu-label', row), 'fontSize'),
                    css(q('.menu-label', row), 'fontWeight'),
                  ],
                  detail: [
                    q('.menu-row-note', row).textContent,
                    css(q('.menu-row-note', row), 'fontSize'),
                  ],
                  tag: [
                    tag.textContent,
                    css(tag, 'fontSize'),
                    css(tag, 'fontWeight'),
                    css(tag, 'borderTopLeftRadius'),
                  ],
                  legend: q('.pick-keys', m).textContent,
                };
              });
            })
            .then(function (v) {
              const equal = (a, b, what) => {
                if (JSON.stringify(a) !== JSON.stringify(b))
                  throw new Error(what + ': ' + JSON.stringify(a) + ' not ' + JSON.stringify(b));
              };
              equal(v.scrim, 'rgba(8, 5, 18, 0.78)', 'scrim');
              equal(v.panel, [460, 230, 1000], 'panel left, top, width');
              equal(v.padding, '44px 52px', 'padding');
              equal(v.radius, '36px', 'panel radius');
              equal(v.border, '1px', 'panel border');
              equal(v.title, ['Play from which server?', '44px'], 'title');
              if (!/^.+ is on 2 of your servers$/.test(v.sub[0]) || v.sub[1] !== '24px')
                throw new Error('sub: ' + JSON.stringify(v.sub));
              equal(v.rowH, 96, 'row height');
              equal(v.rowRadius, '20px', 'row radius');
              equal(v.radio, ['34px', '34px'], 'radio');
              equal(v.checked, true, 'check on the chosen row');
              equal([v.name[1], v.name[2]], ['30px', '600'], 'name');
              if (!/\d+p? ?\w* ?.*· \d+ (GB|MB)$/.test(v.detail[0]) || v.detail[1] !== '22px')
                throw new Error('detail: ' + JSON.stringify(v.detail));
              equal(v.tag.slice(1), ['22px', '600', '999px'], 'tag');
              if (!/^(Direct play|4K transcode)/.test(v.tag[0]))
                throw new Error('tag text: ' + v.tag[0]);
              equal(v.legend, 'OKSelectBackClose', 'footer legend');
            })
            .then(function () {
              return press('Backspace');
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
                  'return !/checking/i.test(r[0].textContent) &&' +
                  ' !/checking/i.test(r[1].textContent);})()',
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
              if (src[0].on !== true) throw new Error('the preferred copy should be selected');
            })
            .then(function () {
              return shot('detail-shared');
            });
        });
      })

      .then(function () {
        return step('a 4K transcode copy is kept when chosen, and Play warns', function () {
          /* The chooser is still up from the step before. A copy that would be a
           4K transcode is the viewer's to choose: the page takes it, and OK
           warns before anything starts. */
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
              return menuChoose(new RegExp(uhd.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
            })
            .then(function () {
              return waitFor(
                '/4K transcode — may be stopped/.test(' +
                  'document.querySelector("#dt-actions .dt-act.primary").getAttribute("data-verdict"))',
                'the 4K copy to be the one Play would use',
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
                  'return r.length === 2 && /no passable audio/i.test(r[0].textContent) &&' +
                  ' /no passable audio/i.test(r[1].textContent);})()',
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
              return menuChoose(new RegExp(other.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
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
        return step('the film page opens on Play, with Server and Audio beside it', function () {
          return openTitle(titles.directPlays.title)
            .then(actionRow)
            .then(function (row) {
              const acts = row
                .map(function (a) {
                  return a.act;
                })
                .join(',');
              /* Nothing to resume, so no Play from start; Play has the focus, so
                 OK is still one press. */
              if (acts !== 'play,source,audio') throw new Error('the buttons are: ' + acts);
              if (!row[0].primary || !row[0].on || row[0].label !== 'Play' || row[0].sub !== '') {
                throw new Error('Play is not the focused primary: ' + JSON.stringify(row[0]));
              }
              if (!/direct play/.test(row[0].verdict)) {
                throw new Error(
                  'the guard said ' + row[0].verdict + ' of a film that direct plays',
                );
              }
              if (
                row.slice(1).some(function (a) {
                  return a.label;
                })
              ) {
                throw new Error('a button other than Play has words: ' + JSON.stringify(row));
              }
            })
            .then(function () {
              return shot('detail-actions');
            });
        });
      })

      .then(function () {
        return step('an audio track says what it costs, and Play follows it', function () {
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
              /* Choosing a track the panel cannot select gives up direct play, so
               what Play would start is no longer one. */
              return waitFor(
                '(function(){var v=document.querySelector("#dt-actions .dt-act.primary")' +
                  '.getAttribute("data-verdict");return !!v && !/direct play/.test(v);})()',
                'the guard to price the French track',
                15000,
              );
            })
            .then(function () {
              return openChooser('audio');
            })
            .then(menuLabels)
            .then(function (labels) {
              const on = labels.filter(function (l) {
                return l.startsWith('* ');
              });
              if (on.length !== 1 || !/French/.test(on[0])) {
                throw new Error('the chosen track is not French: ' + labels.join(' | '));
              }
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return shot('detail-audio');
            })
            .then(backToLibrary);
        });
      })

      /* ---- the board ----

       MovieDetail, read off the live page at 1920×1080: what is asserted is
       where things land and how they are drawn, state by state. */

      .then(function () {
        return step('the film page matches MovieDetail with the buttons focused', function () {
          return openResumable()
            .then(function () {
              /* The service and the score arrive with TMDB, the cast with Plex. */
              return waitFor(
                '!document.getElementById("dt-service").classList.contains("hidden") &&' +
                  ' /★/.test(document.getElementById("dt-meta").textContent) &&' +
                  ' document.querySelectorAll("#dt-cast .dt-actor").length > 1 &&' +
                  ' document.querySelectorAll("#dt-extras .dt-extra").length > 1',
                'the service, the score, the cast and the trailers',
                15000,
              );
            })
            .then(function () {
              return page.waitForTimeout(500);
            })
            .then(board)
            .then(function (b) {
              same(b.eyebrow.box.slice(0, 2), [96, 150], 'eyebrow left, top');
              if (!/^Resume · \d+ min left$/.test(b.eyebrow.text)) {
                throw new Error('the eyebrow reads "' + b.eyebrow.text + '"');
              }
              same(
                [b.eyebrow.size, b.eyebrow.weight, b.eyebrow.spacing, b.eyebrow.upper],
                ['24px', '600', '3px', 'uppercase'],
                'eyebrow type',
              );
              same(b.eyebrow.color, b.accent, 'eyebrow colour is the accent');

              same([b.title.box[0], b.title.box[1], b.title.box[3]], [96, 187, 92], 'title box');
              same(
                [b.title.size, b.title.weight, b.title.spacing, b.title.upper, b.title.grotesk],
                ['92px', '700', '-1px', 'uppercase', true],
                'title type',
              );

              same(b.logo.box, [96, 295, 44, 44], 'service logo box');
              same(b.logo.radius, '12px', 'service logo radius');
              same(
                [b.service.box[0], b.service.size, b.service.weight],
                [152, '26px', '600'],
                'service name',
              );
              if (!b.service.text) throw new Error('the service has no name');

              same(b.meta.size, '28px', 'meta size');
              same(
                b.meta.box[0],
                b.service.box[0] + b.service.box[2] + 28,
                'meta 28 after the service',
              );
              same(Math.round(b.meta.box[1] + b.meta.box[3] / 2), 317, 'meta centred on the logo');

              if (!/^Ends \d\d:\d\d$/.test(b.pill.text))
                throw new Error('the pill reads ' + b.pill.text);
              same(
                [b.pill.size, b.pill.weight, b.pill.border, b.pill.radius, b.pill.padding],
                ['22px', '600', '1px solid ' + b.accent, '999px', '4px 16px'],
                'pill',
              );
              same(b.pill.box[0], b.meta.box[0] + b.meta.box[2] + 28, 'pill 28 after the meta');
              same(
                [b.pill.box[3], Math.round(b.pill.box[1] + b.pill.box[3] / 2)],
                [36, 317],
                'pill height, centre',
              );

              same(
                [b.summary.box[0], b.summary.box[1], b.summary.box[2]],
                [96, 353, 860],
                'synopsis box',
              );
              same([b.summary.size, b.summary.line], ['28px', '39.2px'], 'synopsis type');
              if (b.summary.box[3] < 39 || b.summary.box[3] > 79) {
                throw new Error(
                  'the synopsis is ' + b.summary.box[3] + 'px tall, not one or two lines',
                );
              }

              same([b.legend.right, b.legend.top], [1824, 190], 'legend right, top');
              same(
                b.legend.items,
                ['OKResume', 'Add to list', 'Mark watched', 'Trailer'],
                'legend',
              );

              same(b.buttons.length, 4, 'Resume, Play from start, Server, Audio');
              const resume = b.buttons[0];
              same(resume.box, [96, 470, 248, 76], 'Resume box');
              same([resume.radius, resume.padding], ['26px', '0px 28px'], 'Resume shape');
              same(resume.icon, [32, 32], 'Resume icon');
              same(
                [resume.label, resume.labelSize, resume.labelWeight],
                ['Resume', '30px', '600'],
                'Resume words',
              );
              same(
                [resume.subSize, resume.subColor],
                ['20px', 'rgba(255, 255, 255, 0.6)'],
                'Resume time',
              );
              if (!/^\d+:\d\d$/.test(resume.sub))
                throw new Error('Resume time reads ' + resume.sub);
              same(resume.gap, 14, 'Resume icon to words');
              if (resume.shadow.indexOf('rgba(255, 255, 255, 0.95) 0px 0px 0px 3px') !== 0) {
                throw new Error('the focused Resume is not ringed: ' + resume.shadow);
              }
              b.buttons.slice(1).forEach(function (btn, n) {
                same(btn.box, [376 + n * 92, 478, 60, 60], btn.act + ' box');
                same([btn.radius, btn.icon], ['20px', [28, 28]], btn.act + ' shape');
              });
              same(
                b.buttons.map(function (btn) {
                  return btn.act;
                }),
                ['play', 'start', 'source', 'audio'],
                'button order',
              );

              same([b.castLabel.box[0], b.castLabel.box[1]], [96, 596], 'Cast label');
              same(
                [b.castLabel.size, b.castLabel.weight, b.castLabel.opacity],
                ['30px', '700', '0.6'],
                'Cast label type',
              );
              same(b.castOpacity, '0.6', 'cast row opacity');
              same(b.cast[0].column.slice(0, 3), [96, 644, 190], 'first cast column');
              same(b.cast[1].column[0] - b.cast[0].column[0], 238, 'cast columns 48 apart');
              same(b.cast[1].disc, [121 + 238, 644, 140, 140], 'a face');
              same(
                [b.cast[1].nameTop, b.cast[1].nameSize, b.cast[1].nameWeight],
                [796, '24px', '600'],
                'a name',
              );
              same(b.cast[1].role, 'none', 'no role at rest');

              same(
                [b.extrasLabel.box[0], b.extrasLabel.box[1]],
                [96, 900],
                'Trailers and extras label',
              );
              same(
                [b.extrasLabel.size, b.extrasLabel.opacity, b.extrasLabel.text],
                ['30px', '0.6', 'Trailers and extras'],
                'label type',
              );
              same(b.extrasOpacity, '0.6', 'trailers opacity');
              same(b.clips[0].box, [96, 946, 320, 180], 'first trailer card');
              same(b.clips[1].box[0] - b.clips[0].box[0], 352, 'cards 32 apart');
              same(b.clips[0].radius, '14px', 'card radius');
            })
            .then(function () {
              return shot('board-buttons');
            });
        });
      })

      .then(function () {
        return step('▼ puts it in the cast state: the buttons go and the faces grow', function () {
          return press('ArrowDown')
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(board)
            .then(function (b) {
              same(b.actionsShown, false, 'the buttons gone');
              same([b.castLabel.box[0], b.castLabel.box[1]], [96, 520], 'Cast label');
              same([b.castLabel.size, b.castLabel.opacity], ['36px', '1'], 'Cast label type');
              same(b.castOpacity, '1', 'cast row opacity');
              same(b.cast[0].column.slice(0, 3), [96, 596, 230], 'first cast column');
              same(b.cast[1].column[0] - b.cast[0].column[0], 278, 'cast columns 48 apart');
              same(b.cast[1].disc, [116 + 278, 596, 190, 190], 'a face');
              same(b.cast[1].discShadow, 'rgba(0, 0, 0, 0.35) 0px 10px 24px 0px', 'face shadow');
              same([b.cast[0].disc[2], b.cast[0].disc[3]], [220, 220], 'the focused face');
              same(
                [b.cast[1].nameTop, b.cast[1].nameSize, b.cast[1].nameWeight],
                [802, '28px', '600'],
                'a name',
              );
              same(
                [b.cast[1].roleTop, b.cast[1].roleSize, b.cast[1].roleColor],
                [838, '22px', 'rgba(255, 255, 255, 0.55)'],
                'a role',
              );
              if (!b.cast[1].roleText) throw new Error('a role with no words');
              same([b.extrasLabel.box[1], b.clips[0].box[1]], [920, 966], 'trailers label, row');
            })
            .then(function () {
              return shot('board-cast');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step(
          'the colour keys: yellow lists, red watched and back, blue a trailer',
          function () {
            const writes = [];
            function watch(r) {
              if (/\/:\/(un)?scrobble\?/.test(r.url())) writes.push(r.url());
            }
            const count = (pattern) =>
              writes.filter(function (u) {
                return pattern.test(u);
              }).length;
            function legendSays() {
              return page.evaluate(function () {
                return Array.prototype.map.call(
                  document.querySelectorAll('#dt-legend .lg-item'),
                  function (e) {
                    return e.textContent;
                  },
                );
              });
            }
            function toastSays(text) {
              return waitFor(
                '(function(){var t=document.getElementById("toast");' +
                  'return !t.classList.contains("hidden") && t.textContent === ' +
                  JSON.stringify(text) +
                  ';})()',
                'the toast "' + text + '"',
                15000,
              );
            }
            page.on('request', watch);
            let copies = 0;
            return openTitle(titles.directPlays.title)
              .then(function () {
                return press('F4');
              })
              .then(function () {
                return toastSays('Lists are coming');
              })
              .then(function () {
                return page.evaluate(function () {
                  return !document.getElementById('detail').classList.contains('hidden');
                });
              })
              .then(function (still) {
                if (!still) throw new Error('yellow left the film page');
                return legendSays();
              })
              .then(function (items) {
                same(items[2], 'Mark watched', 'the red key before');
                return press('F1');
              })
              .then(function () {
                return toastSays('Marked watched');
              })
              .then(function () {
                copies = count(/\/:\/scrobble\?/);
                if (copies < 1) throw new Error('red wrote no scrobble');
                same(count(/\/:\/unscrobble\?/), 0, 'unscrobbles after red');
                return legendSays();
              })
              .then(function (items) {
                same(items[2], 'Mark unwatched', 'the red key after');
                return press('F1');
              })
              .then(function () {
                return toastSays('Marked unwatched');
              })
              .then(function () {
                same(
                  [count(/\/:\/scrobble\?/), count(/\/:\/unscrobble\?/)],
                  [copies, copies],
                  'one write per copy each way',
                );
                return press('F6');
              })
              .then(function () {
                /* A held copy carries its plex:// guid, so Plex's trailer service is asked by that. */
                return waitFor(
                  '/\\/__plextv\\/library\\/parts\\/\\d+-2\\/file\\.mp4\\?/.test(' +
                    'document.getElementById("video").getAttribute("src"))',
                  "blue to play Plex's trailer",
                );
              })
              .then(function () {
                return press('Backspace');
              })
              .then(function () {
                return waitFor(
                  '!document.getElementById("detail").classList.contains("hidden") &&' +
                    ' document.getElementById("video").classList.contains("hidden")',
                  'BACK to the film page',
                );
              })
              .then(function () {
                page.off('request', watch);
                return backToLibrary();
              });
          },
        );
      })

      .then(function () {
        return step('every icon on the row is a painted SVG, not just markup', function () {
          /* An icon built in the wrong namespace still reads correctly as text
             — it is an element with the right tag name and the right children
             — and paints nothing at all. So this measures, and only a reading
             taken from the box the browser laid out can tell the difference. */
          return openTitle(titles.directPlays.title)
            .then(function () {
              return page.evaluate(function () {
                return Array.prototype.map.call(
                  document.querySelectorAll('#dt-actions .dt-act'),
                  function (act) {
                    const icon = act.querySelector('svg');
                    return {
                      act: act.getAttribute('data-act'),
                      svg: !!icon && icon instanceof SVGElement,
                      width: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
                    };
                  },
                );
              });
            })
            .then(function (row) {
              if (row.length !== 3) throw new Error(row.length + ' buttons, expected 3');
              row.forEach(function (a) {
                if (!a.svg) throw new Error(a.act + "'s icon is not an SVGElement");
                if (a.width < 20) throw new Error(a.act + "'s icon paints " + a.width + 'px wide');
              });
            });
        });
      })

      .then(function () {
        return step('the trailers are a row you step down to, and step back up from', function () {
          function clips() {
            return page.evaluate(function () {
              return Array.prototype.map.call(
                document.querySelectorAll('#dt-extras .dt-extra'),
                function (e) {
                  return {
                    title: e.textContent,
                    on: e.classList.contains('on'),
                    top: Math.round(e.getBoundingClientRect().top),
                    shot: getComputedStyle(e).backgroundImage,
                  };
                },
              );
            });
          }
          return waitFor(
            'document.querySelectorAll("#dt-extras .dt-extra").length > 2',
            'the trailers and the extras',
            15000,
          )
            .then(clips)
            .then(function (row) {
              /* TMDB's official trailer, then its teaser, then the held copy's
                 own extras out of Plex. */
              same(
                row.map(function (c) {
                  return c.title;
                }),
                ['Official Trailer', 'Teaser', 'Official Trailer', 'Behind the Scenes'],
                'the cards',
              );
              if (!/\/backdrop\//.test(row[0].shot))
                throw new Error('a TMDB card wears ' + row[0].shot);
              if (!/__plex/.test(row[2].shot)) throw new Error('a Plex extra wears ' + row[2].shot);
              /* Only its top peeks in at rest. */
              same(row[0].top, 946, 'the row at rest');
              return press('ArrowDown', 2);
            })
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(clips)
            .then(function (row) {
              if (!row[0].on) throw new Error('▼▼ did not reach the first trailer');
              same(row[0].top, 566, 'the row lifted to where the cast was');
            })
            .then(function () {
              return shot('detail-extras-down');
            })
            .then(function () {
              return press('Enter');
            })
            .then(function () {
              return waitFor(
                '/^\\/__ytembed\\/trailer\\d+\\?autoplay=1$/.test(' +
                  'document.getElementById("recap-frame").getAttribute("src"))',
                'OK on the first card to load the TMDB trailer',
              );
            })
            .then(function () {
              return press('Backspace');
            })
            .then(function () {
              return press('ArrowUp', 2);
            })
            .then(function () {
              return waitFor(
                '!!document.querySelector("#dt-actions .dt-act.on") &&' +
                  ' !document.querySelector("#dt-extras .dt-extra.on")',
                'the focus to return to the buttons',
              );
            })
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(clips)
            .then(function (row) {
              same(row[0].top, 946, 'the row back at its peek');
            })
            .then(backToLibrary);
        });
      })

      .then(function () {
        return step('the cast is a row you step down to, and an actor opens in place', function () {
          const film = buildLibrary({ films: h.FILMS }).films.find(function (f) {
            return f.title === titles.directPlays.title;
          });
          const stub = JSON.stringify({
            Guid: [{ id: 'tmdb://' + film.tmdb }],
          });
          let actor = '';
          let credit = '';

          function look() {
            return page.evaluate(function () {
              const cast = document.getElementById('dt-cast');
              const root = document.querySelector('#detail .ap');
              const faces = document.querySelectorAll('#dt-cast .dt-actor');
              const face = document.querySelector(
                '#dt-cast .dt-actor img, #dt-cast .dt-actor-blank',
              );
              const last = faces.length ? faces[faces.length - 1] : null;
              const still = document.querySelector('#dt-extras .dt-extra');
              const lastExtra = document.querySelector('#dt-extras .dt-extra:last-child');
              const extras = document.getElementById('dt-extras');
              function text(sel) {
                const found = root && root.querySelector(sel);
                return found ? found.textContent.trim() : '';
              }
              function box(el) {
                const r = el.getBoundingClientRect();
                return {
                  left: Math.round(r.left),
                  top: Math.round(r.top),
                  right: Math.round(r.right),
                  width: Math.round(r.width),
                  height: Math.round(r.height),
                };
              }
              return {
                faces: faces.length,
                on: Array.prototype.map.call(faces, function (f) {
                  return f.classList.contains('on');
                }),
                faceWidth: face ? face.offsetWidth : 0,
                roleInside: last
                  ? getComputedStyle(last.querySelector('.dt-actor-role')).display !== 'none' &&
                    last.querySelector('.dt-actor-role').getBoundingClientRect().bottom <=
                      cast.getBoundingClientRect().bottom
                  : false,
                nameLast: faces.length
                  ? faces[faces.length - 1].querySelector('.dt-actor-name').textContent
                  : '',
                shot: still
                  ? [still.getBoundingClientRect().width, still.getBoundingClientRect().height]
                  : [0, 0],
                extraInside: lastExtra ? lastExtra.getBoundingClientRect().bottom <= 1080 : false,
                extrasOn: !!document.querySelector('#dt-extras .dt-extra.on'),
                open: !!root,
                name: text('.sh-pface-name'),
                head: text('.ap-title'),
                count: text('.ap-count'),
                faceBox: root ? box(root.querySelector('.sh-pface .sh-actor-face')) : null,
                tiles: root ? root.querySelectorAll('.sh-credit').length : 0,
                firstTitle: text('.sh-credit-title'),
                focused: text('.sh-credit.on .sh-credit-title'),
                firstBox: root ? box(root.querySelector('.sh-credit')) : null,
                focusedBox: root
                  ? box(root.querySelector('.sh-credit.on .sh-credit-poster'))
                  : null,
                castShown: cast.offsetParent !== null,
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
              if (st.faceWidth !== 140) throw new Error('a cast face is ' + st.faceWidth + 'px');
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
              if (st.faceWidth !== 190) throw new Error('a cast face is ' + st.faceWidth + 'px');
              if (!st.roleInside) throw new Error('the last role line is clipped by the cast row');
              return press('ArrowRight', 7);
            })
            .then(look)
            .then(function (st) {
              if (!st.on[7]) throw new Error('seven ▶ did not land on the last actor');
              return page.waitForTimeout(400);
            })
            .then(focusedFace)
            .then(function (face) {
              /* Eight columns overrun the screen, so the row slides to keep the
                 focused face whole. */
              if (face.right > 1920 || face.left < 96) {
                throw new Error('the focused face is at ' + face.left + '..' + face.right);
              }
              return press('Enter');
            })
            .then(function () {
              return waitFor('!!document.querySelector("#detail .ap")', 'the last actor', 5000);
            })
            .then(function () {
              return page.waitForTimeout(600);
            })
            .then(look)
            .then(function (st) {
              if (st.name !== actor) throw new Error('the page names "' + st.name + '"');
              if (st.head !== actor + ' \u00a0Newest first') {
                throw new Error('the header reads "' + st.head + '"');
              }
              if (st.count !== '1 of 16') throw new Error('the counter reads "' + st.count + '"');
              if (st.castShown) throw new Error('the cast row still shows beside the actor');
              if (st.faceBox.width !== 190 || st.faceBox.left !== 101 || st.faceBox.top !== 596) {
                throw new Error('the face is ' + JSON.stringify(st.faceBox));
              }
              if (st.tiles !== 16 || st.firstTitle !== 'Credit N') {
                throw new Error(st.tiles + ' credits, the first "' + st.firstTitle + '"');
              }
              if (!st.focused) throw new Error('no credit is focused');
              if (st.firstBox.left !== 350 || st.firstBox.top !== 590) {
                throw new Error('the first credit is at ' + JSON.stringify(st.firstBox));
              }
              if (st.focusedBox.width + 'x' + st.focusedBox.height !== '210x315') {
                throw new Error('the focused poster is ' + JSON.stringify(st.focusedBox));
              }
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
                '(document.querySelector("#detail .ap .sh-credit.on .sh-credit-title") || {}).textContent === ' +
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
              return page.waitForTimeout(600);
            })
            .then(look)
            .then(function (st) {
              if (!st.extraInside) throw new Error('the last extra runs off the bottom');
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
                .then(h.waitForVerdict)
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
                  if (row[0].label !== 'Resume' || !/^\d+:\d\d$/.test(row[0].sub)) {
                    throw new Error('Play does not offer to resume: ' + JSON.stringify(row[0]));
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
                .then(h.waitForVerdict)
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

      .then(function () {
        return step(
          'a film in a franchise shows its row, and asks the servers only once the row is reached',
          franchiseRow,
        );
      })

      .then(function () {
        return step(
          'Home, a film, an actor, a title, and three BACKs land on the same Home tile',
          deepBack,
        );
      })
  );

  /* ---- Back is a stack ---- */

  function homeTile() {
    return page.evaluate(function () {
      const row = document.querySelector('#rows .row.on');
      const tile = row && row.querySelector('.tile.on');
      const item = tile && tile._item;
      return {
        row: row ? row.querySelector('.row-label').textContent.trim() : '',
        title: item ? item.title : '',
        type: item ? item.type : '',
        browse: !document.getElementById('browse').classList.contains('hidden'),
        home: document.getElementById('rows').classList.contains('home'),
      };
    });
  }

  async function deepBack() {
    await h.goHome();
    let start = await homeTile();
    for (let n = 0; n < 8 && start.type !== 'movie'; n++) {
      // eslint-disable-next-line no-await-in-loop -- one row at a time
      await press('ArrowDown');
      // eslint-disable-next-line no-await-in-loop -- one row at a time
      start = await homeTile();
    }
    if (start.type !== 'movie') throw new Error('no film on Home to open');
    await press('ArrowRight');
    await page.waitForTimeout(300);
    const moved = await homeTile();
    if (moved.type === 'movie') start = moved;
    else await press('ArrowLeft');
    await page.waitForTimeout(300);

    await press('Enter');
    await waitFor(
      'document.getElementById("dt-title").textContent.trim() === ' + JSON.stringify(start.title),
      'the page for ' + start.title,
      20000,
    );
    /* The page asks TMDB for the cast ids itself; OK on a face before they land is refused. */
    await waitFor(
      'document.querySelectorAll("#dt-cast .dt-actor").length > 1 && (function () {' +
        ' var tile = document.querySelector("#rows .row.on .tile.on");' +
        ' var facts = tile && Art.factsFor(tile._item);' +
        ' return !!(facts && facts.castIds && facts.castIds.length); })()',
      'the cast and its TMDB ids',
      15000,
    );
    /* TMDB's top four are its own names; a later face is one the Plex roles share. */
    const faces = await page.evaluate('document.querySelectorAll("#dt-cast .dt-actor").length');
    await press('ArrowDown');
    await press('ArrowRight', faces - 1);
    await press('Enter');
    await waitFor('!!document.querySelector("#detail .ap .sh-credit.on")', 'an actor', 5000);
    await press('ArrowRight');
    const credit = await page.evaluate(
      'document.querySelector("#detail .ap .sh-credit.on .sh-credit-title").textContent.trim()',
    );
    await press('Enter');
    await waitFor(
      'document.getElementById("dt-title").textContent.trim() === ' + JSON.stringify(credit),
      'the page for ' + credit,
      20000,
    );

    await press('Backspace');
    await waitFor(
      '(document.querySelector("#detail .ap .sh-credit.on .sh-credit-title") || {}).textContent === ' +
        JSON.stringify(credit),
      'the actor again, on ' + credit,
      20000,
    );
    await press('Backspace');
    await waitFor(
      '!document.querySelector("#detail .ap") &&' +
        ' !!document.querySelector("#dt-cast .dt-actor.on")',
      'the cast, with the actor closed',
      5000,
    );
    await press('Backspace');
    await waitFor('!document.getElementById("browse").classList.contains("hidden")', 'Home');
    await page.waitForTimeout(300);
    same(await homeTile(), start, 'the Home tile after three BACKs');
  }

  /* ---- the franchise row (MovieFranchise) ---- */

  /* The mock's Saltwater Saga: films 2, 4 and 3 of the library held, in 2016, 2018 and 2023,
     then one nobody holds that is out and one not yet out. Film 2 is the one the servers say
     has been seen. */
  async function franchiseRow() {
    const lib = buildLibrary({ films: h.FILMS });
    const here = lib.films[3];
    const seen = lib.films[2];
    const next = lib.films[4];
    const lost = 'Saga Lost Chapter';
    const coming = 'Saga Next Chapter';
    const searched = [];
    function listen(r) {
      const u = r.url();
      if (u.indexOf('/hubs/search') >= 0) {
        searched.push(decodeURIComponent(new URL(u).searchParams.get('query') || ''));
      }
    }
    async function mark(route) {
      const response = await route.fetch();
      const body = await response.json();
      ((body.MediaContainer || {}).Hub || []).forEach(function (hub) {
        (hub.Metadata || []).forEach(function (m) {
          if (m.title === seen.title) m.viewCount = 1;
        });
      });
      await route.fulfill({ response: response, json: body });
    }
    const count = (title) => searched.filter((q) => q === title).length;
    page.on('request', listen);
    await page.route(/\/hubs\/search/, mark);
    try {
      await openTitle(here.title);
      await waitFor(
        'document.getElementById("detail").classList.contains("fr")',
        'the franchise row',
      );

      const dim = await readRow();
      same(dim.title, ['Part of Saltwater Saga', '30px', '700'], 'the dim heading');
      same(dim.sub, ['', '24px', 'rgba(255, 255, 255, 0.65)'], 'the dim line, unasked');
      same([dim.head.left, dim.head.top, dim.headOpacity], [96, 900, '0.6'], 'the dim heading box');
      same(dim.tiles.length, 5, 'tiles in the dim row');
      dim.tiles.forEach(function (t) {
        same([t.w, t.h, t.top, t.radius], [176, 264, 946, '14px'], 'a dim tile');
      });
      same(dim.gaps, [40, 40, 40, 40], 'the gaps between dim tiles');
      same(dim.rowOpacity, '0.6', 'the dim row');
      const early = searched.filter((q) => q !== here.title);
      if (early.length) {
        throw new Error('the servers were asked before the row was reached: ' + early.join(' | '));
      }

      await press('ArrowDown', 2);
      await waitFor(
        'document.getElementById("dt-fr-sub").textContent.indexOf("Seen") === 0',
        'the servers to have answered',
      );
      await page.waitForTimeout(700);
      /* The control for the zero above: the same collector, now with the parts in it. */
      [seen.title, next.title, lost].forEach(function (title) {
        if (count(title) < 1) throw new Error('reaching the row never asked for ' + title);
      });
      if (count(coming) !== 0) throw new Error('a film not yet out was searched for');

      const got = await readRow();
      same(got.title, ['Saltwater Saga', '36px', '700'], 'the heading');
      same(got.sub, ['Seen 1 of 5 · in release order', '26px', 'rgba(255, 255, 255, 0.6)'], 'sub');
      same([got.head.top, got.head.left, got.headOpacity], [520, 96, '1'], 'the heading box');
      same(
        [got.pos.text, got.pos.size, got.pos.right, got.pos.hereColor, got.pos.hereWeight],
        ['3 of 5', '26px', 1824, 'rgb(255, 255, 255)', '600'],
        'the position',
      );
      same(
        got.tiles.map((t) => t.name),
        [seen.title, next.title, here.title, lost, coming],
        'the parts in release order',
      );
      same(
        got.tiles.map((t) => t.year),
        ['2016', '2018', '2023', '2025', '2099'],
        'the years',
      );
      got.tiles.forEach(function (t, at) {
        const big = at === 2;
        same(
          [t.w, t.h, t.top, t.radius, t.yearSize, t.yearWeight, t.yearHeight, t.yearTop],
          [big ? 210 : 176, big ? 315 : 264, 626, '14px', '28px', '700', 36, 590],
          'tile ' + at,
        );
        same(
          [t.nameSize, t.nameSpacing, t.nameCase, t.nameLeft, t.nameBottom],
          [big ? '22px' : '18px', '2px', 'uppercase', 14, 16],
          'the title on tile ' + at,
        );
        same(t.yearColor, big ? 'rgb(255, 255, 255)' : 'rgba(255, 255, 255, 0.6)', 'year colour');
      });
      same(got.gaps, [40, 40, 40, 40], 'the gaps between tiles');
      if (got.tiles[2].shadow.indexOf('0px 0px 0px 3px') < 0) {
        throw new Error('the open film is not ringed: ' + got.tiles[2].shadow);
      }
      same(
        got.tiles.map((t) => t.caption),
        ['Watched', '', 'You are here', '', ''],
        'captions',
      );
      same(
        [got.tiles[2].captionColor, got.tiles[2].captionTop, got.tiles[2].captionSize],
        [got.accent, 626 + 315 + 12, '24px'],
        'You are here',
      );
      same(
        got.tiles.map((t) => t.tick),
        [true, false, false, false, false],
        'who has a tick',
      );
      same(
        [got.tick.size, got.tick.top, got.tick.right, got.tick.fill, got.tick.check, got.tick.mark],
        [[40, 40], 10, 10, 'rgba(255, 255, 255, 0.92)', [24, 24], 'rgb(26, 16, 48)'],
        'the tick',
      );
      same(
        got.tiles.map((t) => t.opacity),
        ['1', '1', '1', '0.45', '0.45'],
        'unavailable at .45',
      );
      same(
        got.tiles
          .slice(3)
          .map((t) => [t.tag, t.tagSize, t.tagWeight, t.tagFill, t.tagRadius, t.tagLeft, t.tagTop]),
        [
          ['Not on server', '18px', '600', 'rgba(0, 0, 0, 0.6)', '8px', 10, 10],
          ['Coming soon', '18px', '600', 'rgba(0, 0, 0, 0.6)', '8px', 10, 10],
        ],
        'the chips',
      );

      await shot('detail-franchise');
      await press('ArrowDown');
      await page.waitForTimeout(700);
      const under = await page.evaluate(function () {
        const box = document.getElementById('dt-extras');
        const first = box.querySelector('.dt-extra');
        const frame = getComputedStyle(document.getElementById('dt-fr'));
        return [
          Math.round(first.getBoundingClientRect().top),
          getComputedStyle(box).opacity,
          frame.opacity,
        ];
      });
      same(under, [566, '1', '0'], 'the trailers come up where the franchise was');
      await shot('detail-franchise-trailers');
      await press('ArrowUp');
      await page.waitForTimeout(700);
      await press('ArrowLeft');
      await page.waitForTimeout(300);
      const moved = await readRow();
      same(moved.pos.text, '2 of 5', 'the position after Left');
      same(moved.tiles[1].w, 210, 'the focused tile grows');
      same(moved.tiles[2].w, 176, 'and the one it left shrinks');
      await press('Enter');
      await waitFor(
        'document.getElementById("dt-title").textContent.trim() === ' + JSON.stringify(next.title),
        'OK on a part to open it',
      );
    } finally {
      page.off('request', listen);
      await page.unroute(/\/hubs\/search/, mark);
    }
    await backToLibrary();
  }

  /* Everything the board names about the row, as rects and computed styles. */
  function readRow() {
    return page.evaluate(function () {
      const $ = (sel, from) => (from || document).querySelector(sel);
      const css = (el) => getComputedStyle(el);
      const rect = (el) => el.getBoundingClientRect();
      const r = (n) => Math.round(n);
      const head = rect($('#dt-fr-head'));
      const place = $('#dt-fr-pos b');
      const parts = Array.prototype.slice.call(document.querySelectorAll('#dt-fr .dt-part'));
      const tiles = parts.map(function (part) {
        const tile = $('.dt-part-tile', part);
        const t = rect(tile);
        const year = $('.dt-part-year', part);
        const name = $('.dt-part-name', part);
        const tick = $('.dt-part-tick', part);
        const tag = $('.dt-part-tag', part);
        const caption = $('.dt-part-cap', part);
        return {
          w: r(t.width),
          h: r(t.height),
          top: r(t.top),
          radius: css(tile).borderRadius,
          shadow: css(tile).boxShadow,
          opacity: css(tile).opacity,
          year: year.textContent,
          yearSize: css(year).fontSize,
          yearWeight: css(year).fontWeight,
          yearHeight: r(rect(year).height),
          yearTop: r(rect(year).top),
          yearColor: css(year).color,
          name: name.textContent,
          nameSize: css(name).fontSize,
          nameSpacing: css(name).letterSpacing,
          nameCase: css(name).textTransform,
          nameLeft: r(rect(name).left - t.left),
          nameBottom: r(t.bottom - rect(name).bottom),
          caption: caption.textContent,
          captionColor: css(caption).color,
          captionTop: r(rect(caption).top),
          captionSize: css(caption).fontSize,
          tick: css(tick).display !== 'none',
          tag: tag.textContent,
          tagSize: css(tag).fontSize,
          tagWeight: css(tag).fontWeight,
          tagFill: css(tag).backgroundColor,
          tagRadius: css(tag).borderRadius,
          tagLeft: r(rect(tag).left - t.left),
          tagTop: r(rect(tag).top - t.top),
        };
      });
      const firstTick = $('#dt-fr .dt-part-tick');
      const tickBox = rect(firstTick);
      const firstTile = rect($('#dt-fr .dt-part-tile'));
      const check = $('svg', firstTick);
      const titleEl = $('#dt-fr-title');
      const subEl = $('#dt-fr-sub');
      return {
        title: [titleEl.textContent, css(titleEl).fontSize, css(titleEl).fontWeight],
        sub: [subEl.textContent, css(subEl).fontSize, css(subEl).color],
        head: { left: r(head.left), top: r(rect(titleEl).top) },
        headOpacity: css($('#dt-fr-head')).opacity,
        pos: {
          text: $('#dt-fr-pos').textContent,
          size: css($('#dt-fr-pos')).fontSize,
          right: r(rect($('#dt-fr-pos')).right),
          hereColor: css(place).color,
          hereWeight: css(place).fontWeight,
        },
        rowOpacity: css($('#dt-fr')).opacity,
        accent: css($('#dt-eyebrow')).color,
        gaps: parts.slice(1).map((part, at) => r(rect(part).left - rect(parts[at]).right)),
        tiles: tiles,
        tick: {
          size: [r(tickBox.width), r(tickBox.height)],
          top: r(tickBox.top - firstTile.top),
          right: r(firstTile.right - tickBox.right),
          fill: css(firstTick).backgroundColor,
          check: [r(rect(check).width), r(rect(check).height)],
          mark: css(check).stroke,
        },
      };
    });
  }

  /* ---- what the page measures ---- */

  function same(got, want, what) {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      throw new Error(what + ': ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
    }
  }

  /* The focused face's laid-out edges, after its slide. */
  function focusedFace() {
    return page.evaluate(function () {
      const face = document.querySelector('#dt-cast .dt-actor.on');
      const r = face ? face.getBoundingClientRect() : { left: -1, right: -1 };
      return { left: Math.round(r.left), right: Math.round(r.right) };
    });
  }

  /* Everything Board values names, as rects and computed styles. */
  function board() {
    return page.evaluate(function () {
      const $ = (sel) => document.querySelector(sel);
      const css = (el) => getComputedStyle(el);
      function box(el) {
        const r = el.getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
      }
      function type(el) {
        const s = css(el);
        return {
          box: box(el),
          text: el.textContent.trim(),
          size: s.fontSize,
          weight: s.fontWeight,
          spacing: s.letterSpacing,
          upper: s.textTransform,
          color: s.color,
          line: s.lineHeight,
          opacity: s.opacity,
          grotesk: /Space Grotesk/.test(s.fontFamily),
        };
      }
      const pill = $('#dt-pill');
      const legendBox = $('#dt-legend').getBoundingClientRect();
      return {
        accent: css($('#tab-list .tab.on')).borderBottomColor,
        eyebrow: type($('#dt-eyebrow')),
        title: type($('#dt-title')),
        logo: {
          box: box($('#dt-logo')),
          radius: css($('#dt-logo')).borderRadius,
        },
        service: type($('#dt-svc-name')),
        meta: type($('#dt-meta')),
        pill: Object.assign(type(pill), {
          border:
            css(pill).borderTopWidth +
            ' ' +
            css(pill).borderTopStyle +
            ' ' +
            css(pill).borderTopColor,
          radius: css(pill).borderRadius,
          padding: css(pill).padding,
        }),
        summary: type($('#dt-summary')),
        legend: {
          right: Math.round(legendBox.right),
          top: Math.round(legendBox.top),
          items: Array.prototype.map.call(
            document.querySelectorAll('#dt-legend .lg-item'),
            (e) => e.textContent,
          ),
        },
        actionsShown: css($('#dt-actions')).display !== 'none',
        buttons: Array.prototype.map.call(
          document.querySelectorAll('#dt-actions .dt-act'),
          function (b) {
            const icon = b.querySelector('svg').getBoundingClientRect();
            const label = b.querySelector('.dt-act-label');
            const sub = b.querySelector('.dt-act-sub');
            return {
              act: b.getAttribute('data-act'),
              box: box(b),
              radius: css(b).borderRadius,
              padding: css(b).padding,
              shadow: css(b).boxShadow,
              icon: [Math.round(icon.width), Math.round(icon.height)],
              label: label ? label.textContent : '',
              labelSize: label ? css(label).fontSize : '',
              labelWeight: label ? css(label).fontWeight : '',
              gap: label ? Math.round(label.getBoundingClientRect().left - icon.right) : 0,
              sub: sub ? sub.textContent : '',
              subSize: sub ? css(sub).fontSize : '',
              subColor: sub ? css(sub).color : '',
            };
          },
        ),
        castLabel: type($('#dt-cast-label')),
        castOpacity: css($('#dt-cast')).opacity,
        cast: Array.prototype.map.call(
          document.querySelectorAll('#dt-cast .dt-actor'),
          function (a) {
            const disc = a.querySelector('img, .dt-actor-blank');
            const name = a.querySelector('.dt-actor-name');
            const role = a.querySelector('.dt-actor-role');
            return {
              column: box(a),
              disc: box(disc),
              discShadow: css(disc).boxShadow,
              nameTop: box(name)[1],
              nameSize: css(name).fontSize,
              nameWeight: css(name).fontWeight,
              role: css(role).display,
              roleTop: box(role)[1],
              roleSize: css(role).fontSize,
              roleColor: css(role).color,
              roleText: role.textContent,
            };
          },
        ),
        extrasLabel: type($('#dt-extras-label')),
        extrasOpacity: css($('#dt-extras')).opacity,
        clips: Array.prototype.map.call(
          document.querySelectorAll('#dt-extras .dt-extra'),
          function (c) {
            return { box: box(c), radius: css(c).borderRadius };
          },
        ),
      };
    });
  }

  /* A part-watched film on the deck that is not 4K and that TMDB credits to a
     service, opened: the board's own case. */
  function openResumable() {
    return backToLibrary()
      .then(function () {
        return sidebarPick('Continue watching');
      })
      .then(function () {
        /* Every third title is on no service in the TMDB mock. */
        return focusResumableFilm(function (film) {
          return film.tmdb > 0 && film.tmdb % 3 !== 2;
        });
      })
      .then(function () {
        return page.keyboard.press('Enter');
      })
      .then(h.waitForVerdict);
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
  function focusResumableFilm(wanted) {
    return page
      .evaluate(function () {
        const el = document.querySelector('#rows .row.on');
        const row = el && el._rowRef;
        if (!row || !row.items) return null;
        const playable = [];
        for (let i = 0; i < row.items.length; i++) {
          const m = row.items[i];
          const media = (m.Media && m.Media[0]) || {};
          const guid = (m.Guid || []).find(function (g) {
            return String(g.id).startsWith('tmdb://');
          });
          if (
            m.type === 'movie' &&
            m.viewOffset > 10000 &&
            String(media.videoResolution || '').toLowerCase() !== '4k'
          )
            playable.push({ at: i, tmdb: guid ? Number(guid.id.slice(7)) : 0 });
        }
        return { focus: row.focus, playable: playable, n: row.items.length };
      })
      .then(function (row) {
        if (!row) throw new Error('the Continue watching row is not the focused one');
        const pick = row.playable.find((film) => !wanted || wanted(film));
        if (!pick) {
          throw new Error('nothing part-watched and playable in the ' + row.n + ' entries');
        }
        const to = pick.at;
        return press(to > row.focus ? 'ArrowRight' : 'ArrowLeft', Math.abs(to - row.focus));
      });
  }
};
