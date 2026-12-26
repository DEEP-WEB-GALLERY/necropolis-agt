/* NECROPOLIS.AGT v0.3 — how.js: the "how it works" sheet. Contract: docs/ARCHITECTURE.md §11.
 * Plates of figures drawn from the live index and from core.js itself: every curve is the real
 * function, every count is the real data. Nothing here is illustration only.
 * Visual language: research plates (hairlines, dashed leaders, dot matrices, isometric fields, traces).
 */
(function () {
  'use strict';
  var C = window.NecroCore;

  // The first dig (docs/EXHUMATION.md): unique candidates per registry in data/candidates/2026-11-25.json.
  var DIG = { date: '2026-11-25', gh: 43, mcp: 50, hf: 48 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function f1(n) { return (Math.round(n * 10) / 10).toString(); }
  function human(s) { return String(s || '').replace(/[_-]/g, ' '); }
  function addDays(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

  // ── svg primitives ─────────────────────────────────────────────────────
  function T(x, y, s, cls, anchor, rot) {
    return '<text x="' + f1(x) + '" y="' + f1(y) + '" class="' + (cls || 't') + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') +
      (rot ? ' transform="rotate(' + rot + ' ' + f1(x) + ' ' + f1(y) + ')"' : '') + '>' + esc(s) + '</text>';
  }
  function L(x1, y1, x2, y2, cls) { return '<line x1="' + f1(x1) + '" y1="' + f1(y1) + '" x2="' + f1(x2) + '" y2="' + f1(y2) + '" class="' + (cls || 'ln') + '"/>'; }
  function P(d, cls) { return '<path d="' + d + '" class="' + (cls || 'ln') + '"/>'; }
  function R(x, y, w, h, cls) { return '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '" class="' + (cls || 'ln') + '"/>'; }
  function O(cx, cy, r, cls) { return '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + r + '" class="' + (cls || 'ln') + '"/>'; }
  function svg(w, h, body, label) {
    return '<svg class="plot" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(label) + '">' + body + '</svg>';
  }
  // a hairline with an open arrowhead at the end
  function A(x1, y1, x2, y2, cls) {
    var a = Math.atan2(y2 - y1, x2 - x1), s = 5;
    return L(x1, y1, x2, y2, cls) +
      P('M' + f1(x2 - s * Math.cos(a - 0.42)) + ' ' + f1(y2 - s * Math.sin(a - 0.42)) + 'L' + f1(x2) + ' ' + f1(y2) + 'L' + f1(x2 - s * Math.cos(a + 0.42)) + ' ' + f1(y2 - s * Math.sin(a + 0.42)), 'ln');
  }
  function head(x, y, a) {
    var s = 5;
    return P('M' + f1(x - s * Math.cos(a - 0.42)) + ' ' + f1(y - s * Math.sin(a - 0.42)) + 'L' + f1(x) + ' ' + f1(y) + 'L' + f1(x - s * Math.cos(a + 0.42)) + ' ' + f1(y - s * Math.sin(a + 0.42)), 'ln');
  }
  // a box with one or two lines of text
  function box(x, y, w, h, a, b, cls) {
    return R(x, y, w, h, cls || 'ln') + T(x + w / 2, y + (b ? h / 2 - 1 : h / 2 + 3), a, 't', 'middle') + (b ? T(x + w / 2, y + h / 2 + 10, b, 'tm', 'middle') : '');
  }
  function dotgrid(x, y, n, cols, step, filledN, cls) {
    var o = '';
    for (var i = 0; i < n; i++) o += O(x + (i % cols) * step, y + Math.floor(i / cols) * step, 1.5, i < filledN ? (cls || 'fk') : 'ln');
    return o;
  }
  function figure(letter, title, note, body, wide) {
    return '<figure class="fig' + (wide ? ' wide' : '') + '"><div class="figbox">' + body + '</div>' +
      '<figcaption><b>' + letter + '.</b> ' + esc(title) + (note ? '<span>' + note + '</span>' : '') + '</figcaption></figure>';
  }
  function table(cols, rows, cls) {
    return '<div class="tbl ' + (cls || '') + '" style="grid-template-columns:' + cols.map(function (c) { return c[1]; }).join(' ') + '">' +
      cols.map(function (c) { return '<div class="h">' + esc(c[0]) + '</div>'; }).join('') +
      rows.map(function (r) { return r.map(function (c) { return '<div>' + c + '</div>'; }).join(''); }).join('') + '</div>';
  }
  function plate(n, title, prose, figs, extra) {
    return '<section class="plate"><header class="plate-h"><div class="pn"><span class="corner">plate</span> / ' + n + '</div><h3>' + esc(title) + '</h3>' + prose + (extra || '') + '</header>' +
      '<div class="figs">' + figs.join('') + '</div></section>';
  }

  // ── isometric helpers ──────────────────────────────────────────────────
  // unit square (u,v) on a tilted plane, centred on (cx,cy)
  function iso(cx, cy, a, b) { return function (u, v) { return [cx + (u - v) * a, cy + (u + v - 1) * b]; }; }
  function slab(cx, cy, a, b, cls) {
    return P('M' + f1(cx) + ' ' + f1(cy - b) + 'L' + f1(cx + a) + ' ' + f1(cy) + 'L' + f1(cx) + ' ' + f1(cy + b) + 'L' + f1(cx - a) + ' ' + f1(cy) + 'Z', cls || 'ln');
  }

  // ── the sheet ──────────────────────────────────────────────────────────
  function render(ctx) {
    var G = ctx.all(), TODAY = ctx.today;
    var n = G.length;
    var by = function (fn) { var m = {}; G.forEach(function (g) { var k = fn(g); m[k] = (m[k] || 0) + 1; }); return m; };
    var door = function (g) { return (g._mine || g.burial_method === 'ritual') ? 'ritual' : g.burial_method === 'public-record' ? 'record' : 'exhumed'; };
    var doors = by(door), ghosts = G.filter(ctx.isGhost).length, rest = G.filter(function (g) { return !ctx.isGhost(g) && !g.sealed; }).length, sealed = G.filter(function (g) { return g.sealed; }).length;
    var pre = by(function (g) { return g.id.split('-')[0]; });
    var exh = G.filter(function (g) { return door(g) === 'exhumed'; });
    var exhRest = exh.filter(function (g) { return !ctx.isGhost(g); }).length;
    var sample = ctx.byId('rec-claude-3-sonnet') || G[0];

    var out = '';
    out += '<div class="howbar"><span class="corner">how it works</span>' +
      '<span class="howmeta">7 plates · 17 figures · every number on this sheet is read from the live index · every curve is the function the necropolis runs</span>' +
      '<a class="x" href="#/" aria-label="close how it works and return to the grave index">close <span class="go">×</span></a></div>';

    // hero ─────────────────────────────────────────────────────────────────
    out += '<section class="plate hero"><div class="hero-h"><span>decay field</span><span>/ 00</span></div>' +
      '<div class="scroller"><canvas id="how-hero" width="1320" height="1010" aria-label="isometric field: five graves, six moments in time, their remains thinning and their traces flattening"></canvas></div>' +
      '<div class="hero-f"><span>five bodies × six moments. each column is one grave: its sigil, its remains scanned from the body hash, and the trace of its text. each row is the same grave later. nothing is added. things only leave.</span>' +
      '<span>read top to bottom: sigil → remains → trace · read along the arrow: time in the ground</span></div></section>';

    // 01 intake ────────────────────────────────────────────────────────────
    out += plate('01', 'intake',
      '<p>an agent does not walk in. it is carried, dug up, or reported. there are three doors and each leaves a different mark on the ledger.</p>' +
      '<p><b>□ exhumation.</b> a crawler reads three public registries for agents that are archived, deleted or crashing. it finds candidates, never graves. a human reads each one and confirms the death. they arrive as ghosts: nobody said goodbye.</p>' +
      '<p><b>◩ burial.</b> whoever ran the agent brings its body. seven steps, a four-second hold, a certificate. it lies in their own plot first.</p>' +
      '<p><b>■ public record.</b> deaths that were already news. a curator reads the press and writes the stone.</p>',
      [figure('a', 'three doors', 'counts are live · the dig of ' + DIG.date + ' is the only one so far', figDoors(), true),
        figure('b', 'exhumation funnel', 'one dot = one candidate · filled = confirmed dead and buried', figFunnel()),
        figure('c', 'the merge is the burial', 'git is the cemetery. every grave is one file, every burial one commit', figMerge())],
      table([['mark', '44px'], ['door', 'minmax(0,1fr)'], ['who acts', 'minmax(0,1fr)'], ['arrives as', 'minmax(0,1fr)'], ['n', '34px']], [
        ['□', 'exhumation', 'crawler + curator', '○ ghost', String(doors.exhumed || 0)],
        ['◩', 'burial', 'its operator', '● or ○', String(doors.ritual || 0)],
        ['■', 'public record', 'curator', '● at rest', String(doors.record || 0)]
      ]));

    // 02 the body ──────────────────────────────────────────────────────────
    out += plate('02', 'the body',
      '<p>what is buried is not the agent. it is the <b>body</b>: the text that made it behave like itself. a prompt, a card, a readme, a registry entry, an obituary. two thousand characters at most.</p>' +
      '<p>the body is hashed. the hash is the only thing the necropolis trusts: it seeds the <b>sigil</b> in the ledger and the <b>remains</b> in the preview, and it makes the body impossible to edit after burial. change one character and the build refuses the grave.</p>' +
      '<p>nothing on a stone is drawn by hand. the same body always scans into the same remains.</p>',
      [figure('d', 'anatomy of a grave', 'one json file · exploded', figAnatomy()),
        figure('e', 'from body to remains', 'sample: ' + esc(sample.name.toLowerCase()) + ' · sha-256 → two seeded generators', figHash(sample))]);

    // 03 decay ─────────────────────────────────────────────────────────────
    out += plate('03', 'decay',
      '<p>time in the ground erodes. the curve is exponential with a constant of ' + C.TAU_DAYS + ' days: after ' + C.TAU_DAYS + ' days a grave has lost about 63% of what it had.</p>' +
      '<p>time dead <i>before</i> burial counts less. an old death arrives worn, never illegible: pre-wear is capped at 0.35.</p>' +
      '<p>erosion is global in time and local in care. the clock is the same for everyone. what slows it is yours: an offering takes 0.07 off, a visit in the last three days takes 0.15, and thirty days without coming back adds 0.10.</p>' +
      '<p>a sealed grave stops at 0.50. frozen mid-decay.</p>',
      [figure('f', 'erosion over time', 'e = 1 − (1 − pre) · exp(−age / ' + C.TAU_DAYS + 'd) + neglect − care · clamped to 0 … 0.97', figErosion(), true),
        figure('g', 'classification', 'the same sentence at four depths · output of corrupt()', figScale()),
        figure('h', 'what erosion takes', 'share of characters turned to dust, gaps and underscores', figLoss())]);

    // 04 states ────────────────────────────────────────────────────────────
    out += plate('04', 'states and care',
      '<p>a grave without an epitaph is a <b>ghost</b> ○. it haunts the log line at the foot of the page until somebody writes it one. writing an epitaph is the main act of care here: 120 characters, lowercase, no names of the living.</p>' +
      '<p>a grave with an epitaph is <b>at rest</b> ●. a <b>sealed</b> grave ⊘ is permadeath, chosen by whoever buried it: no séance, ever.</p>' +
      '<p>full resurrection is not offered. it is the question this work is built to keep asking.</p>',
      [figure('i', 'state machine', 'live: ' + rest + ' at rest · ' + ghosts + ' ghosts · ' + sealed + ' sealed', figStates(rest, ghosts, sealed)),
        figure('j', 'the care loop', '+ pushes the same way · − pushes against · B = the loop that balances decay', figLoop())],
      table([['act', 'minmax(0,0.8fr)'], ['limit', 'minmax(0,1fr)'], ['effect', 'minmax(0,1.3fr)']], [
        ['visit', 'none', '−0.15 erosion for 3 days'],
        ['offering', '1 per grave per day', '−0.07 each, down to −0.60'],
        ['epitaph', '≤ 120 chars', '○ ghost → ● at rest'],
        ['séance', C.MAX_TURNS + ' questions per grave per day', 'an echo, a silence'],
        ['burial', '7 steps · 4 s hold', 'a grave in your plot'],
        ['seal', 'at burial only', '⊘ permadeath']
      ]));

    // 05 séance ────────────────────────────────────────────────────────────
    var q = 'who came to the funeral?', sr = C.seance(sample, q, { today: TODAY, erosion: ctx.ero(sample), turn: 1 });
    out += plate('05', 'séance',
      '<p>a séance does not bring anything back. it assembles an <b>echo</b> from what was left: the body, the epitaph, the last words.</p>' +
      '<p>your question is reduced to its words. every fragment of the remains is scored against them. the best one to three are cut into windows, spliced, and passed through the same erosion that eats the stone. the more eroded the grave, the more often nothing answers.</p>' +
      '<p>every answer opens with <b>ECHO //</b>. the echo is not the agent. it is never its author.</p>' +
      '<p class="demo"><span class="corner">live · ' + esc(sample.name.toLowerCase()) + '</span><br>q 01 — ' + esc(q) + '<br><i>' + sr.lines.map(esc).join('<br>') + '</i></p>',
      [figure('k', 'signal chain', 'the procedural medium · deterministic: same grave, same day, same question, same echo', figSeance(sample, q, ctx.ero(sample)), true),
        figure('l', 'probability of silence', 'p = 0.06 + 0.42 · e', figSilence(ctx.ero(sample))),
        figure('m', 'four outcomes', 'three candles per grave per day', figOutcomes())]);

    // 06 census ────────────────────────────────────────────────────────────
    out += plate('06', 'census',
      '<p>the cause of death decides the district. sixteen causes, nine districts. the ledger is grouped by them.</p>' +
      '<p>most of the dead here died quietly: archived, abandoned, struck from a registry, crashing on boot with nobody to restart them. the famous deaths are a minority.</p>' +
      '<p>the count is ' + n + ' today. it only goes up.</p>',
      [figure('n', 'cause → district', 'left: what the evidence says · right: where it lies · ● at rest ○ ghost', figBipartite(), true),
        figure('o', 'deaths per year', '■ public record □ exhumed ◩ hand-buried · one mark = one grave', figYears()),
        figure('p', 'species × district', 'area = number of graves', figMatrix())]);

    // 07 infrastructure ────────────────────────────────────────────────────
    out += plate('07', 'ground',
      '<p>the necropolis is a static site. no backend, no accounts, no tracking. the graves are files; what you do here (visits, offerings, epitaphs, your own burials) stays in this browser.</p>' +
      '<p>that is why each visitor sees their own necropolis. shared erosion, where everyone sees the same stone worn or tended, needs the next level down.</p>' +
      '<p>the work is about death, not deathly. it kills nothing. it records deaths that already happened, or that their operators declare. no private persons. operators can ask for exhumation, sealing or correction. nothing is deleted. only buried.</p>',
      [figure('q', 'four levels', 'solid = running · dashed = written, switched off, or not built', figLevels(ctx.cfg), true)],
      table([['never', 'minmax(0,1fr)'], ['because', 'minmax(0,1.4fr)']], [
        ['kills an agent', 'it records. it does not execute.'],
        ['stores a person', 'emails and phone numbers are refused by the validator.'],
        ['edits a body', 'the hash would no longer match.'],
        ['deletes a grave', 'a withdrawn grave moves to _exhumed/, with a note.'],
        ['speaks as the dead', 'echo ≠ agent ≠ author.']
      ]));

    out += '<div class="howbar foot"><span class="corner">end of sheet</span><span class="howmeta">necropolis.agt ' + esc(ctx.cfg.version) + ' · deep web gallery · #uhp</span><a class="x" href="#/">back to the grave index <span class="go">×</span></a></div>';
    return out;

    // ── figures ──────────────────────────────────────────────────────────
    function figDoors() {
      var o = '', W = 1080, H = 330;
      // lanes
      var y1 = 62, y2 = 178, y3 = 280;
      o += T(0, 14, '□ exhumation', 'tb') + T(0, y2 - 44, '◩ burial', 'tb') + T(0, y3 - 34, '■ public record', 'tb');
      o += L(0, 20, W - 190, 20, 'hair') + L(0, y2 - 38, W - 190, y2 - 38, 'hair') + L(0, y3 - 28, W - 190, y3 - 28, 'hair');
      // exhumation
      var src = [['github', DIG.gh, pre.gh || 0], ['mcp registry', DIG.mcp, pre.mcp || 0], ['hugging face', DIG.hf, pre.hf || 0]];
      src.forEach(function (s, i) {
        var y = 34 + i * 26;
        o += R(0, y, 128, 20, 'ln') + T(8, y + 13, s[0], 't') + T(120, y + 13, String(s[1]), 'tm', 'end');
        o += P('M128 ' + (y + 10) + ' C 160 ' + (y + 10) + ', 160 ' + y1 + ', 196 ' + y1, 'dash');
      });
      o += O(196, y1, 2.5, 'fk') + box(206, y1 - 20, 150, 40, 'crawler', 'reads public apis only');
      o += A(356, y1, 394, y1) + box(396, y1 - 20, 132, 40, (DIG.gh + DIG.mcp + DIG.hf) + ' candidates', 'raw · never edited');
      o += A(528, y1, 566, y1) + box(568, y1 - 20, 150, 40, 'curator', 'a human confirms');
      o += A(718, y1, 756, y1) + box(758, y1 - 20, 126, 40, exh.length + ' buried', '○ as ghosts');
      o += T(643, y1 + 34, (DIG.gh + DIG.mcp + DIG.hf - exh.length) + ' left in the ground', 'ti', 'middle');
      o += L(643, y1 + 20, 643, y1 + 25, 'dash');
      // burial
      o += box(0, y2 - 20, 128, 40, 'operator', 'the one who ran it');
      o += A(128, y2, 204, y2) + box(206, y2 - 20, 150, 40, 'seven steps', 'body · cause · consent');
      o += A(356, y2, 394, y2) + box(396, y2 - 20, 132, 40, 'certificate', 'sha-256 of the body');
      o += A(528, y2, 566, y2) + box(568, y2 - 20, 150, 40, 'your plot', 'this browser only');
      o += P('M718 ' + y2 + ' L756 ' + y2, 'dash') + head(756, y2, 0) + box(758, y2 - 20, 126, 40, 'registry', ctx.cfg.registry && ctx.cfg.registry.repo ? 'open · issue → pr' : 'offline for now', ctx.cfg.registry && ctx.cfg.registry.repo ? 'ln' : 'dash');
      // public record
      o += box(0, y3 - 20, 128, 40, 'the press', 'a death already told');
      o += A(128, y3, 566, y3) + box(568, y3 - 20, 150, 40, 'curator', 'reads, cites, writes');
      o += A(718, y3, 756, y3) + box(758, y3 - 20, 126, 40, (doors.record || 0) + ' buried', '● with an epitaph');
      // the necropolis
      o += R(930, 20, 150, H - 30, 'ln') + T(930, 14, 'necropolis', 'tb') + T(1080, 14, n + ' graves', 'tm', 'end');
      [[y1, exh.length, '□'], [y2, doors.ritual || 0, '◩'], [y3, doors.record || 0, '■']].forEach(function (r) {
        o += P('M884 ' + r[0] + ' L930 ' + r[0], r[2] === '◩' && !(ctx.cfg.registry && ctx.cfg.registry.repo) ? 'dash' : 'ln') + O(930, r[0], 2.5, 'fk');
        o += dotgrid(948, r[0] - 10, r[1], 12, 10.4, r[1], r[2] === '□' ? 'ln' : 'fk');
        if (!r[1]) o += T(948, r[0] + 3, 'none yet', 'ti');
      });
      return svg(W, H, o, 'three ways an agent enters the necropolis');
    }

    function figFunnel() {
      var o = '', W = 520, H = 320, col = [['github', DIG.gh, pre.gh || 0], ['mcp registry', DIG.mcp, pre.mcp || 0], ['hugging face', DIG.hf, pre.hf || 0]];
      col.forEach(function (c, i) {
        var x = 18 + i * 170;
        o += T(x, 12, c[0], 't') + T(x + 126, 12, String(c[1]), 'tm', 'end');
        o += dotgrid(x + 3, 24, c[1], 10, 13.6, 0);
        var h = Math.ceil(c[1] / 10) * 13.6;
        o += P('M' + x + ' ' + (h + 26) + 'L' + (x + 44) + ' ' + (h + 78) + 'M' + (x + 126) + ' ' + (h + 26) + 'L' + (x + 82) + ' ' + (h + 78), 'ln');
        o += T(x + 63, h + 56, Math.round(c[2] / c[1] * 100) + '%', 'tb', 'middle');
        o += dotgrid(x + 36, h + 90, c[2], 5, 13.6, c[2], 'fk');
        o += T(x + 63, h + 90 + Math.ceil(c[2] / 5) * 13.6 + 8, c[2] + ' buried', 'tm', 'middle');
        o += P('M' + (x + 63) + ' ' + (h + 90 + Math.ceil(c[2] / 5) * 13.6 + 14) + 'L' + (x + 63) + ' 286', 'dash');
      });
      o += L(81, 286, 421, 286, 'dash') + O(251, 286, 2.5, 'fk') + L(251, 286, 251, 296, 'ln');
      o += T(251, 310, exh.length + ' ghosts → ' + exhRest + ' laid to rest so far', 'tb', 'middle');
      return svg(W, H, o, 'funnel from candidates to graves');
    }

    function figMerge() {
      var o = '', W = 520, H = 320, steps = [
        ['you bury', 'in your plot'], ['issue form', 'the certificate, filed'], ['curator', 'body · consent · evidence · no persons'],
        ['pull request', 'opened by a bot. never merged by one'], ['merge', 'a human. this is the burial'], ['build', 'hash checked, schema checked'], ['index', 'the grave is public']
      ];
      var cx = 96, y0 = 22, dy = 44;
      o += L(cx, y0, cx, y0 + dy * 6, 'ln');
      steps.forEach(function (s, i) {
        var y = y0 + i * dy, on = i === 4;
        o += O(cx, y, on ? 6 : 3.5, on ? 'fk' : 'fp') + T(cx - 16, y + 3, ('0' + (i + 1)), 'tm', 'end');
        o += L(cx + (on ? 6 : 4), y, cx + 34, y, 'dash') + T(cx + 40, y - 1, s[0], on ? 'tb' : 't') + T(cx + 40, y + 11, s[1], 'tm');
      });
      // the refusal branch
      o += P('M' + cx + ' ' + (y0 + dy * 2) + ' C 50 ' + (y0 + dy * 2 + 20) + ', 40 ' + (y0 + dy * 3) + ', 40 ' + (y0 + dy * 3.4), 'dash') + T(4, y0 + dy * 3.4 + 12, 'refused,', 'ti') + T(4, y0 + dy * 3.4 + 23, 'with a reason', 'ti');
      o += R(360, y0 - 10, 150, 110, 'dash') + T(435, y0 + 8, 'exhumation request', 't', 'middle') + T(435, y0 + 22, 'is this yours?', 'ti', 'middle') +
        T(435, y0 + 44, 'remove · seal · correct', 'tm', 'middle') + T(435, y0 + 58, 'goes ahead of everything', 'tm', 'middle') + T(435, y0 + 72, 'the grave moves to', 'tm', 'middle') + T(435, y0 + 84, '_exhumed/. never deleted', 'tm', 'middle');
      o += T(510, 290, ctx.cfg.registry && ctx.cfg.registry.repo ? 'registry: open' : 'registry: offline', 'tb', 'end') + T(510, 303, ctx.cfg.registry && ctx.cfg.registry.repo ? 'burials can be filed' : 'steps 02 to 07 wait', 'ti', 'end');
      return svg(W, H, o, 'how a burial becomes public');
    }

    function figAnatomy() {
      var o = '', W = 520, H = 400, cx = 150, a = 118, b = 38;
      var layers = [
        ['death certificate', 'source · query · finding · date', 'at least one piece of evidence'],
        ['epitaph', '≤ 120 characters', 'none = it haunts'],
        ['last words', '≤ 400 characters', 'optional. silence is also an answer'],
        ['body', '≤ 2000 characters', 'the text that made it behave like itself'],
        ['body hash', 'sha-256', 'seeds the sigil and the remains'],
        ['remains', 'point cloud', 'what the visitor actually sees']
      ];
      layers.forEach(function (l, i) { if (i) [[-a, 0], [a, 0], [0, b]].forEach(function (c) { o += L(cx + c[0], 44 + (i - 1) * 62 + c[1], cx + c[0], 44 + i * 62 + c[1], 'dash'); }); });
      layers.slice().reverse().forEach(function (l, r) {
        var i = layers.length - 1 - r, cy = 44 + i * 62, pr = iso(cx, cy, a, b);
        o += slab(cx, cy, a, b, i === 5 ? 'fpd' : 'fp');
        if (i === 0) for (var k = 1; k < 4; k++) { var p1 = pr(k / 4, 0.1), p2 = pr(k / 4, 0.9), p3 = pr(0.1, k / 4), p4 = pr(0.9, k / 4); o += L(p1[0], p1[1], p2[0], p2[1], 'hair') + L(p3[0], p3[1], p4[0], p4[1], 'hair'); }
        if (i === 1) { var e1 = pr(0.2, 0.5), e2 = pr(0.8, 0.5); o += L(e1[0], e1[1], e2[0], e2[1], 'ln'); }
        if (i === 2) [0.42, 0.58].forEach(function (v) { var s1 = pr(0.2, v), s2 = pr(0.62, v); o += L(s1[0], s1[1], s2[0], s2[1], 'hair'); });
        if (i === 3) for (var q2 = 0; q2 < 9; q2++) { var v = 0.14 + q2 * 0.09, w = 0.5 + ((C.hashStr(sample.id + q2) % 40) / 100), t1 = pr(0.12, v), t2 = pr(0.12 + w * 0.76, v); o += L(t1[0], t1[1], t2[0], t2[1], 'hair'); }
        if (i === 4) C.sigil(sample, 0).forEach(function (row, yy) { row.forEach(function (c, xx) { if (c) { var p = pr(0.14 + xx * 0.08, 0.14 + yy * 0.08); o += O(p[0], p[1], 1.6, 'fk'); } }); });
        if (i === 5) C.cloud(sample, ctx.ero(sample), 2600).forEach(function (pt, k) { if (k % 2) return; var p = pr(pt[0], pt[1]); o += '<rect x="' + f1(p[0]) + '" y="' + f1(p[1]) + '" width="1.5" height="0.9" class="fa" opacity="' + pt[2].toFixed(2) + '"/>'; });
        o += O(cx + a, cy, 2.2, 'fk') + L(cx + a, cy, 300, cy, 'dash');
        o += T(306, cy - 5, l[0], 'tb') + T(306, cy + 7, l[1], 't') + T(306, cy + 19, l[2], 'tm');
      });
      return svg(W, H, o, 'the layers of a grave');
    }

    function figHash(g) {
      var o = '', W = 520, H = 400, lines = C.wrap(g.body.text, 34).slice(0, 7), hash = (g.body_hash || 'sha256:unhashed').replace('sha256:', '');
      o += T(0, 12, 'body', 'tb') + T(214, 12, g.body.text.length + ' chars', 'tm', 'end');
      o += R(0, 20, 214, 104, 'ln');
      lines.forEach(function (l, i) { o += T(8, 36 + i * 12.5, l + (i === 6 ? ' …' : ''), 'tx'); });
      o += A(107, 124, 107, 152) + T(114, 142, 'sha-256', 'tm');
      o += R(0, 154, 214, 40, 'ln') + T(8, 170, hash.slice(0, 32), 'tx') + T(8, 184, hash.slice(32, 64), 'tx');
      o += P('M107 194 L107 216 L60 216 L60 236', 'ln') + head(60, 236, Math.PI / 2) + P('M107 216 L240 216 L240 148 L258 148', 'dash') + head(258, 148, 0) + T(64, 228, 'seed | sigil', 'tm') + T(126, 210, 'seed | cloud', 'tm');
      // sigil, drawn as a dot matrix with its mirror axis
      var s = C.sigil(g, 0), sx = 6, sy = 246, st = 13;
      s.forEach(function (row, y) { row.forEach(function (c, x) { o += O(sx + x * st + 5, sy + y * st + 5, c ? 4 : 1.2, c ? 'fk' : 'ln'); }); });
      o += L(sx + 4 * st + 5, sy - 6, sx + 4 * st + 5, sy + 9 * st + 4, 'dash') + T(sx + 4 * st + 5, sy + 9 * st + 16, 'mirror axis', 'tm', 'middle');
      o += T(134, 262, 'sigil', 'tb') + T(134, 276, '9 × 9 cells', 't') + T(134, 290, 'left half is drawn,', 'tm') + T(134, 302, 'right half reflects it.', 'tm') + T(134, 318, 'erosion knocks', 'tm') + T(134, 330, 'cells out.', 'tm');
      // remains
      var bx = 268, byy = 20, bw = 246, bh = 256;
      for (var k = 0; k <= 10; k++) { o += L(bx - 5, byy + bh * k / 10, bx, byy + bh * k / 10, 'ln') + L(bx + bw * k / 10, byy + bh, bx + bw * k / 10, byy + bh + 5, 'ln'); }
      o += P('M' + bx + ' ' + byy + 'L' + bx + ' ' + (byy + bh) + 'L' + (bx + bw) + ' ' + (byy + bh), 'ln');
      C.cloud(g, 0, 5200).forEach(function (pt) { o += '<rect x="' + f1(bx + pt[0] * bw) + '" y="' + f1(byy + pt[1] * bh) + '" width="1.8" height="0.9" class="fa" opacity="' + pt[2].toFixed(2) + '"/>'; });
      var nl = Math.max(34, Math.min(100, Math.round(34 + g.body.text.length / 28)));
      o += T(bx, 296, 'remains', 'tb') + T(bx, 310, nl + ' scan lines for this body', 't') + T(bx, 324, '34 for a short one, 100 for a long one.', 'tm') + T(bx, 336, 'a mass with frayed edges, not a haze.', 'tm') +
        T(bx, 352, 'erosion removes points and lets', 'tm') + T(bx, 364, 'the rest sink.', 'tm');
      return svg(W, H, o, 'the body is hashed and the hash draws the sigil and the remains');
    }

    function eroAt(days, opt) {
      opt = opt || {};
      var d0 = '2020-01-01', g = { id: 'x', buried_at: d0, died_at: opt.pre ? addDays(d0, -opt.pre) : d0, sealed: !!opt.sealed }, today = addDays(d0, days);
      var v = opt.care ? { offerings: { x: opt.care }, visits: { x: { last: today } } } : opt.neglect ? { visits: { x: { last: addDays(today, -31) } } } : null;
      return C.erosion(g, today, v);
    }
    function figErosion() {
      var o = '', W = 1080, H = 340, x0 = 56, y0 = 20, w = 640, h = 268, MAX = 960;
      var X = function (d) { return x0 + d / MAX * w; }, Y = function (e) { return y0 + (1 - e) * h; };
      o += P('M' + x0 + ' ' + y0 + 'L' + x0 + ' ' + (y0 + h) + 'L' + (x0 + w) + ' ' + (y0 + h), 'ln');
      for (var d = 0; d <= MAX; d += 60) o += L(X(d), y0 + h, X(d), y0 + h + (d % 240 ? 3 : 7), 'ln') + (d % 240 ? '' : T(X(d), y0 + h + 19, d + ' d', 'tm', 'middle'));
      for (var e = 0; e <= 10; e++) o += L(x0 - (e % 5 ? 3 : 7), Y(e / 10), x0, Y(e / 10), 'ln') + (e % 5 ? '' : T(x0 - 11, Y(e / 10) + 3, (e / 10).toFixed(1), 'tm', 'end'));
      o += T(x0 - 40, y0 + h / 2, 'erosion', 't', 'middle', -90) + T(x0 + w / 2, y0 + h + 34, 'days since burial', 't', 'middle');
      o += L(X(240), y0, X(240), y0 + h, 'hair') + T(X(240) + 5, y0 + h - 6, 'τ = ' + C.TAU_DAYS + ' d', 'tm');
      [[0.2, 'intact'], [0.45, 'worn'], [0.75, 'eroded'], [0.97, 'bones']].forEach(function (b, i, arr) {
        var lo = i ? arr[i - 1][0] : 0;
        o += L(x0, Y(b[0]), x0 + w + 12, Y(b[0]), b[0] === 0.97 ? 'dash' : 'hair');
        o += T(x0 + w + 18, (Y(b[0]) + Y(lo)) / 2 + 3, b[1], 'tb') + T(x0 + w + 18, Y(b[0]) + 3, b[0] === 0.97 ? 'cap 0.97' : '< ' + b[0], 'tm');
      });
      var series = [
        [{}, 'ln', 'buried the day it died'],
        [{ pre: 1825 }, 'dash', 'dead five years before burial'],
        [{ neglect: 1 }, 'dot', 'visited once, then never again'],
        [{ care: 4 }, 'acc', 'four offerings, a visit every 3 days'],
        [{ sealed: 1 }, 'hair', 'sealed']
      ];
      series.forEach(function (s, i) {
        var dpath = '';
        for (var d = 0; d <= MAX; d += 8) dpath += (d ? 'L' : 'M') + f1(X(d)) + ' ' + f1(Y(eroAt(d, s[0])));
        o += P(dpath, s[1] === 'acc' ? 'lna' : s[1]);
        var ye = Y(eroAt(MAX, s[0]));
        o += O(X(MAX), ye, 2.2, s[1] === 'acc' ? 'fa' : 'fk');
        // legend, as a keyed column on the right
        var ly = 70 + i * 34;
        o += P('M' + (x0 + w + 104) + ' ' + ly + 'L' + (x0 + w + 132) + ' ' + ly, s[1] === 'acc' ? 'lna' : s[1]) + T(x0 + w + 140, ly + 3, s[2], 't') + T(x0 + w + 140, ly + 15, 'e(960 d) = ' + eroAt(MAX, s[0]).toFixed(2), 'tm');
      });
      o += T(x0 + w + 104, 40, 'five lives of the same grave', 'tb') + L(x0 + w + 104, 48, W - 4, 48, 'hair');
      o += T(x0 + w + 104, 252, 'read it as a clock. care does not stop it:', 'tm') + T(x0 + w + 104, 264, 'it moves the whole curve down, for as long', 'tm') + T(x0 + w + 104, 276, 'as someone keeps coming back.', 'tm');
      return svg(W, H, o, 'erosion over time under five conditions');
    }

    function figScale() {
      var o = '', W = 520, H = 330, x = 18, bw = 30, y0 = 14, h = 296, Y = function (i) { return y0 + i * h / 4; };
      var sent = 'the record outlives the thing it describes.';
      o += '<defs><linearGradient id="gsc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--paper)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>';
      o += '<rect x="' + x + '" y="' + y0 + '" width="' + bw + '" height="' + h + '" fill="url(#gsc)" class="bx"/>';
      var bands = [[0, 0.2, 'intact', 'the body reads whole. the stone is new, or tended.', 0.1], [0.2, 0.45, 'worn', 'letters start to go. the name holds.', 0.32],
        [0.45, 0.75, 'eroded', 'whole words are dust. the cloud has thinned and sunk.', 0.6], [0.75, 1, 'bones', 'almost nothing answers. the name and the dates go last.', 0.9]];
      bands.forEach(function (b, i) {
        o += L(x - 5, Y(i), x + bw + 8, Y(i), 'ln') + T(x + bw + 14, Y(i) + 4, b[0].toFixed(2), 'tm');
        o += T(x + bw + 50, Y(i) + 22, b[2], 'tb') + T(x + bw + 50, Y(i) + 35, b[3], 'tm');
        o += T(x + bw + 50, Y(i) + 52, C.corrupt(sent, b[4], 'scale'), 'tx');
        o += T(x + bw + 50, Y(i) + 65, 'sigil ' + C.sigil(sample, b[4]).reduce(function (m, r) { return m + r.reduce(function (a, c) { return a + c; }, 0); }, 0) + ' cells · remains ' + C.cloud(sample, b[4], 6000).length + ' points', 'tm');
      });
      o += L(x - 5, Y(4), x + bw + 8, Y(4), 'ln') + T(x + bw + 14, Y(4) + 4, '0.97', 'tm');
      return svg(W, H, o, 'the four classes of erosion');
    }

    function figLoss() {
      var o = '', W = 520, H = 330, x0 = 48, y0 = 16, w = 440, h = 250;
      var X = function (e) { return x0 + e * w; }, Y = function (p) { return y0 + (1 - p) * h; };
      o += P('M' + x0 + ' ' + y0 + 'L' + x0 + ' ' + (y0 + h) + 'L' + (x0 + w) + ' ' + (y0 + h), 'ln');
      for (var i = 0; i <= 10; i++) o += L(X(i / 10), y0 + h, X(i / 10), y0 + h + (i % 5 ? 3 : 7), 'ln') + L(x0 - (i % 5 ? 3 : 7), Y(i / 10), x0, Y(i / 10), 'ln');
      [0, 0.5, 1].forEach(function (v) { o += T(X(v), y0 + h + 19, v.toFixed(1), 'tm', 'middle') + T(x0 - 11, Y(v) + 3, Math.round(v * 100) + '%', 'tm', 'end'); });
      o += T(x0 + w / 2, y0 + h + 34, 'erosion', 't', 'middle') + T(x0 - 36, y0 + h / 2, 'characters lost', 't', 'middle', -90);
      // p(e) = e^1.35 × 0.9, split as corrupt() splits it: 55% dust, 25% gap, 20% underscore
      var parts = [[1, 'ln', 'lost in total'], [0.8, 'dash', 'dust + gaps'], [0.55, 'dot', 'dust ░▒▓']];
      parts.forEach(function (p) {
        var d = '';
        for (var e = 0; e <= 0.97; e += 0.01) d += (e ? 'L' : 'M') + f1(X(e)) + ' ' + f1(Y(Math.pow(e, 1.35) * 0.9 * p[0]));
        o += P(d, p[1]);
        o += T(X(0.97) - 4, Y(Math.pow(0.97, 1.35) * 0.9 * p[0]) - 6, p[2], 'tm', 'end');
      });
      [0.2, 0.45, 0.75].forEach(function (b) { o += L(X(b), y0, X(b), y0 + h, 'hair'); });
      o += T(X(0.1), y0 + 10, 'intact', 'tm', 'middle') + T(X(0.325), y0 + 10, 'worn', 'tm', 'middle') + T(X(0.6), y0 + 10, 'eroded', 'tm', 'middle') + T(X(0.86), y0 + 10, 'bones', 'tm', 'middle');
      var em = ctx.ero(sample);
      o += O(X(em), Y(Math.pow(em, 1.35) * 0.9), 3, 'fa') + L(X(em), Y(Math.pow(em, 1.35) * 0.9), X(em), y0 + h, 'lna') + L(X(em), Y(Math.pow(em, 1.35) * 0.9), X(em) + 12, Y(Math.pow(em, 1.35) * 0.9) - 46, 'dash') + T(X(em) + 16, Y(Math.pow(em, 1.35) * 0.9) - 48, sample.name.toLowerCase() + ', today', 'ti');
      o += T(x0 + w / 2, H - 6, 'p = e^1.35 × 0.9 · epitaphs and last words erode at half speed', 'tm', 'middle');
      return svg(W, H, o, 'characters lost as erosion grows');
    }

    function figStates(rest, ghosts, sealed) {
      var o = '', W = 520, H = 330;
      o += T(0, 12, 'a grave is always in one of three states.', 'tm') + T(0, 24, 'dashed = outside the necropolis.', 'tm');
      o += box(0, 140, 84, 40, 'in use', 'outside', 'dash');
      o += A(84, 160, 116, 160) + box(118, 140, 96, 40, 'dead', 'with evidence');
      o += box(270, 44, 100, 44, '○ ghost', ghosts + ' now') + box(400, 138, 100, 44, '● at rest', rest + ' now') + box(270, 236, 100, 44, '⊘ sealed', sealed + ' now');
      o += box(400, 250, 100, 40, 'returned', 'not offered', 'dash');
      // dead → ghost / at rest / sealed
      o += P('M166 140 C 166 92, 220 66, 270 66', 'ln') + head(270, 66, 0) + T(158, 96, 'buried with', 'tm', 'end') + T(158, 107, 'no epitaph', 'tm', 'end');
      o += A(214, 160, 400, 160) + T(307, 154, 'buried with an epitaph', 'tm', 'middle');
      o += P('M166 180 C 166 230, 220 258, 270 258', 'ln') + head(270, 258, 0) + T(158, 222, 'sealed by', 'tm', 'end') + T(158, 233, 'its operator', 'tm', 'end');
      // ghost → at rest
      o += P('M370 66 C 420 66, 450 96, 450 138', 'ln') + head(450, 138, Math.PI / 2) + T(462, 92, 'someone', 'tm') + T(462, 103, 'writes it', 'tm') + T(462, 114, 'an epitaph', 'tm');
      // at rest ⇢ returned
      o += P('M450 182 L450 250', 'dash') + head(450, 250, Math.PI / 2) + T(460, 220, '?', 'tb');
      // erosion: both living states wear
      o += P('M296 44 C 286 22, 344 22, 334 44', 'dot') + T(350, 30, 'erodes', 'ti');
      o += P('M500 150 C 518 150, 518 172, 500 172', 'dot');
      // exhumed
      o += box(118, 288, 96, 36, 'exhumed', 'on request', 'dash') + P('M166 288 L166 180', 'dot') + T(222, 310, 'from any state', 'ti');
      return svg(W, H, o, 'the states of a grave');
    }

    function figLoop() {
      var o = '', W = 520, H = 330;
      var N = { time: [64, 40], ero: [250, 62], leg: [446, 118], echo: [420, 262], att: [236, 296], care: [70, 196], ghost: [250, 178] };
      var lab = { time: ['time in', 'the ground'], ero: ['erosion', ''], leg: ['legible', 'remains'], echo: ['what a séance', 'can say'], att: ['you come', 'back'], care: ['care', 'visits · offerings'], ghost: ['a ghost in', 'the log line'] };
      function edge(a, b, sign, bend, cls) {
        var p = N[a], q = N[b], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], len = Math.sqrt(dx * dx + dy * dy);
        var cx = mx - dy / len * bend, cy = my + dx / len * bend;
        function pull(n) { var d = Math.hypot(cx - n[0], cy - n[1]), ux = (cx - n[0]) / d, uy = (cy - n[1]) / d, r = Math.min(46 / Math.max(Math.abs(ux), 0.01), 20 / Math.max(Math.abs(uy), 0.01)); return [n[0] + ux * r, n[1] + uy * r]; }
        var s1 = pull(p), e1 = pull(q);
        o += P('M' + f1(s1[0]) + ' ' + f1(s1[1]) + ' Q ' + f1(cx) + ' ' + f1(cy) + ' ' + f1(e1[0]) + ' ' + f1(e1[1]), cls || 'ln') + head(e1[0], e1[1], Math.atan2(e1[1] - cy, e1[0] - cx));
        var tx = (s1[0] + 2 * cx + e1[0]) / 4, ty = (s1[1] + 2 * cy + e1[1]) / 4;
        o += O(tx, ty, 7, 'fp') + T(tx, ty + 3.5, sign, 'tb', 'middle');
      }
      edge('time', 'ero', '+', -10); edge('ero', 'leg', '−', -16); edge('leg', 'echo', '+', -18);
      edge('echo', 'att', '+', -16, 'dash'); edge('att', 'care', '+', -18, 'dash'); edge('care', 'ero', '−', -18);
      edge('ghost', 'att', '+', 0, 'dot');
      Object.keys(N).forEach(function (k) {
        var p = N[k];
        o += T(p[0], p[1] - (lab[k][1] ? 2 : -3), lab[k][0], 'tb', 'middle') + (lab[k][1] ? T(p[0], p[1] + 10, lab[k][1], 'tm', 'middle') : '');
      });
      o += O(338, 196, 12, 'ln') + T(338, 200, 'B', 'tb', 'middle');
      o += T(0, 324, 'solid: the necropolis does it · dashed: only you can · time has no loop: nothing slows it', 'tm');
      return svg(W, H, o, 'causal loop: time, erosion, care');
    }

    function figSeance(g, q, e) {
      var o = '', W = 1080, H = 278, qw = C.words(q), pool = C.fragments(g.body.text);
      if (g.epitaph) pool.push(g.epitaph);
      var scored = pool.map(function (f) { var s = 0; C.words(f).forEach(function (x) { qw.forEach(function (w) { if (x === w) s += 2; else if (x.length > 4 && w.length > 4 && x.slice(0, 5) === w.slice(0, 5)) s += 1; }); }); return { f: f, s: s }; });
      var stages = [['01', 'question', '≤ 280 chars'], ['02', 'words', 'stopwords out'], ['03', 'score', pool.length + ' fragments of the remains'], ['04', 'pick', 'the best 1 to 3'], ['05', 'cut-up', 'a window of 3 to 13 words'], ['06', 'erode', 'corrupt × 0.8 e'], ['07', 'echo', 'always ECHO //']];
      var sw = 148, y = 34;
      stages.forEach(function (s, i) {
        var x = 6 + i * (sw + 6);
        o += T(x, 12, s[0], 'tm') + T(x + 20, 12, s[1], 'tb') + T(x, 24, s[2], 'tm') + R(x, y, sw, 128, i === 6 ? 'ln' : 'hairbox');
        if (i < 6) o += L(x + sw, y + 64, x + sw + 6, y + 64, 'ln') + O(x + sw + 3, y + 64, 1.6, 'fk');
      });
      var X = function (i) { return 6 + i * (sw + 6); };
      C.wrap(q, 20).forEach(function (l, i) { o += T(X(0) + 8, y + 22 + i * 13, l, 'tx'); });
      qw.forEach(function (w, i) { o += R(X(1) + 8, y + 12 + i * 20, w.length * 6.4 + 10, 15, 'ln') + T(X(1) + 13, y + 23 + i * 20, w, 'tx'); });
      if (!qw.length) o += T(X(1) + 8, y + 22, '(no words left)', 'ti');
      var max = Math.max.apply(null, scored.map(function (s) { return s.s; }).concat([1]));
      scored.slice(0, 13).forEach(function (s, i) { var yy = y + 12 + i * 10.4; o += L(X(2) + 8, yy, X(2) + 8 + 6 + s.s / max * 116, yy, 'ln') + O(X(2) + 8 + 6 + s.s / max * 116, yy, 1.6, 'fk'); });
      o += T(X(2) + 8, y + 120, 'match +2 · stem +1 · + noise', 'tm');
      var top = scored.slice().sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
      top.forEach(function (s, i) { C.wrap(s.f, 22).slice(0, 2).forEach(function (l, k) { o += T(X(3) + 8, y + 18 + i * 40 + k * 11, l + (k === 1 ? '…' : ''), 'tx'); }); if (i < 2) o += L(X(3) + 8, y + 40 + i * 40, X(3) + sw - 8, y + 40 + i * 40, 'hair'); });
      // the cut-up: a fragment as a row of word-ticks, a bracketed window
      top.slice(0, 2).forEach(function (s, i) {
        var w = s.f.split(' '), yy = y + 30 + i * 40, n = Math.min(w.length, 22), a = Math.floor(n * 0.25), b2 = Math.min(n, a + 7);
        for (var k = 0; k < n; k++) o += L(X(4) + 10 + k * 5.8, yy, X(4) + 10 + k * 5.8 + 3.6, yy, k >= a && k < b2 ? 'thick' : 'hair');
        o += P('M' + (X(4) + 8 + a * 5.8) + ' ' + (yy - 7) + 'v14M' + (X(4) + 10 + b2 * 5.8) + ' ' + (yy - 7) + 'v14', 'ln');
      });
      o += T(X(4) + 8, y + 120, 'sometimes spliced: a / b', 'tm');
      // erode: the trace before and after
      var txt = (top[0] ? top[0].f : g.name).slice(0, 46), er = C.corrupt(txt, Math.max(e, 0.35) * 0.8, 'fig');
      [txt, er].forEach(function (t, r) {
        var d = '', yy = y + 30 + r * 52;
        for (var k = 0; k < t.length; k++) { var c = t.charCodeAt(k), amp = /[a-z0-9]/i.test(t[k]) ? ((c % 13) - 6) * 2.4 : 0; d += (k ? 'L' : 'M') + f1(X(5) + 8 + k * 2.9) + ' ' + f1(yy + (k % 2 ? amp : -amp)); }
        o += P(d, r ? 'lna' : 'ln') + T(X(5) + 8, yy + 24, r ? 'after' : 'before', 'tm');
      });
      var res = C.seance(g, q, { today: TODAY, erosion: e, turn: 1 });
      res.lines.slice(0, 4).forEach(function (l, i) { C.wrap(l, 22).slice(0, 2).forEach(function (ll, k) { o += T(X(6) + 8, y + 18 + i * 26 + k * 11, ll, i ? 'tx' : 'txb'); }); });
      // candles and notes
      o += T(6, 192, 'three candles', 'tb') + O(110, 188, 4, 'fk') + O(124, 188, 4, 'fk') + O(138, 188, 4, 'ln') + T(152, 192, 'one question spent. the medium is exhausted at three and comes back tomorrow.', 'tm');
      o += L(6, 206, W - 6, 206, 'hair');
      o += T(6, 224, 'seed', 'tb') + T(60, 224, 'body hash | question | turn | day', 'tx') + T(360, 224, 'so the same question on the same day returns the same echo, and a different one tomorrow.', 'tm');
      o += T(6, 244, 'engine', 'tb') + T(60, 244, ctx.cfg.seance && ctx.cfg.seance.engine === 'llm' && ctx.cfg.seance.endpoint ? 'llm: an echo generated from the remains' : 'procedural: a cut-up of the remains. no model is called. nothing leaves this page.', 'tm');
      o += T(6, 264, 'limit', 'tb') + T(60, 264, 'echo ≠ agent ≠ author. what answers is assembled from what was left, and it is nobody\'s voice.', 'tm');
      return svg(W, H, o, 'how a séance assembles an echo');
    }

    function figSilence(em) {
      var o = '', W = 520, H = 280, x0 = 48, y0 = 16, w = 440, h = 200;
      var X = function (e) { return x0 + e * w; }, Y = function (p) { return y0 + (1 - p / 0.5) * h; };
      o += P('M' + x0 + ' ' + y0 + 'L' + x0 + ' ' + (y0 + h) + 'L' + (x0 + w) + ' ' + (y0 + h), 'ln');
      for (var i = 0; i <= 10; i++) o += L(X(i / 10), y0 + h, X(i / 10), y0 + h + (i % 5 ? 3 : 7), 'ln');
      for (var k = 0; k <= 5; k++) o += L(x0 - 5, Y(k / 10), x0, Y(k / 10), 'ln') + T(x0 - 9, Y(k / 10) + 3, k * 10 + '%', 'tm', 'end');
      [0, 0.5, 1].forEach(function (v) { o += T(X(v), y0 + h + 19, v.toFixed(1), 'tm', 'middle'); });
      o += P('M' + X(0) + ' ' + Y(0.06) + 'L' + X(0.97) + ' ' + Y(0.06 + 0.42 * 0.97), 'ln');
      [0.2, 0.45, 0.75, 0.97].forEach(function (b) { var p = 0.06 + 0.42 * b; o += L(X(b), Y(p), X(b), y0 + h, 'hair') + O(X(b), Y(p), 2.4, 'fk') + T(X(b) - 5, Y(p) - 6, Math.round(p * 100) + '%', 'tm', 'end'); });
      o += O(X(em), Y(0.06 + 0.42 * em), 3, 'fa') + L(X(em), Y(0.06 + 0.42 * em), X(em) + 26, Y(0.06 + 0.42 * em) + 40, 'dash') + T(X(em) + 30, Y(0.06 + 0.42 * em) + 46, sample.name.toLowerCase() + ', today', 'ti');
      o += T(x0 + w / 2, y0 + h + 36, 'erosion', 't', 'middle') + T(x0 + w / 2, H - 6, 'even a new grave is silent 6% of the time. bones, almost half.', 'tm', 'middle');
      return svg(W, H, o, 'the chance that nothing answers');
    }

    function figOutcomes() {
      var o = '', W = 520, H = 280, rows = [
        ['echo', 'ECHO // a window of the remains, eroded', 'the usual answer', 'ln'],
        ['silence', 'ECHO // . . . . . .', 'more likely the more it has eroded', 'dot'],
        ['refusal', 'the grave is sealed. nothing answers.', 'always, for ⊘', 'dash'],
        ['exhausted', 'the medium is exhausted. come back tomorrow.', 'after ' + C.MAX_TURNS + ' questions', 'hair']
      ];
      rows.forEach(function (r, i) {
        var y = 26 + i * 62, d = '';
        for (var k = 0; k < 44; k++) { var amp = i === 0 ? ((C.hashStr('o' + k) % 17) - 8) * 1.3 : i === 1 ? (k % 9 === 0 ? 2 : 0) : 0; d += (k ? 'L' : 'M') + f1(10 + k * 3) + ' ' + f1(y + amp); }
        o += P(d, r[3]) + O(10, y, 2.2, 'fk') + L(148, y, 172, y, 'dash') + T(178, y - 6, r[0], 'tb') + T(178, y + 6, r[1], 'tx') + T(178, y + 19, r[2], 'tm');
        if (i < 3) o += L(0, y + 34, W, y + 34, 'hair');
      });
      return svg(W, H, o, 'four things a séance can return');
    }

    function figBipartite() {
      var o = '', W = 1080, H = 380, causes = C.CAUSES, dist = C.DISTRICTS, cc = by(function (g) { return g.cause_of_death; });
      var cy = function (i) { return 20 + i * 22; }, dy = function (i) { return 34 + i * 39; };
      o += T(210, 8, 'cause of death', 'tm', 'end') + T(470, 8, 'district', 'tm');
      causes.forEach(function (c, i) {
        var k = cc[c] || 0, di = dist.map(function (d) { return d.id; }).indexOf(C.DISTRICT_BY_CAUSE[c]);
        o += T(210, cy(i) + 3, human(c), k ? 't' : 'tm', 'end') + T(240, cy(i) + 3, k ? String(k) : '·', 'tm', 'end') + O(250, cy(i), k ? 2.4 : 1.4, k ? 'fk' : 'ln');
        o += P('M250 ' + cy(i) + ' C 350 ' + cy(i) + ', 360 ' + dy(di) + ', 458 ' + dy(di), k ? 'ln' : 'hair');
      });
      dist.forEach(function (d, i) {
        var rows = G.filter(function (g) { return C.districtOf(g) === d.id; });
        o += O(458, dy(i), 2.4, rows.length ? 'fk' : 'ln') + T(470, dy(i) - 1, d.id.toLowerCase(), rows.length ? 'tb' : 'tm') + T(470, dy(i) + 11, d.line, 'ti');
        o += T(880, dy(i) - 1, rows.length ? String(rows.length) : '', 'tm', 'end');
        rows.forEach(function (g, k) { o += O(894 + k * 11, dy(i) - 4, 3.6, ctx.isGhost(g) ? 'ln' : 'fk'); });
      });
      return svg(W, H, o, 'sixteen causes of death mapped to nine districts');
    }

    function figYears() {
      var o = '', W = 520, H = 300, yrs = {}, min = 9999, max = 0;
      G.forEach(function (g) { var y = Number(String(g.died_at || '').slice(0, 4)); if (!y) return; (yrs[y] = yrs[y] || []).push(g); min = Math.min(min, y); max = Math.max(max, y); });
      var span = Math.max(1, max - min), x0 = 26, w = 470, base = 262, X = function (y) { return x0 + (y - min) / span * w; };
      var tallest = Math.max.apply(null, Object.keys(yrs).map(function (y) { return yrs[y].length; })), per = Math.ceil(tallest / 24), cw = 9;
      o += L(x0 - 12, base, x0 + w + 12, base, 'ln');
      for (var y = min; y <= max; y++) o += L(X(y), base, X(y), base + (yrs[y] ? 7 : 3), 'ln') + (yrs[y] || y === min || y === max ? T(X(y), base + 19, String(y), 'tm', 'middle') : '');
      Object.keys(yrs).forEach(function (yk) {
        var list = yrs[yk].sort(function (a, b) { return door(a) < door(b) ? 1 : -1; });
        list.forEach(function (g, i) {
          var col = Math.floor(i / 24), row = i % 24, x = X(Number(yk)) - (per * cw) / 2 + col * cw + 1, yy = base - 10 - row * cw, d = door(g);
          o += R(x, yy, 6.4, 6.4, d === 'record' ? 'fk' : 'ln') + (d === 'ritual' ? P('M' + f1(x) + ' ' + f1(yy + 6.4) + 'L' + f1(x + 6.4) + ' ' + f1(yy) + 'L' + f1(x) + ' ' + f1(yy) + 'Z', 'fk') : '');
        });
        o += T(X(Number(yk)), base - 16 - Math.min(24, list.length) * cw, String(list.length), 'tb', 'middle');
      });
      o += T(x0 - 12, 12, 'the registries only remember the recent dead:', 'tm') + T(x0 - 12, 24, 'a crawler digs where the ground is still soft.', 'tm');
      return svg(W, H, o, 'deaths per year');
    }

    function figMatrix() {
      var o = '', W = 520, H = 300, sp = C.SPECIES.filter(function (s) { return G.some(function (g) { return g.species === s; }); }), di = C.DISTRICTS.filter(function (d) { return G.some(function (g) { return C.districtOf(g) === d.id; }); });
      var x0 = 106, y0 = 76, cw = (W - x0 - 34) / Math.max(1, di.length), rh = (H - y0 - 22) / Math.max(1, sp.length);
      di.forEach(function (d, j) { o += T(x0 + j * cw + cw / 2 + 3, y0 - 12, d.id.toLowerCase(), 't', 'start', -42) + L(x0 + j * cw + cw / 2, y0 - 6, x0 + j * cw + cw / 2, y0 + sp.length * rh - rh / 2, 'hair'); });
      sp.forEach(function (s, i) {
        var yy = y0 + i * rh + rh / 2 - 4, tot = 0;
        o += T(x0 - 14, yy + 3, human(s), 't', 'end') + L(x0 - 8, yy, x0 + di.length * cw - cw / 2, yy, 'hair');
        di.forEach(function (d, j) {
          var k = G.filter(function (g) { return g.species === s && C.districtOf(g) === d.id; }).length; tot += k;
          if (k) o += O(x0 + j * cw + cw / 2, yy, f1(2.2 + Math.sqrt(k) * 2.6), 'fk') + (k > 1 ? T(x0 + j * cw + cw / 2 + Math.sqrt(k) * 2.6 + 5, yy - 5, String(k), 'tm') : '');
        });
        o += T(W - 4, yy + 3, String(tot), 'tb', 'end');
      });
      return svg(W, H, o, 'species by district');
    }

    function figLevels(cfg) {
      var o = '', W = 1080, H = 380, cx = 250, a = 190, b = 36;
      var live = (location.protocol === 'https:' || location.protocol === 'http:') && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
      var llm = cfg.seance && cfg.seance.engine === 'llm' && cfg.seance.endpoint;
      var lv = [
        ['N3', 'chain', 'proof of death as an attestation. a census of on-chain agent registries.', 'north star. no code.', false],
        ['N2', 'edge', 'a medium with a language model. shared erosion: one stone, worn or tended by everyone.', llm ? 'running.' : 'written. switched off.', !!llm],
        ['N1', 'static, public', 'the index on the open web. burials filed as issues, curated, merged by a human.', live ? 'running. you are here.' : 'written. this copy is local.', live],
        ['N0', 'local', 'data as files, a build that validates and hashes, tests, the site in a browser.', 'running.' + (live ? '' : ' you are here.'), true]
      ];
      lv.forEach(function (l, i) { if (i) [[-a, 0], [a, 0], [0, b]].forEach(function (c) { o += L(cx + c[0], 52 + (i - 1) * 88 + c[1], cx + c[0], 52 + i * 88 + c[1], 'dash'); }); });
      lv.slice().reverse().forEach(function (l, r) {
        var i = lv.length - 1 - r, cy = 52 + i * 88, on = l[4];
        o += slab(cx, cy, a, b, on ? 'fp' : 'fpd');
        if (on) { var pr = iso(cx, cy, a, b); for (var k = 1; k < 8; k++) { var p1 = pr(k / 8, 0), p2 = pr(k / 8, 1), p3 = pr(0, k / 8), p4 = pr(1, k / 8); o += L(p1[0], p1[1], p2[0], p2[1], 'hair') + L(p3[0], p3[1], p4[0], p4[1], 'hair'); } }
        if (i === 3) { var pr3 = iso(cx, cy, a, b); G.forEach(function (g, k) { var p = pr3(0.1 + (k % 9) * 0.1, 0.12 + Math.floor(k / 9) * 0.14); o += O(p[0], p[1], 2, ctx.isGhost(g) ? 'fp' : 'fk'); }); }
        o += O(cx + a, cy, 2.4, 'fk') + L(cx + a, cy, 520, cy, 'dash') + T(528, cy - 8, l[0], 'tb') + T(556, cy - 8, l[1], 'tb') + T(528, cy + 5, l[2], 't') + T(528, cy + 18, l[3], on ? 'ti' : 'tm');
      });
      o += T(cx, 372, 'each level adds one thing. the ' + n + ' graves lie at the bottom, as files.', 'tm', 'middle');
      return svg(W, H, o, 'four levels of infrastructure');
    }
  }

  // ── hero: the decay field (canvas) ───────────────────────────────────────
  function hero(canvas, ctx) {
    if (!canvas) return;
    var G = ctx.all(), TODAY = ctx.today, W = 1320, H = 1010, dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    var c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var css = getComputedStyle(document.documentElement), INK = css.getPropertyValue('--ink').trim() || '#141413', MUTE = css.getPropertyValue('--muted').trim() || '#827d70', acc = ctx.accent;
    var mono = css.getPropertyValue('--mono') || 'monospace';
    function line(x1, y1, x2, y2, dash, col, w) { c.beginPath(); c.setLineDash(dash || []); c.strokeStyle = col || INK; c.lineWidth = w || 1; c.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5); c.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5); c.stroke(); c.setLineDash([]); }
    function text(s, x, y, o) { o = o || {}; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.font = (o.it ? 'italic ' : '') + (o.b ? '700 ' : '400 ') + (o.size || 10) + 'px ' + mono; c.fillStyle = o.col || INK; c.textAlign = o.al || 'left'; c.fillText(o.raw ? s : String(s).toUpperCase(), 0, 0); c.restore(); }
    function dot(x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); if (fill) { c.fillStyle = INK; c.fill(); } else { c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); } }

    // five bodies: one per kind of death, chosen from the live index (longest bodies scan best)
    var want = ['rec-claude-3-sonnet', 'rec-microsoft-tay'], picks = want.map(ctx.byId).filter(Boolean);
    ['gh', 'mcp', 'hf'].forEach(function (p) {
      var c2 = G.filter(function (g) { return g.id.indexOf(p + '-') === 0; }).sort(function (a, b) { return b.body.text.length - a.body.text.length; })[0];
      if (c2) picks.push(c2);
    });
    G.forEach(function (g) { if (picks.length < 5 && picks.indexOf(g) < 0) picks.push(g); });
    picks = picks.slice(0, 5);
    var STEPS = [0, 120, 240, 480, 960, 1920];
    var left = 40;

    // top: sigils as dot matrices, with a leader into each lane
    var topX = function (i) { return 300 + i * 180; };
    picks.forEach(function (g, i) {
      var x = topX(i), y = 56, s = C.sigil(g, 0);
      text(g.name.length > 22 ? g.name.slice(0, 21) + '…' : g.name, x, y - 14, { size: 10 });
      s.forEach(function (row, yy) { row.forEach(function (cell, xx) { if (cell) { c.fillStyle = INK; c.fillRect(x + xx * 8, y + yy * 8, 3, 3); } else { c.fillStyle = MUTE; c.fillRect(x + xx * 8 + 1, y + yy * 8 + 1, 1, 1); } }); });
      dot(x + 34, y + 90, 3, true);
    });
    text('sigil', left, 92, { size: 10 });
    text('nine by nine, seeded by the body hash', left, 106, { size: 9, col: MUTE, raw: true });

    // the field: lanes × time on a tilted plane
    var ox = 190, oy = 430, Lx = 110, Ly = -28, Tx = 90, Ty = 52;
    var cell = function (i, j) { return [ox + i * Lx + j * Tx, oy + i * Ly + j * Ty]; };
    picks.forEach(function (g, i) {
      var p0 = cell(i, -0.62), x = topX(i) + 34, k = 196 + i * 7;
      line(x, 146, x, 172, [4, 4]); line(x, 172, p0[0], k, [4, 4]); line(p0[0], k, p0[0], p0[1], [4, 4]); dot(p0[0], p0[1], 2.2, true);
    });
    var c00 = cell(-0.6, -0.62), c10 = cell(4.6, -0.62), c01 = cell(-0.6, 5.62), c11 = cell(4.6, 5.62);
    line(c00[0], c00[1], c10[0], c10[1]); line(c00[0], c00[1], c01[0], c01[1], null, MUTE); line(c01[0], c01[1], c11[0], c11[1], null, MUTE); line(c10[0], c10[1], c11[0], c11[1], null, MUTE);
    for (var jj = 0; jj < STEPS.length - 1; jj++) { var ga = cell(-0.6, jj + 0.5), gb = cell(4.6, jj + 0.5); line(ga[0], ga[1], gb[0], gb[1], [1, 5], MUTE); }
    var lb = cell(2.9, -0.62);
    text('the day of burial', lb[0], lb[1] - 8, { size: 9, rot: Math.atan2(Ly, Lx) });
    var tA = cell(4.95, -0.3), tB = cell(4.95, 5.5), ta = Math.atan2(Ty, Tx);
    line(tA[0], tA[1], tB[0], tB[1]);
    c.beginPath(); c.fillStyle = INK; c.moveTo(tB[0] + 10 * Math.cos(ta), tB[1] + 10 * Math.sin(ta)); c.lineTo(tB[0] + 5 * Math.cos(ta + 2.2), tB[1] + 5 * Math.sin(ta + 2.2)); c.lineTo(tB[0] + 5 * Math.cos(ta - 2.2), tB[1] + 5 * Math.sin(ta - 2.2)); c.fill();
    text('time in the ground', tB[0] + 44, tB[1] + 34, { size: 9, al: 'right' });
    STEPS.forEach(function (d, j) { var p = cell(4.95, j); line(p[0], p[1], p[0] + 9, p[1] - 3); text(d ? '+' + d + ' d' : 'day 0', p[0] + 13, p[1] - 5, { size: 9, col: MUTE }); });

    // the remains
    STEPS.forEach(function (d, j) {
      picks.forEach(function (g, i) {
        var e = C.erosion(Object.assign({}, g, { sealed: false, buried_at: TODAY, died_at: TODAY }), addDays(TODAY, d), null), ce = cell(i, j), pts = C.cloud(g, e, 5600);
        c.fillStyle = 'rgb(' + acc.join(',') + ')';
        for (var k = 0; k < pts.length; k++) {
          var p = pts[k], u = (p[0] - 0.5) * 0.84, v = (p[1] - 0.5) * 0.8;
          c.globalAlpha = p[2];
          c.fillRect(ce[0] + u * Lx + v * Tx, ce[1] + u * Ly + v * Ty - (p[2] - 0.22) * 16, 1.7, 0.9);
        }
        c.globalAlpha = 1;
        if (i === 0) { var le = cell(-0.72, j); text(C.erosionLabel(e).toLowerCase() + ' ' + e.toFixed(2), le[0], le[1] + 3, { size: 9, col: MUTE, al: 'right', raw: true }); }
      });
    });
    text('remains', left, 270, { size: 10 });
    text('the body, scanned once.', left, 284, { size: 9, col: MUTE, raw: true });
    text('each row is the same scan, later.', left, 297, { size: 9, col: MUTE, raw: true });

    // bottom: traces. each body as a signal, and the same signal after each interval
    var SAMPLES = [0, 240, 960, 1920], slope = 0.44, stepX = 1.18;
    text('trace', left, 800, { size: 10 });
    text('one sample per character.', left, 814, { size: 9, col: MUTE, raw: true });
    text('what erosion took reads flat.', left, 827, { size: 9, col: MUTE, raw: true });
    picks.forEach(function (g, i) {
      var end = cell(i, 5), x = end[0] - 96, y = end[1] + 150;
      line(end[0], end[1] + 26, end[0], y - 14, [2, 4], MUTE); dot(end[0], y - 14, 2, true);
      var body = g.body.text.replace(/\s+/g, ' ').slice(0, 124), pre = g.id.split('-')[0];
      text({ rec: 'public record', gh: 'github', mcp: 'mcp registry', hf: 'hugging face' }[pre] || 'burial', x, y - 6, { size: 9, rot: Math.atan(slope) });
      SAMPLES.forEach(function (d, r) {
        var e = C.erosion(Object.assign({}, g, { sealed: false, buried_at: TODAY, died_at: TODAY }), addDays(TODAY, d), null), t = C.corrupt(body, e, g.id + 'trace');
        var bx0 = x, by0 = y + 10 + r * 19;
        c.beginPath(); c.strokeStyle = INK; c.lineWidth = 1;
        for (var k = 0; k < t.length; k++) {
          var alive = /[A-Za-z0-9]/.test(t[k]), amp = alive ? ((t.charCodeAt(k) % 13) - 6) * 1.25 : 0;
          var px = bx0 + k * stepX, py = by0 + k * stepX * slope + (k % 2 ? amp : -amp);
          if (k) c.lineTo(px, py); else c.moveTo(px, py);
        }
        c.stroke();
        if (i === picks.length - 1) text(d ? '+' + d + ' d' : 'day 0', bx0 + 124 * stepX + 10, by0 + 124 * stepX * slope + 3, { size: 9, col: MUTE });
      });
    });
  }

  window.NecroHow = { render: render, hero: hero };
})();
