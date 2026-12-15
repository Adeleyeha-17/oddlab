/* OddLab 2 — runs on www.sportybet.com/ng as a bookmark.
 * One panel, one section per sport, one slip for everything, one results page.
 * Records from OddLab 1 carry over (same localStorage keys).
 */
(function () {
  'use strict';
  if (!/sportybet\.com$/.test(location.hostname)) { alert('Open www.sportybet.com/ng first, then tap OddLab.'); return; }
  var old = document.getElementById('oddlab'); if (old) old.remove();
  var oldPanel = document.getElementById('drawiq-panel'); if (oldPanel) oldPanel.remove();

  var TZ = 'Africa/Lagos', DAY = 864e5, HOUR = 3600e3;
  var SR = 'https://stats.fn.sportradar.com/sportybet/en/Europe:Berlin/gismo/';
  var C = { bg: '#0f1412', card: '#19211d', card2: '#24302a', line: '#2a3530', fg: '#eef3f0', mute: '#a7b5ae', f: '#3ddc84', b: '#ff9f43', t: '#e6e65c', bad: '#ff8a7a' };

  // ---------- helpers ----------
  function xhr(method, url, body) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, url, true);
      x.setRequestHeader('Content-Type', 'application/json;charset=UTF-8');
      if (window.operId) x.setRequestHeader('OperId', String(window.operId));
      x.onload = function () { try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(new Error('Bad reply from SportyBet')); } };
      x.onerror = function () { reject(new Error('Network error')); };
      x.send(body ? JSON.stringify(body) : null);
    });
  }
  function getPlain(url) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.onload = function () { if (x.status !== 200) return reject(new Error('HTTP ' + x.status)); try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(new Error('Bad reply')); } };
      x.onerror = function () { reject(new Error('Network error')); };
      x.send();
    });
  }
  function srGet(path) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open('GET', SR + path, true);
      x.onload = function () { try { var j = JSON.parse(x.responseText), d = j && j.doc && j.doc[0]; resolve(d && d.event !== 'exception' ? d.data : null); } catch (e) { resolve(null); } };
      x.onerror = function () { resolve(null); };
      x.send();
    });
  }
  function srId(eventId) { return String(eventId).split(':').pop(); }
  function pool(items, size, fn) {
    var i = 0;
    function next() { if (i >= items.length) return Promise.resolve(); var x = items[i++]; return Promise.resolve().then(function () { return fn(x); }).then(next, next); }
    var w = []; for (var k = 0; k < Math.min(size, items.length); k++) w.push(next());
    return Promise.all(w);
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } }
  function dayKey(ms) { return new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ }); }
  function timeOf(ms) { return new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }); }
  function whenOf(ms) { return dayKey(ms) === dayKey(Date.now()) ? timeOf(ms) : new Date(ms).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short' }) + ' ' + timeOf(ms); }
  function shiftDay(k, n) { return new Date(Date.parse(k + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  function pct(p) { return Math.round(100 * p) + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function walk(o, fn) { if (Array.isArray(o)) { o.forEach(function (x) { walk(x, fn); }); return; } if (!o || typeof o !== 'object') return; fn(o); Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k], fn); }); }
  // margin removed by the power method (beat proportional removal on 211,087 matches)
  function powerFair(odds) {
    var inv = odds.map(function (o) { return 1 / o; }), lo = 0.2, hi = 5, k = 1;
    for (var i = 0; i < 60; i++) { k = (lo + hi) / 2; if (inv.reduce(function (t, x) { return t + Math.pow(x, k); }, 0) > 1) lo = k; else hi = k; }
    return inv.map(function (x) { return Math.pow(x, k); });
  }
  // Reads one finished match from SportyBet. {score, halves} | {void: 1} | null. The 90 minutes only (cup extra time left out).
  function readScore(eventId) {
    return xhr('GET', '/api/ng/factsCenter/event?eventId=' + encodeURIComponent(eventId) + '&productId=3&_t=' + Date.now()).then(function (r) {
      var d = r && r.data; if (!d) return null;
      var ms = String(d.matchStatus || '');
      if (/postpon|cancel|abandon|interrupt|walkover/i.test(ms) || d.status === 5) return { void: 1 };
      var m = /^(\d+)\s*:\s*(\d+)$/.exec(String(d.setScore || '').trim()), ended = /^(ended|aet|ap)$/i.test(ms) || /retired/i.test(ms) || d.status === 3 || d.status === 4;
      if (!m || !ended) return null;
      var gs = (d.gameScore || []).map(function (x) { var z = /^(\d+)\s*:\s*(\d+)$/.exec(String(x).trim()); return z ? [+z[1], +z[2]] : null; });
      var two = gs.length >= 2 && gs[0] && gs[1], more = gs.length > 2 || /^(aet|ap)$/i.test(ms);
      return { score: two && more ? [gs[0][0] + gs[1][0], gs[0][1] + gs[1][1]] : [+m[1], +m[2]], halves: two ? [gs[0][0] + gs[0][1], gs[1][0] + gs[1][1]] : null,
        sets: [+m[1], +m[2]], played: gs.length, retired: /retired/i.test(ms), total: gs.reduce(function (t, z) { return t + (z ? z[0] + z[1] : 0); }, 0) };
    }).catch(function () { return null; });
  }
  function tournaments(sport) {   // every tournament SportyBet lists for a sport: id -> {name, cat}
    return xhr('GET', '/api/ng/factsCenter/popularAndSportList?sportId=sr%3Asport%3A' + sport + '&timeline=&productId=3&_t=' + Date.now()).catch(function () { return null; }).then(function (r) {
      var out = {};
      walk(r && r.data, function (o) {
        if (Array.isArray(o.tournaments)) o.tournaments.forEach(function (t) { if (t && t.id && !out[t.id]) out[t.id] = { name: t.name || '', cat: o.name || '' }; });
      });
      return out;
    });
  }
  function events(sport, marketIds, ids, per) {   // SportyBet's listing for those tournaments, with those markets
    var chunks = [], size = per || 40;
    for (var i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
    return Promise.all(chunks.map(function (c) {
      return xhr('POST', '/api/ng/factsCenter/pcEvents', [{ sportId: 'sr:sport:' + sport, marketId: marketIds, tournamentId: [c] }]).catch(function () { return null; });
    })).then(function (rs) {
      var out = [];
      var seen = {};
      rs.forEach(function (r) { if (r && r.bizCode === 10000) (r.data || []).forEach(function (t) { (t.events || []).forEach(function (e) { if (seen[e.eventId]) return; seen[e.eventId] = 1; e._t = t; out.push(e); }); }); });
      return out;
    });
  }
  function outcomes(m) { var o = {}; (m.outcomes || []).forEach(function (z) { if (z.isActive !== 0 && +z.odds > 1) o[z.id] = +z.odds; }); return o; }

  // ---------- market registry ----------
  // Each market: { id, sport 'f'|'b'|'t', name, chip, run() -> Promise<rows>, record() -> {n, w, need} }
  // A row: { key, eventId, sport, mkt, t, lg, match, pick, why, p, price, sel: {eventId, marketId, outcomeId, specifier} }
  var MARKETS = [], RUNS = {};
  function market(m) { MARKETS.push(m); return m; }
  function runMarket(m) {
    if (!RUNS[m.id]) RUNS[m.id] = SYNC.then(function () { return m.run(); }).then(function (rows) { flush(); return rows; }).catch(function (e) { return { error: e.message || String(e) }; });
    return RUNS[m.id];
  }
  // A market whose own record falls short of what its prices need goes to Testing: still shown in its section, never in Today.
  function status(m) {
    var r = SHARED ? (REC[m.id] || { n: 0, w: 0, need: 0 }) : m.record(), n = r.n;
    if (n < 30) return { on: true, label: 'New', r: r };
    var won = r.w / n, need = r.need / n, se = Math.sqrt(need * (1 - need) / n);
    return won >= need - se ? { on: true, label: 'On', r: r } : { on: false, label: 'Testing', r: r };
  }

  // ---------- slip ----------
  var SLIP_KEY = 'xo_slip_v2';
  function slipGet() { var s = load(SLIP_KEY); return Array.isArray(s.legs) ? s.legs.filter(function (x) { return x.t > Date.now(); }) : []; }
  function slipSet(legs) { save(SLIP_KEY, { legs: legs }); }
  function slipHas(row) { return slipGet().some(function (x) { return x.key === row.key; }); }
  function slipToggle(row) {
    var legs = slipGet();
    if (legs.some(function (x) { return x.key === row.key; })) legs = legs.filter(function (x) { return x.key !== row.key; });
    else {
      legs = legs.filter(function (x) { return x.eventId !== row.eventId; });   // one pick per game
      legs.push({ key: row.key, eventId: row.eventId, sport: row.sport, match: row.match, pick: row.pick, p: row.p, price: row.price, t: row.t, sel: row.sel });
    }
    slipSet(legs);
  }
  function book(legs) {
    return xhr('POST', '/api/ng/orders/share', { selections: legs.map(function (x) { return x.sel; }) }).then(function (r) {
      if (r.bizCode !== 10000 || !r.data || !r.data.shareCode) throw new Error(r.message || 'no code returned');
      return r.data.shareCode;
    });
  }

  // ---------- shared record (Supabase): every user's picks and results, one learning ----------
  var SB = 'https://mpeffmkroridwxosvehf.supabase.co', SBK = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1wZWZmbWtyb3JpZHd4b3N2ZWhmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMjc2NzMsImV4cCI6MjExMjkwMzY3M30.5dV5OizyDJBHDDsJvOdPWuvilHEBea2iRVKprlwG1lI';
  function sb(fn, body) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open('POST', SB + '/rest/v1/rpc/' + fn, true);
      x.setRequestHeader('Content-Type', 'application/json');
      x.setRequestHeader('apikey', SBK);
      x.setRequestHeader('Authorization', 'Bearer ' + SBK);
      x.onload = function () { try { resolve(x.status < 300 ? JSON.parse(x.responseText) : null); } catch (e) { resolve(null); } };
      x.onerror = function () { resolve(null); };
      x.send(JSON.stringify(body || {}));
    });
  }
  var LEARN = {}, REC = {}, SHARED = false, OUT = [];
  var SYNC = Promise.all([sb('learn'), sb('records')]).then(function (r) {
    if (!r[0] || !r[1]) return;
    r[0].forEach(function (x) { LEARN[x.k] = [+x.n, +x.w, +x.e]; });
    r[1].forEach(function (x) { REC[x.mkt] = { n: +x.n, w: +x.w, need: +x.need }; });
    SHARED = true;
  });
  // (won - expected) / (settled + prior) for one learning group, from everyone's results
  function lean(k, prior) { var a = LEARN[k]; return a ? (a[1] - a[2]) / (a[0] + prior) : 0; }
  function track(mkt, sport, e, o) {   // o: {market, outcome, spec, label, chance, p0, price, keys, rule, picked, result, final}
    OUT.push({ mkt: mkt, sport: sport, event_id: e.eventId, kickoff: e.t, league: e.lg || '', home: e.home || '', away: e.away || '',
      market_id: String(o.market), outcome_id: String(o.outcome), spec: o.spec || '', label: o.label || '', chance: Math.round(o.chance * 1e4) / 1e4,
      p0: Math.round(Math.max(0, Math.min(1, o.p0)) * 1e4) / 1e4, price: o.price, keys: o.keys || [], rule: o.rule, picked: !!o.picked, result: o.result || null, final: o.final || null });
  }
  function flush() {
    var b = OUT.splice(0), parts = [];
    for (var i = 0; i < b.length; i += 300) parts.push(b.slice(i, i + 300));
    return pool(parts, 2, function (p) { return sb('add_rows', { r: p }); });
  }

  // Results for everyone: OddLab reads finished games that are still open in the shared record and fills them in.
  function settleShared() {
    return SYNC.then(function () { return SHARED ? sb('due', { lim: 300 }) : null; }).then(function (rows) {
      if (!rows || !rows.length) return;
      var by = {};
      rows.forEach(function (r) { (by[r.event_id] = by[r.event_id] || []).push(r); });
      var out = [];
      return pool(Object.keys(by), 6, function (id) {
        var list = by[id], need = {};
        list.forEach(function (r) { need[r.rule.k] = 1; });
        return readScore(id).then(function (x) {
          if (!x) return;
          if (x.void) { list.forEach(function (r) { out.push({ id: r.id, result: 'V' }); }); return; }
          var sid = srId(id);
          return Promise.all([need.gk ? gTimeline(sid) : null, need.stat ? srGet('match_detailsextended/' + sid) : null]).then(function (z) {
            list.forEach(function (r) { var s = settleRule(r.rule, x, z[0], z[1]); if (s) out.push({ id: r.id, result: s[0], final: s[1] }); });
          });
        });
      }).then(function () {
        var parts = [];
        for (var i = 0; i < out.length; i += 300) parts.push(out.slice(i, i + 300));
        return pool(parts, 2, function (p) { return sb('set_results', { r: p }); });
      });
    });
  }
  function overUnder(v, l, s) { return v === l ? 'P' : ((v > l) === (s === 'O') ? 'W' : 'L'); }
  function settleRule(q, x, tl, ext) {   // ['W'|'L'|'P'|'V', what happened] or null when it cannot be told yet
    var sc = x.score, h = sc[0], a = sc[1], f = h + ':' + a, two = x.played > 2;
    switch (q.k) {
      case '1x2': return [(q.s === '1' ? h > a : q.s === 'X' ? h === a : a > h) ? 'W' : 'L', f];
      case 'dc': return [(q.s === '1X' ? h >= a : q.s === '12' ? h !== a : a >= h) ? 'W' : 'L', f];
      case 'dnb': return [h === a ? 'P' : ((q.s === '1') === (h > a) ? 'W' : 'L'), f];
      case 'gg': return [((h > 0 && a > 0) === (q.s === 'Y')) ? 'W' : 'L', f];
      case 'tot': return [overUnder(q.on === 'home' ? h : q.on === 'away' ? a : h + a, q.l, q.s), f];
      case 'hsh':
        if (!x.halves) return null;
        return [(x.halves[0] > x.halves[1] ? 'H1' : x.halves[1] > x.halves[0] ? 'H2' : 'HE') === q.s ? 'W' : 'L', x.halves.join('-')];
      case 'gk':
        if (!tl) return null;
        return [tl.every(function (v) { return v >= 1; }) ? 'W' : 'L', tl.join(',')];
      case 'stat': {
        if (two) return null;   // stats after extra time are not the 90-minute stats
        var v = ext && ext.values, n = function (k, s) { return v && v[k] && v[k].value && v[k].value[s] != null ? +v[k].value[s] : null; };
        var one = function (s) { return q.st === 'corners' ? n('124', s) : q.st === 'sot' ? n('125', s) : n('40', s) != null ? n('40', s) + 2 * ((n('50', s) || 0) + (n('45', s) || 0)) : null; };
        var hv = one('home'), av = one('away'); if (hv == null || av == null) return null;
        var val = q.part === 'home' ? hv : q.part === 'away' ? av : hv + av;
        return [overUnder(val, q.l, q.s), String(val)];
      }
      case 'pts': { var t = x.sets[0] + x.sets[1]; return [overUnder(t, q.l, q.s), String(t)]; }
      case 'sets': {
        var tot = x.sets[0] + x.sets[1], res = !x.retired ? (tot > q.l ? 'N' : 'S') : (x.played > q.l ? 'N' : null);
        if (!res) return ['V', 'retired'];
        return [res === q.s ? 'W' : 'L', x.sets.join(':')];
      }
    }
    return null;
  }

  // ======================= FOOTBALL =======================
  // ---- Draws: SportyBet's draw price -> P(draw) (fitted on 9,605 matches), corrected per league by its record ----
  var D_LEAGUES = { 'sr:tournament:53': 'Italy Serie B', 'sr:tournament:54': 'Spain Segunda', 'sr:tournament:206': 'Scotland Championship', 'sr:tournament:155': 'Argentina Liga Profesional',
    'sr:tournament:915': 'Iran Pro League', 'sr:tournament:808': 'Egypt Premier League', 'sr:tournament:937': 'Morocco Botola Pro', 'sr:tournament:183': 'France National',
    'sr:tournament:984': 'Tunisia Ligue 1', 'sr:tournament:841': 'Algeria Ligue 1', 'sr:tournament:703': 'Argentina Primera Nacional', 'sr:tournament:1347': 'Argentina Primera B',
    'sr:tournament:649': 'China Super League', 'sr:tournament:39': 'Denmark Superliga' };
  var D_SEED = { 'Italy Serie B': [200, 69.7, 64.9], 'Spain Segunda': [200, 65.6, 66.3], 'Scotland Championship': [200, 71.3, 62.2], 'Argentina Liga Profesional': [200, 63.3, 66.4],
    'China Super League': [200, 74.7, 63.0], 'Denmark Superliga': [200, 70.3, 62.3] };
  var D_A = 0.3407, D_B = 1.3014, D_MIN = 0.30, D_MAX = 6, D_K = 25, D_KEY = 'drawiq_log_v1';
  // dLog[eventId] = [league, home, away, kickoff, pBase, odds, picked, result D|N|V, score]
  var dLog = load(D_KEY);
  function dFactors() {
    var s = {};
    if (SHARED) Object.keys(LEARN).forEach(function (k) { if (k.indexOf('draw:') === 0) s[k.slice(5)] = { n: LEARN[k][0], d: LEARN[k][1], e: LEARN[k][2] }; });
    else
    Object.keys(dLog).forEach(function (id) { var r = dLog[id]; if (r[7] !== 'D' && r[7] !== 'N') return; var t = s[r[0]] = s[r[0]] || { n: 0, d: 0, e: 0 }; t.n++; t.e += r[4]; if (r[7] === 'D') t.d++; });
    var f = {};
    Object.keys(D_SEED).concat(Object.keys(s)).forEach(function (l) { var z = D_SEED[l] || [0, 0, 0], t = s[l] || { d: 0, e: 0 }; f[l] = (z[1] + t.d + D_K) / (z[2] + t.e + D_K); });
    return f;
  }
  function dSettle() {
    var now = Date.now(), due = Object.keys(dLog).filter(function (id) { return !dLog[id][7] && dLog[id][3] + 2.5 * HOUR < now; })
      .sort(function (a, b) { return dLog[b][6] - dLog[a][6]; }).slice(0, 40);
    return pool(due, 6, function (id) {
      return readScore(id).then(function (x) {
        var r = dLog[id];
        if (!x) { if (r[3] < now - 4 * DAY) r[7] = 'V'; return; }
        if (x.void) { r[7] = 'V'; return; }
        r[7] = x.score[0] === x.score[1] ? 'D' : 'N'; r[8] = x.score.join(':');
      });
    }).then(function () { var cut = now - 200 * DAY; Object.keys(dLog).forEach(function (id) { if (dLog[id][3] < cut) delete dLog[id]; }); save(D_KEY, dLog); });
  }
  market({
    id: 'draws', sport: 'f', chip: 'Draws', name: 'Draws',
    record: function () {
      var r = { n: 0, w: 0, need: 0 };
      Object.keys(dLog).forEach(function (id) { var x = dLog[id]; if (x[6] === 1 && (x[7] === 'D' || x[7] === 'N')) { r.n++; r.need += 1 / x[5]; if (x[7] === 'D') r.w++; } });
      return r;
    },
    run: function () {
      var now = Date.now();
      return dSettle().then(function () { return events(1, '1', Object.keys(D_LEAGUES), 20); }).then(function (evs) {
        var fac = dFactors(), byDay = {}, all = [];
        evs.forEach(function (e) {
          var m = (e.markets || []).filter(function (k) { return k.id === '1' && k.status === 0; })[0];
          if (!m || e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 48 * HOUR) return;
          var o = outcomes(m); if (!o['1'] || !o['2'] || !o['3']) return;
          var pm = (1 / o['2']) / (1 / o['1'] + 1 / o['2'] + 1 / o['3']), base = 1 / (1 + Math.exp(-(D_A + D_B * Math.log(pm / (1 - pm)))));
          var lg = D_LEAGUES[e._t.id] || e._t.name, p = Math.min(0.6, Math.max(0.05, base * (fac[lg] || 1)));
          if (!dLog[e.eventId]) dLog[e.eventId] = [lg, e.homeTeamName, e.awayTeamName, e.estimateStartTime, base, o['2'], 0, null, ''];
          var ev = { eventId: e.eventId, t: e.estimateStartTime, lg: lg, home: e.homeTeamName, away: e.awayTeamName };
          e._row = { market: 1, outcome: 2, label: 'Draw', chance: p, p0: base, price: o['2'], keys: ['draw:' + lg], rule: { k: '1x2', s: 'X' } };
          all.push([ev, e._row]);
          if (p < D_MIN || p * o['2'] < 1) return;
          (byDay[dayKey(e.estimateStartTime)] = byDay[dayKey(e.estimateStartTime)] || []).push({ key: e.eventId + '|1|2', eventId: e.eventId, sport: 'f', mkt: 'Draw', t: e.estimateStartTime, lg: lg,
            match: e.homeTeamName + ' v ' + e.awayTeamName, pick: 'Draw', why: 'Fair price ' + (1 / p).toFixed(2), p: p, price: o['2'],
            sel: { eventId: e.eventId, marketId: '1', outcomeId: '2', specifier: null } });
        });
        var rows = [];
        Object.keys(byDay).forEach(function (d) { byDay[d].sort(function (a, b) { return b.p - a.p; }).slice(0, D_MAX).forEach(function (x) { dLog[x.eventId][6] = 1; rows.push(x); }); });
        save(D_KEY, dLog);
        var chosen = {}; rows.forEach(function (x) { chosen[x.eventId] = 1; });
        all.forEach(function (z) { z[1].picked = !!chosen[z[0].eventId]; track('draws', 'f', z[0], z[1]); });
        return rows;
      });
    }
  });

  // ---- 2nd half more goals (market 52, outcome 438): ten years, 75,501 matches: 2nd half 44%, by the price's chance of over 2.5 ----
  var H_EDGES = [0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 1.01];
  var H_BAND = [[0.2721, 0.4241, 0.3038], [0.2826, 0.4252, 0.2923], [0.287, 0.444, 0.269], [0.2972, 0.4418, 0.261], [0.2938, 0.4607, 0.2455], [0.3012, 0.4535, 0.2452], [0.3093, 0.4682, 0.2225]];
  var H_LEAGUES = ['17', '18', '24', '25', '173', '36', '206', '207', '209', '35', '44', '23', '53', '8', '54', '34', '182', '37', '38', '238', '52', '185', '7', '679', '34480'].map(function (n) { return 'sr:tournament:' + n; });
  var H_LOG = 'xo_hsh_log_v1', H_AGG = 'xo_hsh_agg_v1', H_TEAM = 'xo_hsh_teams_v1', H_TOP = 5;
  // hLog[eventId] = [league, home, away, kickoff, table [1st, 2nd, Equal], prices [1st, 2nd, Equal], -1, result 0|1|2|V, halves, chance shown, tournament, picked]
  var hLog = load(H_LOG), hAgg = load(H_AGG), hTeams = load(H_TEAM);
  function hTable(pOver) { for (var i = 0; i < H_EDGES.length; i++) if (pOver <= H_EDGES[i]) return H_BAND[i]; return H_BAND[H_BAND.length - 1]; }
  function hLean(s, k) { return s ? (s[1] - s[2]) / (s[0] + k) : 0; }
  function hChance(base2, lg, home, away) {
    if (SHARED) return Math.min(0.65, Math.max(0.3, base2 + lean('hsh:lg:' + lg, 3000) + lean('hsh:tm:' + home, 1000) + lean('hsh:tm:' + away, 1000)));
    var la = hAgg[lg] ? hAgg[lg][1] : null;
    return Math.min(0.65, Math.max(0.3, base2 + hLean(la, 3000) + hLean(hTeams[home], 1000) + hLean(hTeams[away], 1000)));
  }
  function hSettle() {
    var now = Date.now(), due = Object.keys(hLog).filter(function (id) { return hLog[id][7] == null && hLog[id][3] + 2.5 * HOUR < now; }).slice(0, 100);
    return pool(due, 6, function (id) {
      return readScore(id).then(function (x) {
        var r = hLog[id];
        if (!x || (!x.void && !x.halves)) { if (r[3] < now - 4 * DAY) r[7] = 'V'; return; }
        if (x.void) { r[7] = 'V'; return; }
        var k = x.halves[0] > x.halves[1] ? 0 : x.halves[1] > x.halves[0] ? 1 : 2;
        r[7] = k; r[8] = x.halves[0] + '-' + x.halves[1];
        var a = hAgg[r[0]] = hAgg[r[0]] || [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (var i = 0; i < 3; i++) { a[i][0]++; a[i][2] = Math.round((a[i][2] + r[4][i]) * 1e4) / 1e4; if (i === k) a[i][1]++; }
        [r[1], r[2]].forEach(function (t) { var s = hTeams[t] = hTeams[t] || [0, 0, 0]; s[0]++; s[2] = Math.round((s[2] + r[4][1]) * 1e4) / 1e4; if (k === 1) s[1]++; });
      });
    }).then(function () {
      var cut = now - 30 * DAY; Object.keys(hLog).forEach(function (id) { if (hLog[id][3] < cut) delete hLog[id]; });
      save(H_LOG, hLog); save(H_AGG, hAgg); save(H_TEAM, hTeams);
    });
  }
  market({
    id: 'hsh', sport: 'f', chip: '2nd half', name: '2nd half more goals',
    record: function () {
      var r = { n: 0, w: 0, need: 0 };
      Object.keys(hLog).forEach(function (id) { var x = hLog[id]; if (x[11] === 1 && (x[7] === 0 || x[7] === 1 || x[7] === 2) && x[5][1] > 1) { r.n++; r.need += 1 / x[5][1]; if (x[7] === 1) r.w++; } });
      return r;
    },
    run: function () {
      var now = Date.now(), ids = H_LEAGUES.concat(Object.keys(D_LEAGUES));
      return hSettle().then(function () { return events(1, '18,52', ids, 30); }).then(function (evs) {
        var byDay = {}, allH = [];
        evs.forEach(function (e) {
          if (e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 48 * HOUR) return;
          var ou = (e.markets || []).filter(function (m) { return m.id === '18' && m.specifier === 'total=2.5' && m.status === 0; })[0];
          var hs = (e.markets || []).filter(function (m) { return m.id === '52' && m.status === 0; })[0];
          if (!ou || !hs) return;
          var o = outcomes(ou), h = outcomes(hs);
          if (!o['12'] || !o['13'] || !h['438']) return;
          var lg = D_LEAGUES[e._t.id] || e._t.name, pOver = powerFair([o['12'], o['13']])[0], base = hTable(pOver);
          var p = hChance(base[1], lg, e.homeTeamName, e.awayTeamName);
          if (!hLog[e.eventId]) hLog[e.eventId] = [lg, e.homeTeamName, e.awayTeamName, e.estimateStartTime, base, [h['436'] || 0, h['438'], h['440'] || 0], -1, null, '', Math.round(p * 1e4) / 1e4, e._t.id, 0];
          allH.push([{ eventId: e.eventId, t: e.estimateStartTime, lg: lg, home: e.homeTeamName, away: e.awayTeamName },
            { market: 52, outcome: 438, label: '2nd half', chance: p, p0: base[1], price: h['438'], keys: ['hsh:lg:' + lg, 'hsh:tm:' + e.homeTeamName, 'hsh:tm:' + e.awayTeamName], rule: { k: 'hsh', s: 'H2' } }]);
          (byDay[dayKey(e.estimateStartTime)] = byDay[dayKey(e.estimateStartTime)] || []).push({ key: e.eventId + '|52|438', eventId: e.eventId, sport: 'f', mkt: '2nd half', t: e.estimateStartTime, lg: lg,
            match: e.homeTeamName + ' v ' + e.awayTeamName, pick: '2nd half more goals', why: 'Over 2.5 ' + pct(pOver), p: p, price: h['438'],
            sel: { eventId: e.eventId, marketId: '52', outcomeId: '438', specifier: null } });
        });
        var rows = [];
        Object.keys(byDay).forEach(function (d) { byDay[d].sort(function (a, b) { return b.p - a.p; }).slice(0, H_TOP).forEach(function (x) { hLog[x.eventId][11] = 1; rows.push(x); }); });
        save(H_LOG, hLog);
        var chosen = {}; rows.forEach(function (x) { chosen[x.eventId] = 1; });
        allH.forEach(function (z) { z[1].picked = !!chosen[z[0].eventId]; track('hsh', 'f', z[0], z[1]); });
        return rows;
      });
    }
  });

  // ---- Each goalkeeper 1+ save in each half (market 800829, outcome 74 Yes) ----
  // From Sportradar's match timelines (goalkeeper_saved events carry the saving side and the minute). For each team's last 8 games:
  // saves its keeper made in each half, and saves it forced from the other keeper. Expected saves for a keeper in a half =
  // half its own keeper's average + half what the other side forces, pulled toward the league-wide level (3 games' worth).
  // Chance of 1+ = 1 - e^-expected (Poisson); the pick needs all four (both keepers, both halves).
  var G_LOG = 'xo_gk_log_v1', G_TL = 'xo_gk_tl_v1', G_TEAM = 'xo_gk_team_v1', G_N = 8, G_PRIOR = 3, G_L0 = [1.3, 1.45], G_LEARN = 150;
  // gLog[eventId] = [kickoff, home, away, league, chance, price, picked, result W|L|V, [expected saves hk1, hk2, ak1, ak2]]
  var gLog = load(G_LOG), gTl = load(G_TL), gTeam = load(G_TEAM);
  function gTimeline(mid) {   // [home keeper saves 1st half, 2nd half, away keeper 1st, 2nd] for one finished match, cached for good
    if (gTl[mid]) return Promise.resolve(gTl[mid]);
    return srGet('match_timeline/' + mid).then(function (d) {
      if (!d || !d.events) return null;
      var ended = d.events.some(function (e) { return e.type === 'match_ended'; }); if (!ended) return null;
      var s = [0, 0, 0, 0];
      d.events.forEach(function (e) {
        if (e.type !== 'goalkeeper_saved' || e.disabled || !(e.time > 0) || e.time > 90) return;
        s[(e.team === 'away' ? 2 : 0) + (e.time <= 45 ? 0 : 1)]++;
      });
      gTl[mid] = s; return s;
    });
  }
  function gProfile(uid) {   // {n, keep: [1st, 2nd], force: [1st, 2nd]} averages over the last G_N matches with a timeline
    var c = gTeam[uid];
    if (c && c.at > Date.now() - 12 * HOUR) return Promise.resolve(c);
    return srGet('stats_team_lastx/' + uid + '/' + G_N).then(function (d) {
      var ms = ((d && d.matches) || []).filter(function (m) { return m.result && m.result.home != null && m.teams && m.teams.home; }).slice(0, G_N);
      var acc = { n: 0, keep: [0, 0], force: [0, 0] };
      return pool(ms, 4, function (m) {
        return gTimeline(m._id).then(function (s) {
          if (!s) return;
          var home = m.teams.home.uid === uid, own = home ? [s[0], s[1]] : [s[2], s[3]], opp = home ? [s[2], s[3]] : [s[0], s[1]];
          acc.n++; acc.keep[0] += own[0]; acc.keep[1] += own[1]; acc.force[0] += opp[0]; acc.force[1] += opp[1];
        });
      }).then(function () {
        var out = { at: Date.now(), n: acc.n, keep: acc.keep.map(function (v) { return acc.n ? v / acc.n : 0; }), force: acc.force.map(function (v) { return acc.n ? v / acc.n : 0; }) };
        if (acc.n) gTeam[uid] = out;
        return out;
      });
    });
  }
  function gShrink(v, n, h) { return (v * n + G_L0[h] * G_PRIOR) / (n + G_PRIOR); }
  function gAdj() { if (SHARED) return lean('gk', G_LEARN); var r = gRecord(); return r.n ? (r.w - r.e) / (r.n + G_LEARN) : 0; }
  function gRecord() {
    var r = { n: 0, w: 0, need: 0, e: 0 };
    Object.keys(gLog).forEach(function (id) { var x = gLog[id]; if (x[6] === 1 && (x[7] === 'W' || x[7] === 'L')) { r.n++; r.need += 1 / x[5]; r.e += x[4]; if (x[7] === 'W') r.w++; } });
    return r;
  }
  function gSettle() {
    var now = Date.now(), due = Object.keys(gLog).filter(function (id) { return !gLog[id][7] && gLog[id][0] + 2.5 * HOUR < now; }).slice(0, 60);
    return pool(due, 6, function (id) {
      return gTimeline(srId(id)).then(function (s) {
        var r = gLog[id];
        if (!s) { if (r[0] < now - 3 * DAY) r[7] = 'V'; return; }
        r[7] = s.every(function (v) { return v >= 1; }) ? 'W' : 'L';
      });
    }).then(function () { var cut = now - 60 * DAY; Object.keys(gLog).forEach(function (id) { if (gLog[id][0] < cut) delete gLog[id]; }); save(G_LOG, gLog); });
  }
  var G_SKIP = /(women|u\d\d|youth|reserve|amateur|friendl|simulated|srl|virtual|esoccer)/i;
  market({
    id: 'saves', sport: 'f', chip: 'Saves', name: 'Keeper saves, both halves',
    record: function () { return gRecord(); },
    run: function () {
      var now = Date.now();
      return gSettle().then(function () { return tournaments(1); }).then(function (ts) {
        var ids = Object.keys(ts).filter(function (id) { return !G_SKIP.test(ts[id].name + ' ' + ts[id].cat); });
        return events(1, '800829', ids, 40);
      }).then(function (evs) {
        var list = evs.filter(function (e) {
          return e.estimateStartTime > now + 5 * 60e3 && e.estimateStartTime <= now + 36 * HOUR && (e.markets || []).some(function (m) { return m.id === '800829' && m.status === 0; });
        }).sort(function (a, b) { return a.estimateStartTime - b.estimateStartTime; }).slice(0, 60);
        var rows = [], adj = gAdj();
        return pool(list, 4, function (e) {
          var m = (e.markets || []).filter(function (k) { return k.id === '800829'; })[0], o = outcomes(m);
          if (!o['74']) return;
          return srGet('match_info/' + srId(e.eventId)).then(function (mi) {
            var t = mi && mi.match && mi.match.teams; if (!t || !t.home || !t.away) return;
            return Promise.all([gProfile(t.home.uid), gProfile(t.away.uid)]).then(function (pr) {
              var H = pr[0], A = pr[1]; if (H.n < 4 || A.n < 4) return;
              var lam = [0, 1].map(function (h) { return (gShrink(H.keep[h], H.n, h) + gShrink(A.force[h], A.n, h)) / 2; })
                .concat([0, 1].map(function (h) { return (gShrink(A.keep[h], A.n, h) + gShrink(H.force[h], H.n, h)) / 2; }));
              var p = lam.reduce(function (s, l) { return s * (1 - Math.exp(-l)); }, 1), pRaw = p;
              p = Math.max(0.02, Math.min(0.95, p + adj));
              var low = Math.min.apply(null, lam);
              if (!gLog[e.eventId]) gLog[e.eventId] = [e.estimateStartTime, e.homeTeamName, e.awayTeamName, e._t.name, Math.round(p * 1e4) / 1e4, o['74'], 0, null, lam.map(function (v) { return Math.round(v * 100) / 100; })];
              track('saves', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: e._t.name, home: e.homeTeamName, away: e.awayTeamName },
                { market: 800829, outcome: 74, label: 'Each keeper save both halves', chance: p, p0: pRaw, price: o['74'], keys: ['gk'], rule: { k: 'gk' }, picked: low >= 0.9 });
              rows.push({ key: e.eventId + '|800829|74', eventId: e.eventId, sport: 'f', mkt: 'Saves', t: e.estimateStartTime, lg: e._t.name, match: e.homeTeamName + ' v ' + e.awayTeamName,
                pick: 'Each keeper 1+ save, both halves', why: 'Saves a half ' + lam.map(function (v) { return v.toFixed(1); }).join(' · ') + (low < 0.9 ? ' · one side shoots little' : ''),
                p: p, price: o['74'], low: low, sel: { eventId: e.eventId, marketId: '800829', outcomeId: '74', specifier: null } });
            });
          });
        }).then(function () {
          rows.sort(function (a, b) { return b.p - a.p; });
          var picks = rows.filter(function (x) { return x.low >= 0.9; });
          picks.forEach(function (x) { gLog[x.eventId][6] = 1; });
          // keep the timeline cache to the newest 4,000 matches
          var ks = Object.keys(gTl); if (ks.length > 4000) ks.slice(0, ks.length - 4000).forEach(function (k) { delete gTl[k]; });
          save(G_LOG, gLog); save(G_TL, gTl); save(G_TEAM, gTeam);
          return picks;
        });
      });
    }
  });

  // ---- Every market of the big matches: goal markets from SportyBet's 1X2 and over/under 2.5 (Dixon-Coles grid),
  //      corners, cards and shots on target from SportyBet's own lines (margin removed). Each family learns from its record. ----
  var M_TOP = { 'sr:tournament:17': 1, 'sr:tournament:8': 1, 'sr:tournament:23': 1, 'sr:tournament:35': 1, 'sr:tournament:34': 1, 'sr:tournament:37': 1, 'sr:tournament:238': 1,
    'sr:tournament:38': 1, 'sr:tournament:52': 1, 'sr:tournament:172': 1, 'sr:tournament:18': 1 };
  var M_CUP = /(cup|pokal|copa|coppa|coupe|ta[cç]a|beker|kupa)/i, M_CATS = /^(England|Spain|Italy|Germany|France|Netherlands|Portugal|Belgium|Turkiye|Turkey|Czechia)$/i;
  var M_NOT = /(women|u\d\d|youth|trophy|amateur|friendl|simulated|srl|virtual|esoccer|outright|serie [cd]\b|primavera|regional|rfef|reserve)/i;
  var M_LOG = 'xo_fp_log_v1', M_AGG = 'xo_fp_agg_v1', M_G = 11, M_RHO = -0.04, M_PRIOR = 300;
  // mLog[eventId] = { t, h, a, comp, picks: [[family key, market, side, line, chance, price, label, specifier, result, kinds, outcome id]], done, res }
  var mLog = load(M_LOG), mAgg = load(M_AGG);
  function mGrid(lh, la) {
    var ph = [Math.exp(-lh)], pa = [Math.exp(-la)], g = [], s = 0, i, j;
    for (i = 1; i < M_G; i++) { ph.push(ph[i - 1] * lh / i); pa.push(pa[i - 1] * la / i); }
    for (i = 0; i < M_G; i++) { g.push([]); for (j = 0; j < M_G; j++) {
      var t = i === 0 && j === 0 ? 1 - lh * la * M_RHO : i === 0 && j === 1 ? 1 + lh * M_RHO : i === 1 && j === 0 ? 1 + la * M_RHO : i === 1 && j === 1 ? 1 - M_RHO : 1;
      g[i].push(ph[i] * pa[j] * t); s += ph[i] * pa[j] * t; } }
    for (i = 0; i < M_G; i++) for (j = 0; j < M_G; j++) g[i][j] /= s;
    return g;
  }
  function mSum(g, f) { var s = 0; for (var i = 0; i < M_G; i++) for (var j = 0; j < M_G; j++) if (f(i, j)) s += g[i][j]; return s; }
  function mFit(ph, pa, po) {   // Nelder-Mead on log expected goals
    function loss(v) { var g = mGrid(Math.exp(v[0]), Math.exp(v[1])), a = mSum(g, function (i, j) { return i > j; }) - ph, b = mSum(g, function (i, j) { return i < j; }) - pa, c = mSum(g, function (i, j) { return i + j > 2; }) - po; return a * a + b * b + c * c; }
    var P = [[0.3, 0.1], [0.6, 0.1], [0.3, 0.4]].map(function (v) { return { v: v, f: loss(v) }; });
    for (var it = 0; it < 120; it++) {
      P.sort(function (a, b) { return a.f - b.f; }); if (P[2].f - P[0].f < 1e-12) break;
      var c = [(P[0].v[0] + P[1].v[0]) / 2, (P[0].v[1] + P[1].v[1]) / 2], r = [2 * c[0] - P[2].v[0], 2 * c[1] - P[2].v[1]], fr = loss(r);
      if (fr < P[0].f) { var e = [3 * c[0] - 2 * P[2].v[0], 3 * c[1] - 2 * P[2].v[1]], fe = loss(e); P[2] = fe < fr ? { v: e, f: fe } : { v: r, f: fr }; }
      else if (fr < P[1].f) P[2] = { v: r, f: fr };
      else { var k = [(c[0] + P[2].v[0]) / 2, (c[1] + P[2].v[1]) / 2], fk = loss(k); if (fk < P[2].f) P[2] = { v: k, f: fk }; else for (var q = 1; q < 3; q++) { P[q].v = [(P[q].v[0] + P[0].v[0]) / 2, (P[q].v[1] + P[0].v[1]) / 2]; P[q].f = loss(P[q].v); } }
    }
    P.sort(function (a, b) { return a.f - b.f; });
    return [Math.exp(P[0].v[0]), Math.exp(P[0].v[1])];
  }
  var M_FAM = { '1': 'Result', '10': 'Double chance', '11': 'Draw no bet', '18': 'Total goals', '19': 'Home goals', '20': 'Away goals', '29': 'Both score', '52': '2nd half',
    '166': 'Corners', '900300': 'Home corners', '900301': 'Away corners', '139': 'Cards', '900304': 'Home cards', '900305': 'Away cards',
    '900393': 'Shots on target', '900546': 'Home shots on target', '900547': 'Away shots on target' };
  var M_GROUP = { '1': 'G', '10': 'G', '11': 'G', '18': 'G', '19': 'G', '20': 'G', '29': 'G', '52': 'G', '166': 'K', '900300': 'K', '900301': 'K', '139': 'Y', '900304': 'Y', '900305': 'Y', '900393': 'S', '900546': 'S', '900547': 'S' };
  var M_STAT = { '166': ['corners', 'total'], '900300': ['corners', 'home'], '900301': ['corners', 'away'], '139': ['bookings', 'total'], '900304': ['bookings', 'home'], '900305': ['bookings', 'away'],
    '900393': ['sot', 'total'], '900546': ['sot', 'home'], '900547': ['sot', 'away'] };
  function mSide(o) {
    var d = String(o.desc || '');
    if (/^1st half$/i.test(d)) return 'H1'; if (/^2nd half$/i.test(d)) return 'H2'; if (/^equal$/i.test(d)) return 'HE';
    return /^over/i.test(d) ? 'O' : /^under/i.test(d) ? 'U' : /^yes$/i.test(d) ? 'Y' : /^no$/i.test(d) ? 'N' : /^home or draw/i.test(d) ? '1X' : /^home or away/i.test(d) ? '12' :
      /^draw or away/i.test(d) ? 'X2' : /^home$/i.test(d) ? '1' : /^draw$/i.test(d) ? 'X' : /^away$/i.test(d) ? '2' : null;
  }
  function mAdj(key) { if (SHARED) return lean('fp:' + key, M_PRIOR); var a = mAgg[key]; return a ? (a[1] - a[2]) / (a[0] + M_PRIOR) : 0; }
  function mCands(ev) {   // every priced outcome of one match with OddLab's chance
    var mk = {};
    (ev.markets || []).forEach(function (m) { if (m.status === 0 && M_FAM[m.id]) (mk[m.id] = mk[m.id] || []).push(m); });
    var w = mk['1'] && mk['1'][0], ou = (mk['18'] || []).filter(function (m) { return m.specifier === 'total=2.5'; })[0];
    if (!w || !ou) return null;
    var o1 = outcomes(w), o2 = outcomes(ou);
    if (!(o1['1'] && o1['2'] && o1['3'] && o2['12'] && o2['13'])) return null;
    var f3 = powerFair([o1['1'], o1['2'], o1['3']]), po = powerFair([o2['12'], o2['13']])[0], lam = mFit(f3[0], f3[2], po), g = mGrid(lam[0], lam[1]);
    var P = { H: mSum(g, function (i, j) { return i > j; }), D: mSum(g, function (i, j) { return i === j; }), A: mSum(g, function (i, j) { return i < j; }) }, out = [];
    Object.keys(mk).forEach(function (id) {
      mk[id].forEach(function (m) {
        var L = parseFloat(String(m.specifier || '').split('=')[1]), priced = (m.outcomes || []).filter(function (o) { return o.isActive !== 0 && +o.odds > 1; });
        var fair = priced.length > 1 ? powerFair(priced.map(function (o) { return +o.odds; })) : [];
        priced.forEach(function (o, ix) {
          var side = mSide(o), p = null, push = 0; if (!side) return;
          if (id === '1') p = side === '1' ? P.H : side === 'X' ? P.D : P.A;
          else if (id === '10') p = side === '1X' ? P.H + P.D : side === '12' ? P.H + P.A : P.D + P.A;
          else if (id === '11') { p = side === '1' ? P.H : P.A; push = P.D; }
          else if (id === '18' || id === '19' || id === '20') {
            var tot = function (i, j) { return id === '18' ? i + j : id === '19' ? i : j; }, over = mSum(g, function (i, j) { return tot(i, j) > L; }), at = mSum(g, function (i, j) { return tot(i, j) === L; });
            p = side === 'O' ? over : 1 - over - at; push = at;
          }
          else if (id === '29') { var gg = mSum(g, function (i, j) { return i > 0 && j > 0; }); p = side === 'Y' ? gg : 1 - gg; }
          else if (id === '52') { var hs = hTable(mSum(g, function (i, j) { return i + j > 2.5; })); p = side === 'H1' ? hs[0] : side === 'H2' ? hs[1] : hs[2]; }
          else if (M_STAT[id]) { if (L === Math.floor(L)) return; p = fair[ix]; }   // whole lines (push) left out
          if (p == null || isNaN(p)) return;
          var key = M_FAM[id] + ':' + side, price = +o.odds, p0 = Math.max(0.01, Math.min(0.99, p));
          p = Math.max(0.01, Math.min(0.99, p + mAdj(key)));
          out.push({ mk: id, spec: m.specifier || null, oid: o.id, label: (/^(over|under)/i.test(o.desc) && M_STAT[id] ? M_FAM[id] + ' ' : id === '19' || id === '20' ? M_FAM[id] + ' ' : '') + o.desc +
            (id === '1' || id === '10' || id === '11' ? ' (' + M_FAM[id] + ')' : id === '29' ? ' (both score)' : ''), fam: M_FAM[id], key: key, side: side, line: isNaN(L) ? null : L, p: p, p0: p0, push: push, price: price, v: p * price + push, g: M_GROUP[id] });
        });
      });
    });
    return { cands: out, lam: lam, P: P };
  }
  var M_RULES = {   // per chip: which outcomes, lowest price, lowest value (chance x price + refund)
    T: { groups: 'GKYS', min: 1.25, v: 0.9 }, G: { groups: 'G', min: 1.3, v: 0.9 }, K: { groups: 'K', min: 1.3, v: 0.9 }, Y: { groups: 'Y', min: 1.3, v: 0.9 } };
  function mBest(cands, kind) {
    var r = M_RULES[kind], best = null;
    cands.forEach(function (c) { if (r.groups.indexOf(c.g) < 0 || c.price < r.min || c.v < r.v) return; if (!best || c.p > best.p + 1e-9 || (Math.abs(c.p - best.p) <= 1e-9 && c.v > best.v)) best = c; });
    return best;
  }
  function mComps() {
    return tournaments(1).then(function (ts) {
      var out = {};
      Object.keys(ts).forEach(function (id) {
        var t = ts[id]; if (M_NOT.test(t.name)) return;
        if (M_TOP[id] || (M_CATS.test(t.cat) && M_CUP.test(t.name)) || (/international clubs/i.test(t.cat) && /^UEFA (Champions|Europa|Conference)/i.test(t.name)) ||
          (/^international$/i.test(t.cat) && /(world cup|\beuro\b|nations league|africa cup|copa am)/i.test(t.name))) out[id] = t.cat + ' · ' + t.name;
      });
      Object.keys(M_TOP).forEach(function (id) { if (!out[id]) out[id] = ''; });
      return out;
    });
  }
  function mSettleOne(pk, res) {
    var mk = pk[1], side = pk[2], L = pk[3], hg = res.score[0], ag = res.score[1], val = null;
    if (mk === '1') return (side === '1' ? hg > ag : side === 'X' ? hg === ag : ag > hg) ? 'W' : 'L';
    if (mk === '10') return (side === '1X' ? hg >= ag : side === '12' ? hg !== ag : ag >= hg) ? 'W' : 'L';
    if (mk === '11') return hg === ag ? 'P' : ((side === '1') === (hg > ag) ? 'W' : 'L');
    if (mk === '29') return ((hg > 0 && ag > 0) === (side === 'Y')) ? 'W' : 'L';
    if (mk === '52') { var hv = res.halves; if (!hv) return null; return (hv[0] > hv[1] ? 'H1' : hv[1] > hv[0] ? 'H2' : 'HE') === side ? 'W' : 'L'; }
    if (mk === '18') val = hg + ag; else if (mk === '19') val = hg; else if (mk === '20') val = ag;
    if (M_STAT[mk]) { var s = M_STAT[mk], st = res.stat; if (!st || st.home[s[0]] == null || st.away[s[0]] == null) return null; val = s[1] === 'total' ? st.home[s[0]] + st.away[s[0]] : st[s[1]][s[0]]; }
    if (val != null) return val === L ? 'P' : ((val > L) === (side === 'O') ? 'W' : 'L');
    return null;
  }
  function mSettle() {
    var now = Date.now(), due = Object.keys(mLog).filter(function (id) { var r = mLog[id]; return r && r.picks && !r.done && r.t + 2.75 * HOUR < now; }).slice(0, 40);
    return pool(due, 4, function (id) {
      var r = mLog[id];
      return readScore(id).then(function (x) {
        if (!x) { if (r.t < now - 4 * DAY) { r.done = 1; r.res = 'V'; } return; }
        if (x.void) { r.done = 1; r.res = 'V'; return; }
        var needStat = r.picks.some(function (pk) { return M_STAT[pk[1]]; });
        return (needStat ? srGet('match_detailsextended/' + srId(id)) : Promise.resolve(null)).then(function (d) {
          var v = d && d.values, n = function (k, s) { return v && v[k] && v[k].value && v[k].value[s] != null ? +v[k].value[s] : null; };
          var side = function (s) { return { corners: n('124', s), sot: n('125', s), bookings: n('40', s) != null ? n('40', s) + 2 * ((n('50', s) || 0) + (n('45', s) || 0)) : null }; };
          var res = { score: x.score, halves: x.halves, stat: v ? { home: side('home'), away: side('away') } : null }, open = 0;
          r.res = x.score.join(':');
          r.picks.forEach(function (pk) {
            if (pk[8]) return;
            var o = mSettleOne(pk, res); if (!o) { open++; return; }
            pk[8] = o; if (o === 'P') return;
            var a = mAgg[pk[0]] = mAgg[pk[0]] || [0, 0, 0]; a[0]++; a[2] = Math.round((a[2] + pk[4]) * 1e4) / 1e4; if (o === 'W') a[1]++;
          });
          if (!open || r.t < now - 2 * DAY) r.done = 1;
        });
      });
    }).then(function () { var cut = now - 30 * DAY; Object.keys(mLog).forEach(function (id) { if (!mLog[id] || !mLog[id].picks || mLog[id].t < cut) delete mLog[id]; }); save(M_LOG, mLog); save(M_AGG, mAgg); });
  }
  var mPromise = null;
  function mLoad() {   // one read of the big matches, shared by Best, Goals, Corners and Cards
    if (mPromise) return mPromise;
    var now = Date.now(), comps = {};
    mPromise = mSettle().then(mComps).then(function (c) { comps = c; return events(1, '1', Object.keys(c), 40); }).then(function (evs) {
      var list = evs.filter(function (e) { return e.estimateStartTime > now + 5 * 60e3 && e.estimateStartTime <= now + 48 * HOUR; })
        .sort(function (a, b) { return a.estimateStartTime - b.estimateStartTime; }).slice(0, 70), rows = [];
      return pool(list, 6, function (e) {
        return xhr('GET', '/api/ng/factsCenter/event?eventId=' + encodeURIComponent(e.eventId) + '&productId=3').then(function (r) {
          var c = r && r.data && mCands(r.data);
          if (c) rows.push({ e: e, comp: comps[e._t.id] || e._t.name, c: c });
        }).catch(function () {});
      }).then(function () { return rows; });
    });
    return mPromise;
  }
  function mRule(c) {
    var id = c.mk;
    if (id === '1') return { k: '1x2', s: c.side };
    if (id === '10') return { k: 'dc', s: c.side };
    if (id === '11') return { k: 'dnb', s: c.side };
    if (id === '29') return { k: 'gg', s: c.side };
    if (id === '52') return { k: 'hsh', s: c.side };
    if (id === '18' || id === '19' || id === '20') return { k: 'tot', on: id === '18' ? 'goals' : id === '19' ? 'home' : 'away', s: c.side, l: c.line };
    var st = M_STAT[id]; return { k: 'stat', st: st[0], part: st[1], s: c.side, l: c.line };
  }
  function mMarket(kind, id, chip, name) {
    return market({
      id: id, sport: 'f', chip: chip, name: name,
      record: function () {
        var r = { n: 0, w: 0, need: 0 };
        Object.keys(mLog).forEach(function (eid) { (mLog[eid].picks || []).forEach(function (pk) { if (String(pk[9]).indexOf(kind) >= 0 && (pk[8] === 'W' || pk[8] === 'L')) { r.n++; r.need += 1 / pk[5]; if (pk[8] === 'W') r.w++; } }); });
        return r;
      },
      run: function () {
        return mLoad().then(function (ms) {
          var rows = [];
          ms.forEach(function (x) {
            var c = mBest(x.c.cands, kind), e = x.e; if (!c) return;
            var lg = mLog[e.eventId] = mLog[e.eventId] || { t: e.estimateStartTime, h: e.homeTeamName, a: e.awayTeamName, comp: x.comp, picks: [], done: 0, res: null };
            var same = lg.picks.filter(function (pk) { return pk[1] === c.mk && pk[10] === c.oid && pk[7] === c.spec; })[0];
            if (same) { if (String(same[9]).indexOf(kind) < 0) same[9] += kind; }
            else if (!lg.picks.some(function (pk) { return String(pk[9]).indexOf(kind) >= 0; })) lg.picks.push([c.key, c.mk, c.side, c.line, Math.round(c.p * 1e4) / 1e4, c.price, c.label, c.spec, null, kind, c.oid]);
            track(id, 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: x.comp, home: e.homeTeamName, away: e.awayTeamName },
              { market: c.mk, outcome: c.oid, spec: c.spec, label: c.label, chance: c.p, p0: c.p0, price: c.price, keys: ['fp:' + c.key], rule: mRule(c), picked: true });
            rows.push({ key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: chip === 'Best' ? c.fam : chip, t: e.estimateStartTime, lg: x.comp,
              match: e.homeTeamName + ' v ' + e.awayTeamName, pick: c.label, why: c.g === 'G' ? 'Goals expected ' + x.c.lam[0].toFixed(1) + '–' + x.c.lam[1].toFixed(1) : '', p: c.p + c.push, price: c.price,
              sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } });
          });
          save(M_LOG, mLog);
          return rows.sort(function (a, b) { return b.p - a.p; });
        });
      }
    });
  }
  mMarket('T', 'best', 'Best', 'Best pick per game');
  mMarket('G', 'goals', 'Goals', 'Goals');
  mMarket('K', 'corners', 'Corners', 'Corners');
  mMarket('Y', 'cards', 'Cards', 'Cards');

  // ======================= BASKETBALL =======================
  // Total points on SportyBet's main line from team ratings: points scored and allowed, weighted toward recent games.
  // NBA: half-life 60 games, ratings to the end of 2025-26 built in, this season's scores from ESPN. Other leagues: half-life 20 games,
  // scores from SportyBet's results list. A game qualifies when both teams have 5+ games and the stats total is far from the line
  // (NBA 12 points, others 5.2% of the line); a pick needs P x price > 1. P starts from a backtest (NBA 52.5%+, Euroleague 46%) or 50%.
  var B_NBA = { 'sr:tournament:132': 1, 'sr:tournament:40401': 1 }, B_SKIP = /(srl|simulated|virtual|esport|e-?basketball|cyber|2k|3x3|3 x 3|friendl|bskt)/i;
  var B_FROM = '2026-09-01', B_STATE = 'xo_bb_state_v2', B_LOG = 'xo_bb_log_v1', NBA_DAYS = 'drawiq_nba_days_v1', NBA_FROM = '2026-10-15';
  var NBA_HL = 60, NBA_CARRY = 0.9, NBA_GAP = 12, NBA_PRIOR = 200, NBA_C0 = -0.0385, NBA_C1 = 0.0115, NBA_PMAX = 0.56, NBA_ALIAS = { 'Los Angeles Clippers': 'LA Clippers' };
  var O_HL = 20, O_CARRY = 0.7, O_LHL = 40, O_GAP = 0.052, O_PRIOR = 100, B_MIN = 5, B_MARGIN = 0.09, B_SEASON_GAP = 60 * DAY, B_P0 = { 'sr:tournament:138': 0.46 }, NCAA_P0 = 0.516;
  var NCAA_CDF = [0.0544, 0.0627, 0.0719, 0.081, 0.0907, 0.1019, 0.1135, 0.1263, 0.1392, 0.1548, 0.1716, 0.1887, 0.2052, 0.2239, 0.2442, 0.2647, 0.2862, 0.3084, 0.3313, 0.3556, 0.3795, 0.4038, 0.4273, 0.4534, 0.4784, 0.4999, 0.5244, 0.5474, 0.5724, 0.5967, 0.6197, 0.6417, 0.6644, 0.6864, 0.7076, 0.7284, 0.7472, 0.7659, 0.7826, 0.7994, 0.8147, 0.8306, 0.8456, 0.859, 0.8701, 0.8815, 0.891, 0.9006, 0.9098, 0.9179, 0.9257];
  var NBA_STATE = {"season":"2025-26","league":[216.9046,49204.38],"teams":{"Atlanta Hawks":[82.2893,9642.5,9610.4],"Boston Celtics":[82.5418,9423.79,8775.95],"Brooklyn Nets":[81.8835,8655.55,9400.64],"Charlotte Hornets":[81.9836,9208.45,9176.33],"Chicago Bulls":[81.9085,9499.6,9836.98],"Cleveland Cavaliers":[83.0177,9695.24,9403.48],"Dallas Mavericks":[81.9517,9374.18,9728.74],"Denver Nuggets":[82.5314,9861.66,9555.59],"Detroit Pistons":[82.744,9476.29,9102.1],"Golden State Warriors":[82.2762,9373.72,9387.3],"Houston Rockets":[82.3466,9334.51,9046.06],"Indiana Pacers":[82.3178,9434.77,9784.26],"LA Clippers":[82.1088,9366.7,9159.59],"Los Angeles Lakers":[82.592,9413.7,9330.26],"Memphis Grizzlies":[82.018,9435.08,9831.11],"Miami Heat":[82.1401,9625.86,9523.38],"Milwaukee Bucks":[82.0457,9198.66,9520.09],"Minnesota Timberwolves":[82.8267,9540.02,9353.52],"New Orleans Pelicans":[81.9169,9357.94,9715.09],"New York Knicks":[83.2444,9576.18,8976.95],"Oklahoma City Thunder":[83.0804,9802.02,9008.51],"Orlando Magic":[82.513,9174.81,9173.44],"Philadelphia 76ers":[82.6002,9297.25,9499.7],"Phoenix Suns":[82.2778,9249.11,9278.54],"Portland Trail Blazers":[82.2161,9269.97,9398.11],"Sacramento Kings":[81.9164,9233.1,9740.36],"San Antonio Spurs":[83.1235,9690.02,9269],"Toronto Raptors":[82.2846,9318.12,9274.27],"Utah Jazz":[81.8737,9491.4,10177.7],"Washington Wizards":[81.8668,9161.16,10108.74]}};
  // bLog[eventId] = [league, home, away, tip-off, line, stats total, side O|U, price, picked, result W|L|P|V, final total, group, P0]
  var bLog = load(B_LOG), bNcaa = {};
  function nbaModel() {
    var a = Math.pow(0.5, 1 / NBA_HL), la = Math.pow(0.5, 1 / 150), teams = {}, lg = { w: NBA_STATE.league[0], tot: NBA_STATE.league[1] }, season = NBA_STATE.season;
    Object.keys(NBA_STATE.teams).forEach(function (k) { var v = NBA_STATE.teams[k]; teams[k] = { w: v[0], off: v[1], def: v[2], n: 0 }; });
    function get(t, L) { return t && t.w > 0 ? { off: t.off / t.w, def: t.def / t.w, n: t.n } : { off: L / 2, def: L / 2, n: 0 }; }
    return {
      startDay: function (s) { if (s && s !== season) Object.keys(teams).forEach(function (k) { var t = teams[k]; t.w *= NBA_CARRY; t.off *= NBA_CARRY; t.def *= NBA_CARRY; t.n = 0; }); if (s) season = s; },
      predict: function (h, aw) { var L = lg.tot / lg.w, H = get(teams[h], L), A = get(teams[aw], L); return { total: H.off + A.def + A.off + H.def - L, nh: H.n, na: A.n }; },
      add: function (h, aw, hp, ap) {
        [[h, hp, ap], [aw, ap, hp]].forEach(function (x) { var t = teams[x[0]] = teams[x[0]] || { w: 0, off: 0, def: 0, n: 0 }; t.w = t.w * a + 1; t.off = t.off * a + x[1]; t.def = t.def * a + x[2]; t.n++; });
        lg.w = lg.w * la + 1; lg.tot = lg.tot * la + hp + ap;
      }
    };
  }
  function etDay(ms) { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); }
  function nbaDays() {
    var days = load(NBA_DAYS), today = etDay(Date.now()), todo = [];
    for (var k = NBA_FROM; k <= today; k = shiftDay(k, 1)) if (!days[k] || !days[k].f) todo.push(k);
    return pool(todo, 6, function (k) {
      return getPlain('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + k.replace(/-/g, '')).then(function (j) {
        var g = [], s = '', open = 0;
        (j.events || []).forEach(function (e) {
          var st = (e.status && e.status.type) || {}, se = e.season || {}, c0 = e.competitions && e.competitions[0];
          if ([2, 3, 5].indexOf(se.type) === -1 || !c0) return;
          var h = c0.competitors.filter(function (x) { return x.homeAway === 'home'; })[0], a = c0.competitors.filter(function (x) { return x.homeAway === 'away'; })[0];
          if (!h || !a) return;
          var hn = NBA_ALIAS[h.team.displayName] || h.team.displayName, an = NBA_ALIAS[a.team.displayName] || a.team.displayName;
          if (!NBA_STATE.teams[hn] || !NBA_STATE.teams[an]) return;
          if (st.completed && !isNaN(+h.score) && !isNaN(+a.score)) { g.push([hn, an, +h.score, +a.score]); s = (se.year - 1) + '-' + String(se.year).slice(2); }
          else if (st.state !== 'post') open++;
        });
        days[k] = { s: s, g: g, f: open === 0 && k < today ? 1 : 0 };
      }).catch(function () {});
    }).then(function () { save(NBA_DAYS, days); return days; });
  }
  function nbaFind(days, home, away, tip) {
    var k = etDay(tip), found = null;
    [k, shiftDay(k, -1), shiftDay(k, 1)].forEach(function (d) { if (!found && days[d]) days[d].g.forEach(function (x) { if (!found && x[0] === home && x[1] === away) found = x; }); });
    return found;
  }
  function tmAdd(L, home, away, hp, ap, tip) {
    var a = Math.pow(0.5, 1 / O_HL), la = Math.pow(0.5, 1 / O_LHL);
    if (L.last && tip - L.last > B_SEASON_GAP) Object.keys(L.t).forEach(function (k) { var v = L.t[k]; v[0] *= O_CARRY; v[1] *= O_CARRY; v[2] *= O_CARRY; v[3] = 0; });
    if (!L.last || tip > L.last) L.last = tip;
    [[home, hp, ap], [away, ap, hp]].forEach(function (x) { var v = L.t[x[0]] = L.t[x[0]] || [0, 0, 0, 0]; v[0] = v[0] * a + 1; v[1] = v[1] * a + x[1]; v[2] = v[2] * a + x[2]; v[3]++; });
    L.lg[0] = L.lg[0] * la + 1; L.lg[1] = L.lg[1] * la + hp + ap;
  }
  function tmPredict(L, home, away, now) {
    if (!L || !L.lg[0]) return { total: NaN, nh: 0, na: 0 };
    var lev = L.lg[1] / L.lg[0], fresh = !(L.last && now - L.last > B_SEASON_GAP);
    function get(v) { return v && v[0] > 0 ? [v[1] / v[0], v[2] / v[0], fresh ? v[3] : 0] : [lev / 2, lev / 2, 0]; }
    var H = get(L.t[home]), A = get(L.t[away]);
    return { total: H[0] + A[1] + A[0] + H[1] - lev, nh: H[2], na: A[2] };
  }
  function bApply(groups, games, ids, mark) {
    games.slice().sort(function (a, b) { return a[5] - b[5]; }).forEach(function (x) {
      if (B_NBA[x[0]] || ids[x[6]]) return;
      tmAdd(groups[x[0]] = groups[x[0]] || { lg: [0, 0], t: {}, last: 0 }, x[1], x[2], x[3], x[4], x[5]);
      if (mark) ids[x[6]] = x[5];
    });
  }
  function bResultsDay(k) {   // one Lagos day of finished games from SportyBet's results list
    var start = Date.parse(k + 'T00:00:00+01:00'), games = [], voids = [], seen = 0, total = null;
    function page(n) {
      return xhr('GET', '/api/ng/factsCenter/eventResultList?pageNum=' + n + '&pageSize=100&sportId=sr%3Asport%3A2&startTime=' + start + '&endTime=' + (start + DAY - 1) + '&_t=' + Date.now()).then(function (r) {
        if (!r || r.bizCode !== 10000 || !r.data) throw new Error('results list');
        if (total == null) total = +r.data.totalNum || 0;
        var count = 0, tname = '';
        (function w(o, tid) {
          if (Array.isArray(o)) { o.forEach(function (x) { w(x, tid); }); return; }
          if (!o || typeof o !== 'object') return;
          if (Array.isArray(o.events) && o.id) { tid = o.id; tname = String(o.name || ''); }
          if (o.eventId && o.homeTeamName) {
            count++;
            if (!/^sr:tournament:\d+$/.test(String(tid)) || B_SKIP.test(tname)) return;
            var ms = String(o.matchStatus || ''), m = /^(\d+)\s*:\s*(\d+)$/.exec(String(o.setScore || '').trim());
            if (/cancel|postpon|abandon/i.test(ms)) voids.push(o.eventId);
            else if (m && (/^(ended|aet|ap)$/i.test(ms) || o.status === 3 || o.status === 4)) games.push([tid, o.homeTeamName, o.awayTeamName, +m[1], +m[2], +o.estimateStartTime, o.eventId]);
            return;
          }
          Object.keys(o).forEach(function (key) { w(o[key], tid); });
        })(r.data, null);
        seen += count;
        return count > 0 && (total ? seen < total : count >= 90) && n < 30 ? page(n + 1) : null;
      });
    }
    return page(1).then(function () { return { games: games, voids: voids }; });
  }
  function bMainLine(e) {
    var ms = (e.markets || []).filter(function (m) { return m.id === '225' && m.status === 0 && (m.outcomes || []).length === 2 && /^total=/.test(m.specifier || ''); });
    var main = ms.filter(function (m) { return m.favourite === 1; })[0] || ms.slice().sort(function (a, b) { return Math.abs(a.outcomes[0].odds - a.outcomes[1].odds) - Math.abs(b.outcomes[0].odds - b.outcomes[1].odds); })[0];
    if (!main) return null;
    var o = outcomes(main); if (!o['12'] || !o['13']) return null;
    return { spec: main.specifier, line: parseFloat(main.specifier.split('=')[1]), over: o['12'], under: o['13'], margin: 1 / o['12'] + 1 / o['13'] - 1 };
  }
  function bRec() {
    var s = {};
    Object.keys(bLog).forEach(function (id) { var r = bLog[id]; if (r[9] !== 'W' && r[9] !== 'L') return; var t = s[r[11]] = s[r[11]] || { n: 0, w: 0, e: 0 }; t.n++; t.e += r[12]; if (r[9] === 'W') t.w++; });
    return s;
  }
  function nbaP0(gap) { return Math.min(NBA_PMAX, 1 / (1 + Math.exp(-(NBA_C0 + NBA_C1 * Math.abs(gap))))); }
  function bBase(g, gap) { return g === 'nba' ? nbaP0(gap) : (B_P0[g] || (bNcaa[g] ? NCAA_P0 : 0.5)); }
  function bP(g, p0, rec) { if (SHARED) return Math.max(0.3, Math.min(0.7, p0 + lean('bb:' + g, g === 'nba' ? NBA_PRIOR : O_PRIOR))); var t = rec[g] || { n: 0, w: 0, e: 0 }; return Math.max(0.3, Math.min(0.7, p0 + (t.w - t.e) / (t.n + (g === 'nba' ? NBA_PRIOR : O_PRIOR)))); }
  function ncaaUnder(d) { var i = Math.round(d) + 25; return NCAA_CDF[Math.max(0, Math.min(50, i))]; }

  // Safe line: SportyBet's alternative lines priced 1.25-1.36, one leg per game, the side with the most value (log and record carry over)
  var S_LOG = 'xo_safe_log_v1', S_AGG = 'xo_safe_agg_v1', S_MIN = 1.25, S_MAX = 1.36, S_NCAA_MAX = 1.45, S_PRIOR = 200, S_NBA_EDGE = { U: 0.004, O: 0.008 };
  // sLog[eventId] = [group, league, home, away, tip-off, side, line, price, P0, P shown, result, final total]; sAgg[group] = [settled, won, expected, league]
  var sLog = load(S_LOG), sAgg = load(S_AGG);
  function sAdj(g) { if (SHARED) return lean('safe:' + g, S_PRIOR); var a = sAgg[g]; return a ? (a[1] - a[2]) / (a[0] + S_PRIOR) : 0; }
  function sProven(g) {   // NBA proven by its backtest; others once 200 legs won clearly more than expected
    var a = SHARED ? LEARN['safe:' + g] : sAgg[g], n = a ? a[0] : 0, v = a ? a[2] * (1 - a[2] / Math.max(1, a[0])) : 0, z = v > 0 ? (a[1] - a[2]) / Math.sqrt(v) : 0;
    if (g === 'nba') return !(n >= 200 && z <= -1.65);
    if (bNcaa[g]) return true;
    return n >= 200 && z >= 1.65;
  }
  function sLeg(e, pred, isNba, need, mainLine, g) {
    var best = null, ready = !isNaN(pred.total) && pred.nh >= B_MIN && pred.na >= B_MIN;
    (e.markets || []).forEach(function (m) {
      if (m.id !== '225' || m.status !== 0 || (m.outcomes || []).length !== 2 || !/^total=/.test(m.specifier || '')) return;
      var o = outcomes(m); if (!o['12'] || !o['13'] || 1 / o['12'] + 1 / o['13'] - 1 > B_MARGIN) return;
      var line = parseFloat(m.specifier.split('=')[1]);
      [['U', o['13'], o['12']], ['O', o['12'], o['13']]].forEach(function (sd) {
        var price = sd[1];
        if (price < S_MIN || price > (bNcaa[g] ? S_NCAA_MAX : S_MAX)) return;
        if (ready && sd[0] === 'U' && pred.total > mainLine + need) return;
        if (ready && sd[0] === 'O' && pred.total < mainLine - need) return;
        var bookP = (1 / price) / (1 / price + 1 / sd[2]), d = line - mainLine;
        var p0 = bNcaa[g] ? (sd[0] === 'U' ? ncaaUnder(d) : 1 - ncaaUnder(d)) : bookP + (isNba ? S_NBA_EDGE[sd[0]] : 0);
        if (bNcaa[g] && price > S_MAX && p0 * price < 1.02) return;
        var p = Math.max(0.5, Math.min(0.95, p0 + sAdj(g))), c = { side: sd[0], line: line, spec: m.specifier, price: price, p0: p0, p: p, v: p * price };
        if (!best || c.v > best.v + 1e-9) best = c;
      });
    });
    return best;
  }
  function sSettle(days, finished, now) {
    Object.keys(sLog).forEach(function (id) {
      var r = sLog[id]; if (r[10] || r[4] + 3.5 * HOUR > now) return;
      var x = r[0] === 'nba' ? nbaFind(days, r[2], r[3], r[4]) : null, sc = x ? [x[2], x[3]] : finished[id];
      if (sc === 'V') { r[10] = 'V'; return; } if (!sc) { if (r[4] < now - 5 * DAY) r[10] = 'V'; return; }
      var total = sc[0] + sc[1]; r[11] = total; r[10] = total === r[6] ? 'P' : ((total > r[6]) === (r[5] === 'O') ? 'W' : 'L');
      if (r[10] === 'W' || r[10] === 'L') { var a = sAgg[r[0]] = sAgg[r[0]] || [0, 0, 0, r[1]]; a[0]++; a[2] += r[8]; if (r[10] === 'W') a[1]++; }
    });
    var cut = now - 30 * DAY; Object.keys(sLog).forEach(function (id) { if (sLog[id][4] < cut) delete sLog[id]; });
  }

  var bPromise = null;
  function bLoad() {   // one read of basketball for both chips
    if (bPromise) return bPromise;
    var now = Date.now(), st = load(B_STATE), names = {}, days = {}, finished = {}, recent = [];
    st.g = st.g || {}; st.ids = st.ids || {}; st.through = st.through || null;
    Object.keys(st.ids).forEach(function (id) { if (st.ids[id] < now - 30 * DAY) delete st.ids[id]; });
    bPromise = tournaments(2).then(function (ts) {
      Object.keys(ts).forEach(function (id) { names[id] = ts[id].cat + ' · ' + ts[id].name; if (/ncaa/i.test(names[id]) && !/women|\bw\b/i.test(names[id])) bNcaa[id] = 1; });
      return nbaDays();
    }).then(function (d) {
      days = d;
      var today = dayKey(now), from = st.through ? shiftDay(st.through, 1) : B_FROM, list = [];
      for (var k = from; k <= today; k = shiftDay(k, 1)) list.push(k);
      var got = {};
      return pool(list, 4, function (k) { return bResultsDay(k).then(function (x) { got[k] = x; x.games.forEach(function (g) { finished[g[6]] = [g[3], g[4]]; }); x.voids.forEach(function (id) { finished[id] = 'V'; }); }, function () {}); })
        .then(function () {
          var gap = false;
          list.forEach(function (k) {
            var x = got[k]; if (!x) { gap = true; return; }
            if (k <= shiftDay(today, -2) && !gap) { bApply(st.g, x.games, st.ids, false); st.through = k; }
            else if (k > shiftDay(today, -2)) recent = recent.concat(x.games);
          });
        });
    }).then(function () {
      save(B_STATE, st);
      var nba = nbaModel(), clone = JSON.parse(JSON.stringify(st.g));
      Object.keys(days).sort().forEach(function (k) { var d = days[k]; if (!d.g.length) return; nba.startDay(d.s); d.g.forEach(function (x) { nba.add(x[0], x[1], x[2], x[3]); }); });
      bApply(clone, recent, st.ids, false);
      Object.keys(bLog).forEach(function (id) {   // settle
        var r = bLog[id]; if (r[9] || r[3] + 3.5 * HOUR > now) return;
        var x = r[11] === 'nba' ? nbaFind(days, r[1], r[2], r[3]) : null, sc = x ? [x[2], x[3]] : finished[id];
        if (sc === 'V') { r[9] = 'V'; return; } if (!sc) { if (r[3] < now - 5 * DAY) r[9] = 'V'; return; }
        var total = sc[0] + sc[1]; r[10] = total; r[9] = total === r[4] ? 'P' : ((total > r[4]) === (r[6] === 'O') ? 'W' : 'L');
      });
      sSettle(days, finished, now);
      var ids = Object.keys(names).filter(function (id) { return !B_SKIP.test(names[id]); });
      Object.keys(B_NBA).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
      return events(2, '225', ids, 50).then(function (evs) {
        var rec = bRec(), main = [], safe = [];
        evs.forEach(function (e) {
          if (e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 36 * HOUR) return;
          var ml = bMainLine(e); if (!ml) return;
          var t = e._t, isNba = !!B_NBA[t.id], g = isNba ? 'nba' : t.id;
          var home = isNba ? (NBA_ALIAS[e.homeTeamName] || e.homeTeamName) : e.homeTeamName, away = isNba ? (NBA_ALIAS[e.awayTeamName] || e.awayTeamName) : e.awayTeamName;
          var p = isNba ? (NBA_STATE.teams[home] && NBA_STATE.teams[away] ? nba.predict(home, away) : { total: NaN, nh: 0, na: 0 }) : tmPredict(clone[t.id], home, away, now);
          var gap = p.total - ml.line, side = gap > 0 ? 'O' : 'U', price = side === 'O' ? ml.over : ml.under, need = isNba ? NBA_GAP : Math.max(5, Math.round(O_GAP * ml.line));
          var ready = p.nh >= B_MIN && p.na >= B_MIN && !isNaN(gap), qual = ready && Math.abs(gap) >= need, p0 = bBase(g, gap), prob = bP(g, p0, rec);
          var lg = isNba ? 'USA · NBA' : (names[t.id] || t.name), match = home + ' v ' + away;
          var pick = qual && prob * price > 1 && ml.margin <= B_MARGIN;
          if (qual && (!bLog[e.eventId] || (!bLog[e.eventId][8] && pick))) bLog[e.eventId] = [lg, home, away, e.estimateStartTime, ml.line, Math.round(p.total * 10) / 10, side, price, pick ? 1 : 0, null, null, g, Math.round(p0 * 1e4) / 1e4];
          var evo = { eventId: e.eventId, t: e.estimateStartTime, lg: lg, home: home, away: away };
          if (qual) track('bb', 'b', evo, { market: 225, outcome: side === 'O' ? 12 : 13, spec: ml.spec, label: (side === 'O' ? 'Over ' : 'Under ') + ml.line, chance: prob, p0: p0, price: price,
            keys: ['bb:' + g], rule: { k: 'pts', s: side, l: ml.line }, picked: pick });
          if (pick) main.push({ key: e.eventId + '|225|' + (side === 'O' ? '12' : '13') + '|' + ml.spec, eventId: e.eventId, sport: 'b', mkt: 'Over/under', t: e.estimateStartTime, lg: lg, match: match,
            pick: (side === 'O' ? 'Over ' : 'Under ') + ml.line, why: 'Stats say ' + Math.round(p.total), p: prob, price: price,
            sel: { eventId: e.eventId, marketId: '225', outcomeId: side === 'O' ? '12' : '13', specifier: ml.spec } });
          var sl = sLeg(e, p, isNba, need, ml.line, g);
          if (sl) {
            if (!sLog[e.eventId]) sLog[e.eventId] = [g, lg, home, away, e.estimateStartTime, sl.side, sl.line, sl.price, Math.round(sl.p0 * 1e4) / 1e4, Math.round(sl.p * 1e4) / 1e4, null, null];
            track('safe', 'b', evo, { market: 225, outcome: sl.side === 'O' ? 12 : 13, spec: sl.spec, label: (sl.side === 'O' ? 'Over ' : 'Under ') + sl.line, chance: sl.p, p0: sl.p0, price: sl.price,
              keys: ['safe:' + g], rule: { k: 'pts', s: sl.side, l: sl.line }, picked: sProven(g) });
            if (sProven(g)) safe.push({ key: e.eventId + '|225|' + (sl.side === 'O' ? '12' : '13') + '|' + sl.spec, eventId: e.eventId, sport: 'b', mkt: 'Safe line', t: e.estimateStartTime, lg: lg, match: match,
              pick: (sl.side === 'O' ? 'Over ' : 'Under ') + sl.line, why: 'Main line ' + ml.line, p: sl.p, price: sl.price,
              sel: { eventId: e.eventId, marketId: '225', outcomeId: sl.side === 'O' ? '12' : '13', specifier: sl.spec } });
          }
        });
        var cut = now - 200 * DAY; Object.keys(bLog).forEach(function (id) { if (bLog[id][3] < cut) delete bLog[id]; });
        save(B_LOG, bLog); save(S_LOG, sLog); save(S_AGG, sAgg);
        return { main: main.sort(function (a, b) { return b.p - a.p; }), safe: safe.sort(function (a, b) { return b.v - a.v || b.p - a.p; }) };
      });
    });
    return bPromise;
  }
  market({
    id: 'bb', sport: 'b', chip: 'Over/under', name: 'Over/under',
    record: function () { var r = { n: 0, w: 0, need: 0 }; Object.keys(bLog).forEach(function (id) { var x = bLog[id]; if (x[8] === 1 && (x[9] === 'W' || x[9] === 'L')) { r.n++; r.need += 1 / x[7]; if (x[9] === 'W') r.w++; } }); return r; },
    run: function () { return bLoad().then(function (x) { return x.main; }); }
  });
  market({
    id: 'safe', sport: 'b', chip: 'Safe line', name: 'Safe line (~1.30)',
    record: function () { var r = { n: 0, w: 0, need: 0 }; Object.keys(sLog).forEach(function (id) { var x = sLog[id]; if (x[10] === 'W' || x[10] === 'L') { r.n++; r.need += 1 / x[7]; if (x[10] === 'W') r.w++; } }); return r; },
    run: function () { return bLoad().then(function (x) { return x.safe; }); }
  });

  // ======================= TENNIS =======================
  // Total sets (market 314: total=2.5 best of 3, total=3.5 best of 5; 12 Over = three sets, 13 Under = straight sets), winner market 186.
  // Chance of a 3rd set by the favourite's chance: 58,991 ATP and WTA matches 2013-2026 (tennis-data.co.uk). ATP favourites at 85-93%
  // won in straight sets 77.6% where the curve said 75.4%, so that group starts 2.2 points up. Players learn from matches tracked here.
  var TN_CURVE = { A: [[0.5262, 0.4135], [0.5754, 0.3973], [0.6246, 0.3869], [0.6745, 0.3774], [0.7239, 0.3724], [0.7743, 0.3379], [0.8236, 0.3179], [0.873, 0.2508], [0.9295, 0.2081]],
    W: [[0.5263, 0.3885], [0.5748, 0.3838], [0.6245, 0.373], [0.6745, 0.3535], [0.7242, 0.3433], [0.7739, 0.3156], [0.8238, 0.2663], [0.8731, 0.2418], [0.9268, 0.1468]] };
  var TN_CURVE5 = [[0.5271, 0.3516], [0.5761, 0.4076], [0.6249, 0.3971], [0.6748, 0.3936], [0.7255, 0.4003], [0.7754, 0.4637], [0.825, 0.4856], [0.8747, 0.5516], [0.9247, 0.669], [0.9637, 0.8053]];
  var TN_FAV_EDGE = 0.022, TN_K = 800, TN_PRIOR = 300, TN_SKIP = /(srl|simulated|virtual|esport|cyber)/i;
  var TN_LOG = 'xo_tn_log_v1', TN_AGG = 'xo_tn_agg_v1', TN_PL = 'xo_tn_players_v1';
  var TN_NAMES = { 'tn-atp-fav': 'ATP, favourite 85–93%', 'tn-atp': 'ATP singles', 'tn-wta': 'WTA singles', 'tn-atp5': 'ATP best of 5', 'tn-dbl': 'Doubles', 'tn-other': 'Other tennis' };
  // tnLog[eventId] = [group, tournament, home, away, start, best of, fav chance, P(three) before learning, P(three) shown, price straight, price three,
  //   result S|N|V, sets, player keys, tour, -, -, pick S|N]
  var tnLog = load(TN_LOG), tnAgg = load(TN_AGG), tnPl = load(TN_PL);
  function tnNorm(s) { return String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s-]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim(); }
  function tnKey(name) { var m = /^([^,\/]+),\s*([A-Za-zÀ-ɏ])/.exec(String(name || '').trim()); return m ? tnNorm(m[1]) + ' ' + tnNorm(m[2]).charAt(0) : null; }
  function tnLean(tour, name) { if (SHARED) return lean('tn:pl:' + tour + '|' + tnKey(name), TN_K); var s = tnPl[tour + '|' + tnKey(name)]; return s ? s[1] / (s[0] + TN_K) : 0; }
  function tnInterp(c, pf) {
    if (pf <= c[0][0]) return c[0][1];
    for (var i = 1; i < c.length; i++) if (pf <= c[i][0]) { var f = (pf - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + f * (c[i][1] - c[i - 1][1]); }
    return c[c.length - 1][1];
  }
  function tnAdj(g) { if (SHARED) return lean('tn:' + g, TN_PRIOR); var a = tnAgg[g]; return a ? (a[1] - a[2]) / (a[0] + TN_PRIOR) : 0; }
  function tnSettle() {
    var now = Date.now(), due = Object.keys(tnLog).filter(function (id) { return tnLog[id][11] == null && tnLog[id][4] + 3 * HOUR < now; }).slice(0, 100);
    return pool(due, 6, function (id) {
      return readScore(id).then(function (x) {
        var r = tnLog[id];
        if (!x) { if (r[4] < now - 4 * DAY) r[11] = 'V'; return; }
        if (x.void) { r[11] = 'V'; return; }
        var line = r[5] === 5 ? 3.5 : 2.5, res = !x.retired ? (x.sets[0] + x.sets[1] > line ? 'N' : 'S') : (x.played > line ? 'N' : 'V');
        r[11] = res; r[12] = x.sets.join(':');
        if (res === 'V') return;
        var a = tnAgg[r[0]] = tnAgg[r[0]] || [0, 0, 0, TN_NAMES[r[0]] || r[0], 0, 0];
        a[0]++; a[2] = Math.round((a[2] + r[7]) * 1e4) / 1e4; if (res === 'N') a[1]++;
        if (r[5] === 3 && r[13] && TN_CURVE[r[14]]) {
          var e = tnInterp(TN_CURVE[r[14]], r[6]);
          r[13].forEach(function (k) { if (!k) return; var s = tnPl[r[14] + '|' + k] = tnPl[r[14] + '|' + k] || [0, 0]; s[0]++; s[1] = Math.round((s[1] + (res === 'N' ? 1 : 0) - e) * 1e3) / 1e3; });
        }
      });
    }).then(function () { var cut = now - 30 * DAY; Object.keys(tnLog).forEach(function (id) { if (tnLog[id][4] < cut) delete tnLog[id]; }); save(TN_LOG, tnLog); save(TN_AGG, tnAgg); save(TN_PL, tnPl); });
  }
  market({
    id: 'sets', sport: 't', chip: 'Total sets', name: 'Total sets',
    record: function () {
      var r = { n: 0, w: 0, need: 0 };
      Object.keys(tnLog).forEach(function (id) { var x = tnLog[id]; if (x[17] && (x[11] === 'S' || x[11] === 'N')) { var pr = x[17] === 'S' ? x[9] : x[10]; r.n++; r.need += 1 / pr; if (x[11] === x[17]) r.w++; } });
      return r;
    },
    run: function () {
      var now = Date.now();
      return tnSettle().then(function () { return tournaments(5); }).then(function (ts) {
        return events(5, '186,314', Object.keys(ts).filter(function (id) { return !TN_SKIP.test(ts[id].name); }), 50);
      }).then(function (evs) {
        var rows = [];
        evs.forEach(function (e) {
          var name = e._t.name || '';
          if (e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 36 * HOUR) return;
          var w = null, ts = {};
          (e.markets || []).forEach(function (m) { if (m.status !== 0) return; if (m.id === '186') w = m; if (m.id === '314' && /^total=/.test(m.specifier || '')) ts[m.specifier] = m; });
          var spec = ts['total=2.5'] ? 'total=2.5' : ts['total=3.5'] ? 'total=3.5' : null; if (!w || !spec) return;
          var o = outcomes(w), s = outcomes(ts[spec]); if (!(o['4'] && o['5'] && s['12'] && s['13'])) return;
          var bo = spec === 'total=3.5' ? 5 : 3, dbl = /doubles/i.test(name) || /\//.test(e.homeTeamName || '');
          var tour = /\bWTA\b|women/i.test(name) ? 'W' : /\bATP\b|\bmen\b/i.test(name) ? 'A' : '';
          var ph = powerFair([o['4'], o['5']])[0], pf = Math.max(ph, 1 - ph), bookN = powerFair([s['12'], s['13']])[0];
          var g = dbl ? 'tn-dbl' : !tour ? 'tn-other' : bo === 5 ? (tour === 'A' ? 'tn-atp5' : 'tn-other') : tour === 'W' ? 'tn-wta' : (pf >= 0.85 && pf <= 0.93 ? 'tn-atp-fav' : 'tn-atp');
          var keys = null, p0;
          if (g === 'tn-dbl' || g === 'tn-other') p0 = bookN;
          else if (bo === 5) p0 = 1 - tnInterp(TN_CURVE5, pf);
          else { keys = [tnKey(e.homeTeamName), tnKey(e.awayTeamName)]; p0 = tnInterp(TN_CURVE[tour], pf) + tnLean(tour, e.homeTeamName) + tnLean(tour, e.awayTeamName) - (g === 'tn-atp-fav' ? TN_FAV_EDGE : 0); }
          p0 = Math.min(0.85, Math.max(0.05, p0));
          var pN = Math.min(0.9, Math.max(0.03, p0 + tnAdj(g))), pS = 1 - pN;
          // the most likely side, as long as its price still gives back 92+ per 100
          var sides = [['S', pS, s['13'], '13'], ['N', pN, s['12'], '12']].filter(function (z) { return z[2] >= 1.2 && z[1] * z[2] >= 0.92; }).sort(function (a, b) { return b[1] - a[1]; });
          var pick = sides[0];
          if (!tnLog[e.eventId]) tnLog[e.eventId] = [g, name, e.homeTeamName, e.awayTeamName, e.estimateStartTime, bo, Math.round(pf * 1e4) / 1e4, Math.round(p0 * 1e4) / 1e4, Math.round(pN * 1e4) / 1e4, s['13'], s['12'], null, '', keys, tour, 0, 0, pick ? pick[0] : null];
          var line = bo === 5 ? 3.5 : 2.5, evo = { eventId: e.eventId, t: e.estimateStartTime, lg: name, home: e.homeTeamName, away: e.awayTeamName };
          track('sets', 't', evo, { market: 314, outcome: 12, spec: spec, label: 'Over ' + line + ' sets', chance: pN, p0: p0, price: s['12'],
            keys: ['tn:' + g].concat(keys ? keys.filter(Boolean).map(function (k) { return 'tn:pl:' + tour + '|' + k; }) : []), rule: { k: 'sets', s: 'N', l: line }, picked: !!pick && pick[0] === 'N' });
          if (pick && pick[0] === 'S') track('sets', 't', evo, { market: 314, outcome: 13, spec: spec, label: 'Under ' + line + ' sets', chance: pS, p0: 1 - p0, price: s['13'], keys: [], rule: { k: 'sets', s: 'S', l: line }, picked: true });
          if (!pick) return;
          var last = function (n) { return String(n).split(',')[0]; };
          rows.push({ key: e.eventId + '|314|' + pick[3] + '|' + spec, eventId: e.eventId, sport: 't', mkt: 'Total sets', t: e.estimateStartTime, lg: name, match: last(e.homeTeamName) + ' v ' + last(e.awayTeamName),
            pick: pick[0] === 'S' ? 'Straight sets (Under ' + (bo === 5 ? 3.5 : 2.5) + ')' : 'Goes the distance (Over ' + (bo === 5 ? 3.5 : 2.5) + ')',
            why: last(ph >= 0.5 ? e.homeTeamName : e.awayTeamName) + ' ' + pct(pf) + ' to win', p: pick[1], price: pick[2],
            sel: { eventId: e.eventId, marketId: '314', outcomeId: pick[3], specifier: spec } });
        });
        save(TN_LOG, tnLog); save(TN_AGG, tnAgg);
        return rows.sort(function (a, b) { return b.p - a.p; });
      });
    }
  });

  // ---------- once per browser: this browser's finished history goes into the shared record ----------
  function migrate() {
    if (!SHARED || load('xo_moved_v1').at) return Promise.resolve();
    var now = Date.now(), past = function (t) { return t && t < now - 2 * HOUR; };
    var ev = function (id, t, lg, h, a) { return { eventId: id, t: t, lg: lg, home: h, away: a }; };
    Object.keys(dLog).forEach(function (id) {
      var r = dLog[id]; if (!past(r[3]) || !/^[DNV]$/.test(r[7] || '') || !(r[5] > 1)) return;
      track('draws', 'f', ev(id, r[3], r[0], r[1], r[2]), { market: 1, outcome: 2, label: 'Draw', chance: r[4], p0: r[4], price: r[5], keys: ['draw:' + r[0]],
        rule: { k: '1x2', s: 'X' }, picked: r[6] === 1, result: r[7] === 'D' ? 'W' : r[7] === 'N' ? 'L' : 'V', final: r[8] });
    });
    Object.keys(hLog).forEach(function (id) {
      var r = hLog[id]; if (!past(r[3]) || r[7] == null || !(r[5][1] > 1)) return;
      track('hsh', 'f', ev(id, r[3], r[0], r[1], r[2]), { market: 52, outcome: 438, label: '2nd half', chance: r[9] || r[4][1], p0: r[4][1], price: r[5][1],
        keys: ['hsh:lg:' + r[0], 'hsh:tm:' + r[1], 'hsh:tm:' + r[2]], rule: { k: 'hsh', s: 'H2' }, picked: r[11] === 1, result: r[7] === 'V' ? 'V' : r[7] === 1 ? 'W' : 'L', final: r[8] });
    });
    Object.keys(gLog).forEach(function (id) {
      var r = gLog[id]; if (!past(r[0]) || !r[7]) return;
      track('saves', 'f', ev(id, r[0], r[3], r[1], r[2]), { market: 800829, outcome: 74, label: 'Each keeper save both halves', chance: r[4], p0: r[4], price: r[5], keys: ['gk'], rule: { k: 'gk' }, picked: r[6] === 1, result: r[7] });
    });
    Object.keys(bLog).forEach(function (id) {
      var r = bLog[id]; if (!past(r[3]) || !/^[WLPV]$/.test(r[9] || '') || !(r[7] > 1)) return;
      track('bb', 'b', ev(id, r[3], r[0], r[1], r[2]), { market: 225, outcome: r[6] === 'O' ? 12 : 13, spec: 'total=' + r[4], label: (r[6] === 'O' ? 'Over ' : 'Under ') + r[4], chance: r[12], p0: r[12], price: r[7],
        keys: ['bb:' + r[11]], rule: { k: 'pts', s: r[6], l: r[4] }, picked: r[8] === 1, result: r[9], final: r[10] == null ? null : String(r[10]) });
    });
    Object.keys(sLog).forEach(function (id) {
      var r = sLog[id]; if (!past(r[4]) || !/^[WLPV]$/.test(r[10] || '') || !(r[7] > 1)) return;
      track('safe', 'b', ev(id, r[4], r[1], r[2], r[3]), { market: 225, outcome: r[5] === 'O' ? 12 : 13, spec: 'total=' + r[6], label: (r[5] === 'O' ? 'Over ' : 'Under ') + r[6], chance: r[9], p0: r[8], price: r[7],
        keys: ['safe:' + r[0]], rule: { k: 'pts', s: r[5], l: r[6] }, picked: true, result: r[10], final: r[11] == null ? null : String(r[11]) });
    });
    Object.keys(tnLog).forEach(function (id) {
      var r = tnLog[id]; if (!past(r[4]) || !/^[SNV]$/.test(r[11] || '') || !(r[9] > 1 && r[10] > 1)) return;
      var line = r[5] === 5 ? 3.5 : 2.5, spec = 'total=' + line, e = ev(id, r[4], r[1], r[2], r[3]);
      track('sets', 't', e, { market: 314, outcome: 12, spec: spec, label: 'Over ' + line + ' sets', chance: r[8], p0: r[7], price: r[10],
        keys: ['tn:' + r[0]].concat((r[13] || []).filter(Boolean).map(function (k) { return 'tn:pl:' + r[14] + '|' + k; })), rule: { k: 'sets', s: 'N', l: line },
        picked: r[17] === 'N', result: r[11] === 'V' ? 'V' : r[11] === 'N' ? 'W' : 'L', final: r[12] });
      if (r[17] === 'S') track('sets', 't', e, { market: 314, outcome: 13, spec: spec, label: 'Under ' + line + ' sets', chance: 1 - r[8], p0: 1 - r[7], price: r[9], keys: [],
        rule: { k: 'sets', s: 'S', l: line }, picked: true, result: r[11] === 'V' ? 'V' : r[11] === 'S' ? 'W' : 'L', final: r[12] });
    });
    var KIND = { T: 'best', G: 'goals', K: 'corners', Y: 'cards' };
    Object.keys(mLog).forEach(function (id) {
      var r = mLog[id]; if (!past(r.t) || !r.picks) return;
      r.picks.forEach(function (pk) {
        if (!/^[WLP]$/.test(pk[8] || '') || !(pk[5] > 1)) return;
        var kinds = String(pk[9]).split('').map(function (k) { return KIND[k]; }).filter(Boolean), c = { mk: pk[1], side: pk[2], line: pk[3] };
        if (!M_FAM[pk[1]] && !kinds.length) return;
        (kinds.length ? kinds : ['fpold']).forEach(function (mk) {
          track(mk, 'f', ev(id, r.t, r.comp, r.h, r.a), { market: pk[1], outcome: pk[10], spec: pk[7], label: pk[6], chance: pk[4], p0: pk[4], price: pk[5],
            keys: ['fp:' + pk[0]], rule: M_FAM[pk[1]] ? mRule(c) : { k: 'old' }, picked: mk !== 'fpold', result: pk[8], final: r.res });
        });
      });
    });
    var n = OUT.length;
    return flush().then(function () { save('xo_moved_v1', { at: Date.now(), n: n }); });
  }

  // ======================= SCREEN =======================
  var ORDER = ['best', 'draws', 'saves', 'hsh', 'goals', 'corners', 'cards', 'bb', 'safe', 'sets'];
  MARKETS.sort(function (a, b) { return ORDER.indexOf(a.id) - ORDER.indexOf(b.id); });
  var css = '#oddlab{position:fixed;z-index:2147483647;top:0;right:0;bottom:0;width:100%;max-width:460px;background:' + C.bg + ';color:' + C.fg + ';font:14px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;display:flex;flex-direction:column;box-shadow:0 0 40px rgba(0,0,0,.5)}' +
    '#oddlab *{box-sizing:border-box}#oddlab button{font:inherit;cursor:pointer;border:0}' +
    '#oddlab .hd{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .logo{font-weight:800;font-size:19px;flex:1;letter-spacing:.3px}#oddlab .logo b{color:' + C.f + '}' +
    '#oddlab .ic{background:' + C.card2 + ';color:' + C.fg + ';border-radius:10px;padding:7px 11px;font-weight:600}' +
    '#oddlab .tabs{display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .tab{flex:1;background:transparent;color:' + C.mute + ';border-radius:10px;padding:8px 4px;font-weight:600;font-size:13px}' +
    '#oddlab .tab.on{background:' + C.card + ';color:' + C.fg + '}' +
    '#oddlab .chips{display:flex;gap:6px;padding:10px 12px 2px;overflow-x:auto}' +
    '#oddlab .chip{white-space:nowrap;background:' + C.card + ';color:' + C.mute + ';border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600}' +
    '#oddlab .chip.on{color:#0f1412}' +
    '#oddlab .bd{flex:1;overflow-y:auto;padding:8px 12px 90px}' +
    '#oddlab .h{display:flex;align-items:center;gap:8px;margin:14px 2px 6px;font-weight:700;font-size:13px;color:' + C.mute + ';text-transform:uppercase;letter-spacing:.6px}' +
    '#oddlab .tag{font-size:11px;padding:2px 7px;border-radius:6px;background:' + C.card2 + ';color:' + C.mute + ';text-transform:none;letter-spacing:0}' +
    '#oddlab .card{display:flex;gap:10px;align-items:center;background:' + C.card + ';border-radius:14px;padding:11px 12px;margin-bottom:7px}' +
    '#oddlab .card .m{flex:1;min-width:0}#oddlab .card .t{font-size:12px;color:' + C.mute + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#oddlab .card .n{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#oddlab .card .p{font-weight:700;margin-top:2px}' +
    '#oddlab .card .w{font-size:12px;color:' + C.mute + ';margin-top:1px}' +
    '#oddlab .pr{text-align:right;min-width:52px}#oddlab .pr .c{font-weight:800;font-size:17px}#oddlab .pr .o{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .add{width:36px;height:36px;border-radius:50%;font-size:20px;font-weight:700;background:' + C.card2 + ';color:' + C.fg + ';flex:none}' +
    '#oddlab .add.on{color:#0f1412}' +
    '#oddlab .note{color:' + C.mute + ';text-align:center;padding:26px 10px}' +
    '#oddlab .bar{position:absolute;left:10px;right:10px;bottom:10px;border-radius:14px;padding:12px 14px;display:none;align-items:center;gap:10px;font-weight:700;color:#0f1412;background:' + C.f + '}' +
    '#oddlab .sheet{position:absolute;inset:0;background:' + C.bg + ';display:none;flex-direction:column}' +
    '#oddlab .row{display:flex;gap:10px;align-items:center;padding:10px 2px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .x{background:transparent;color:' + C.bad + ';font-size:18px;padding:4px 8px}' +
    '#oddlab .sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}#oddlab .sum div{background:' + C.card + ';border-radius:12px;padding:10px}' +
    '#oddlab .sum b{display:block;font-size:19px}#oddlab .sum span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .big{width:100%;border-radius:12px;padding:13px;font-weight:800;background:' + C.f + ';color:#0f1412;margin-top:6px}' +
    '#oddlab .big.alt{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .code{text-align:center;margin-top:12px;font-size:24px;font-weight:800;letter-spacing:2px}' +
    '#oddlab table{width:100%;border-collapse:collapse;font-size:13px}#oddlab td{padding:9px 4px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}';
  var root = document.createElement('div');
  root.id = 'oddlab';
  root.innerHTML = '<style>' + css + '</style>' +
    '<div class="hd"><div class="logo">Odd<b>Lab</b></div><button class="ic" id="ol-slip">Slip · 0</button><button class="ic" id="ol-x">✕</button></div>' +
    '<div class="tabs">' + [['today', 'Today'], ['f', 'Football'], ['b', 'Basketball'], ['t', 'Tennis'], ['res', 'Results']].map(function (t) {
      return '<button class="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
    '<div class="chips" id="ol-chips"></div><div class="bd" id="ol-bd"></div>' +
    '<button class="bar" id="ol-bar"></button><div class="sheet" id="ol-sheet"></div>';
  document.body.appendChild(root);
  var $ = function (id) { return document.getElementById(id); };
  var SPORT_COLOR = { f: C.f, b: C.b, t: C.t }, view = 'today', chip = {}, rowsShown = {};
  $('ol-x').onclick = function () { root.remove(); };
  $('ol-slip').onclick = openSlip; $('ol-bar').onclick = openSlip;
  Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.onclick = function () { show(b.getAttribute('data-v')); }; });

  function oddsOf(legs) { return legs.reduce(function (s, x) { return s * x.price; }, 1); }
  function chanceOf(legs) { return legs.reduce(function (s, x) { return s * x.p; }, 1); }
  function chanceText(p) { return p >= 0.1 ? pct(p) : p >= 0.001 ? (100 * p).toFixed(1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-GB'); }
  function refreshSlip() {
    var legs = slipGet(), n = legs.length;
    $('ol-slip').textContent = 'Slip · ' + n;
    var bar = $('ol-bar');
    bar.style.display = n ? 'flex' : 'none';
    if (n) bar.innerHTML = '<span style="flex:1;text-align:left">' + n + (n === 1 ? ' pick' : ' picks') + '</span><span>' + oddsOf(legs).toFixed(2) + ' odds</span><span>›</span>';
    Array.prototype.forEach.call(root.querySelectorAll('.add'), function (b) {
      var row = rowsShown[b.getAttribute('data-k')], on = row && slipHas(row);
      b.className = 'add' + (on ? ' on' : ''); b.textContent = on ? '✓' : '+';
      b.style.background = on ? SPORT_COLOR[row.sport] : C.card2;
    });
  }
  function card(x, showMkt) {
    rowsShown[x.key] = x;
    return '<div class="card"><div class="m"><div class="t">' + whenOf(x.t) + ' · ' + esc(showMkt ? x.mkt : x.lg) + '</div><div class="n">' + esc(x.match) + '</div>' +
      '<div class="p" style="color:' + SPORT_COLOR[x.sport] + '">' + esc(x.pick) + '</div>' + (x.why ? '<div class="w">' + esc(x.why) + '</div>' : '') + '</div>' +
      '<div class="pr"><div class="c">' + pct(x.p) + '</div><div class="o">@' + x.price.toFixed(2) + '</div></div>' +
      '<button class="add" data-k="' + esc(x.key) + '">+</button></div>';
  }
  function wireCards(box) {
    Array.prototype.forEach.call(box.querySelectorAll('.add'), function (b) {
      b.onclick = function () { slipToggle(rowsShown[b.getAttribute('data-k')]); refreshSlip(); };
    });
    refreshSlip();
  }
  function head(m, st) {
    return '<div class="h"><span class="dot" style="background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) +
      '<span class="tag" style="' + (st.label === 'Testing' ? 'color:' + C.b : '') + '">' + st.label + '</span></div>';
  }
  function loading(box, text) { box.innerHTML = '<div class="note">' + (text || 'Loading…') + '</div>'; }
  function upcoming(rows) { var now = Date.now(); return (rows || []).filter(function (x) { return x.t > now; }); }

  function show(v) {
    view = v;
    Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.className = 'tab' + (b.getAttribute('data-v') === v ? ' on' : ''); });
    var chips = $('ol-chips'), bd = $('ol-bd');
    chips.innerHTML = ''; chips.style.display = 'none'; bd.scrollTop = 0;
    if (v === 'today') return showToday(bd);
    if (v === 'res') return showResults(bd);
    var ms = MARKETS.filter(function (m) { return m.sport === v; });
    chips.style.display = 'flex';
    if (!chip[v]) chip[v] = ms[0].id;
    chips.innerHTML = ms.map(function (m) { return '<button class="chip' + (m.id === chip[v] ? ' on' : '') + '" data-m="' + m.id + '"' + (m.id === chip[v] ? ' style="background:' + SPORT_COLOR[v] + '"' : '') + '>' + esc(m.chip) + '</button>'; }).join('');
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) { b.onclick = function () { chip[v] = b.getAttribute('data-m'); show(v); }; });
    showMarket(bd, MARKETS.filter(function (m) { return m.id === chip[v]; })[0]);
  }
  function showMarket(bd, m) {
    loading(bd, m.id === 'saves' ? 'Reading both teams\' last games… (first time takes a minute)' : 'Loading…');
    runMarket(m).then(function (rows) {
      if (view === 'today' || chip[m.sport] !== m.id || view !== m.sport) return;
      if (rows && rows.error) { bd.innerHTML = '<div class="note">Could not load: ' + esc(rows.error) + '</div>'; return; }
      var list = upcoming(rows), st = status(m);
      bd.innerHTML = head(m, st) + (list.length ? list.map(function (x) { return card(x, m.id === 'best'); }).join('') : '<div class="note">Nothing for now.</div>');
      wireCards(bd);
    });
  }
  function showToday(bd) {
    var on = MARKETS.filter(function (m) { return status(m).on; });
    bd.innerHTML = on.map(function (m) { return '<div id="ol-t-' + m.id + '">' + head(m, status(m)) + '<div class="note" style="padding:10px">Loading…</div></div>'; }).join('');
    on.forEach(function (m) {
      runMarket(m).then(function (rows) {
        var box = $('ol-t-' + m.id); if (!box || view !== 'today') return;
        var list = rows && !rows.error ? upcoming(rows).slice(0, 3) : [];
        if (!list.length) { box.innerHTML = ''; return; }
        box.innerHTML = head(m, status(m)) + list.map(function (x) { return card(x, m.id === 'best'); }).join('');
        wireCards(box);
      });
    });
  }
  function showResults(bd) {
    var h = '<table><tr style="color:' + C.mute + ';font-size:12px"><td>Market</td><td>Won</td><td>Need</td><td></td></tr>';
    MARKETS.forEach(function (m) {
      var st = status(m), r = st.r, won = r.n ? r.w / r.n : 0, need = r.n ? r.need / r.n : 0;
      h += '<tr><td><span class="dot" style="background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) + '</td><td>' + (r.n ? r.w + '/' + r.n + ' · <b style="color:' + (won >= need ? C.f : C.bad) + '">' + pct(won) + '</b>' : '–') +
        '</td><td>' + (r.n ? pct(need) : '–') + '</td><td style="color:' + (st.label === 'Testing' ? C.b : C.mute) + '">' + st.label + '</td></tr>';
    });
    bd.innerHTML = '<div class="note" style="text-align:left;padding:4px 4px 10px">' + (SHARED ? 'Everyone\'s results, from every phone and computer using OddLab.' : 'Shared record not reachable right now: showing this device only.') + '</div>' + h + '</table><div class="note" style="text-align:left;padding:12px 4px;font-size:12px">Need = what the prices need to break even. Under 30 results: New. A market that falls clearly short goes to Testing and leaves Today until it recovers.</div>' +
      '<button class="big alt" id="ol-copy">Copy record for Claude</button><div class="note" id="ol-copied" style="padding:8px"></div>';
    $('ol-copy').onclick = function () {
      var all = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(drawiq_|xo_)/.test(k) && !/(_tl_|_state_|_days_|_team_v)/.test(k)) all[k] = localStorage.getItem(k); }
      var text = JSON.stringify({ app: 'OddLab', copied: new Date().toISOString(), data: all });
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { $('ol-copied').textContent = 'Copied. Paste it into the chat.'; }, function () { $('ol-copied').textContent = 'Copy blocked by the browser.'; });
    };
  }

  function openSlip() {
    var sh = $('ol-sheet'), legs = slipGet();
    sh.style.display = 'flex';
    var p = chanceOf(legs), odds = oddsOf(legs);
    sh.innerHTML = '<div class="hd"><button class="ic" id="ol-back">‹</button><div class="logo" style="font-size:17px">Slip</div>' + (legs.length ? '<button class="ic" id="ol-clear">Clear</button>' : '') + '</div>' +
      '<div class="bd">' + (legs.length ? legs.map(function (x, i) {
        return '<div class="row"><span class="dot" style="background:' + SPORT_COLOR[x.sport] + '"></span><div style="flex:1;min-width:0"><div style="font-size:12px;color:' + C.mute + '">' + whenOf(x.t) + ' · ' + esc(x.match) + '</div>' +
          '<div style="font-weight:600">' + esc(x.pick) + '</div></div><div style="text-align:right"><b>' + x.price.toFixed(2) + '</b><div style="font-size:12px;color:' + C.mute + '">' + pct(x.p) + '</div></div>' +
          '<button class="x" data-i="' + i + '">✕</button></div>';
      }).join('') +
        '<div class="sum"><div><b>' + odds.toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(p) + '</b><span>Chance all win</span></div></div>' +
        '<button class="big" id="ol-book">Get booking code</button><div id="ol-code"></div>' : '<div class="note">Tap + on any pick to add it.</div>') + '</div>';
    $('ol-back').onclick = function () { sh.style.display = 'none'; refreshSlip(); };
    if (!legs.length) return;
    $('ol-clear').onclick = function () { slipSet([]); openSlip(); };
    Array.prototype.forEach.call(sh.querySelectorAll('.x'), function (b) { b.onclick = function () { var l = slipGet(); l.splice(+b.getAttribute('data-i'), 1); slipSet(l); openSlip(); }; });
    $('ol-book').onclick = function () {
      var out = $('ol-code'); out.innerHTML = '<div class="note" style="padding:10px">Creating code…</div>';
      book(slipGet()).then(function (code) {
        out.innerHTML = '<div class="code">' + esc(code) + '</div><button class="big" id="ol-load">Load into betslip</button><button class="big alt" id="ol-cp">Copy code</button>';
        $('ol-load').onclick = function () { location.href = location.origin + '/ng/?shareCode=' + encodeURIComponent(code) + '&c=ng'; };
        $('ol-cp').onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(code); this.textContent = 'Copied'; };
      }, function (e) { out.innerHTML = '<div class="note" style="color:' + C.bad + '">' + esc(e.message) + '</div>'; });
    };
  }

  show('today');
  SYNC.then(migrate).then(settleShared);
})();
