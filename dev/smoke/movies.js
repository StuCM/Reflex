'use strict';
/* eslint-disable no-await-in-loop -- key presses and polls are sequential by nature */
/* Movies and TV: the board's rows from TMDB, and no server hub */
module.exports = function (h) {
  const { page, press, step, trace, hubCalls, detailLookups, cachedRows } = h;

  const assertEqual = (got, want, what) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      throw new Error(what + ': got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
    }
  };

  /* The menu's way to a page: Up from the first row, along to the tile, and Down. */
  async function openTile(label) {
    await h.topRow();
    await h.openMenu();
    for (let i = 0; i < 12; i++) {
      const on = await page.evaluate('document.querySelector("#menubar .mb-tile.on").textContent');
      if (on === label) break;
      await press('ArrowRight');
    }
    await press('ArrowDown');
  }

  async function landed(last, from) {
    const done = new RegExp(last + ': \\d+ from tmdb');
    for (let i = 0; i < 200; i++) {
      if (trace.slice(from).some((line) => done.test(line))) return;
      await page.waitForTimeout(100);
    }
    throw new Error('the rows never reached ' + last);
  }

  /* Every row top to bottom: its label, its tile count, and its items' types. */
  async function walk() {
    await h.topRow();
    const seen = [];
    for (let i = 0; i < 30; i++) {
      await page.waitForTimeout(150);
      const row = await page.evaluate(function () {
        const el = document.querySelector('#rows .row.on');
        return {
          label: el.querySelector('.row-label').textContent.trim(),
          tiles: el.querySelectorAll('.tile:not(.hidden)').length,
          first: el._rowRef.items[0].title,
          types: el._rowRef.items.map(function (m) {
            return m.type;
          }),
        };
      });
      if (seen.length && seen[seen.length - 1].label === row.label) break;
      seen.push(row);
      await press('ArrowDown');
    }
    return seen;
  }

  const near = (got, want, what) => {
    if (Math.abs(got - want) > 1) throw new Error(what + ': got ' + got + ', wanted ' + want);
  };
  const nearAll = (got, want, what) =>
    want.forEach((w, i) => near(got[i], w, what + ' [' + i + ']'));

  async function waitForRows(label) {
    for (let i = 0; i < 100; i++) {
      const has = await page.evaluate(
        'Array.prototype.some.call(document.querySelectorAll("#rows .row-label"), function (l) { return l.textContent === ' +
          JSON.stringify(label) +
          '; })',
      );
      if (has) return;
      await page.waitForTimeout(100);
    }
    throw new Error('no row ' + label);
  }

  /* The focused row and the one under it, once every transition has finished. */
  async function board() {
    await page.waitForTimeout(700);
    return page.evaluate(function () {
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10);
      };
      const label = (row) => {
        const el = row._label;
        const s = getComputedStyle(el);
        const after = getComputedStyle(el, '::after');
        return {
          rect: rect(el),
          font: [
            s.fontSize,
            s.fontWeight,
            s.fontFamily.indexOf('Space Grotesk') !== -1,
            s.color,
            s.opacity,
          ],
          sub: [after.fontSize, after.color, after.content],
        };
      };
      const tiles = (row) =>
        row._tiles.filter((t) => !t.classList.contains('hidden')).sort((a, b) => a._idx - b._idx);
      const numeral = (t) => {
        const s = getComputedStyle(t._rank);
        return {
          rank: t._rank.textContent,
          numeral: rect(t._rank),
          poster: rect(t.querySelector('.tile-inner')),
          style: [
            s.fontSize,
            s.lineHeight,
            s.fontWeight,
            s.fontFamily.indexOf('Space Grotesk') !== -1,
            s.color,
            s.webkitTextStrokeWidth,
            s.webkitTextStrokeColor,
            s.textAlign,
          ],
          committed:
            96 +
            parseFloat(t.parentNode.style.getPropertyValue('--tx')) +
            parseFloat(t.style.getPropertyValue('--tx')),
        };
      };
      const on = document.querySelector('#rows .row.on');
      const peek = Array.prototype.filter.call(
        document.querySelectorAll('#rows .row'),
        (r) => r._row === on._row + 1,
      )[0];
      const mine = tiles(on);
      const focusedTile = on.querySelector('.tile.on');
      const rest = mine.filter((t) => t !== focusedTile && t._idx > focusedTile._idx);
      return {
        dense: document.getElementById('browse').classList.contains('dense'),
        label: label(on),
        peekLabel: peek ? label(peek) : null,
        focused: rect(focusedTile.querySelector('.tile-inner')),
        focusedRank: numeral(focusedTile),
        rest: rest.map((t) => rect(t.querySelector('.tile-inner'))),
        stride:
          parseFloat(mine[1].style.getPropertyValue('--tx')) -
          parseFloat(mine[0].style.getPropertyValue('--tx')),
        ranks: mine.map((t) => t._rank.textContent),
        titles: getComputedStyle(focusedTile.querySelector('.tile-title')).display,
        peek: peek ? tiles(peek).map(numeral) : [],
        pool: [
          document.querySelectorAll('#rows .row').length,
          document.querySelectorAll('#rows .tile').length,
        ],
      };
    });
  }

  async function heroAt() {
    return page.evaluate(function () {
      const byId = (id) => document.getElementById(id);
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10);
      };
      const css = (el, props) => props.map((p) => getComputedStyle(el)[p]);
      const chip = document.querySelector('#mh-ok .mh-chip');
      const chipStyle = getComputedStyle(chip);
      const logo = byId('mh-logo');
      const onService = !byId('mh-service').classList.contains('hidden');
      return {
        service: onService
          ? {
              name: byId('mh-svc-name').textContent,
              logo: byId('mh-logo-img').src,
              box: box(logo),
              radius: getComputedStyle(logo).borderTopLeftRadius,
              nameStyle: css(byId('mh-svc-name'), ['fontSize', 'fontWeight']),
              nameBox: box(byId('mh-svc-name')),
            }
          : null,
        serviceRow: onService ? box(byId('mh-service')) : box(byId('mh-meta')),
        meta: byId('mh-meta').textContent,
        meta2: box(byId('mh-meta')),
        metaStyle: css(byId('mh-meta'), ['fontSize', 'color']),
        eyebrowText: byId('mh-row').textContent,
        eyebrow: box(byId('mh-row')),
        eyebrowStyle: css(byId('mh-row'), [
          'fontSize',
          'fontWeight',
          'letterSpacing',
          'textTransform',
          'color',
        ]),
        rowLabel: document.querySelector('#rows .row.on .row-label').textContent.trim(),
        accent: getComputedStyle(document.documentElement).getPropertyValue('--ac').trim(),
        title: box(byId('mh-title')),
        titleStyle: css(byId('mh-title'), [
          'fontSize',
          'lineHeight',
          'fontWeight',
          'letterSpacing',
          'textTransform',
        ]).concat(getComputedStyle(byId('mh-title')).fontFamily.indexOf('Space Grotesk') !== -1),
        ok: box(byId('mh-ok')),
        okText: byId('mh-ok').textContent,
        chipStyle: [
          chipStyle.borderTopWidth +
            ' ' +
            chipStyle.borderTopStyle +
            ' ' +
            chipStyle.borderTopColor,
          chipStyle.borderTopLeftRadius,
          chipStyle.paddingTop + ' ' + chipStyle.paddingLeft,
          getComputedStyle(byId('mh-ok')).fontSize,
          chipStyle.fontWeight,
          chipStyle.marginRight,
        ],
        add: box(byId('mh-add')),
        addText: byId('mh-add').textContent,
        dot: box(document.querySelector('#mh-add .mh-dot')),
        dotColor: getComputedStyle(document.querySelector('#mh-add .mh-dot')).backgroundColor,
        desc: box(byId('mh-desc')),
        descStyle: css(byId('mh-desc'), ['fontSize', 'lineHeight', 'color']),
      };
    });
  }

  const NAMES = ['Netflix', 'Prime Video', 'Apple TV+', 'Disney+'];
  const SERVICES = [
    ...NAMES.map((name) => 'Popular on ' + name),
    ...NAMES.map((name) => 'New on ' + name),
  ];
  const top = (names) => names.map((name) => 'Top ' + name);

  let deck;
  let hubsAfterHome;

  return h
    .ready()

    .then(function () {
      return step('Home asks the servers for hubs, so the hub counter counts', async function () {
        const before = hubCalls.length;
        deck = await h.reloadDeck();
        hubsAfterHome = hubCalls.length;
        assertEqual(hubsAfterHome > before, true, 'hub requests made by Home');
        assertEqual(
          deck.entries.some((e) => e.type === 'movie') &&
            deck.entries.some((e) => e.type === 'episode'),
          true,
          'the deck holds a film and an episode',
        );
      });
    })

    .then(function () {
      return step(
        "Movies is the board's seventeen TMDB rows, a Top 10 of ten, and no hub",
        async function () {
          const rowsBefore = await cachedRows('Movies');
          assertEqual(rowsBefore === 'no database', false, 'the cache is readable');
          const from = trace.length;
          await openTile('Movies');
          await landed('Top documentaries', from);
          const seen = await walk();
          const seed = deck.entries.find((e) => e.type === 'movie').title;
          assertEqual(
            seen.map((r) => r.label),
            [
              'Trending this week',
              'Top 10 today',
              'Because you watched ' + seed,
              ...SERVICES,
              ...top(['thrillers', 'sci-fi', 'comedies', 'action', 'horror', 'documentaries']),
            ],
            'the Movies rows',
          );
          seen.forEach((row) => assertEqual(row.tiles > 0, true, row.label + ' has tiles'));
          assertEqual(seen[1].tiles, 10, 'the Top 10 tiles');
          const fresh = seen.find((r) => r.label === 'New on Prime Video').first;
          assertEqual(fresh, 'Just Released', 'the newest title leads New on Prime Video');
          assertEqual(hubCalls.slice(hubsAfterHome), [], 'hub requests made by Movies');
          assertEqual(await cachedRows('Movies'), rowsBefore, 'rows:Movies after the page');
        },
      );
    })

    .then(function () {
      return step(
        "TV is the board's eighteen rows with Your next episodes third, and no hub",
        async function () {
          const rowsBefore = await cachedRows('TV Shows');
          const from = trace.length;
          await openTile('TV');
          await landed('Top animation', from);
          const seen = await walk();
          const episodes = deck.entries.filter((e) => e.type === 'episode');
          assertEqual(episodes.length > 0, true, 'the deck holds episodes');
          assertEqual(
            seen.map((r) => r.label),
            [
              'Trending this week',
              'Top 10 today',
              'Your next episodes',
              'Because you watched ' + episodes[0].title,
              ...SERVICES,
              ...top([
                'crime',
                'sci-fi & fantasy',
                'comedies',
                'dramas',
                'documentaries',
                'animation',
              ]),
            ],
            'the TV rows',
          );
          assertEqual(seen[1].tiles, 10, 'the Top 10 tiles');
          assertEqual(
            seen[2].types,
            episodes.map(() => 'episode'),
            "Your next episodes are the deck's episodes",
          );
          assertEqual(hubCalls.slice(hubsAfterHome), [], 'hub requests made by TV');
          assertEqual(await cachedRows('TV Shows'), rowsBefore, 'rows:TV Shows after the page');
        },
      );
    })

    .then(function () {
      return step('the TV Top 10 is walked by ▶ to rank 10', async function () {
        await h.topRow();
        await press('ArrowDown');
        await press('ArrowRight', 9);
        const rank = await page.evaluate(
          'document.querySelector("#rows .row.on .tile.on .tile-rank").textContent',
        );
        assertEqual(rank, '10', 'the numeral on the focused tile');
        await press('ArrowLeft', 9);
        await h.topRow();
      });
    })

    .then(function () {
      return step('the Movies Top 10 is walked by ▶ to rank 10', async function () {
        await openTile('Movies');
        await waitForRows('Top 10 today');
        await h.topRow();
        await press('ArrowDown');
        await press('ArrowRight', 9);
        const rank = await page.evaluate(
          'document.querySelector("#rows .row.on .tile.on .tile-rank").textContent',
        );
        assertEqual(rank, '10', 'the numeral on the focused tile');
        await press('ArrowLeft', 9);
        await h.topRow();
      });
    })

    .then(function () {
      return step(
        'Movies draws the board: Trending over a ranked peek, at its rects and styles',
        async function () {
          await openTile('Movies');
          await waitForRows('Top 10 today');
          await h.topRow();
          const at = await board();
          assertEqual(at.dense, false, '#browse.dense on Movies');
          near(at.label.rect[1], 520, 'the focused row label top');
          assertEqual(at.label.font, ['30px', '700', true, 'rgb(255, 255, 255)', '1'], 'the label');
          assertEqual(
            at.label.sub,
            ['24px', 'rgba(255, 255, 255, 0.55)', '"Updated daily"'],
            'its sub',
          );
          near(at.peekLabel.rect[1], 928, 'the peek label top');
          assertEqual(at.peekLabel.font[4], '0.6', 'the peek label opacity');
          assertEqual(at.peekLabel.sub[2], '"Most watched in your region"', 'the peek sub');
          const x = at.focusedRank.committed;
          nearAll(at.focused, [x, 570, 210, 315], 'the focused poster');
          nearAll(at.rest[0], [x + 216 + 34, 621, 176, 264], 'the poster after it');
          assertEqual(at.rest[1][0] - at.rest[0][0], 216, 'the plain stride');
          assertEqual(at.titles, 'none', 'the titles under the posters');
          at.peek.slice(0, 4).forEach((r, i) => {
            nearAll(r.poster, [246 + 366 * i, 972, 176, 264], 'ranked poster ' + (i + 1));
            assertEqual(r.rank, String(i + 1), 'ranked numeral ' + (i + 1));
            near(r.numeral[0], 96 + 366 * i, 'numeral ' + (i + 1) + ' left');
            near(r.numeral[2], 170, 'numeral width');
            near(r.numeral[1] + r.numeral[3], 972 + 264, 'numeral ' + (i + 1) + ' bottom');
          });
          assertEqual(
            at.peek[0].style,
            [
              '260px',
              '197.6px',
              '700',
              true,
              'rgba(255, 255, 255, 0.06)',
              '4px',
              'rgba(255, 255, 255, 0.7)',
              'right',
            ],
            'a resting numeral',
          );
        },
      );
    })

    .then(function () {
      return step(
        'the Top 10 draws 1 to 10 and walking right reaches 10 on screen',
        async function () {
          await press('ArrowDown');
          let at = await board();
          assertEqual(
            at.ranks,
            ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
            'the numerals',
          );
          near(at.label.rect[1], 520, 'the Top 10 label top');
          nearAll(at.focused, [246, 570, 210, 315], 'rank 1 focused');
          near(at.rest[0][0], 246 + 366 + 34, 'rank 2 poster left');
          assertEqual(
            at.focusedRank.style,
            [
              '260px',
              '197.6px',
              '700',
              true,
              'rgba(255, 255, 255, 0.14)',
              '4px',
              'rgba(255, 255, 255, 0.95)',
              'right',
            ],
            'the focused numeral',
          );
          near(at.focusedRank.numeral[3], 300 * 0.76, 'the focused numeral height');
          near(
            at.focusedRank.numeral[1] + at.focusedRank.numeral[3],
            885,
            'the focused numeral bottom',
          );
          near(at.peekLabel.rect[1], 928, 'the peek label under the Top 10');
          at.peek
            .slice(0, 4)
            .forEach((r, i) =>
              nearAll(r.poster, [96 + 216 * i, 972, 176, 264], 'peek poster ' + i),
            );
          await press('ArrowRight', 10);
          at = await board();
          assertEqual(at.focusedRank.rank, '10', 'the focused numeral after ten rights');
          const x = at.focusedRank.committed;
          assertEqual(x - 150 >= 0 && x + 176 <= 1920, true, 'rank 10 inside the viewport at ' + x);
          assertEqual(x, 246 + 4 * 366, 'rank 10 in the fifth place');
        },
      );
    })

    .then(function () {
      return step(
        'Movies, TV and Home never go dense; Movies and TV step 216, Home 202',
        async function () {
          await press('ArrowDown', 2);
          let at = await board();
          assertEqual([at.dense, at.stride], [false, 216], 'Movies row 3: dense, stride');
          await openTile('TV');
          await waitForRows('Top 10 today');
          await h.topRow();
          await press('ArrowDown', 3);
          at = await board();
          assertEqual([at.dense, at.stride], [false, 216], 'TV row 4: dense, stride');
          await openTile('Home');
          await h.topRow();
          /* Row 4 is New trailers, whose cards step 600. */
          await press('ArrowDown', 4);
          at = await board();
          assertEqual([at.dense, at.stride], [false, 202], 'Home row 5: dense, stride');
          assertEqual(at.pool, [4, 48], 'the pool: rows, tiles');
        },
      );
    })

    .then(function () {
      return step(
        'an empty deck leaves out Because you watched and Your next episodes',
        async function () {
          const noDeck = (route) =>
            route.fulfill({
              contentType: 'application/json',
              body: JSON.stringify({
                MediaContainer: { size: 0, Metadata: [] },
              }),
            });
          await page.route(/\/library\/onDeck/, noDeck);
          await page.reload();
          await h.ready();
          let from = trace.length;
          await openTile('Movies');
          await landed('Top documentaries', from);
          const movies = (await walk()).map((r) => r.label);
          assertEqual(movies.length, 16, 'the Movies rows without a seed: ' + movies);
          assertEqual(
            movies.some((label) => label.startsWith('Because')),
            false,
            'no Because row',
          );
          from = trace.length;
          await openTile('TV');
          await landed('Top animation', from);
          const tv = (await walk()).map((r) => r.label);
          assertEqual(tv.length, 16, 'the TV rows without a deck: ' + tv);
          assertEqual(
            tv.slice(0, 3),
            ['Trending this week', 'Top 10 today', 'Popular on Netflix'],
            'TV starts',
          );
          await page.unroute(/\/library\/onDeck/, noDeck);
        },
      );
    })

    .then(function () {
      return step('the Movies hero is the board: its rects, fonts and colours', async function () {
        await openTile('Movies');
        await waitForRows('Top 10 today');
        await h.topRow();
        const seen = [];
        for (let i = 0; i < 8; i++) {
          await h.waitFor(
            'document.getElementById("mh-meta").textContent.indexOf("★") >= 0',
            'the hero facts to land',
          );
          await page.waitForTimeout(300);
          seen.push(await heroAt());
          await press('ArrowDown');
        }
        const withService = seen.filter((at) => at.service);
        assertEqual(
          withService.length > 0,
          true,
          'some title on the first rows streams on a service ' +
            JSON.stringify(seen.map((x) => [x.meta, x.eyebrowText])),
        );
        assertEqual(
          seen.some((at) => !at.service),
          true,
          'some title on the first rows streams on none, and shows no service',
        );
        const at = withService[0];
        assertEqual(
          withService.every((x) => x.service.name && x.service.logo.endsWith('.svg')),
          true,
          'a service shows its name and logo',
        );
        assertEqual(/^\d{4}  ·  .*★ \d/.test(at.meta), true, 'meta: ' + at.meta);
        assertEqual(
          at.eyebrowText,
          at.rowLabel === 'Top 10 today' ? '#1 in the top 10 today' : at.rowLabel,
          'the eyebrow is the row title',
        );
        nearAll(at.eyebrow.slice(0, 2), [96, 160], 'eyebrow left, top');
        assertEqual(
          at.eyebrowStyle.slice(0, 4),
          ['24px', '600', '3px', 'uppercase'],
          'the eyebrow',
        );
        const hex = at.accent
          .slice(1)
          .match(/../g)
          .map((x) => parseInt(x, 16));
        assertEqual(at.eyebrowStyle[4], 'rgb(' + hex.join(', ') + ')', 'the eyebrow is the accent');
        assertEqual(at.titleStyle, ['96px', '96px', '700', '-1px', 'uppercase', true], 'the title');
        near(at.title[1], at.eyebrow[1] + at.eyebrow[3] + 10, 'the title margin');
        near(at.service.box[2], 44, 'the logo box width');
        near(at.service.box[3], 44, 'the logo box height');
        assertEqual(at.service.radius, '12px', 'the logo box radius');
        near(at.serviceRow[1], at.title[1] + at.title[3] + 16, 'the info row margin');
        near(at.service.nameBox[0], at.service.box[0] + 44 + 14, 'the name is 14 from the box');
        assertEqual(at.service.nameStyle, ['26px', '600'], 'the service name');
        near(at.meta2[0], at.serviceRow[0] + at.serviceRow[2] + 32, 'meta is 32 after the service');
        assertEqual(at.metaStyle, ['28px', 'rgba(255, 255, 255, 0.78)'], 'the meta');
        near(at.ok[0], at.meta2[0] + at.meta2[2] + 32, 'OK Details is 32 after the meta');
        assertEqual(
          at.chipStyle,
          ['1px solid rgba(255, 255, 255, 0.5)', '10px', '3px 14px', '24px', '600', '12px'],
          'the OK chip',
        );
        assertEqual(at.okText, 'OKDetails', 'the OK Details chip');
        near(at.add[0], at.ok[0] + at.ok[2] + 32, 'Add to list is 32 after Details');
        near(at.dot[0], at.add[0], 'the dot leads Add to list');
        near(at.dot[2], 22, 'the dot width');
        near(at.dot[3], 22, 'the dot height');
        assertEqual(at.dotColor, 'rgb(245, 200, 76)', 'the dot colour');
        assertEqual(at.addText, 'Add to list', 'the Add to list text');
        near(at.desc[0], 96, 'the synopsis left');
        near(at.desc[1], at.serviceRow[1] + at.serviceRow[3] + 12, 'the synopsis margin');
        near(at.desc[2], 800, 'the synopsis width');
        assertEqual(at.descStyle, ['28px', '39.2px', 'rgba(255, 255, 255, 0.88)'], 'the synopsis');
        const none = seen.find((x) => !x.service);
        near(none.desc[1], at.desc[1], 'a title with no service keeps the row');
      });
    })

    .then(function () {
      return step(
        'an unheld title says Not on server under its synopsis, and OK opens a page with a Trailer',
        async function () {
          await h.topRow();
          await press('ArrowDown', 7);
          await h.waitFor(
            'document.getElementById("mh-avail").textContent === "Not on server"',
            'the hero to say Not on server',
          );
          const rects = await page.evaluate(function () {
            const r = (id) => document.getElementById(id).getBoundingClientRect();
            return [r('mh-desc').bottom, r('mh-avail').top];
          });
          near(rects[1], rects[0] + 12, 'Not on server sits under the synopsis');
          await press('Enter');
          await h.waitFor(
            '!!document.querySelector("#dt-actions [data-act=trailer]")',
            'the unheld title page with a Trailer',
            20000,
          );
          await press('Backspace');
        },
      );
    })

    .then(function () {
      return step('an unheld show says its seasons in the hero meta', async function () {
        await openTile('TV');
        await waitForRows('Top 10 today');
        await h.topRow();
        await press('ArrowDown', 7);
        await h.waitFor(
          '/^\\d{4}  ·  \\d+ seasons  ·  \u2605 7\\.5$/.test(document.getElementById("mh-meta").textContent)',
          'an unheld show to read N seasons',
        );
      });
    })

    .then(function () {
      return step(
        'the Top 10 hero says its place, and yellow says lists are coming',
        async function () {
          await openTile('Movies');
          await waitForRows('Top 10 today');
          await h.topRow();
          await press('ArrowDown');
          await press('ArrowRight', 2);
          await h.waitFor(
            'document.getElementById("mh-row").textContent === "#3 in the top 10 today"',
            'the eyebrow to give the place',
          );
          await press('F4');
          await h.waitFor(
            'document.getElementById("toast").textContent === "Lists are coming"',
            'yellow to toast on Movies',
          );
          assertEqual(
            await page.evaluate('document.querySelector("#menubar .mb-tile.on").textContent'),
            'Movies',
            'yellow stays on Movies',
          );
        },
      );
    })

    .then(function () {
      return step(
        'a sweep along Movies looks nothing up, and the rested title is looked up once',
        async function () {
          await openTile('Movies');
          await waitForRows('Top 10 today');
          await h.topRow();
          await press('ArrowDown', 2);
          await page.waitForTimeout(600);
          const before = detailLookups.length;
          await press('ArrowRight', 12);
          assertEqual(detailLookups.slice(before), [], 'detail requests during the sweep');
          await page.waitForTimeout(1000);
          const after = detailLookups.slice(before);
          const focused = await page.evaluate(
            'document.querySelector("#rows .row.on .tile.on")._item._tmdb.id',
          );
          assertEqual(after.length, 1, 'detail requests once rested');
          if (after[0].indexOf('/movie/' + focused + '?') < 0) {
            throw new Error(after[0] + ' is not the rested title, ' + focused);
          }
          const tiles = await page.evaluate(function () {
            const row = document.querySelector('#rows .row.on');
            return row._tiles
              .filter(
                (t) => t._item && !t.classList.contains('hidden') && t._img.getAttribute('src'),
              )
              .map((t) => [t._img.getAttribute('src'), t._item._tmdb.poster_path]);
          });
          if (tiles.length < 6) throw new Error('only ' + tiles.length + ' tiles drew a poster');
          tiles.forEach(([src, path]) => {
            if (!path || !/\/__tmdbimg\/w\d+\//.test(src) || !src.endsWith(path)) {
              throw new Error(src + ' is not the list poster ' + path);
            }
          });
        },
      );
    })

    .then(function () {
      return step(
        "a cold open of Movies draws last time's rows before TMDB answers, and nothing moves when they land",
        async function () {
          await page.reload();
          await h.ready();
          const primed = trace.length;
          await openTile('Movies');
          await landed('Top documentaries', primed);
          await page.waitForTimeout(300);
          const slow = (route) => setTimeout(() => route.continue(), 8000);
          await page.route(/\/library\/onDeck/, slow);
          await page.reload();
          await page.waitForSelector('#rows .row:not(.hidden) .tile:not(.hidden)');
          try {
            const from = trace.length;
            await openTile('Movies');
            await waitForRows('Top 10 today');
            await page.waitForTimeout(800);
            const spots = () =>
              page.evaluate(function () {
                const at = {};
                Array.prototype.forEach.call(
                  document.querySelectorAll('#rows .row:not(.hidden) .row-label'),
                  function (label) {
                    const r = label.getBoundingClientRect();
                    at[label.textContent] = [Math.round(r.left), Math.round(r.top)];
                  },
                );
                const t = document.getElementById('mh-title').getBoundingClientRect();
                at['hero title'] = [Math.round(t.left), Math.round(t.top)];
                return at;
              });
            const before = await spots();
            assertEqual(
              trace.slice(from).some((line) => /: \d+ from tmdb/.test(line)),
              false,
              'landed before the saved ones were checked: ' + trace.slice(from).join('; '),
            );
            const labels = Object.keys(before);
            if (labels.length < 3) throw new Error('only ' + labels.join(', ') + ' drew first');
            await landed('Top documentaries', from);
            await page.waitForTimeout(800);
            const after = await spots();
            labels.forEach((label) => {
              if (!after[label]) throw new Error(label + ' went when the rows landed');
              assertEqual(
                after[label],
                before[label],
                label + ' moved: ' + JSON.stringify([before, after]),
              );
            });
          } finally {
            await page.unroute(/\/library\/onDeck/, slow);
          }
        },
      );
    });
};
