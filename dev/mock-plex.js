/* A fake plex.tv and two fake Plex Media Servers, good enough to run the whole
   app against. Runs on Node only — the Chromium 53 constraint does not apply.

   Everything the app calls is here, and nothing else is. If the app starts
   calling a new endpoint, this file is where you find out, because the mock
   answers 404 and says so on the console.

   Prefixes:
     /__plextv/...   stands in for https://plex.tv   (Config.plexTvBase), and for
                     its trailer service, metadata.provider.plex.tv
     /__plex/...     the "Main" media server
     /__plex2/...    the "Backup" media server, sharing much of the library */
'use strict';

const fs = require('fs');
const path = require('path');
const library = require('./library');
const buildLibrary = library.build;

const TOKEN = 'mock-account-token';
const MACHINE_TOKEN = { 1: 'mock-server-token-main', 2: 'mock-server-token-backup' };

/* Three devices in the history. Two are "ours", the third is there so the
   device claim screen has something to exclude. */
const DEVICES = [
  { id: '1', name: 'Living room (B8)', platform: 'webOS' },
  { id: '2', name: 'iPhone', platform: 'iOS' },
  { id: '3', name: 'Attic Fire TV', platform: 'Android' },
];

/* Which shows TheTVDB gave a theme tune to. Half of them, so the silent path
   is exercised rather than assumed — a show without one is normal, not a fault.
   dev/smoke/show.js picks its titles with this. */
function hasTheme(showIndex) {
  return showIndex % 2 === 0;
}

/* No theme tune to hand either, so the mock makes one: a second of a quiet
   sine as a WAV, which is enough for "it is playing" to mean something. */
const THEME_WAV = (function () {
  const rate = 8000,
    samples = rate; // one second, mono, 16-bit
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    data.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 220 * i) / rate)), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
})();

