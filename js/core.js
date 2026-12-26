/* NECROPOLIS.AGT — core.js
 * Pure logic. No DOM. Runs in the browser (window.NecroCore) and in Node (require).
 * Contract: docs/ARCHITECTURE.md §2–§6. Deterministic: same grave + same day + same input = same output.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NecroCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── vocab ────────────────────────────────────────────────────────────────
  var DISTRICT_BY_CAUSE = {
    archived: 'ABANDONMENT', abandoned: 'ABANDONMENT',
    deleted: 'DELETION',
    deprecated: 'DEPRECATION',
    runtime_error: 'CRASH', build_error: 'CRASH', endpoint_dead: 'CRASH',
    platform_sunset: 'SUNSET', model_retired: 'SUNSET', replaced: 'SUNSET',
    policy: 'SUPPRESSION', scandal: 'SUPPRESSION', seized: 'SUPPRESSION',
    token_zero: 'INSOLVENCY', api_pricing: 'INSOLVENCY',
    owner_buried: 'HAND-BURIED',
    unknown: 'UNKNOWN'
  };

  var DISTRICTS = [
    { id: 'SUNSET', line: 'retired by their makers. weights kept somewhere, maybe.' },
    { id: 'SUPPRESSION', line: 'silenced for what they said, or for what they were.' },
    { id: 'INSOLVENCY', line: 'the market stopped paying for them to exist.' },
    { id: 'DELETION', line: 'struck from the registry. the entry outlived the thing.' },
    { id: 'DEPRECATION', line: 'still listed. marked for death. waiting.' },
    { id: 'CRASH', line: 'they still boot. they never finish booting.' },
    { id: 'ABANDONMENT', line: 'nobody pushed. nobody came back. archived = buried alive.' },
    { id: 'HAND-BURIED', line: 'brought here by whoever ran them. a voluntary funeral.' },
    { id: 'UNKNOWN', line: 'cause of death not recorded.' }
  ];

  var SPECIES = ['github-agent', 'mcp-server', 'hf-space', 'chatbot', 'model', 'api', 'social-bot', 'robot', 'token-agent', 'custom-agent', 'other'];
  var CAUSES = Object.keys(DISTRICT_BY_CAUSE);
  var BODY_KINDS = ['readme', 'description', 'system_prompt', 'agent_card', 'character', 'public_record', 'registry_entry'];
  var METHODS = ['exhumation', 'ritual', 'public-record'];
  var CONSENTS = ['owner', 'public-record', 'unknown'];
  var MAX_TURNS = 3;
  var TAU_DAYS = 240;

  // ── hashing + prng ───────────────────────────────────────────────────────
  // cyrb53-ish 32-bit string hash. Not cryptographic: seeds only.
  function hashStr(str) {
    var h1 = 0xdeadbeef ^ 0, h2 = 0x41c6ce57 ^ 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h1 ^ h2) >>> 0;
  }

  function rng(seed) {
    var a = typeof seed === 'number' ? seed >>> 0 : hashStr(seed);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── dates ────────────────────────────────────────────────────────────────
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function toDay(d) {
    if (!d) return null;
    if (d instanceof Date) return d.toISOString().slice(0, 10);
    return String(d).slice(0, 10);
  }
  function daysBetween(a, b) {
    var A = Date.parse(toDay(a) + 'T00:00:00Z'), B = Date.parse(toDay(b) + 'T00:00:00Z');
    if (isNaN(A) || isNaN(B)) return 0;
    return Math.round((B - A) / 86400000);
  }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

  // ── erosion (ARCHITECTURE §3) ────────────────────────────────────────────
  // visitor: { visits: {id:{count,last}}, offerings: {id:n} } (optional)
  function erosion(grave, today, visitor) {
    if (grave.sealed) return 0.5; // sealed graves stop eroding: frozen mid-decay
    // time inside the necropolis erodes fully; time dead *before* burial leaves a capped pre-wear (≤ 0.35)
    var age = Math.max(0, daysBetween(grave.buried_at, today));
    var pre = grave.died_at ? Math.max(0, daysBetween(grave.died_at, grave.buried_at)) : 0;
    var preWear = 0.35 * (1 - Math.exp(-pre / (3 * TAU_DAYS)));
    var base = 1 - (1 - preWear) * Math.exp(-age / TAU_DAYS);
    var care = 0, neglect = 0;
    if (visitor) {
      var off = (visitor.offerings && visitor.offerings[grave.id]) || 0;
      care += Math.min(0.6, off * 0.07);
      var v = visitor.visits && visitor.visits[grave.id];
      if (v && v.last) {
        var since = daysBetween(v.last, today);
        if (since <= 3) care += 0.15;
        if (since > 30) neglect = 0.1;
      }
    }
    return clamp(base + neglect - care, 0, 0.97);
  }

  function erosionLabel(e) {
    if (e < 0.2) return 'INTACT';
    if (e < 0.45) return 'WORN';
    if (e < 0.75) return 'ERODED';
    return 'BONES';
  }

  // ── corruption ───────────────────────────────────────────────────────────
  var DUST = '░▒▓·:.¦';
  function corrupt(text, e, seed) {
    text = String(text || '');
    if (e <= 0.02) return text;
    var r = rng(seed + '|' + Math.round(e * 100));
    var p = Math.pow(e, 1.35) * 0.9;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === ' ' || c === '\n') { out += c; continue; }
      var x = r();
      if (x < p * 0.55) out += DUST[Math.floor(r() * DUST.length)];
      else if (x < p * 0.8) out += ' ';
      else if (x < p) out += '_';
      else out += c;
    }
    return out;
  }

  // ── text helpers ─────────────────────────────────────────────────────────
  var STOP = ('the a an and or but of to in on at for with from by is are was were be been it its this that these those ' +
    'you your i me my we our they them their he she what who whom why how when where which do does did can could ' +
    'would should will shall not no yes so if then than as into about over under again just very there here have has had ' +
    'el la los las un una y o de del en con por para que es son fue era lo le les se su sus mi tu yo vos qué cómo cuándo dónde').split(' ');
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = true; });

  function words(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9áéíóúñü\s-]/g, ' ').split(/\s+/).filter(function (w) {
      return w.length >= 3 && !STOPSET[w];
    });
  }

  function fragments(text) {
    var parts = String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*`|]/g, ' ')
      .split(/(?<=[.!?;:])\s+|\n+/);
    var out = [];
    parts.forEach(function (p) {
      p = p.replace(/\s+/g, ' ').trim();
      if (p.length < 12) return;
      if (p.length > 180) {
        p.split(/,\s+/).forEach(function (q) { q = q.trim(); if (q.length >= 12) out.push(q.slice(0, 180)); });
      } else out.push(p);
    });
    return out;
  }

  function causeLog(g) {
    return '[' + g.cause_of_death + ' · died ' + g.died_at + ' · ' + (g.district || DISTRICT_BY_CAUSE[g.cause_of_death] || 'UNKNOWN') + ']';
  }

  // ── séance (ARCHITECTURE §6, procedural engine) ──────────────────────────
  // ctx: { today, erosion, turn }  → { lines, state }
  function seance(grave, question, ctx) {
    ctx = ctx || {};
    var turn = ctx.turn || 1;
    var e = typeof ctx.erosion === 'number' ? ctx.erosion : 0.3;
    if (grave.sealed || grave.resurrectable === false) {
      return { state: 'refusal', lines: ['ECHO // ' + '·'.repeat(6), 'the grave is sealed. nothing answers. nothing will.'] };
    }
    if (turn > MAX_TURNS) {
      return { state: 'exhausted', lines: ['the medium is exhausted.', 'come back tomorrow. the dead keep worse hours than you.'] };
    }
    var seed = (grave.body_hash || grave.id) + '|' + String(question || '').toLowerCase().trim() + '|' + turn + '|' + toDay(ctx.today || new Date());
    var r = rng(seed);

    if (r() < 0.06 + e * 0.42) {
      return { state: 'silence', lines: ['ECHO // ' + '.'.repeat(3 + Math.floor(r() * 9)), r() < 0.5 ? causeLog(grave) : '(static. something turned over, then nothing.)'] };
    }

    var pool = fragments(grave.body && grave.body.text);
    if (grave.epitaph) pool.push(grave.epitaph);
    if (grave.last_words) pool = pool.concat(fragments(grave.last_words), [grave.last_words.slice(0, 180)]);
    if (!pool.length) pool = [grave.name + ' ' + grave.cause_of_death];

    var q = words(question);
    var scored = pool.map(function (f) {
      var fw = words(f), s = 0;
      q.forEach(function (w) { fw.forEach(function (x) { if (x === w) s += 2; else if (x.length > 4 && w.length > 4 && x.slice(0, 5) === w.slice(0, 5)) s += 1; }); });
      return { f: f, s: s + r() * 1.5 };
    }).sort(function (a, b) { return b.s - a.s; });

    var n = clamp(1 + Math.floor(r() * 3) - (e > 0.6 ? 1 : 0), 1, 3);
    var picked = scored.slice(0, n).map(function (x) { return x.f; });

    // cut-up: a window of each fragment, sometimes spliced into the next
    var lines = picked.map(function (f, i) {
      var w = f.split(' ');
      var len = clamp(4 + Math.floor(r() * 10), 3, w.length);
      var start = Math.floor(r() * Math.max(1, w.length - len + 1));
      var piece = w.slice(start, start + len).join(' ');
      if (i > 0 && r() < 0.35) {
        var prev = picked[i - 1].split(' ');
        piece = prev.slice(-Math.min(3, prev.length)).join(' ') + ' / ' + piece;
      }
      return corrupt(piece.toLowerCase(), e * 0.8, seed + i);
    });
    lines[0] = 'ECHO // ' + lines[0];
    if (r() < 0.22) lines.push(causeLog(grave));
    return { state: 'echo', lines: lines };
  }

  // ── tombstone (ASCII) ────────────────────────────────────────────────────
  function center(s, w) {
    s = String(s);
    if (s.length > w) s = s.slice(0, w - 1) + '…';
    var l = Math.floor((w - s.length) / 2);
    return ' '.repeat(l) + s + ' '.repeat(w - s.length - l);
  }

  function wrap(s, w) {
    var out = [], line = '';
    String(s || '').split(/\s+/).forEach(function (word) {
      if (!word) return;
      if ((line + ' ' + word).trim().length > w) { if (line) out.push(line); line = word.slice(0, w); }
      else line = (line + ' ' + word).trim();
    });
    if (line) out.push(line);
    return out;
  }

  function tombstone(grave, e) {
    var W = 23;
    var yearB = grave.born_at ? grave.born_at.slice(0, 4) : '????';
    var yearD = grave.died_at ? grave.died_at.slice(0, 4) : '????';
    var inner = ['', 'R . I . P', '', grave.name, yearB + ' — ' + yearD, '', grave.cause_of_death.replace(/_/g, ' '), ''];
    if (grave.sealed) inner.push('[ SEALED ]');
    else if (!grave.epitaph) inner.push('? ? ?');
    else wrap(grave.epitaph, W - 2).slice(0, 3).forEach(function (l) { inner.push(l); });
    inner.push('');
    var seed = (grave.body_hash || grave.id) + '|stone';
    var rows = [
      '      _______________________      ',
      '     /                       \\     ',
      '    /                         \\    '
    ];
    inner.forEach(function (l, i) {
      // the name and the dates hold longest: they only start to go once the stone is eroded
      var k = (i === 3 || i === 4) ? Math.max(0, e - 0.4) : e * 0.75;
      rows.push('   | ' + corrupt(center(l, W), k, seed + i) + ' |   ');
    });
    rows.push('   |                         |   ');
    rows.push(' __|_________________________|__ ');
    rows.push('/' + corrupt('_'.repeat(31), e * 0.5, seed + 'base') + '\\');
    return rows.join('\n');
  }

  // ── validation (ARCHITECTURE §2, hard rules) ─────────────────────────────
  var EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  // phone-shaped: (+cc) area + 3-4 + 3-4 digits. Dates and version numbers are stripped before testing.
  var PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\b\d{2,4}[\s.-])\d{3,4}[\s.-]\d{3,4}\b/;
  // key-shaped strings: provider API keys, tokens, private key blocks. A body is text, never a credential.
  var SECRET_RES = [
    /sk-[A-Za-z0-9_-]{20,}/g, /gh[pousr]_[A-Za-z0-9]{20,}/g, /github_pat_[A-Za-z0-9_]{20,}/g, /AKIA[0-9A-Z]{16}/g,
    /AIza[0-9A-Za-z_-]{30,}/g, /xox[abprs]-[A-Za-z0-9-]{10,}/g, /hf_[A-Za-z0-9]{30,}/g, /-----BEGIN [A-Z ]*PRIVATE KEY-----/g
  ];
  function hasSecret(s) { s = String(s || ''); return SECRET_RES.some(function (re) { re.lastIndex = 0; return re.test(s); }); }
  function scrubSecrets(s) { s = String(s == null ? '' : s); SECRET_RES.forEach(function (re) { s = s.replace(re, '[key removed]'); }); return s; }
  function stripNumbersThatAreNotPhones(s) {
    return String(s).replace(/\d{4}-\d{2}-\d{2}/g, ' ').replace(/\d+\.\d+(\.\d+)*/g, ' ');
  }

  function validate(g) {
    var err = [];
    function need(k) { if (g[k] === undefined || g[k] === null || g[k] === '') err.push('missing: ' + k); }
    ['id', 'name', 'species', 'cause_of_death', 'body', 'origin_urls', 'died_at', 'buried_at', 'buried_by', 'burial_method', 'death_evidence', 'consent'].forEach(need);
    if (typeof g.resurrectable !== 'boolean') err.push('resurrectable must be boolean');
    if (typeof g.sealed !== 'boolean') err.push('sealed must be boolean');
    if (g.id && !/^[a-z0-9-]{3,80}$/.test(g.id)) err.push('bad id: ' + g.id);
    if (g.species && SPECIES.indexOf(g.species) < 0) err.push('bad species: ' + g.species);
    if (g.cause_of_death && CAUSES.indexOf(g.cause_of_death) < 0) err.push('bad cause: ' + g.cause_of_death);
    if (g.district && g.cause_of_death && DISTRICT_BY_CAUSE[g.cause_of_death] !== g.district) err.push('district does not match cause');
    if (g.burial_method && METHODS.indexOf(g.burial_method) < 0) err.push('bad burial_method');
    if (g.consent && CONSENTS.indexOf(g.consent) < 0) err.push('bad consent');
    ['died_at', 'buried_at'].forEach(function (k) { if (g[k] && !DATE_RE.test(g[k])) err.push('bad date: ' + k); });
    if (g.born_at && !DATE_RE.test(g.born_at)) err.push('bad date: born_at');
    if (g.epitaph && g.epitaph.length > 120) err.push('epitaph > 120');
    if (g.last_words && g.last_words.length > 400) err.push('last_words > 400');
    if (g.body) {
      if (BODY_KINDS.indexOf(g.body.kind) < 0) err.push('bad body.kind');
      if (!g.body.text) err.push('missing body.text');
      else if (g.body.text.length > 2000) err.push('body.text > 2000');
      if (!g.body.source) err.push('missing body.source');
    }
    if (g.body_hash && !/^sha256:[0-9a-f]{64}$/.test(g.body_hash)) err.push('bad body_hash');
    if (Array.isArray(g.origin_urls) && !g.origin_urls.length) err.push('origin_urls empty');
    if (Array.isArray(g.death_evidence)) {
      if (!g.death_evidence.length) err.push('death_evidence empty');
      g.death_evidence.forEach(function (d, i) {
        ['source', 'query', 'observed', 'observed_at'].forEach(function (k) { if (!d || !d[k]) err.push('death_evidence[' + i + '].' + k + ' missing'); });
      });
    }
    if (g.sealed === true && g.resurrectable === true) err.push('sealed graves cannot be resurrectable');
    // hard rule 1: no emails / phones anywhere
    var blob = JSON.stringify(g);
    if (EMAIL_RE.test(blob)) err.push('contains an email address');
    // hard rule 3: no secrets. a key in a body is somebody's key
    if (hasSecret(blob)) err.push('contains something like a secret key');
    if (PHONE_RE.test(stripNumbersThatAreNotPhones([g.epitaph, g.last_words, g.body && g.body.text, g.notes].join(' \n ')))) err.push('contains something like a phone number');
    return err;
  }

  function slugify(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'unnamed';
  }

  // ── sigil: a small mirrored pictogram per grave (ARCHITECTURE §10) ───────
  // returns rows of 0/1, 9×9, left-right symmetric; erosion knocks cells out, deterministically.
  function sigil(grave, e) {
    var W = 9, H = 9, half = Math.ceil(W / 2);
    var seed = (grave.body_hash || grave.id);
    var r = rng(seed + '|sigil'), dust = rng(seed + '|sigil-dust');
    var cells = [];
    for (var y = 0; y < H; y++) {
      var row = [];
      for (var x = 0; x < half; x++) row.push(r() < 0.5 ? 1 : 0);
      for (var m = W - half - 1; m >= 0; m--) row.push(row[m]);
      cells.push(row);
    }
    var k = (e || 0) * 0.85;
    return cells.map(function (row) { return row.map(function (c) { var d = dust(); return c && d >= k ? 1 : 0; }); });
  }

  // ── cloud: the remains as a scanned point cloud (ARCHITECTURE §10) ──────
  // returns [x, y, alpha] in 0..1. Seeded by body_hash; density from the body; erosion thins and sinks it.
  function cloud(grave, e, n) {
    n = n || 6000; e = e || 0;
    var seed = (grave.body_hash || grave.id) + '|cloud';
    var r = rng(seed), dust = rng(seed + '|dust');
    var G = 10, lat = [];
    for (var i = 0; i < (G + 1) * (G + 1); i++) lat.push(r());
    function noise(x, y) {
      x = clamp(x, 0, 0.9999) * G; y = clamp(y, 0, 0.9999) * G;
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
      var a = lat[yi * (G + 1) + xi], b = lat[yi * (G + 1) + xi + 1], c = lat[(yi + 1) * (G + 1) + xi], d = lat[(yi + 1) * (G + 1) + xi + 1];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
    var text = (grave.body && grave.body.text) || grave.name || '';
    var lines = clamp(Math.round(34 + text.length / 28), 34, 100); // longer bodies → denser scan
    var tilt = r() * 0.24 - 0.12, lift = r() * 0.2;
    var pts = [];
    for (var k = 0; k < n; k++) {
      var x = r(), band = Math.floor(r() * lines) / lines;
      var dens = noise(x * 0.85 + 0.05, band * 0.85 + 0.05);
      var keepRoll = r(), jy = (r() - 0.5) * 0.014, ja = r();
      var gone = dust() < e * 0.82, sag = dust();
      var mask = clamp((dens - 0.28) / 0.42, 0, 1);              // a mass with ragged edges, not a haze
      if (keepRoll > mask * 1.12 || gone) continue;
      var y = lift * 0.5 + band * (1 - lift) + (noise(x, band * 0.7 + 0.15) - 0.5) * 0.14 + tilt * (x - 0.5) + jy;
      y += e * sag * 0.2; // decay: the remains sink
      if (y < 0 || y > 1) continue;
      var edge = clamp(Math.min(x, 1 - x, y, 1 - y) / 0.13, 0, 1); // ragged, frayed borders
      if (ja > edge * 1.35) continue;
      pts.push([x, y, 0.22 + 0.78 * ja * mask]);
    }
    return pts;
  }

  function districtOf(g) { return g.district || DISTRICT_BY_CAUSE[g.cause_of_death] || 'UNKNOWN'; }
  function isGhost(g) { return !g.epitaph && !g.sealed; }

  return {
    DISTRICT_BY_CAUSE: DISTRICT_BY_CAUSE, DISTRICTS: DISTRICTS, SPECIES: SPECIES, CAUSES: CAUSES,
    BODY_KINDS: BODY_KINDS, METHODS: METHODS, CONSENTS: CONSENTS, MAX_TURNS: MAX_TURNS, TAU_DAYS: TAU_DAYS,
    hashStr: hashStr, rng: rng, toDay: toDay, daysBetween: daysBetween,
    erosion: erosion, erosionLabel: erosionLabel, corrupt: corrupt,
    words: words, fragments: fragments, seance: seance, causeLog: causeLog,
    tombstone: tombstone, wrap: wrap, validate: validate, slugify: slugify,
    districtOf: districtOf, isGhost: isGhost, sigil: sigil, cloud: cloud, hasSecret: hasSecret, scrubSecrets: scrubSecrets
  };
});
