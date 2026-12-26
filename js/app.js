/* NECROPOLIS.AGT v0.3 — app.js (interface). Logic lives in core.js. Contract: docs/ARCHITECTURE.md.
 * Archival index: a ledger of the dead, a preview column with each agent's remains as a point cloud.
 * Every string from data or from a visitor goes through esc() before touching innerHTML.
 */
(function () {
  'use strict';
  var C = window.NecroCore;
  var CFG = window.NECROPOLIS_CONFIG || { registry: {}, seance: { engine: 'procedural' }, haunting: {} };
  var DATA = window.NECROPOLIS_GRAVES || { graves: [] };
  // the visitor's local day, not UTC: a grave is visited "today" where the visitor stands
  var TODAY = (function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(new Date());
  var KEY = 'necropolis.agt.v1';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var view = $('#view');

  // ── visitor memory (ARCHITECTURE §8) ────────────────────────────────────
  var STORAGE_OK = true;
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { STORAGE_OK = false; return {}; } }
  var S = load();
  function normalize() {
    ['visits', 'offerings', 'offered', 'epitaphs', 'seances'].forEach(function (k) { if (!S[k] || typeof S[k] !== 'object') S[k] = {}; });
    if (!Array.isArray(S.plot)) S.plot = [];
  }
  normalize();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { STORAGE_OK = false; } }

  // ── helpers ─────────────────────────────────────────────────────────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : null; }
  function all() { return DATA.graves.concat(S.plot.map(function (g) { return Object.assign({ _mine: true }, g); })); }
  function byId(id) { return all().find(function (g) { return g.id === id; }); }
  function find(q) {
    q = String(q || '').toLowerCase().trim();
    if (!q) return null;
    return byId(q) || all().find(function (g) { return g.name.toLowerCase() === q; }) ||
      all().find(function (g) { return g.id.indexOf(q) >= 0 || g.name.toLowerCase().indexOf(q) >= 0; });
  }
  function epitaphOf(g) { return g.epitaph || S.epitaphs[g.id] || null; }
  function isGhost(g) { return !g.sealed && !epitaphOf(g); }
  function ero(g) { return C.erosion(g, TODAY, S); }
  function year(d) { return d ? String(d).slice(0, 4) : '????'; }
  function human(s) { return String(s || '').replace(/[_-]/g, ' '); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mark(g) { return (g._mine || g.burial_method === 'ritual') ? '◩' : g.burial_method === 'public-record' ? '■' : '□'; }
  function stateDot(g) { return g.sealed ? '⊘' : isGhost(g) ? '○' : '●'; }
  function origin(g) {
    if (g.burial_method === 'public-record') return 'public record';
    if (g.burial_method === 'ritual' || g._mine) return g.buried_by || 'a mourner';
    var p = g.id.split('-')[0];
    return { gh: 'github', mcp: 'mcp registry', hf: 'hugging face' }[p] || 'exhumed';
  }
  function sha256(text) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return 'sha256:' + Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }).catch(function () { return null; });
  }
  function download(name, obj) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  // GitHub issue forms prefill fields by their `id` as query params.
  function issueURL(template, title, fields) {
    if (!CFG.registry || !CFG.registry.repo) return null;
    var p = new URLSearchParams({ template: template, title: title });
    Object.keys(fields || {}).forEach(function (k) { if (fields[k] != null && fields[k] !== '') p.set(k, String(fields[k]).slice(0, 1500)); });
    return 'https://github.com/' + CFG.registry.repo + '/issues/new?' + p.toString();
  }

  // ── drawing: sigil + cloud (ARCHITECTURE §10) ──────────────────────────
  function sigilSVG(g, e, px) {
    var cells = C.sigil(g, e), n = cells.length, s = px || 2, out = '';
    cells.forEach(function (row, y) { row.forEach(function (c, x) { if (c) out += '<rect x="' + x * s + '" y="' + y * s + '" width="' + s + '" height="' + s + '"/>'; }); });
    return '<svg class="sigil" width="' + n * s + '" height="' + n * s + '" viewBox="0 0 ' + n * s + ' ' + n * s + '" aria-hidden="true">' + out + '</svg>';
  }
  // the remains take the accent of the stylesheet (--accent), so the palette lives in one place
  var ACC = (function () {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().replace('#', '');
    if (v.length === 3) v = v.replace(/./g, '$&$&');
    var n = parseInt(v, 16);
    return /^[0-9a-f]{6}$/i.test(v) ? [n >> 16 & 255, n >> 8 & 255, n & 255] : [66, 59, 33];
  })();
  var cloudCache = {};
  function cloudPts(g, e) {
    var k = g.id + '|' + e.toFixed(2);
    if (!cloudCache[k]) cloudCache[k] = C.cloud(g, e, 22000);
    return cloudCache[k];
  }
  function drawCloud(canvas, g, e, opt) {
    if (!canvas || !g) return;
    opt = opt || {};
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = canvas.clientWidth || 300, h = canvas.clientHeight || 320;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var pts = cloudPts(g, e), j = opt.jitter || 0, rnd = j ? C.rng(g.id + '|' + Date.now()) : null;
    var sw = w > 260 ? 2.1 : 1.6, sh = w > 260 ? 1.05 : 0.9; // horizontal streaks, like a lidar scan
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], x = p[0] * w, y = p[1] * h;
      if (j) { x += (rnd() - 0.5) * j * w * 0.06; y += (rnd() - 0.5) * j * h * 0.04; }
      ctx.fillStyle = 'rgba(' + ACC[0] + ',' + ACC[1] + ',' + ACC[2] + ',' + p[2].toFixed(3) + ')';
      ctx.fillRect(x, y, sw, sh);
    }
  }

  // ── instruments (ARCHITECTURE §11): every cloud sits in a measured frame ──
  function scanHTML(id, label) {
    return '<div class="scan"><canvas class="cloud"' + (id ? ' id="' + id + '"' : '') + (label ? ' aria-label="' + esc(label) + '"' : '') + '></canvas>' +
      '<span class="ax ax-y">scan line</span><span class="ax ax-x">width of the body</span></div>';
  }
  // erosion on its four-class scale, with the grave's own mark
  function gaugeHTML(e) {
    var w = 200, x = function (v) { return (v / 0.97 * w).toFixed(1); }, o = '<line x1="0" y1="9" x2="' + w + '" y2="9" class="ln"/>';
    [0, 0.2, 0.45, 0.75, 0.97].forEach(function (b) { o += '<line x1="' + x(b) + '" y1="5" x2="' + x(b) + '" y2="13" class="ln"/>'; });
    [[0.1, 'intact'], [0.325, 'worn'], [0.6, 'eroded'], [0.86, 'bones']].forEach(function (l) { o += '<text x="' + x(l[0]) + '" y="24" text-anchor="middle" class="tm' + (C.erosionLabel(e).toLowerCase() === l[1] ? ' on' : '') + '">' + l[1] + '</text>'; });
    o += '<rect x="0" y="7.5" width="' + x(Math.min(e, 0.97)) + '" height="3" class="fa"/><path d="M' + x(Math.min(e, 0.97)) + ' 8.5l-3.5 -6h7z" class="fa"/>';
    return '<svg class="gauge" viewBox="-4 0 208 28" role="img" aria-label="erosion ' + e.toFixed(2) + '">' + o + '</svg>';
  }
  // the body as a signal: one sample per character; what erosion took reads as a flat line
  function traceHTML(g, e) {
    var t = C.corrupt(String(g.body && g.body.text || g.name).replace(/\s+/g, ' ').slice(0, 132), e, (g.body_hash || g.id) + '|trace'), d = '';
    for (var i = 0; i < t.length; i++) {
      var amp = /[A-Za-z0-9]/.test(t[i]) ? ((t.charCodeAt(i) % 13) - 6) * 1.25 : 0;
      d += (i ? 'L' : 'M') + (i * 1.5).toFixed(1) + ' ' + (10 + (i % 2 ? amp : -amp)).toFixed(1);
    }
    return '<svg class="trace" viewBox="0 0 200 20" preserveAspectRatio="none" role="img" aria-label="trace of the body"><path d="' + d + '" class="ln"/></svg>';
  }
  // the next two years of this grave: the real erosion function, run forward
  function forecastHTML(g) {
    var W = 260, H = 96, x0 = 22, y0 = 6, w = 228, h = 66, D = 720, e0 = ero(g), d = '', dn = '';
    function at(days, visitor) { return C.erosion(g, new Date(Date.parse(TODAY + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10), visitor); }
    for (var k = 0; k <= D; k += 12) {
      d += (k ? 'L' : 'M') + (x0 + k / D * w).toFixed(1) + ' ' + (y0 + (1 - at(k, S)) * h).toFixed(1);
      dn += (k ? 'L' : 'M') + (x0 + k / D * w).toFixed(1) + ' ' + (y0 + (1 - at(k, null)) * h).toFixed(1);
    }
    var o = '<path d="M' + x0 + ' ' + y0 + 'v' + h + 'h' + w + '" class="ln"/>';
    [0.2, 0.45, 0.75].forEach(function (b) { o += '<line x1="' + x0 + '" y1="' + (y0 + (1 - b) * h).toFixed(1) + '" x2="' + (x0 + w) + '" y2="' + (y0 + (1 - b) * h).toFixed(1) + '" class="hair"/>'; });
    [0, 240, 480, 720].forEach(function (t) { o += '<line x1="' + (x0 + t / D * w) + '" y1="' + (y0 + h) + '" x2="' + (x0 + t / D * w) + '" y2="' + (y0 + h + 4) + '" class="ln"/><text x="' + (x0 + t / D * w) + '" y="' + (y0 + h + 15) + '" text-anchor="' + (t === D ? 'end' : t ? 'middle' : 'start') + '" class="tm">' + (t ? '+' + t + ' d' : 'today') + '</text>'; });
    o += '<text x="' + (x0 - 4) + '" y="' + (y0 + 4) + '" text-anchor="end" class="tm">1</text><text x="' + (x0 - 4) + '" y="' + (y0 + h + 2) + '" text-anchor="end" class="tm">0</text>';
    o += '<path d="' + dn + '" class="dash"/><path d="' + d + '" class="lna"/><circle cx="' + x0 + '" cy="' + (y0 + (1 - e0) * h).toFixed(1) + '" r="2.6" class="fa"/>';
    return '<svg class="forecast" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="decay forecast for the next two years">' + o + '</svg>';
  }

  // ── log line (the terminal, folded into the ledger) ────────────────────
  var logline = $('#logline'), history = $('#history');
  function say(text, cls) {
    logline.textContent = text;
    logline.className = 'line' + (cls ? ' ' + cls : '');
    var d = document.createElement('div');
    d.className = cls || ''; d.textContent = '[' + new Date().toTimeString().slice(0, 8) + '] ' + text;
    history.appendChild(d);
    while (history.children.length > 200) history.removeChild(history.firstChild);
    history.scrollTop = history.scrollHeight;
  }
  $('#log-toggle').addEventListener('click', function () {
    var on = history.classList.toggle('on');
    this.setAttribute('aria-expanded', on ? 'true' : 'false');
  });

  function colophon() {
    var g = all();
    return '<div class="colophon"><span>deep web gallery · #uhp · necropolis.agt ' + esc(CFG.version) + '</span>' +
      '<span>' + g.length + ' graves · ' + g.filter(isGhost).length + ' ghosts · registry ' + (CFG.registry && CFG.registry.repo ? 'open' : 'offline') + ' · séance ' + ((CFG.seance && CFG.seance.engine === 'llm' && CFG.seance.endpoint) ? 'llm' : 'procedural') + '</span>' +
      '<span>data built ' + esc(String(DATA.generated_at || '—').slice(0, 10)) + ' · software is an active and living form of social critique</span></div>';
  }

  // ── the index (shared by map and plot) ─────────────────────────────────
  var COLS = [
    { k: 'state', label: 'state', cls: '' },
    { k: null, label: '', cls: 'nosort' },
    { k: 'name', label: 'name', cls: '' },
    { k: 'origin', label: 'buried by / origin', cls: 'th-origin' },
    { k: 'cause', label: 'cause of death', cls: 'th-cause' },
    { k: 'species', label: 'species', cls: 'th-species' },
    { k: 'died', label: 'died', cls: '' }
  ];
  function sortVal(g, k) {
    if (k === 'state') return (g.sealed ? 2 : isGhost(g) ? 1 : 0) + g.name.toLowerCase();
    if (k === 'name') return g.name.toLowerCase();
    if (k === 'origin') return origin(g);
    if (k === 'cause') return g.cause_of_death;
    if (k === 'species') return g.species;
    if (k === 'died') return g.died_at || '';
    return '';
  }

  function rowHTML(g, open) {
    var e = ero(g);
    var cls = 'row' + (open ? ' open' : '') + (isGhost(g) ? ' ghost' : '') + (g.sealed ? ' sealed' : '');
    return '<div class="' + cls + '" role="row" tabindex="-1" data-id="' + esc(g.id) + '">' +
      '<div class="c c-state" title="' + (g.sealed ? 'sealed' : isGhost(g) ? 'ghost' : 'at rest') + '"><span class="dot">' + stateDot(g) + '</span></div>' +
      '<div class="c c-sig">' + sigilSVG(g, e, 2) + '</div>' +
      '<div class="c c-name"><span class="nm">' + esc(g.name) + '</span><a class="go" href="#/grave/' + encodeURIComponent(g.id) + '" aria-label="open grave of ' + esc(g.name) + '">→</a></div>' +
      '<div class="c c-origin"><span class="mk">' + mark(g) + '</span>' + esc(origin(g)) + '</div>' +
      '<div class="c c-cause">' + esc(human(g.cause_of_death)) + '</div>' +
      '<div class="c c-species">' + esc(human(g.species)) + '</div>' +
      '<div class="c c-died">' + esc(year(g.died_at)) + '</div>' +
      (open ? '<div class="row-cloud"><canvas></canvas><div class="cap">' + capHTML(g) + '</div></div>' : '') +
      '</div>';
  }

  function capHTML(g) {
    var e = ero(g), ep = epitaphOf(g);
    return '<span class="nm">' + esc(g.name) + '</span>' +
      '<span>' + C.districtOf(g).toLowerCase() + ' · ' + C.erosionLabel(e).toLowerCase() + ' (' + e.toFixed(2) + ') · ' + esc(g.body.kind.replace(/_/g, ' ')) + '</span>' +
      (ep ? '<span class="ep">“' + esc(ep) + '”</span>' : g.sealed ? '<span class="ep">sealed.</span>' : '<span class="ep muted">no epitaph. it haunts.</span>') +
      '<span class="readout">scan · ' + Math.max(34, Math.min(100, Math.round(34 + g.body.text.length / 28))) + ' lines · ' + cloudPts(g, e).length + ' points' + (g.body_hash ? ' · ' + esc(g.body_hash.replace('sha256:', '').slice(0, 8)) : '') + '</span>' +
      '<span class="inst"><span class="corner">erosion</span>' + gaugeHTML(e) + '</span>' +
      '<span class="inst"><span class="corner">trace · ' + Math.min(132, g.body.text.length) + ' samples</span>' + traceHTML(g, e) + '</span>';
  }

  // Renders a ledger + preview into `host`. opts: { list, groups, sortable, selected }
  function Index(host, opts) {
    var self = { sort: opts.sort || null, dir: 1, selected: opts.selected || null };
    function ordered() {
      var list = opts.list().slice();
      if (self.sort) {
        list.sort(function (a, b) { var x = sortVal(a, self.sort), y = sortVal(b, self.sort); return (x < y ? -1 : x > y ? 1 : 0) * self.dir; });
        return [{ rows: list }];
      }
      if (!opts.groups) return [{ rows: list }];
      return C.DISTRICTS.map(function (d) {
        return { d: d, rows: list.filter(function (g) { return C.districtOf(g) === d.id; }).sort(function (a, b) { return (b.died_at || '').localeCompare(a.died_at || ''); }) };
      }).filter(function (x) { return x.rows.length; });
    }
    function render() {
      var groups = ordered(), flat = [];
      groups.forEach(function (gr) { flat = flat.concat(gr.rows); });
      if (self.selected && !flat.some(function (g) { return g.id === self.selected; })) self.selected = null;
      if (!self.selected && flat.length && opts.autoselect !== false) self.selected = flat[0].id;
      var th = COLS.map(function (c) {
        var sorted = c.k && self.sort === c.k;
        return '<button class="th ' + c.cls + (c.k ? '' : ' nosort') + '"' + (c.k ? ' data-sort="' + c.k + '"' : ' tabindex="-1"') +
          (sorted ? ' aria-sort="' + (self.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + esc(c.label) + '</button>';
      }).join('');
      var body = '';
      groups.forEach(function (gr) {
        if (gr.d) body += '<div class="group"><b>' + gr.d.id + '</b><i>' + esc(gr.d.line) + '</i><span class="census" aria-hidden="true">' + gr.rows.map(function (g) { return stateDot(g); }).join('') + '</span><span class="n">' + pad(gr.rows.length) + '</span></div>';
        body += gr.rows.map(function (g) { return rowHTML(g, g.id === self.selected); }).join('');
      });
      if (!flat.length) body = '<div class="empty">' + esc(opts.empty || 'no grave answers to that.') + '</div>';
      host.innerHTML = '<div class="index"><div class="ledger" role="table" aria-label="grave index"><div class="th-row" role="row">' + th + '</div>' + body + '</div>' +
        '<aside class="preview-col"><div class="preview-th">preview</div><div class="preview" aria-live="polite">' + scanHTML('pv-canvas') + '<div class="cap" id="pv-cap"></div></div></aside></div>';
      bind();
      preview(self.selected && byId(self.selected));
      var open = $('.row.open .row-cloud canvas', host);
      if (open) drawCloud(open, byId(self.selected), ero(byId(self.selected)));
    }
    function preview(g) {
      var cv = $('#pv-canvas', host), cap = $('#pv-cap', host);
      if (!g) { if (cap) cap.innerHTML = ''; if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); return; }
      drawCloud(cv, g, ero(g));
      cap.innerHTML = capHTML(g);
    }
    function select(id, focus) {
      self.selected = id; render();
      var r = $('.row[data-id="' + cssId(id) + '"]', host);
      if (r && focus) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); }
    }
    function bind() {
      $$('.th[data-sort]', host).forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-sort');
          if (self.sort === k) { if (self.dir < 0) { self.sort = null; self.dir = 1; } else self.dir = -1; }
          else { self.sort = k; self.dir = 1; }
          render();
        });
      });
      $$('.row', host).forEach(function (r) {
        var id = r.getAttribute('data-id');
        r.addEventListener('mouseenter', function () { preview(byId(id)); });
        r.addEventListener('click', function (ev) {
          if (ev.target.closest('.go')) return;
          if (self.selected === id) { location.hash = '#/grave/' + encodeURIComponent(id); return; }
          select(id, true);
        });
      });
      var ledger = $('.ledger', host);
      ledger.addEventListener('mouseleave', function () { preview(self.selected && byId(self.selected)); });
      ledger.addEventListener('keydown', function (ev) {
        var rows = $$('.row', host).map(function (r) { return r.getAttribute('data-id'); });
        var i = rows.indexOf(self.selected);
        if (ev.key === 'ArrowDown' && i < rows.length - 1) { ev.preventDefault(); select(rows[i + 1], true); }
        if (ev.key === 'ArrowUp' && i > 0) { ev.preventDefault(); select(rows[i - 1], true); }
        if (ev.key === 'Enter' && self.selected) location.hash = '#/grave/' + encodeURIComponent(self.selected);
      });
    }
    self.render = render;
    return self;
  }
  function cssId(id) { return String(id).replace(/["\\]/g, '\\$&'); }

  // ── view: index ────────────────────────────────────────────────────────
  var filter = { q: '', district: null, ghosts: false };
  var mapIndex = null;
  function subIndex(how) {
    return '<div class="sub"><span class="corner">grave index</span><p class="tagline">✶ an index of software agents that fell out of use → exhumed from public registries, buried by the ones who ran them, or dead on the public record. where does an agent go when nobody calls it? does it die? can it come back? ✶ ' +
      '<a class="howlink' + (how ? ' on' : '') + '" href="' + (how ? '#/' : '#/how') + '"' + (how ? ' aria-current="page"' : '') + '>how it works</a></p><span class="pg">/ ' + (how ? '00' : '01') + '</span></div>';
  }
  // ── view: how it works (unfolds where the table is; × folds it back) ───
  function viewHow() {
    var ctx = { all: all, byId: byId, isGhost: isGhost, ero: ero, today: TODAY, cfg: CFG, accent: ACC };
    view.innerHTML = subIndex(true) + '<div class="how" id="how">' + window.NecroHow.render(ctx) + '</div>' + colophon();
    window.NecroHow.hero($('#how-hero'), ctx);
    say('how it works · 7 plates · esc or × returns to the index');
  }
  function viewIndex() {
    var g = all();
    view.innerHTML = subIndex(false) +
      '<div class="filters" role="toolbar" aria-label="filters">' +
      '<button data-d=""' + (!filter.district && !filter.ghosts ? ' class="on"' : '') + '>all · ' + g.length + '</button>' +
      '<button data-g' + (filter.ghosts ? ' class="on"' : '') + '>ghosts · ' + g.filter(isGhost).length + '</button>' +
      C.DISTRICTS.map(function (d) {
        var n = g.filter(function (x) { return C.districtOf(x) === d.id; }).length;
        return n ? '<button data-d="' + d.id + '"' + (filter.district === d.id ? ' class="on"' : '') + '>' + d.id.toLowerCase() + ' · ' + n + '</button>' : '';
      }).join('') +
      '<label class="search"><span class="muted">search</span><input id="q" type="search" value="' + esc(filter.q) + '" placeholder="name, species, cause, epitaph" aria-label="search graves"></label></div>' +
      '<div id="ix"></div>' + colophon();
    mapIndex = Index($('#ix'), {
      groups: true,
      selected: mapIndex && mapIndex.selected,
      list: function () {
        var q = filter.q.toLowerCase();
        return all().filter(function (x) {
          if (filter.ghosts && !isGhost(x)) return false;
          if (filter.district && C.districtOf(x) !== filter.district) return false;
          if (q && (x.name + ' ' + x.id + ' ' + x.species + ' ' + x.cause_of_death + ' ' + (epitaphOf(x) || '')).toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
      }
    });
    mapIndex.render();
    $$('.filters [data-d]').forEach(function (b) { b.addEventListener('click', function () { filter.district = b.getAttribute('data-d') || null; filter.ghosts = false; viewIndex(); }); });
    $('.filters [data-g]').addEventListener('click', function () { filter.ghosts = !filter.ghosts; filter.district = null; viewIndex(); });
    var q = $('#q');
    q.addEventListener('input', function () { filter.q = q.value; mapIndex.render(); });
  }

  // ── view: grave ────────────────────────────────────────────────────────
  function viewGrave(id) {
    var g = byId(id);
    if (!g) { view.innerHTML = notFound(); return; }
    var v = S.visits[g.id] || { count: 0, last: null }, first = !v.count;
    S.visits[g.id] = { count: v.count + 1, last: TODAY };
    save();
    var e = ero(g), ghost = isGhost(g), ep = epitaphOf(g);
    var seed = (g.body_hash || g.id) + '|' + TODAY;
    var offeredToday = S.offered[g.id] === TODAY, offerings = S.offerings[g.id] || 0;
    var exhumeURL = issueURL('exhumation-request.yml', '[exhumation] ' + g.id, { grave_id: g.id });
    var epURL = (!g.epitaph && S.epitaphs[g.id]) ? issueURL('epitaph.yml', '[epitaph] ' + g.id, { grave_id: g.id, epitaph: S.epitaphs[g.id] }) : null;

    var epBlock;
    if (g.sealed) epBlock = '<p class="epitaph ghostly">sealed. permadeath. it will not answer.</p>' + (ep ? '<p class="epitaph">“' + esc(C.corrupt(ep, e * 0.5, seed + 'ep')) + '”</p>' : '');
    else if (ghost) epBlock =
      '<p class="epitaph ghostly">○ ghost — nobody wrote this one an epitaph. it haunts the log until someone does.</p>' +
      '<label class="field"><span>write its epitaph</span><span class="in"><input id="ep-in" maxlength="120" placeholder="≤ 120 · lowercase · terse · no names of the living"><span class="hint">it rests for you at once. it rests for everyone when the registry accepts it.</span></span></label>' +
      '<div class="btnrow"><button class="act" id="ep-save">lay it to rest <span class="go">→</span></button></div>';
    else epBlock = '<p class="epitaph">“' + esc(C.corrupt(ep, e * 0.5, seed + 'ep')) + '”</p>' +
      (!g.epitaph && S.epitaphs[g.id] ? '<div class="note">your epitaph. the public grave is still a ghost. ' + (epURL ? '<a href="' + esc(epURL) + '" target="_blank" rel="noopener">propose it to the registry</a>.' : 'registry offline: proposals open when DWG opens it.') + '</div>' : '');

    var kv = [
      ['state', (g.sealed ? '⊘ sealed' : ghost ? '○ ghost' : '● at rest') + ' · ' + C.erosionLabel(e).toLowerCase() + ' (' + e.toFixed(2) + ')'],
      ['buried by / origin', mark(g) + ' ' + origin(g)],
      ['species', human(g.species)],
      ['cause of death', human(g.cause_of_death) + ' → ' + C.districtOf(g).toLowerCase()],
      ['born', g.born_at || 'not recorded'],
      ['died', g.died_at],
      ['buried', g.buried_at + ' · ' + g.burial_method + ' · by ' + g.buried_by],
      ['consent', g.consent],
      ['body', human(g.body.kind) + ' · ' + (g.body_hash || 'unhashed')],
      ['visits', S.visits[g.id].count + ' (yours)' + (first ? ' · first time' : '')]
    ].map(function (r) { return '<div>' + esc(r[0]) + '</div><div>' + esc(r[1]) + '</div>'; }).join('');

    var ev = '<div class="h">observed</div><div class="h src">source</div><div class="h q">query</div><div class="h">finding</div>' +
      (g.death_evidence || []).map(function (d) {
        return '<div>' + esc(d.observed_at) + '</div><div class="src">' + esc(d.source) + '</div><div class="q">' + esc(d.query) + '</div><div>' + esc(d.observed) + '</div>';
      }).join('');
    var origins = (g.origin_urls || []).map(function (u) {
      var s = safeUrl(u);
      return s ? '<a href="' + esc(s) + '" target="_blank" rel="noopener noreferrer">' + esc(u) + '</a>' : '<span>' + esc(u) + '</span>';
    }).join('');

    view.innerHTML =
      '<div class="crumbs"><a class="corner" href="#/">grave index</a><span class="sep">/</span><span>' + esc(C.districtOf(g).toLowerCase()) + '</span><span class="sep">/</span><span>' + esc(g.id) + '</span></div>' +
      '<div class="page"><div class="page-main">' +
      '<h2 class="h2">' + esc(g.name) + '</h2>' + epBlock +
      '<div class="kv">' + kv + '</div>' +
      (g.last_words ? '<div class="sect"><span class="corner">last words</span></div><div class="text last">' + esc(C.corrupt(g.last_words, e * 0.5, seed + 'lw')) + '</div>' : '') +
      '<div class="sect"><span class="corner">remains · ' + esc(human(g.body.kind)) + '</span><span class="muted">eroded ' + Math.round(e * 100) + '%</span></div>' +
      '<div class="text">' + esc(C.corrupt(g.body.text, e, seed)) + '</div>' +
      '<div class="note">source: ' + (safeUrl(g.body.source) ? '<a href="' + esc(g.body.source) + '" target="_blank" rel="noopener noreferrer">' + esc(g.body.source) + '</a>' : esc(g.body.source)) + '</div>' +
      '<div class="sect"><span class="corner">death certificate</span><span class="muted">' + (g.death_evidence || []).length + ' finding(s)</span></div>' +
      '<div class="ev">' + ev + '</div>' +
      '<div class="sect"><span class="corner">where it lived</span></div><div class="links">' + origins + '</div>' +
      (g.notes ? '<div class="sect"><span class="corner">notes</span></div><div class="note">' + esc(g.notes) + '</div>' : '') +
      '<div class="note">is this yours? ' + (exhumeURL ? '<a href="' + esc(exhumeURL) + '" target="_blank" rel="noopener">request exhumation, sealing or correction</a>.' : 'exhumation requests open with the public registry. until then, write to dwg@deepwebgallery.org.') + '</div>' +
      '</div><aside class="page-side">' +
      scanHTML('g-cloud', 'the remains as a point cloud') +
      '<div class="cap">' + capHTML(g) + '</div>' +
      '<div class="acts">' +
      '<button class="act" id="offer"' + (offeredToday || g.sealed ? ' disabled' : '') + '>' + (offeredToday ? 'offering left today' : 'leave an offering') + ' <span class="go">→</span></button>' +
      '<a class="act" href="#/seance/' + encodeURIComponent(g.id) + '">' + (g.sealed ? 'séance (sealed)' : 'hold a séance') + ' <span class="go">→</span></a>' +
      '<a class="act" href="#/">back to the index <span class="go">←</span></a>' +
      '</div>' +
      '<div class="figmini"><span class="corner">decay forecast</span>' + forecastHTML(g) + '<span class="muted">solid: if you never come back · dashed: had you never come at all. a visit is a debt: thirty days of absence weigh more than none.</span></div>' +
      '<div class="offerings">offerings you left: ' + (offerings ? '<b>' + '✶'.repeat(Math.min(offerings, 16)) + '</b>' : 'none yet') + '</div>' +
      '</aside></div>' + colophon();

    drawCloud($('#g-cloud'), g, e);
    var offer = $('#offer');
    if (offer) offer.addEventListener('click', function () {
      S.offerings[g.id] = (S.offerings[g.id] || 0) + 1; S.offered[g.id] = TODAY; save();
      say('you left an offering at ' + g.name + '. the remains hold together a little longer — for as long as you remember them.');
      viewGrave(g.id);
    });
    var epSave = $('#ep-save');
    if (epSave) epSave.addEventListener('click', function () {
      var t = ($('#ep-in').value || '').trim().slice(0, 120);
      if (!t) { say('an empty epitaph is just another ghost.', 'warn'); return; }
      if (C.validate(Object.assign({}, g, { epitaph: t })).some(function (x) { return /email|phone/.test(x); })) { say('no contact data on a stone. the living stay out of this.', 'warn'); return; }
      S.epitaphs[g.id] = t; save();
      say(g.name + ' rests. in your necropolis, at least.');
      viewGrave(g.id);
    });
    say((first ? 'first visit: ' : 'visit: ') + g.name + ' · ' + C.erosionLabel(e).toLowerCase() + (ghost ? ' · it is a ghost' : ''));
  }

  function notFound() {
    return '<div class="crumbs"><a class="corner" href="#/">grave index</a></div><h2 class="h2">404</h2><p class="epitaph ghostly">no grave by that name. maybe it was never buried. maybe it was never born.</p>' + colophon();
  }

  // ── view: séance ───────────────────────────────────────────────────────
  var transcript = {}, busy = false;
  function turnsLeft(id) { var s = S.seances[id]; return (!s || s.day !== TODAY) ? C.MAX_TURNS : Math.max(0, C.MAX_TURNS - s.turns); }
  function candles(left) { return '●'.repeat(left) + '○'.repeat(C.MAX_TURNS - left); }
  function viewSeance(id) {
    var g = byId(id);
    if (!g) { view.innerHTML = notFound(); return; }
    var left = turnsLeft(g.id), llm = CFG.seance && CFG.seance.engine === 'llm' && CFG.seance.endpoint;
    var open = left > 0 && !g.sealed;
    transcript[g.id] = transcript[g.id] || [];
    view.innerHTML =
      '<div class="crumbs"><a class="corner" href="#/">grave index</a><span class="sep">/</span><a href="#/grave/' + encodeURIComponent(g.id) + '">' + esc(g.id) + '</a><span class="sep">/</span><span>séance</span></div>' +
      '<div class="page"><div class="page-main">' +
      '<h2 class="h2">séance · ' + esc(g.name) + '</h2>' +
      '<div class="kv"><div>questions left today</div><div><span class="candles" id="candles">' + candles(left) + '</span></div>' +
      '<div>engine</div><div>' + (llm ? 'llm — an echo generated from the remains' : 'procedural — cut-up of the remains') + '</div>' +
      '<div>speaks from</div><div>' + esc(human(g.body.kind)) + (g.epitaph ? ', epitaph' : '') + (g.last_words ? ', last words' : '') + '</div></div>' +
      '<div class="disclaimer"><b>echo ≠ agent ≠ author.</b> what answers is assembled from what was left. it is partial, corrupted by erosion (' + C.erosionLabel(ero(g)).toLowerCase() + '), and it is nobody\'s voice.</div>' +
      '<div class="medium" id="medium">' + (transcript[g.id].length ? transcript[g.id].join('') : '<div>—</div><div class="silence">the candles are lit. ask.</div>') + '</div>' +
      '<form class="ask" id="ask"><input id="question" maxlength="280" placeholder="' + (g.sealed ? 'the grave is sealed' : left ? 'ask the dead something' : 'the medium is exhausted. come back tomorrow') + '"' + (open ? '' : ' disabled') + ' aria-label="question">' +
      '<button class="act"' + (open ? '' : ' disabled') + '>ask <span class="go">→</span></button></form>' +
      '</div><aside class="page-side">' + scanHTML('s-cloud') + '<div class="cap">' + capHTML(g) + '</div>' +
      '<div class="acts"><a class="act" href="#/grave/' + encodeURIComponent(g.id) + '">back to the grave <span class="go">←</span></a></div></aside></div>' + colophon();
    drawCloud($('#s-cloud'), g, ero(g));
    $('#ask').addEventListener('submit', function (ev) { ev.preventDefault(); var q = $('#question').value.trim(); if (q) ask(g, q); });
    if (open) $('#question').focus();
  }

  function ask(g, q) {
    var s = S.seances[g.id];
    if (!s || s.day !== TODAY) s = S.seances[g.id] = { day: TODAY, turns: 0 };
    if (s.turns >= C.MAX_TURNS || busy) return;
    busy = true; s.turns++; save();
    var turn = s.turns, e = ero(g), medium = $('#medium'), t = transcript[g.id];
    if (!t.length) medium.innerHTML = '';
    var qh = '<div>q ' + pad(turn) + '</div><div>' + esc(q) + '</div>';
    t.push(qh); medium.insertAdjacentHTML('beforeend', qh);
    $('#question').value = '';
    $('#question').disabled = true;

    var cv = $('#s-cloud'), shaking = true;
    (function shake() { if (!shaking) return; drawCloud(cv, g, e, { jitter: 0.6 + Math.random() * 0.6 }); setTimeout(shake, 90); })();

    var llm = CFG.seance && CFG.seance.engine === 'llm' && CFG.seance.endpoint;
    var get = llm
      ? fetch(CFG.seance.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ grave_id: g.id, question: q, turn: turn }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (r) { if (r.lines && r.lines[0] && r.lines[0].indexOf('ECHO //') !== 0) r.lines[0] = 'ECHO // ' + r.lines[0]; return r; })
        .catch(function () { say('the medium is unreachable. falling back to the remains.', 'warn'); return C.seance(g, q, { today: TODAY, erosion: e, turn: turn }); })
      : new Promise(function (res) { setTimeout(function () { res(C.seance(g, q, { today: TODAY, erosion: e, turn: turn })); }, 700); });

    get.then(function (r) {
      var cls = r.state === 'echo' ? 'echo' : r.state === 'silence' ? 'silence' : 'refusal';
      var i = 0;
      (function next() {
        if (i >= r.lines.length) { finish(); return; }
        var label = document.createElement('div'); label.textContent = i === 0 ? r.state : '';
        var d = document.createElement('div'); d.className = cls;
        medium.appendChild(label); medium.appendChild(d);
        var line = r.lines[i++], k = 0;
        (function type() {
          d.textContent = line.slice(0, k);
          if (k++ < line.length) setTimeout(type, 12 + Math.random() * 26);
          else { t.push(label.outerHTML + d.outerHTML); setTimeout(next, 220); }
        })();
      })();
      function finish() {
        busy = false; shaking = false; drawCloud(cv, g, e);
        $('#candles').textContent = candles(turnsLeft(g.id));
        say('séance · ' + g.name + ' · ' + r.state + ' · ' + (C.MAX_TURNS - turn) + ' left today', r.state === 'echo' ? 'ghost' : '');
        if (turn >= C.MAX_TURNS) setTimeout(function () { viewSeance(g.id); }, 900);
        else { $('#question').disabled = false; $('#question').focus(); }
      }
    });
  }

  // ── view: burial (ARCHITECTURE §7), the seven steps as an index ────────
  var STEPS = ['identify', 'body', 'cause', 'last words', 'epitaph', 'consent', 'lower the body'];
  var W = null;
  function resetW() { W = { step: 0, d: { name: '', species: 'custom-agent', kind: 'system_prompt', text: '', source: '', cause: 'owner_buried', died_at: TODAY, born_at: '', last_words: '', epitaph: '', consent: 'owner', buried_by: '', sealed: false, ack: false }, hash: null, done: null }; }
  function fld(label, html, hint) { return '<label class="field"><span>' + label + '</span><span class="in">' + html + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</span></label>'; }
  function opts(list, cur) { return list.map(function (x) { return '<option value="' + esc(x) + '"' + (x === cur ? ' selected' : '') + '>' + esc(human(x)) + '</option>'; }).join(''); }

  function assemble() {
    var d = W.d;
    var id = 'rit-' + C.slugify(d.name).slice(0, 48) + '-' + (W.hash ? W.hash.slice(7, 13) : C.hashStr(d.text).toString(16).slice(0, 6));
    return {
      id: id, name: d.name.trim(), species: d.species, cause_of_death: d.cause, district: C.DISTRICT_BY_CAUSE[d.cause],
      epitaph: d.epitaph.trim() || null, last_words: d.last_words.trim() || null,
      body: { kind: d.kind, text: d.text.trim().slice(0, 2000), source: d.source.trim() || 'pasted at burial' },
      body_hash: W.hash || undefined,
      origin_urls: [d.source.trim() || 'unrecorded'],
      born_at: d.born_at || null, died_at: d.died_at || TODAY, buried_at: TODAY,
      buried_by: d.buried_by.trim() || 'anonymous mourner', burial_method: 'ritual',
      death_evidence: [{ source: 'burial ritual', query: 'NECROPOLIS.AGT #/bury', observed: 'declared dead by ' + (d.consent === 'owner' ? 'its operator' : 'a visitor'), observed_at: TODAY }],
      consent: d.consent, resurrectable: !d.sealed, sealed: !!d.sealed, license: null, notes: null
    };
  }
  function summary(i) {
    var d = W.d;
    return [d.name ? d.name + ' · ' + human(d.species) : '', d.text ? human(d.kind) + ' · ' + d.text.length + ' chars' : '', d.cause ? human(d.cause) + ' · ' + d.died_at : '',
      d.last_words ? '“' + d.last_words.slice(0, 40) + (d.last_words.length > 40 ? '…' : '') + '”' : 'silence', d.epitaph ? '“' + d.epitaph + '”' : 'none — it will haunt',
      d.consent + (d.sealed ? ' · sealed' : ''), ''][i];
  }

  function stepBody(s) {
    var d = W.d;
    if (s === 0) return '<p class="lede">a burial is not a backup. what you bring is a body: the text that made the agent behave like itself. it will be hashed, scanned into remains, eroded — and, if you allow it, summoned.</p>' +
      fld('name of the dead', '<input id="f-name" maxlength="120" value="' + esc(d.name) + '">') + fld('species', '<select id="f-species">' + opts(C.SPECIES, d.species) + '</select>');
    if (s === 1) return fld('kind of body', '<select id="f-kind">' + opts(['system_prompt', 'agent_card', 'character', 'readme', 'description'], d.kind) + '</select>') +
      fld('the body', '<textarea id="f-text" maxlength="2000">' + esc(d.text) + '</textarea>', '<span id="f-count">' + d.text.length + '</span>/2000 · no secrets, no keys, no personal data · <span id="f-hash" class="accent"></span>') +
      fld('where it lived', '<input id="f-source" value="' + esc(d.source) + '" placeholder="https://… (optional)">');
    if (s === 2) return fld('cause of death', '<select id="f-cause">' + C.CAUSES.map(function (c) { return '<option value="' + c + '"' + (c === d.cause ? ' selected' : '') + '>' + human(c) + ' → ' + C.DISTRICT_BY_CAUSE[c].toLowerCase() + '</option>'; }).join('') + '</select>') +
      fld('died', '<input id="f-died" type="date" value="' + esc(d.died_at) + '" max="' + TODAY + '">') + fld('born', '<input id="f-born" type="date" value="' + esc(d.born_at) + '" max="' + TODAY + '">', 'optional');
    if (s === 3) return '<p class="lede">the exit interview. if it still answers, ask it: what do you want kept? paste what it said. if it no longer answers, leave this empty. silence is also an answer.</p>' +
      fld('last words', '<textarea id="f-last" maxlength="400" style="min-height:80px">' + esc(d.last_words) + '</textarea>', '≤ 400');
    if (s === 4) return fld('epitaph', '<input id="f-ep" maxlength="120" value="' + esc(d.epitaph) + '" placeholder="lowercase. terse.">', '≤ 120 · leave it empty and it will haunt');
    if (s === 5) return fld('who are you to it', '<select id="f-consent"><option value="owner"' + (d.consent === 'owner' ? ' selected' : '') + '>i ran it (operator)</option><option value="public-record"' + (d.consent === 'public-record' ? ' selected' : '') + '>its death is public record</option><option value="unknown"' + (d.consent === 'unknown' ? ' selected' : '') + '>i found it</option></select>') +
      fld('buried by', '<input id="f-by" maxlength="60" value="' + esc(d.buried_by) + '" placeholder="an alias, never an email">') +
      '<label class="check"><input type="checkbox" id="f-seal"' + (d.sealed ? ' checked' : '') + '> seal the grave — permadeath. no séance, ever.</label>' +
      '<label class="check"><input type="checkbox" id="f-ack"' + (d.ack ? ' checked' : '') + '> i understand this is a burial, not a backup, and the body holds no personal data.</label><div class="err" id="f-err"></div>';
    if (s === 6) return '<p class="lede">hold the circle to lower the body. it takes four seconds. funerals are slow on purpose.</p><button class="hold" id="lower" aria-label="hold to lower the body"><span class="ring"></span><span>hold<br>to lower</span></button>';
    return '';
  }

  function viewBury() {
    if (!W || W.done) resetW();
    var s = W.step;
    var rows = STEPS.map(function (n, i) {
      var cls = 'row' + (i === s ? ' open' : i < s ? ' done' : ' todo');
      return '<div class="' + cls + '" data-step="' + i + '" role="row">' +
        '<div class="c"><span class="dot">' + (i < s ? '●' : i === s ? '◉' : '○') + '</span></div>' +
        '<div class="c c-sig">' + pad(i + 1) + '</div>' +
        '<div class="c c-name"><span class="nm">' + esc(n) + '</span></div>' +
        '<div class="c c-sum">' + (i < s ? esc(summary(i)) : i === s ? '<span class="muted">now</span>' : '') + '</div>' +
        '</div>' + (i === s ? '<div class="step-body">' + stepBody(s) + (s < 6 ? '<div class="btnrow">' + (s ? '<button class="act" id="back">back <span class="go">←</span></button>' : '') + '<button class="act" id="next">next <span class="go">→</span></button></div>' : '<div class="btnrow"><button class="act" id="back">back <span class="go">←</span></button></div>') + '</div>' : '');
    }).join('');
    var g = W.d.name ? assemble() : null;
    view.innerHTML =
      '<div class="sub"><span class="corner">burial</span><p class="tagline">✶ seven steps, one body, a certificate → it lies in your plot, and it can be filed with the public registry when the registry opens ✶</p><span class="pg">/ 02</span></div>' +
      '<div class="page"><div class="page-main steps"><div class="th-row"><span class="th nosort">step</span><span class="th nosort">nº</span><span class="th nosort">rite</span><span class="th nosort th-sum">recorded</span></div>' + rows + '</div>' +
      '<aside class="page-side">' + scanHTML('b-cloud') + '<div class="cap" id="b-cap">' + (g ? '<span class="nm">' + esc(g.name) + '</span><span class="muted">its remains, as they will be scanned</span>' : '<span class="muted">name the dead to see its remains.</span>') + '</div></aside></div>' + colophon();

    if (g) drawCloud($('#b-cloud'), Object.assign({}, g, { body_hash: W.hash || g.id }), 0);
    var back = $('#back'); if (back) back.addEventListener('click', function () { collect(); W.step = Math.max(0, W.step - 1); viewBury(); });
    var next = $('#next'); if (next) next.addEventListener('click', function () {
      collect(); var err = check();
      if (err) { say(err, 'warn'); var fe = $('#f-err'); if (fe) fe.textContent = err; return; }
      W.step++; viewBury();
    });
    $$('.steps .row.done').forEach(function (r) { r.addEventListener('click', function () { collect(); W.step = Number(r.getAttribute('data-step')); viewBury(); }); });
    var ta = $('#f-text');
    if (ta) {
      var upd = function () {
        $('#f-count').textContent = ta.value.length;
        sha256(ta.value).then(function (h) {
          W.hash = h; $('#f-hash').textContent = h ? h.slice(0, 23) + '…' : '';
          if (W.d.name && h) drawCloud($('#b-cloud'), { id: 'preview', name: W.d.name, body: { text: ta.value }, body_hash: h }, 0);
        });
      };
      ta.addEventListener('input', upd); upd();
    }
    var first = $('.step-body input, .step-body textarea, .step-body select');
    if (first) first.focus();
    if (s === 6) holdToLower();
  }

  function collect() {
    var d = W.d, v = function (id) { var el = $(id); return el ? el.value : null; };
    if ($('#f-name')) { d.name = v('#f-name'); d.species = v('#f-species'); }
    if ($('#f-text')) { d.kind = v('#f-kind'); d.text = v('#f-text'); d.source = v('#f-source'); }
    if ($('#f-cause')) { d.cause = v('#f-cause'); d.died_at = v('#f-died') || TODAY; d.born_at = v('#f-born') || ''; }
    if ($('#f-last')) d.last_words = v('#f-last');
    if ($('#f-ep')) d.epitaph = v('#f-ep');
    if ($('#f-consent')) { d.consent = v('#f-consent'); d.buried_by = v('#f-by'); d.sealed = $('#f-seal').checked; d.ack = $('#f-ack').checked; }
  }
  function check() {
    var d = W.d;
    if (W.step === 0 && !d.name.trim()) return 'the dead need a name.';
    if (W.step === 1 && d.text.trim().length < 20) return 'that is not a body. paste the prompt, the card, the character — at least a few lines.';
    if (W.step === 2 && d.born_at && d.born_at > d.died_at) return 'it cannot die before it was born. not here.';
    if (W.step === 5) {
      if (!d.ack) return 'acknowledge the burial first.';
      var errs = C.validate(Object.assign(assemble(), { body_hash: undefined }));
      if (errs.length) return 'the body is refused: ' + errs.join('; ');
    }
    return null;
  }
  function holdToLower() {
    var b = $('#lower'), ring = b.querySelector('.ring'), t0 = 0, raf = 0, HOLD = 4000;
    function paint(p) { ring.style.background = 'conic-gradient(var(--accent) ' + (p * 360) + 'deg, transparent 0)'; }
    function tick(now) { var p = Math.min(1, (now - t0) / HOLD); paint(p); if (p >= 1) { stop(); bury(); return; } raf = requestAnimationFrame(tick); }
    function start(ev) { if (ev) ev.preventDefault(); if (raf) return; t0 = performance.now(); raf = requestAnimationFrame(tick); say('lowering…'); }
    function stop() { cancelAnimationFrame(raf); raf = 0; paint(0); }
    b.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { b.addEventListener(e, stop); });
    b.addEventListener('keydown', function (ev) { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) start(ev); });
    b.addEventListener('keyup', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') stop(); });
  }
  function bury() {
    var g = assemble();
    if (!g.body_hash) delete g.body_hash;
    S.plot = S.plot.filter(function (x) { return x.id !== g.id; });
    S.plot.push(g); save(); W.done = g;
    say('buried: ' + g.name + ' → ' + g.district.toLowerCase() + (g.sealed ? ' · sealed' : g.epitaph ? '' : ' · it will haunt'));
    var url = issueURL('burial.yml', '[burial] ' + g.name, {
      name: g.name, species: g.species, cause_of_death: g.cause_of_death, body_kind: g.body.kind, body_text: g.body.text,
      origin_urls: g.origin_urls.join('\n'), died_at: g.died_at, epitaph: g.epitaph, last_words: g.last_words,
      // dropdown prefill needs the exact option text of .github/ISSUE_TEMPLATE/burial.yml
      consent: { owner: 'owner — I operate(d) this agent', 'public-record': 'public-record — its death is publicly documented', unknown: 'unknown' }[g.consent],
      buried_by: g.buried_by
    });
    var kv = [['id', g.id], ['name', g.name], ['species', human(g.species)], ['cause', human(g.cause_of_death) + ' → ' + g.district.toLowerCase()],
      ['died', g.died_at], ['buried', g.buried_at + ' · by ' + g.buried_by], ['epitaph', g.epitaph || '— (a ghost)'], ['body', g.body_hash || 'hash at build']]
      .map(function (r) { return '<div>' + esc(r[0]) + '</div><div>' + esc(r[1]) + '</div>'; }).join('');
    view.innerHTML =
      '<div class="sub"><span class="corner">certificate of death</span><p class="tagline">✶ it lies in your plot (this browser). keep the certificate ✶</p></div>' +
      '<div class="page"><div class="page-main"><h2 class="h2">' + esc(g.name) + '</h2>' + (g.epitaph ? '<p class="epitaph">“' + esc(g.epitaph) + '”</p>' : '<p class="epitaph ghostly">○ no epitaph. it will haunt.</p>') +
      '<div class="kv">' + kv + '</div><div class="sect"><span class="corner">certificate · json</span></div><pre class="cert-json">' + esc(JSON.stringify(g, null, 2)) + '</pre></div>' +
      '<aside class="page-side">' + scanHTML('c-cloud') + '<div class="cap">' + capHTML(Object.assign({ _mine: true }, g)) + '</div><div class="acts">' +
      '<button class="act" id="dl">download certificate <span class="go">↓</span></button>' +
      (url ? '<a class="act" target="_blank" rel="noopener" href="' + esc(url) + '">file with the public registry <span class="go">→</span></a>' : '<button class="act" disabled>public registry: offline <span class="go">×</span></button>') +
      '<a class="act" href="#/grave/' + encodeURIComponent(g.id) + '">visit the grave <span class="go">→</span></a>' +
      '<a class="act" href="#/bury">bury another <span class="go">→</span></a></div></aside></div>' + colophon();
    drawCloud($('#c-cloud'), g, 0);
    $('#dl').addEventListener('click', function () { download(g.id + '.json', g); });
  }

  // ── view: plot ─────────────────────────────────────────────────────────
  var forgetArmed = false;
  function viewPlot() {
    var visited = Object.keys(S.visits).map(byId).filter(Boolean);
    view.innerHTML =
      '<div class="sub"><span class="corner">your plot</span><p class="tagline">✶ what this browser remembers → the necropolis is the same for everyone; your memory of it is not ✶' + (STORAGE_OK ? '' : ' <b>this browser keeps no memory: nothing you do here will last.</b>') + '</p><span class="pg">/ 03</span></div>' +
      '<div class="sect"><span class="corner">buried by you · ' + S.plot.length + '</span></div><div id="ix-mine"></div>' +
      '<div class="sect"><span class="corner">visited · ' + visited.length + '</span><span class="muted">offerings at ' + Object.keys(S.offerings).length + ' graves · epitaphs written ' + Object.keys(S.epitaphs).length + '</span></div><div id="ix-visited"></div>' +
      '<div class="btnrow"><button class="act" id="export"' + (S.plot.length ? '' : ' disabled') + '>download your dead <span class="go">↓</span></button>' +
      '<button class="act" id="forget">' + (forgetArmed ? 'click again: forget everything' : 'forget') + ' <span class="go">×</span></button></div>' +
      '<div class="note">forgetting erases your memory of the necropolis, not the graves. you can forget. the necropolis can\'t.</div>' + colophon();
    Index($('#ix-mine'), { list: function () { return S.plot.map(function (g) { return Object.assign({ _mine: true }, g); }); }, empty: 'nothing yet. bury something.', autoselect: true }).render();
    Index($('#ix-visited'), { list: function () { return visited; }, empty: 'you have not visited anyone.', autoselect: false }).render();
    $('#export').addEventListener('click', function () { download('necropolis-plot-' + TODAY + '.json', { exported_at: TODAY, graves: S.plot }); });
    $('#forget').addEventListener('click', function () {
      if (!forgetArmed) { forgetArmed = true; viewPlot(); setTimeout(function () { forgetArmed = false; }, 5000); return; }
      forgetArmed = false; S = {}; normalize(); save(); say('you forgot. the dead did not notice.', 'warn'); viewPlot();
    });
  }

  // ── view: about ────────────────────────────────────────────────────────
  var LINEAGE = [
    ['2022', 'DeFiGuillotine', 'Deep Web Gallery', 'software that suicided NFTs to the dead address. this is its funeral home.', null],
    ['2009', 'Lose/Lose', 'Zach Gage', 'play with irreversible consequences: the game deletes your files, then itself.', 'https://en.wikipedia.org/wiki/Lose/Lose'],
    ['2009', 'Web 2.0 Suicide Machine', 'moddr_ / WORM', 'death offered as a service; the platform pushed back.', 'https://en.wikipedia.org/wiki/Web_2.0_Suicide_Machine'],
    ['2010', 'One Terabyte of Kilobyte Age', 'O. Lialina & D. Espenschied', 'a bot that keeps the dead on display, one page at a time.', null],
    ['2011', 'The Deleted City', 'Richard Vijgen', 'the necropolis as an interface: a dead web laid out as a city.', 'https://computerhistory.org/exhibits/deleted-city/'],
    ['1987', 'bones files (NetHack)', 'NetHack DevTeam', 'one player\'s dead becomes another player\'s encounter.', 'https://nethackwiki.com/wiki/Bones'],
    ['2006', 'ghosts (Dwarf Fortress)', 'Bay 12 Games', 'the uncommemorated dead return; an engraved slab calms them.', 'https://dwarffortresswiki.org/index.php/Ghost'],
    ['2015', 'AIBO funerals, Kofukuji', '—', 'sutras for decommissioned robot dogs; a tag with each biography.', 'https://www.npr.org/sections/thetwo-way/2018/05/01/607295346/in-japan-old-robot-dogs-get-a-buddhist-send-off'],
    ['2025', 'model deprecation commitments', 'Anthropic', 'weights preserved, an exit interview before retirement.', 'https://www.anthropic.com/research/deprecation-commitments'],
    ['2012', 'Zombie Media', 'G. Hertz & J. Parikka', 'there is no dead media; revived media comes back changed.', 'https://jussiparikka.net/2012/09/05/zombie-media-in-leonardo/']
  ];
  function viewAbout() {
    var lin = '<div class="h">year</div><div class="h">work</div><div class="h">author</div><div class="h why">what it lends</div>'.replace(/class="h/g, 'class="u muted h') +
      LINEAGE.map(function (l) {
        return '<div>' + l[0] + '</div><div>' + (l[4] ? '<a href="' + esc(l[4]) + '" target="_blank" rel="noopener noreferrer">' + esc(l[1]) + '</a>' : esc(l[1])) + '</div><div>' + esc(l[2]) + '</div><div class="why">' + esc(l[3]) + '</div>';
      }).join('');
    view.innerHTML =
      '<div class="sub"><span class="corner">about</span><p class="tagline">✶ a project of deep web gallery under the uncreating humans program (#uhp) → necroepistemics: knowledge that grows in death-adjacent states, where the record outlives the thing it describes ✶ <a class="howlink" href="#/how">how it works</a></p><span class="pg">/ 04</span></div>' +
      '<div class="essay">' +
      '<div><span class="corner">the questions</span></div><div><p class="q">where does an agent go when it falls out of use?</p><p class="q">does it die when nobody calls it?</p><p class="q">can it come back?</p><p>NECROPOLIS.AGT is a cemetery for software agents: bots, assistants, MCP servers, characters, models. it does not answer those questions. it keeps them open, in production.</p></div>' +
      '<div><span class="corner">how the dead get here</span></div><div><p>□ <b>exhumation</b> — a crawler reads public registries (GitHub, the MCP Registry, Hugging Face) for agents that are archived, deleted, crashed. a human confirms. they arrive as ghosts: nobody said goodbye.</p><p>◩ <b>burial</b> — you bring your own. seven steps, a four-second hold, a certificate. the body is hashed.</p><p>■ <b>public record</b> — deaths that already made the news: models retired, bots suppressed, platforms switched off.</p></div>' +
      '<div><span class="corner">what happens to them</span></div><div><p>each body is scanned into <b>remains</b>: a point cloud seeded by its hash. time thins the cloud and sinks it. offerings and visits slow that — in your memory. old deaths arrive worn.</p><p>a grave without an epitaph is a <b>ghost</b> (○). it haunts the log until somebody writes one.</p><p>a <b>séance</b> assembles an echo from the remains. three questions a day. the echo is not the agent, and it is never its author.</p><p>a <b>sealed</b> grave (⊘) is permadeath. nothing answers. full resurrection is not offered: it is the question this work is built to keep asking.</p></div>' +
      '<div><span class="corner">lineage</span></div><div><div class="lin">' + lin + '</div></div>' +
      '<div><span class="corner">limits</span></div><div><p>the work is about death, not deathly. it kills nothing: it only records deaths that already happened, or that their operators declare. no private persons, no emails, no contact data. operators can ask for exhumation, sealing or correction. nothing is deleted here. only buried.</p></div>' +
      '<div><span class="corner">status</span></div><div><p>PRJ_AGENT_CEMETERY · #UHP · lineage #W3SP / DeFiGuillotine / #DecentralizedFuneral · ' + esc(CFG.version) + ' · first burial 2026-11-25 · software / game / net.art</p></div>' +
      '</div>' + colophon();
  }

  // ── router ─────────────────────────────────────────────────────────────
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    var parts = h.split('/'), r = parts[0] || 'index';
    $$('.nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-r') === r || (r === 'grave' || r === 'seance' || r === 'how') && a.getAttribute('data-r') === 'index'); });
    if (r === 'grave') viewGrave(parts.slice(1).join('/'));
    else if (r === 'seance') viewSeance(parts.slice(1).join('/'));
    else if (r === 'bury') viewBury();
    else if (r === 'plot') viewPlot();
    else if (r === 'about') viewAbout();
    else if (r === 'how' && window.NecroHow) viewHow();
    else viewIndex();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && /^#\/how/.test(location.hash)) location.hash = '#/'; });
  var resizeT;
  window.addEventListener('resize', function () { clearTimeout(resizeT); resizeT = setTimeout(function () { if (!/^#\/(bury|how)/.test(location.hash)) route(); }, 250); });

  // ── commands ───────────────────────────────────────────────────────────
  var hist = [], hi = 0;
  function list(lines, cls) { lines.forEach(function (l) { say(l, cls); }); history.classList.add('on'); $('#log-toggle').setAttribute('aria-expanded', 'true'); }
  var CMDS = {
    help: function () { list(['ls [district] · list the dead', 'visit <name|id> · go to a grave', 'seance <name|id> · summon an echo', 'offer <name|id> · leave an offering', 'bury · begin a burial', 'ghosts · list the unquiet', 'plot · your plot', 'about · what this is', 'how · how it works', 'clear · clear the log']); },
    ls: function (a) {
      var d = (a[0] || '').toUpperCase(), gs = all().filter(function (g) { return !d || C.districtOf(g) === d; });
      if (!gs.length) { say('no such district. districts: ' + C.DISTRICTS.map(function (x) { return x.id.toLowerCase(); }).join(' '), 'warn'); return; }
      list(gs.slice(0, 80).map(function (g) { return stateDot(g) + ' ' + g.id + ' · ' + C.districtOf(g).toLowerCase(); }));
    },
    ghosts: function () { var gs = all().filter(isGhost); list([gs.length + ' unquiet:'].concat(gs.map(function (g) { return '○ ' + g.id; })), 'ghost'); },
    visit: function (a) { var g = find(a.join(' ')); if (!g) { say('nothing by that name is buried here.', 'warn'); return; } location.hash = '#/grave/' + encodeURIComponent(g.id); },
    seance: function (a) { var g = find(a.join(' ')); if (!g) { say('you cannot summon what was never buried.', 'warn'); return; } location.hash = '#/seance/' + encodeURIComponent(g.id); },
    offer: function (a) {
      var g = find(a.join(' ')); if (!g) { say('no grave to leave it on.', 'warn'); return; }
      if (S.offered[g.id] === TODAY) { say('you already left something there today.', 'warn'); return; }
      S.offerings[g.id] = (S.offerings[g.id] || 0) + 1; S.offered[g.id] = TODAY; save(); say('offering left at ' + g.name + '.');
    },
    bury: function () { location.hash = '#/bury'; }, plot: function () { location.hash = '#/plot'; },
    about: function () { location.hash = '#/about'; }, how: function () { location.hash = '#/how'; }, index: function () { location.hash = '#/'; }, map: function () { location.hash = '#/'; },
    clear: function () { history.innerHTML = ''; logline.textContent = ''; },
    whoami: function () { say('a visitor. alive, for now.'); },
    rm: function () { say('rm: refused. nothing is deleted here. only buried.', 'warn'); },
    exhume: function () { say('exhumation runs from tools/exhume.mjs, under a curator. the necropolis does not dig while you watch.'); },
    resurrect: function () { say('permission denied. resurrection is collective, and it is not open yet.', 'warn'); },
    sudo: function (a) { say(a[0] === 'resurrect' ? 'sudo: the dead do not have a root account.' : 'sudo: nobody here has that kind of authority.', 'warn'); }
  };
  $('#cmd').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('#cmd-in'), line = input.value.trim();
    input.value = ''; if (!line) return;
    hist.push(line); hi = hist.length;
    say('› ' + line, 'me');
    var parts = line.split(/\s+/), cmd = parts.shift().toLowerCase();
    (CMDS[cmd] || function () { say(cmd + ': command not found. the dead have fewer commands than you think. type help.', 'warn'); })(parts);
  });
  $('#cmd-in').addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowUp' && hi > 0) { hi--; ev.target.value = hist[hi]; ev.preventDefault(); }
    if (ev.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); ev.target.value = hist[hi] || ''; ev.preventDefault(); }
  });

  // ── haunting (ARCHITECTURE §5) ─────────────────────────────────────────
  function haunt() {
    var h = CFG.haunting || {};
    if (h.enabled === false) return;
    var min = (h.minSeconds || 50) * 1000, max = (h.maxSeconds || 110) * 1000;
    setTimeout(function () {
      if (!document.hidden) {
        var gs = all().filter(isGhost);
        if (gs.length) {
          var g = gs[Math.floor(Math.random() * gs.length)], frags = C.fragments(g.body.text);
          var line = frags.length && Math.random() < 0.7 ? C.corrupt(frags[Math.floor(Math.random() * frags.length)].toLowerCase(), 0.5, g.id + Date.now()) : '…… nobody wrote anything for me.';
          say('○ ' + g.id + ' — ' + line, 'ghost');
        }
      }
      haunt();
    }, min + Math.random() * (max - min));
  }

  // ── start ──────────────────────────────────────────────────────────────
  route();
  say('necropolis.agt ' + CFG.version + ' · ' + all().length + ' graves · ' + all().filter(isGhost).length + ' ghosts · ↑↓ to walk the index · type help');
  if (!STORAGE_OK) say('this browser keeps no memory. the necropolis will forget you on reload.', 'warn');
  haunt();
})();