function create(opts) {
  const log = opts.log || function () {};
  const lib = buildLibrary({ films: opts.films });
  lib.slowHubs = opts.slowHubs || 0;
  lib.hubCalls = [];
  lib.promotedFail = [];
  /* The kids library joins the section list only when asked, so areas that count film libraries are unchanged. */
  lib.kids = opts.kids || 0;
  /* The kids index is the app's one big read: a smoke step can slow it or fail it, and read what it asked. */
  lib.indexDelay = 0;
  lib.indexFail = 0;
  lib.indexReads = [];
  /* Copies, by server prefix and ratingKey, served with no audio at all: the one
     hard refusal the guard has left that a generated library never produces. */
  lib.muted = [];
  const pins = {};
  let nextPin = 4000;

  /* A show carries the path to its theme; a film never does. */
  lib.servers.forEach(function (srv) {
    srv.items['3'].forEach(function (m) {
      if (!hasTheme(m._show)) return;
      m.theme = '/library/metadata/' + m.ratingKey + '/theme/' + (1600000000 + m._show);
    });
  });

  /* Continue watching and history, per server. A film held by both servers can
     be part-watched on either — Plex syncs the position between them, so the
     app has to treat them as one entry. */
  lib.servers.forEach(function (srv) {
    const list = srv.items['1'];
    srv.deck = [];
    srv.history = [];
    for (
      let i = 0;
      i < list.length && srv.deck.length < 6;
      i += Math.max(1, Math.floor(list.length / 5))
    ) {
      const m = JSON.parse(JSON.stringify(list[i]));
      m.viewOffset = Math.floor(m.duration * (0.1 + (i % 7) / 10));
      m.lastViewedAt = 1720000000 + i;
      srv.deck.push(m);
    }
    /* Part-watched episodes too — onDeck on a real server is mostly these, and
       an episode is a different shape from a film: it needs its show's name and
       its season and episode numbers to make any sense on screen. */
    const serverAt = lib.servers.indexOf(srv);
    srv.items['3'].slice(0, 4).forEach(function (show, n) {
      const eps = srv.episodesByShow[show.ratingKey] || [];
      /* The servers hold different episodes of each show, as the real ones do;
         the later one is on Main for odd shows and on Backup for even. */
      const ep = eps[Math.min(2 + n - serverAt, eps.length - 1)];
      if (!ep) return;
      const m = JSON.parse(JSON.stringify(ep));
      m.viewOffset = Math.floor(m.duration * (0.2 + (n % 5) / 10));
      m.lastViewedAt = 1720000500 + n + (n % 2 === serverAt ? 0 : 10);
      /* One show lives in a Kids library, so Continue watching for children has an episode to find. */
      if (n === 3) m.librarySectionTitle = 'TV - Kids';
      srv.deck.push(m);
    });
    srv.deck.forEach(function (m, i) {
      srv.history.push({
        ratingKey: m.ratingKey,
        title: m.title,
        type: 'movie',
        viewedAt: 1720000000 - i * 3600,
        deviceID: Number(DEVICES[i % DEVICES.length].id),
        accountID: 1,
      });
    });
    list.slice(0, 60).forEach(function (m, i) {
      srv.history.push({
        ratingKey: m.ratingKey,
        title: m.title,
        type: 'movie',
        viewedAt: 1719000000 - i * 3600,
        deviceID: Number(DEVICES[i % DEVICES.length].id),
        accountID: 1,
      });
    });
    srv.history.sort(function (a, b) {
      return b.viewedAt - a.viewedAt;
    });
  });

  /* One film part-watched on BOTH servers, so the row has an entry whose copies
     have to be cleared on each of them. The decks are otherwise built from each
     server's own list and rarely overlap. */
  (function () {
    const main = lib.servers[0],
      backup = lib.servers[1];
    const held = {};
    backup.items['1'].forEach(function (m) {
      held[m.guid] = true;
    });
    const shared = main.items['1'].find(function (m) {
      return held[m.guid];
    });
    if (!shared) return;
    [main, backup].forEach(function (srv) {
      const copy = JSON.parse(
        JSON.stringify(
          srv.items['1'].find(function (m) {
            return m.guid === shared.guid;
          }),
        ),
      );
      copy.viewOffset = Math.floor(copy.duration * 0.35);
      copy.lastViewedAt = 1720000900;
      srv.deck.unshift(copy);
    });
  })();

  /* Removing something from the deck, whichever way the app got there. A show's
     key takes its episodes with it, which is what Plex does and the whole
     reason the app scrobbles a show rather than thirty seasons of it. */
  function dropFromDeck(srv, key) {
    const before = srv.deck.length;
    srv.deck = srv.deck.filter(function (m) {
      return String(m.ratingKey) !== key && String(m.grandparentRatingKey || '') !== key;
    });
    return before - srv.deck.length;
  }

  function container(fields) {
    const mc = { size: 0, identifier: 'com.plexapp.plugins.library' };
    Object.keys(fields || {}).forEach(function (k) {
      mc[k] = fields[k];
    });
    return { MediaContainer: mc };
  }

  function json(res, status, body) {
    const text = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Content-Length': Buffer.byteLength(text),
    });
    res.end(text);
  }

  function slice(list, q) {
    const start = Number(q['X-Plex-Container-Start'] || 0);
    const sizeRaw = q['X-Plex-Container-Size'];
    const size = sizeRaw === undefined ? list.length : Number(sizeRaw);
    return { total: list.length, page: list.slice(start, start + size) };
  }

  const TYPE = { 1: 'movie', 2: 'show', 3: 'season', 4: 'episode' };

  function filtered(srv, sectionKey, q) {
    let list = srv.items[sectionKey] || [];
    /* type=1 is movies, type=2 is shows. Asking a section for the wrong type is
       a client bug, and answering nothing is how a real server would say so. */
    if (q.type && TYPE[String(q.type)]) {
      list = list.filter(function (m) {
        return m.type === TYPE[String(q.type)];
      });
    }
    /* Only the filters the app actually sends. contentRating arrives as a
       comma-separated list, applied server side — see Plex.items. */
    if (q.contentRating) {
      const allow = {};
      String(q.contentRating)
        .split(',')
        .forEach(function (r) {
          allow[r] = true;
        });
      list = list.filter(function (m) {
        return m.contentRating && allow[m.contentRating];
      });
    }
    if (q.genre) {
      list = list.filter(function (m) {
        return srv.inGenre(m, String(q.genre));
      });
    }
    return list;
  }

  /* The list endpoints carry Media but not Stream, exactly like a real server —
     which is why the app has to fetch metadata to know the audio tracks. */
  function stripStreams(item) {
    const copy = JSON.parse(JSON.stringify(item));
    delete copy._profile;
    delete copy._film;
    if (copy.Media && copy.Media[0] && copy.Media[0].Part) {
      copy.Media[0].Part.forEach(function (p) {
        delete p.Stream;
      });
    }
    return copy;
  }

  /* ---------- posters ---------- */

  function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function poster(srv, res, q) {
    const url = String(q.url || '');
    const w = Number(q.width || 160),
      h = Number(q.height || 240);

    /* Cast photos: a disc with initials, enough to lay the row out. */
    const person = url.match(/\/people\/(\d+)\/([^?]+)/);
    if (person) {
      const name = decodeURIComponent(person[2]);
      const initials = name
        .split(' ')
        .map(function (p) {
          return p[0];
        })
        .join('');
      const hue = (name.charCodeAt(0) * 11 + name.length * 37) % 360;
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=60' });
      res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '" ' +
          'viewBox="0 0 120 120"><rect width="120" height="120" fill="hsl(' +
          hue +
          ',24%,24%)"/>' +
          '<text x="60" y="74" text-anchor="middle" font-family="Helvetica,Arial" ' +
          'font-size="44" fill="#d8d8de">' +
          escapeXml(initials) +
          '</text></svg>',
      );
      return;
    }

    const m = url.match(/\/library\/metadata\/(\d+)\//);
    const item = m ? srv.byKey[m[1]] : null;
    const art = url.indexOf('/art/') >= 0;
    /* Films key off the film, shows and their episodes off the show, so a
       show's episodes look like they belong together. */
    const subject = item ? lib.subject(item) : null;
    const hue = subject ? (subject.i * 37 + (item.type === 'movie' ? 0 : 140)) % 360 : 210;

    if (art) {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=60' });
      res.end(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '" ' +
          'viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="hsl(' +
          hue +
          ',40%,26%)"/>' +
          '<stop offset="1" stop-color="hsl(' +
          ((hue + 40) % 360) +
          ',30%,10%)"/></linearGradient>' +
          '</defs><rect width="320" height="180" fill="url(#g)"/></svg>',
      );
      return;
    }

    const title = item ? item.title : '?';
    /* An episode is identified by its number, not the year of its show. */
    const year =
      item && item.type === 'episode'
        ? 'S' + item.parentIndex + 'E' + item.index
        : item
          ? item.year
          : '';
    const words = title.split(' ');
    let lines = [],
      line = '';
    words.forEach(function (word) {
      if ((line + ' ' + word).trim().length > 11) {
        lines.push(line.trim());
        line = word;
      } else line = (line + ' ' + word).trim();
    });
    if (line) lines.push(line);
    lines = lines.slice(0, 4);

    const text = lines
      .map(function (l, i) {
        return (
          '<text x="12" y="' +
          (46 + i * 26) +
          '" font-family="Helvetica,Arial" ' +
          'font-size="21" fill="#f4f4f6">' +
          escapeXml(l) +
          '</text>'
        );
      })
      .join('');

    /* A corner flash in the server's colour, so which copy you are looking at
       is obvious in a screenshot. */
    const flash = srv.spec.index === 1 ? '#2f6f4f' : '#6f4f2f';

    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=60' });
    res.end(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        w +
        '" height="' +
        h +
        '" ' +
        'viewBox="0 0 160 240"><rect width="160" height="240" fill="hsl(' +
        hue +
        ',34%,26%)"/>' +
        '<rect y="196" width="160" height="44" fill="rgba(0,0,0,0.35)"/>' +
        text +
        '<rect x="140" y="0" width="20" height="20" fill="' +
        flash +
        '"/>' +
        '<text x="12" y="224" font-family="Helvetica,Arial" font-size="18" ' +
        'fill="rgba(255,255,255,0.6)">' +
        year +
        '</text></svg>',
    );
  }

  /* ---------- the decision endpoint ---------- */

  /* The rule the real server enforces, near enough: it will happily direct play
     anything our declared profile covers, and it will transcode when asked for
     something the profile does not list. Getting this wrong in the app is what
     lands a transcode on someone else's dashboard, so the mock is deliberately
     strict about it. */
  function decision(srv, res, q) {
    const m = String(q.path || '').match(/\/library\/metadata\/(\d+)/);
    const item = m ? srv.byKey[m[1]] : null;
    const extra = item ? null : m ? library.resolveExtra(srv.byKey, m[1]) : null;
    if (!item && !extra) {
      json(res, 404, container({ size: 0 }));
      return;
    }

    const full = extra || lib.fullMetadata(item);
    const part = full.Media[0].Part[0];
    const streams = part.Stream;
    const video = streams.find(function (s) {
      return s.streamType === 1;
    });

    let audio = null;
    if (q.audioStreamID) {
      audio =
        streams.find(function (s) {
          return String(s.id) === String(q.audioStreamID);
        }) || null;
    }
    if (!audio)
      audio = streams.find(function (s) {
        return s.streamType === 2 && s.selected;
      });

    let verdict = 'directplay';
    let text = '';

    /* directPlay=0 is the client saying "do not hand me the file" — which is
       what asking for a specific audio track amounts to, since a direct play
       delivers every track and lets the panel choose. The server then muxes
       the streams itself: no re-encoding, but not a direct play either. A real
       server calls this 'directstream', and the app has to treat it as a
       session rather than as a free file read. */
    if (String(q.directPlay) === '0' && !Number(q.maxVideoBitrate || 0)) {
      /* The video is copied either way; whether the audio can be is the same
         question as anywhere else. TrueHD and DTS-HD MA have to be re-encoded,
         which turns a remux into a transcode and is exactly the distinction
         the guard cares about. */
      const lossless =
        audio &&
        (audio.codec === 'truehd' ||
          (audio.codec === 'dca' && String(audio.profile || '').indexOf('ma') === 0));
      verdict = lossless ? 'transcode' : 'directstream';
      text = lossless
        ? 'Conversion required. Audio: Unsupported codec (' + audio.codec + ').'
        : 'Direct stream: the client asked for a specific stream.';

      /* A real decision response carries only the streams that were chosen,
         each with its own decision — which is how the app can tell "the audio
         is being re-encoded" from "the whole thing is". Returning all of them
         would let it read the verdict off the wrong track. */
      video.decision = 'copy';
      if (audio) audio.decision = lossless ? 'transcode' : 'copy';
      part.Stream = audio ? [video, audio] : [video];
      part.decision = verdict;

      log(
        srv.name +
          ' decision ' +
          full.title +
          ' audio=' +
          (audio ? audio.codec : 'none') +
          ' directPlay=0 -> ' +
          verdict,
      );
      json(
        res,
        200,
        container({
          size: 1,
          transcodeDecisionText: text,
          generalDecisionText: text,
          mdeDecisionText: text,
          directPlayDecisionCode: 2000,
          Metadata: [full],
        }),
      );
      return;
    }

    /* The quality menu. Asking for a bitrate cap IS asking for a re-encode, so
       the server says so — which is what makes the app refuse a capped 4K
       stream rather than starting one and being killed. */
    if (Number(q.maxVideoBitrate || 0) > 0) {
      verdict = 'transcode';
      text =
        'Conversion required. Video: Bitrate exceeds the requested maximum (' +
        q.maxVideoBitrate +
        ' kbps).';
    } else if (video.codec === 'vc1' || full.Media[0].container === 'avi') {
      verdict = 'transcode';
      text =
        'Conversion required. Video: Unsupported codec (' +
        video.codec +
        '). Container: Unsupported container (' +
        full.Media[0].container +
        ').';
    } else if (
      audio &&
      (audio.codec === 'truehd' ||
        (audio.codec === 'dca' && String(audio.profile || '').indexOf('ma') === 0))
    ) {
      verdict = 'transcode';
      text = 'Conversion required. Audio: Unsupported codec (' + audio.codec + ').';
    }

    log(
      srv.name +
        ' decision ' +
        full.title +
        ' audio=' +
        (audio ? audio.codec : 'none') +
        ' -> ' +
        verdict,
    );

    part.decision = verdict;
    json(
      res,
      200,
      container({
        size: 1,
        transcodeDecisionText: text,
        generalDecisionText: text,
        mdeDecisionText: text,
        directPlayDecisionCode: verdict === 'directplay' ? 1000 : 3000,
        Metadata: [full],
      }),
    );
  }

  /* ---------- the stream itself ---------- */

  /* There is no way to synthesise a video file here, so playback uses one you
     supply: npm run fixture, or drop any browser-playable file at
     dev/fixtures/sample.mp4. Without one the player takes its error path, which
     is worth seeing at least once too. */
  function streamFile(req, res) {
    const dir = path.join(__dirname, 'fixtures');
    let file = null;
    ['sample.mp4', 'sample.webm', 'sample.mkv'].forEach(function (name) {
      if (!file && fs.existsSync(path.join(dir, name))) file = path.join(dir, name);
    });
    if (!file) {
      log(
        'stream requested but there is no dev/fixtures/sample.* — the player ' +
          'will show its media-error path. npm run fixture',
      );
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('no dev/fixtures/sample.* — run npm run fixture');
      return;
    }
    const size = fs.statSync(file).size;
    const type = file.slice(-4) === 'webm' ? 'video/webm' : 'video/mp4';
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Number(m[2]) : size - 1;
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
      });
      fs.createReadStream(file, { start: start, end: end }).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }

  /* ---------- plex.tv ---------- */

  /* The hubs one library offers, as /hubs/sections and /hubs/promoted both answer. */
  function hubsOf(srv, key) {
    const list = srv.items[key] || [];
    const kind = list.length ? list[0].type : 'movie';
    const byAdded = list.slice().sort(function (a, b) {
      return b.addedAt - a.addedAt;
    });
    const byYear = list.slice().sort(function (a, b) {
      return b.year - a.year;
    });
    return [
      {
        title: 'Recently Added',
        hubIdentifier: 'recentlyAdded',
        type: kind,
        Metadata: byAdded.slice(0, 20).map(stripStreams),
      },
      {
        title: kind === 'show' ? 'Recently Aired' : 'Recently Released',
        hubIdentifier: 'newest',
        type: kind,
        Metadata: byYear.slice(0, 20).map(stripStreams),
      },
      {
        title: 'Top Rated',
        hubIdentifier: 'topRated',
        type: kind,
        Metadata: list.slice(10, 30).map(stripStreams),
      },
      /* A hub of a type the app cannot show, to prove it skips it. */
      { title: 'Directors', hubIdentifier: 'director', type: 'director', Metadata: [] },
    ];
  }

  function plexTv(req, res, pathname, q, origin) {
    /* Lets a running suite set the hub delay without a restart. */
    if (pathname === '/slow-hubs') {
      lib.slowHubs = Number(q.ms || 0);
      json(res, 200, { slowHubs: lib.slowHubs });
      return true;
    }
    /* Hub requests seen so far, and which servers' promoted hubs answer 500. */
    if (pathname === '/hub-calls') {
      if (q.reset) lib.hubCalls = [];
      lib.promotedFail = q.fail ? String(q.fail).split(',') : [];
      json(res, 200, lib.hubCalls);
      return true;
    }
    if (pathname === '/mute') {
      lib.muted = q.keys ? String(q.keys).split(',') : [];
      json(res, 200, lib.muted);
      return true;
    }
    if (pathname === '/kids-index') {
      lib.indexDelay = Number(q.ms || 0);
      lib.indexFail = Number(q.fail || 0);
      lib.indexReads = [];
      json(res, 200, { delay: lib.indexDelay, fail: lib.indexFail });
      return true;
    }
    if (pathname === '/kids-index-reads') {
      json(res, 200, lib.indexReads);
      return true;
    }
    if (pathname === '/api/v2/pins' && req.method === 'POST') {
      const id = nextPin++;
      pins[id] = { code: 'MOCK', polls: 0 };
      log('pin ' + id + ' issued, code MOCK (claims itself after ' + opts.pinPolls + ' polls)');
      json(res, 201, { id: id, code: 'MOCK', authToken: null });
      return true;
    }
    const pin = pathname.match(/^\/api\/v2\/pins\/(\d+)$/);
    if (pin) {
      const p = pins[pin[1]];
      if (!p) {
        json(res, 404, {});
        return true;
      }
      p.polls++;
      json(res, 200, {
        id: Number(pin[1]),
        code: p.code,
        authToken: p.polls > opts.pinPolls ? TOKEN : null,
      });
      return true;
    }
    if (pathname === '/api/v2/resources') {
      json(
        res,
        200,
        lib.servers.map(function (srv, n) {
          const conns = [];
          /* A dead connection first on the first server, so discovery's race is
           doing something. */
          if (n === 0) conns.push({ uri: 'http://10.255.255.1:32400', local: true, relay: false });
          conns.push({ uri: origin + srv.prefix, local: false, relay: false });
          conns.push({ uri: 'https://relay' + n + '.example.invalid', local: false, relay: true });
          return {
            name: srv.name,
            product: 'Plex Media Server',
            clientIdentifier: srv.machineId,
            provides: 'server',
            owned: false,
            accessToken: MACHINE_TOKEN[srv.spec.index],
            connections: conns,
          };
        }),
      );
      return true;
    }
    return trailerService(req, res, pathname, q);
  }

  /* ---------- plex.tv's trailer service ----------

     Any title matches, keyed by its letters and digits. Trailer Film 2 has
     extras but no trailer, and Trailer Film 4's trailer 404s. Everything else,
     held films included, has the same four clips, of which the plain 1080
     "Trailer" is the one to pick. */

  function trailerService(req, res, pathname, q) {
    if (pathname === '/library/metadata/matches') {
      const key = String(q.title || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      json(res, 200, container({ Metadata: key ? [{ guid: 'plex://movie/' + key }] : [] }));
      return true;
    }
    const extras = pathname.match(/^\/library\/metadata\/(\w+)\/extras$/);
    if (extras) {
      const key = extras[1];
      const clip = function (title, subtype, height, n) {
        const part = key === 'trailerfilm4' ? 'missing' : key + '-' + n;
        return {
          title: title,
          subtype: subtype,
          Media: [{ height: height, Part: [{ key: '/library/parts/' + part + '/file.mp4' }] }],
        };
      };
      const clips =
        key === 'trailerfilm2'
          ? [clip('Featurette', 'featurette', 1080, 1)]
          : [
              clip('Teaser', 'trailer', 1080, 1),
              clip('Trailer', 'trailer', 1080, 2),
              clip('Trailer', 'trailer', 2160, 3),
              clip('Featurette', 'featurette', 1080, 4),
            ];
      json(res, 200, container({ Metadata: clips }));
      return true;
    }
    if (pathname.indexOf('/library/parts/') === 0) {
      if (pathname.indexOf('/library/parts/missing/') === 0) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('no such trailer');
      } else streamFile(req, res);
      return true;
    }
    return false;
  }

  /* ---------- a media server ---------- */

  function server(srv, req, res, pathname, q) {
    if (pathname === '/identity') {
      json(res, 200, container({ machineIdentifier: srv.machineId, version: '1.40.0.0-mock' }));
      return true;
    }

    if (pathname === '/library/sections') {
      const listed = srv.sections.filter(function (s) {
        return lib.kids || s.key !== '6';
      });
      json(
        res,
        200,
        container({
          size: listed.length,
          Directory: listed.map(function (s) {
            return {
              key: s.key,
              title: s.title,
              type: s.type,
              updatedAt: s.updatedAt,
              agent: 'tv.plex.agents.movie',
              scanner: 'Plex Movie',
            };
          }),
        }),
      );
      return true;
    }

    const isIndexRead =
      /^\/library\/sections\/\w+\/genre$/.test(pathname) ||
      (/^\/library\/sections\/(\w+)\/all$/.test(pathname) &&
        (q.genre ||
          /Kids/.test(
            (srv.sections.find((s) => s.key === pathname.split('/')[3]) || {}).title || '',
          )));
    if (isIndexRead && !q.__idx) {
      lib.indexReads.push(req.url);
      if (lib.indexFail) {
        /* A 200 with a page for a body: Plex does this, and a 5xx would be a console error the suite reads as a bug. */
        res.writeHead(200, { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' });
        res.end('<html>bad gateway</html>');
        return true;
      }
      if (lib.indexDelay) {
        setTimeout(function () {
          server(srv, req, res, pathname, Object.assign({ __idx: '1' }, q));
        }, lib.indexDelay);
        return true;
      }
    }

    let m = pathname.match(/^\/library\/sections\/(\w+)\/all$/);
    if (m) {
      const list = filtered(srv, m[1], q);
      if (q.genre || /Kids/.test((srv.sections.find((s) => s.key === m[1]) || {}).title || '')) {
        log(srv.name + ' kids index read of ' + m[1]);
      }
      const cut = slice(list, q);
      json(
        res,
        200,
        container({
          size: cut.page.length,
          totalSize: cut.total,
          offset: Number(q['X-Plex-Container-Start'] || 0),
          Metadata: cut.page.map(stripStreams),
        }),
      );
      return true;
    }

    m = pathname.match(/^\/library\/sections\/(\w+)\/collections$/);
    if (m) {
      const found = m[1] === '1' ? srv.collections : [];
      json(
        res,
        200,
        container({
          size: found.length,
          Metadata: found.map(function (c) {
            return {
              ratingKey: c.ratingKey,
              title: c.title,
              subtype: 'movie',
              smart: false,
              childCount: c.items.length,
            };
          }),
        }),
      );
      return true;
    }

    m = pathname.match(/^\/library\/collections\/(\d+)\/children$/);
    if (m) {
      const found = srv.collections.find(function (c) {
        return c.ratingKey === m[1];
      });
      if (!found) {
        json(res, 404, container({ size: 0 }));
        return true;
      }
      const cut = slice(found.items, q);
      json(
        res,
        200,
        container({
          size: cut.page.length,
          totalSize: cut.total,
          offset: Number(q['X-Plex-Container-Start'] || 0),
          Metadata: cut.page.map(stripStreams),
        }),
      );
      return true;
    }

    m = pathname.match(/^\/library\/sections\/(\w+)\/genre$/);
    if (m) {
      const found = srv.genres(m[1]);
      log(srv.name + ' genres of ' + m[1] + ' listed');
      json(res, 200, container({ size: found.length, Directory: found }));
      return true;
    }

    m = pathname.match(/^\/hubs\/sections\/(\w+)$/);
    const promoted = pathname === '/hubs/promoted';
    if ((m || promoted) && !q.__held) {
      lib.hubCalls.push(srv.prefix + pathname);
    }
    if ((m || promoted) && lib.slowHubs && !q.__held) {
      /* Only the hubs wait; everything else answers at once, which is what
         lets a test see the order the app asks and paints in. */
      setTimeout(function () {
        server(srv, req, res, pathname, Object.assign({ __held: '1' }, q));
      }, lib.slowHubs);
      return true;
    }
    if (promoted && lib.promotedFail.indexOf(srv.prefix) >= 0) {
      res.writeHead(500, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
      res.end('promoted hubs are down');
      return true;
    }
    if (m || promoted) {
      const keys = promoted ? String(q.contentDirectoryID || '').split(',') : [m[1]];
      const hubs = [];
      keys.forEach(function (key) {
        hubsOf(srv, key).forEach(function (hub) {
          hubs.push(hub);
        });
      });
      json(res, 200, container({ size: hubs.length, Hub: hubs }));
      return true;
    }

    if (pathname === '/library/onDeck') {
      json(res, 200, container({ size: srv.deck.length, Metadata: srv.deck.map(stripStreams) }));
      return true;
    }

    /* Hiding an item without touching its watch state — what the app wants, and
       what only newer servers have. Backup does not, which is the whole reason
       the app has a fallback and this harness has two servers. */
    if (pathname === '/actions/removeFromContinueWatching' && req.method === 'PUT') {
      if (srv.spec.index !== 1) {
        log(srv.name + ' has no removeFromContinueWatching — 404');
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
        res.end('not found');
        return true;
      }
      log(
        srv.name +
          ' hid ' +
          q.ratingKey +
          ' from the deck (' +
          dropFromDeck(srv, String(q.ratingKey)) +
          ' gone)',
      );
      json(res, 200, container({ size: 0 }));
      return true;
    }

    if (pathname === '/:/scrobble' && req.method === 'PUT') {
      log(
        srv.name +
          ' scrobbled ' +
          q.key +
          ' (' +
          dropFromDeck(srv, String(q.key)) +
          ' off the deck)',
      );
      json(res, 200, container({ size: 0 }));
      return true;
    }

    if (pathname === '/:/unscrobble' && req.method === 'PUT') {
      log(srv.name + ' unscrobbled ' + q.key);
      json(res, 200, container({ size: 0 }));
      return true;
    }

    if (pathname === '/hubs/search') {
      const needle = String(q.query || '').toLowerCase();
      const limit = Number(q.limit || 40);
      function match(list) {
        return list
          .filter(function (item) {
            return item.title.toLowerCase().indexOf(needle) >= 0;
          })
          .slice(0, limit)
          .map(stripStreams)
          .map(function (item) {
            if (q.includeGuids === '1') return item;
            const bare = Object.assign({}, item);
            delete bare.Guid;
            return bare;
          });
      }
      /* Another film with the unheld titles' name: a title match alone would take it. */
      const remake = needle.startsWith('genre ')
        ? [
            {
              ratingKey: 'remake',
              type: 'movie',
              title: q.query,
              year: 1970,
              Guid: [{ id: 'tmdb://1' }],
            },
          ]
        : [];
      /* An album with a film's name, as the real hub answers with: not a movie. */
      const albums = [];
      srv.items['1'].some(function (item) {
        if (item.title.toLowerCase().indexOf(needle) < 0) return false;
        albums.push({
          ratingKey: 'album-' + item.ratingKey,
          type: 'album',
          title: item.title,
          Guid: item.Guid,
        });
        return true;
      });
      json(
        res,
        200,
        container({
          size: 3,
          Hub: [
            {
              title: 'Movies',
              type: 'movie',
              Metadata: remake.concat(
                match(srv.items['1'].concat(srv.items['4'] || [], srv.items['5'] || [])),
              ),
            },
            { title: 'Shows', type: 'show', Metadata: match(srv.items['3']) },
            { title: 'Albums', type: 'album', Metadata: albums },
            { title: 'People', type: 'actor', Metadata: [] },
          ],
        }),
      );
      return true;
    }

    if (pathname === '/status/sessions/history/all') {
      const cut = slice(srv.history, q);
      json(
        res,
        200,
        container({ size: cut.page.length, totalSize: cut.total, Metadata: cut.page }),
      );
      return true;
    }

    if (pathname === '/devices') {
      json(
        res,
        200,
        container({
          size: DEVICES.length,
          Device: DEVICES.map(function (d) {
            return {
              id: Number(d.id),
              name: d.name,
              platform: d.platform,
              clientIdentifier: 'client-' + d.id,
            };
          }),
        }),
      );
      return true;
    }

    if (pathname === '/library/all') {
      const hits = srv.byGuid[q.guid] || [];
      json(res, 200, container({ size: hits.length, Metadata: hits.map(stripStreams) }));
      return true;
    }

    /* The show hierarchy. /children on a show gives its seasons; on a season,
       its episodes. This is how a show is drilled into without ever asking for
       a whole library's worth of episodes. */
    m = pathname.match(/^\/library\/metadata\/(\d+)\/children$/);
    if (m) {
      const parent = srv.byKey[m[1]];
      const kids = srv.children[m[1]] || [];
      if (!parent) {
        json(res, 404, container({ size: 0 }));
        return true;
      }
      const cut = slice(kids, q);
      /* A season with an episode on the deck has that one part-watched and the
         ones before it watched, as a real viewer's would. */
      const resumed = srv.deck.find(function (d) {
        return d.parentRatingKey === parent.ratingKey;
      });
      const marked = cut.page.map(function (kid) {
        const copy = stripStreams(kid);
        if (resumed && copy.index === resumed.index) copy.viewOffset = resumed.viewOffset;
        if (resumed && copy.index < resumed.index) copy.viewCount = 1;
        return copy;
      });
      json(
        res,
        200,
        container({
          size: cut.page.length,
          totalSize: cut.total,
          title1: parent.type === 'show' ? parent.title : parent.parentTitle,
          title2: parent.type === 'show' ? '' : parent.title,
          parentTitle: parent.title,
          key: parent.ratingKey,
          Metadata: marked,
        }),
      );
      return true;
    }

    /* Every episode of a show, in order — what "play next" needs. */
    m = pathname.match(/^\/library\/metadata\/(\d+)\/allLeaves$/);
    if (m) {
      const eps = srv.episodesByShow[m[1]] || [];
      const cut = slice(eps, q);
      json(
        res,
        200,
        container({
          size: cut.page.length,
          totalSize: cut.total,
          Metadata: cut.page.map(stripStreams),
        }),
      );
      return true;
    }

    m = pathname.match(/^\/library\/metadata\/(\d+)$/);
    if (m) {
      const item = srv.byKey[m[1]];
      if (!item) {
        /* Extras are addressable in their own right, and that is how the app
           gets their streams. */
        const extra = library.resolveExtra(srv.byKey, m[1]);
        if (extra) {
          json(res, 200, container({ size: 1, Metadata: [extra] }));
          return true;
        }
        json(res, 404, container({ size: 0 }));
        return true;
      }
      const deckHit = srv.deck.find(function (d) {
        return d.ratingKey === item.ratingKey;
      });
      const full = lib.fullMetadata(item);
      if (deckHit) full.viewOffset = deckHit.viewOffset;
      if (lib.muted.indexOf(srv.prefix + item.ratingKey) >= 0) {
        full.Media.forEach(function (media) {
          media.Part.forEach(function (part) {
            part.Stream = part.Stream.filter(function (s) {
              return s.streamType !== 2;
            });
          });
        });
      }
      json(res, 200, container({ size: 1, Metadata: [full] }));
      return true;
    }

    /* The theme tune, handed over as a file — the same shape as a poster or a
       subtitle track. One GET, no session. */
    m = pathname.match(/^\/library\/metadata\/(\d+)\/theme\/\d+$/);
    if (m) {
      log(srv.name + ' theme for ' + m[1] + ' fetched');
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': THEME_WAV.length,
      });
      res.end(THEME_WAV);
      return true;
    }

    /* A text subtitle track, handed over as a file. This is the entire cost of
       subtitles in this app: one GET, no session, nothing to burn in. An image
       track has no text to give, and answering 415 is how the app finds out —
       though it should never ask, because Media.isTextSub stops it first. */
    m = pathname.match(/^\/library\/streams\/(\d+)$/);
    if (m) {
      const srt = library.subtitleFile(m[1]);
      if (!srt) {
        log(srv.name + ' subtitle ' + m[1] + ' is an image track — refused');
        res.writeHead(415, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
        res.end('image subtitles cannot be served as text');
        return true;
      }
      log(srv.name + ' subtitle ' + m[1] + ' fetched');
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': Buffer.byteLength(srt),
      });
      res.end(srt);
      return true;
    }

    if (pathname === '/photo/:/transcode') {
      poster(srv, res, q);
      return true;
    }
    if (pathname === '/video/:/transcode/universal/decision') {
      decision(srv, res, q);
      return true;
    }
    if (pathname.indexOf('/library/parts/') === 0) {
      streamFile(req, res);
      return true;
    }

    /* A real server answers this with an HLS playlist, which the panel plays
       and a desktop browser does not — so the harness serves the same fixture
       instead. It proves the app reaches for the converted stream when the
       verdict says to, and no more than that.

       Measured, so nobody spends an evening trying to close the gap: Chrome
       rejects ANY response at a .m3u8 URL with NotSupportedError, whatever the
       content type says and even through a 302 to a .webm it plays happily on
       its own. It decides from the extension before it looks at a byte. So
       "the converted stream actually plays" is a TV question, permanently. */
    if (pathname.indexOf('/video/:/transcode/universal/start') === 0) {
      log(srv.name + ' transcode session requested (the harness serves the fixture)');
      streamFile(req, res);
      return true;
    }

    if (pathname === '/:/timeline') {
      log(srv.name + ' timeline ' + q.state + ' ' + Math.round(Number(q.time || 0) / 1000) + 's');
      /* A real server puts what was just watched at the front of its deck. */
      const watched = q.state === 'stopped' && srv.byKey[q.ratingKey];
      if (watched && Number(q.time) > 0) {
        const copy = JSON.parse(JSON.stringify(watched));
        copy.viewOffset = Math.floor(Number(q.time));
        copy.lastViewedAt = Math.floor(Date.now() / 1000);
        srv.deck = srv.deck.filter(function (d) {
          return String(d.ratingKey) !== String(q.ratingKey);
        });
        srv.deck.unshift(copy);
      }
      json(res, 200, container({ size: 0 }));
      return true;
    }

    return false;
  }

  return {
    library: lib,
    token: TOKEN,
    /* Returns true if it answered. Longest prefix first: /__plex2 also starts
       with /__plex. */
    handle: function (req, res, pathname, query, origin) {
      if (pathname.indexOf('/__plextv') === 0) {
        return plexTv(req, res, pathname.slice('/__plextv'.length) || '/', query, origin);
      }
      const ordered = lib.servers.slice().sort(function (a, b) {
        return b.prefix.length - a.prefix.length;
      });
      for (let i = 0; i < ordered.length; i++) {
        const srv = ordered[i];
        if (pathname.indexOf(srv.prefix) === 0) {
          return server(srv, req, res, pathname.slice(srv.prefix.length) || '/', query);
        }
      }
      return false;
    },
  };
}

module.exports = { create: create, DEVICES: DEVICES, hasTheme: hasTheme };
