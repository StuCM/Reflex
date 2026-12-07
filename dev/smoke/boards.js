'use strict';
/* boards: each page as launched, set beside its design board at 1920×1080 box
   by box. Anything the app draws that the board does not, anything the board
   draws that the app does not, and anything drawn somewhere else fails it —
   save the differences dev/boards/allowed.json names, each with its reason. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ALLOWED = require('../boards/allowed.json');
const SLACK = 4;

/* One entry per page: its board, and how to know the app is showing it. */
const PAGES = [
  /* Home's full-screen backdrop (Stuart's call) and Combo's theme gradient are
     both a screen-sized picture here, so this cannot tell one from the other. */
  {
    name: 'Home',
    board: 'Combo.dc.html',
    ready:
      'document.querySelector("#tab-list .tab.on") &&' +
      ' document.querySelector("#tab-list .tab.on").textContent === "Home" &&' +
      ' document.getElementById("rows").classList.contains("home") &&' +
      ' !!document.querySelector("#rows .row.on .tile.on:not(.hidden) img") &&' +
      ' !!document.getElementById("mh-title").textContent',
  },
];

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
      elements.push(el);
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.textContent.trim()) texts.push({ el, n });
      }
    }
  };
  walk(document);
  /* A text's lines, less any its own overflow hides: a clamped synopsis is the lines it shows. */
  const textBox = (t) => {
    const range = document.createRange();
    range.selectNodeContents(t.n);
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
  if (words) {
    for (const t of texts) {
      const r = textBox(t);
      if (!r) continue;
      const level = (w) => near(w.rect[1], r[1]) || near(w.rect[1] + w.rect[3], r[1] + r[3]);
      const same =
        words.find((w) => level(w) && near(w.rect[0], r[0])) ||
        words.find((w) => level(w) && near(w.rect[0] + w.rect[2], r[0] + r[2]));
      if (same) t.n.textContent = same.text;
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
    if (rect) raw.push({ kind, rect, label: name(el) });
  }
  for (const t of texts) {
    const rect = textBox(t);
    if (rect) raw.push({ kind: 'text', rect, label: name(t.el), text: t.n.textContent.trim() });
  }
  const inside = (a, b) =>
    a.rect[0] >= b.rect[0] - 1 &&
    a.rect[1] >= b.rect[1] - 1 &&
    a.rect[0] + a.rect[2] <= b.rect[0] + b.rect[2] + 1 &&
    a.rect[1] + a.rect[3] <= b.rect[1] + b.rect[3] + 1;
  const screen = (b) => b.rect[2] * b.rect[3] >= innerWidth * innerHeight;
  /* A fill the size of a picture, the screen's included, is the ground under
     it and never seen, and the screen-sized pictures are one backdrop. */
  const ground = (b) =>
    b.kind === 'fill' &&
    raw.some((f) => f !== b && f.kind === 'picture' && inside(b, f) && inside(f, b));
  /* Inside a smaller picture, the board's boxes are its drawn placeholder art
     and only its text counts. The app's are compared, all but a bar along the
     bottom edge: how far through a film is, which is data. */
  const art = (b) => {
    const f = raw.find(
      (p) => p !== b && p.kind === 'picture' && !screen(p) && inside(b, p) && !inside(p, b),
    );
    if (!f) return false;
    return (
      !words || (b.rect[3] <= 8 && Math.abs(b.rect[1] + b.rect[3] - f.rect[1] - f.rect[3]) <= 2)
    );
  };
  let backdrop = false;
  return raw.filter(function (b) {
    if (b.kind === 'text') return true;
    if (ground(b) || art(b)) return false;
    if (b.kind !== 'picture' || !screen(b)) return true;
    if (backdrop) return false;
    backdrop = true;
    return true;
  });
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

/* Whether an allowed.json entry excuses the box: the board's inside its rect,
   and the app's inside it with one of its labels, no more of them than its count. */
function excuser(page) {
  const used = new Map();
  return function (box, side) {
    const entry = ALLOWED.find(
      (a) =>
        a.board === page.board &&
        box.rect[0] >= a.rect[0] &&
        box.rect[1] >= a.rect[1] &&
        box.rect[0] + box.rect[2] <= a.rect[0] + a.rect[2] &&
        box.rect[1] + box.rect[3] <= a.rect[1] + a.rect[3] &&
        (side === 'board' || a.app.indexOf(box.label) >= 0),
    );
    if (!entry || side === 'board') return !!entry;
    used.set(entry, (used.get(entry) || 0) + 1);
    return used.get(entry) <= entry.count;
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
  const excused = excuser(page);
  /* One to one: a board box answers for one app box, so a duplicate is extra. */
  const unmatched = board.slice();
  const extra = [];
  for (const a of shifted) {
    const i = unmatched.findIndex((b) => fits(a, b));
    /* A continuation repeats the run's last picture, which answers for its own as well. */
    if (a.continued ? board.some((b) => fits(a, b)) : i >= 0) {
      if (!a.continued) unmatched.splice(i, 1);
    } else if (!excused(a, 'app')) extra.push(a);
  }
  const missing = unmatched.filter((b) => !excused(b, 'board'));
  const lines = [];
  for (const a of extra) {
    const near = missing.find((b) => b.kind === a.kind && overlap(a, b) > 0.3);
    if (near) {
      lines.push(`misplaced: app ${show(a)}, board ${show(near)}`);
      missing.splice(missing.indexOf(near), 1);
    } else lines.push(`extra: app ${show(a)}`);
  }
  for (const b of missing) lines.push(`missing: board ${show(b)}`);
  return lines;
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

  async function openApp(ready) {
    const app = await page.context().newPage();
    await app.goto(`${origin}/`);
    await app.waitForFunction(ready, null, { timeout: 30000 });
    await app.evaluate('document.fonts.ready');
    /* The hero fades and the rail settles; what is measured is where they come to rest. */
    await app.waitForTimeout(1500);
    /* dev/shim.js's corner marker: the harness, never packaged. */
    await app.evaluate(function () {
      for (const el of Array.prototype.slice.call(document.body.children)) {
        if (el.textContent === 'DEV · ? for keys') el.remove();
      }
    });
    return app;
  }

  return PAGES.reduce(function (p, want) {
    return p.then(function () {
      return step(
        `${want.name} matches ${want.board}: nothing extra, missing or moved`,
        async function () {
          const board = await openBoard(want.board);
          const drawn = await board.evaluate(boxes);
          await board.close();
          const app = await openApp(want.ready);
          const words = drawn.filter((b) => b.kind === 'text');
          const got = await app.evaluate(boxes, words);
          await app.close();

          const kinds = (list) =>
            ['text', 'picture', 'fill']
              .map((k) => list.filter((b) => b.kind === k).length)
              .join('/');
          console.log(
            `        ${want.board}: ${drawn.length} boxes (text/picture/fill ${kinds(drawn)});` +
              ` the app: ${got.length} (${kinds(got)})`,
          );
          if (drawn.length < 20 || words.length < 10)
            throw new Error(`the board yielded only ${drawn.length} boxes`);
          if (got.length < 20) throw new Error(`the app yielded only ${got.length} boxes`);
          const differences = compare(got, drawn, want);
          if (differences.length) {
            throw new Error(
              `${differences.length} differences:\n        ${differences.join('\n        ')}`,
            );
          }
        },
      );
    });
  }, Promise.resolve());
};
