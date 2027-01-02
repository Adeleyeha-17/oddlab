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
  var C = { bg: '#0c110f', card: '#151d19', card2: '#1f2924', line: '#26312b', fg: '#eef3f0', mute: '#9fb0a7', f: '#3ddc84', b: '#ff9f43', t: '#e6e65c', bad: '#ff8a7a' };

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
        sets: [+m[1], +m[2]], gs: gs, played: gs.length, retired: /retired/i.test(ms), total: gs.reduce(function (t, z) { return t + (z ? z[0] + z[1] : 0); }, 0) };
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
  // SportyBet's listing for those tournaments, with those markets. hours: only games starting within that many hours (SportyBet's 'timeline';
  // checked 27 Dec 2026: the Premier League with ~150 markets was 3.9 MB for every future round, 0.44 MB for the next 36 hours)
  function events(sport, marketIds, ids, per, hours) {
    var chunks = [], size = per || 40;
    for (var i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
    function ask(c) {   // a chunk SportyBet refuses (an error page when the reply would be too big) is split in two and asked again
      return xhr('POST', '/api/ng/factsCenter/pcEvents', [{ sportId: 'sr:sport:' + sport, marketId: marketIds, tournamentId: [c], timeline: hours ? String(hours) : '' }]).catch(function () { return null; }).then(function (r) {
        if (r && r.bizCode === 10000) return [r];
        if (c.length < 2) return [];
        var h = Math.ceil(c.length / 2);
        return Promise.all([ask(c.slice(0, h)), ask(c.slice(h))]).then(function (z) { return z[0].concat(z[1]); });
      });
    }
    return Promise.all(chunks.map(ask)).then(function (parts) {
      var out = [], seen = {};
      parts.forEach(function (rs) { rs.forEach(function (r) { (r.data || []).forEach(function (t) { (t.events || []).forEach(function (e) { if (seen[e.eventId]) return; seen[e.eventId] = 1; e._t = t; out.push(e); }); }); }); });
      return out;
    });
  }
  function outcomes(m) { var o = {}; (m.outcomes || []).forEach(function (z) { if (z.isActive !== 0 && +z.odds > 1) o[z.id] = +z.odds; }); return o; }

  // ---------- market registry ----------
  // Each market: { id, sport 'f'|'b'|'t', name, chip, run() -> Promise<rows>, record() -> {n, w, need} }
  // A row: { key, eventId, sport, mkt, t, lg, match, pick, why, p, price, sel: {eventId, marketId, outcomeId, specifier} }
  var MARKETS = [], RUNS = {};
  // Value rule (21 Dec 2026): a pick needs learned chance x price (+ refund chance) >= 1. The shared record to 18 Dec showed OddLab's chances
  // close to what happened, but picks were taken at 0.93-0.96 a unit, so every market lost about the bookmaker's margin. Games that fail
  // the rule are still tracked (picked: false), so the learning keeps going and a market comes back once its record says it has an edge.
  var VALUE_MIN = 1;
  function hasValue(p, price, push) { return p * price + (push || 0) >= VALUE_MIN - 1e-9; }
  function market(m) { MARKETS.push(m); return m; }
  // a market's picks are kept 10 minutes, so opening OddLab again or switching tabs is instant; Refresh (top bar) reads everything again
  var ROWS_KEY = 'xo_rows_v1', ROWS_TTL = 10 * 60e3;
  function runMarket(m) {
    if (RUNS[m.id]) return RUNS[m.id];
    var c = load(ROWS_KEY)[m.id];
    if (c && c.at > Date.now() - ROWS_TTL && Array.isArray(c.rows)) {
      var rows = c.rows.filter(function (x) { return x.t > Date.now(); }); rows.big = c.big; rows.ten = c.ten; rows.at = c.at;
      return (RUNS[m.id] = Promise.resolve(rows));
    }
    RUNS[m.id] = SYNC.then(function () { return m.run(); }).then(function (rows) {
      flush();
      if (Array.isArray(rows)) { rows.at = Date.now(); var all = load(ROWS_KEY); Object.keys(all).forEach(function (k) { if (!(all[k].at > Date.now() - ROWS_TTL)) delete all[k]; }); all[m.id] = { at: rows.at, rows: rows, big: rows.big, ten: rows.ten }; save(ROWS_KEY, all); }
      return rows;
    }).catch(function (e) { return { error: e.message || String(e) }; });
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
  // Supabase returns at most 1,000 rows a call; the record had 7,613 learning groups on 27 Dec 2026, so read them page by page
  function learnAll() {
    var all = [];
    function page(off) {
      return sb('learn?limit=1000&offset=' + off).then(function (r) {
        if (!r) return off ? all : null;
        all = all.concat(r);
        return r.length === 1000 && off < 60000 ? page(off + 1000) : all;
      });
    }
    return page(0);
  }
  var SYNC = Promise.all([learnAll(), sb('records')]).then(function (r) {
    if (!r[0] || !r[1]) return;
    r[0].forEach(function (x) { LEARN[x.k] = [+x.n, +x.w, +x.e]; });
    r[1].forEach(function (x) { REC[x.mkt] = { n: +x.n, w: +x.w, need: +x.need || 0, nc: +x.nc || 0, clv: +x.clv || 0 }; });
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
  function settleShared(round) {
    round = round || 0;
    return SYNC.then(function () { return SHARED ? sb('due', { lim: 300 }) : null; }).then(function (rows) {
      if (!rows || !rows.length) return;
      var full = rows.length >= 300;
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
          return Promise.all([need.gk ? gTimeline(sid) : null, need.stat || need.fb ? srGet('match_detailsextended/' + sid) : null, need.fb ? srGet('match_timeline/' + sid) : null]).then(function (z) {
            list.forEach(function (r) { var s = r.rule.k === 'fb' ? faSettle(r.rule, x, z[2], z[1]) : r.rule.k === 'sp' ? spSettle(r.rule, x) : r.rule.k === 'sp2' ? sp2Settle(r.rule, x) : settleRule(r.rule, x, z[0], z[1]); if (s) out.push({ id: r.id, result: s[0], final: s[1] }); });
          });
        });
      }).then(function () {
        var parts = [];
        for (var i = 0; i < out.length; i += 300) parts.push(out.slice(i, i + 300));
        return pool(parts, 2, function (p) { return sb('set_results', { r: p }); });
      }).then(function () { if (full && round < 5 && out.length) return settleShared(round + 1); });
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
  // Big slip (27 Dec 2026, asked for by the user): every Lagos day, 6 draws on one slip. The day's value picks first, then topped up with that
  // day's other draws that give back the most (chance x price, chance 25%+), even when the price is short of fair. Top-up legs are not picks: the Draws record
  // stays value picks only.
  var D_BIG = 6, D_TOP_MIN = 0.25;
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
      return dSettle().then(function () { return events(1, '1', Object.keys(D_LEAGUES), 20, 48); }).then(function (evs) {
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
          if (p < D_MIN || !hasValue(p, o['2'])) return;
          (byDay[dayKey(e.estimateStartTime)] = byDay[dayKey(e.estimateStartTime)] || []).push({ key: e.eventId + '|1|2', eventId: e.eventId, sport: 'f', mkt: 'Draw', t: e.estimateStartTime, lg: lg,
            match: e.homeTeamName + ' v ' + e.awayTeamName, pick: 'Draw', why: 'Fair price ' + (1 / p).toFixed(2), p: p, price: o['2'],
            sel: { eventId: e.eventId, marketId: '1', outcomeId: '2', specifier: null } });
        });
        var rows = [];
        Object.keys(byDay).forEach(function (d) { byDay[d].sort(function (a, b) { return b.p - a.p; }).slice(0, D_MAX).forEach(function (x) { dLog[x.eventId][6] = 1; rows.push(x); }); });
        save(D_KEY, dLog);
        var chosen = {}; rows.forEach(function (x) { chosen[x.eventId] = 1; });
        all.forEach(function (z) { z[1].picked = !!chosen[z[0].eventId]; track('draws', 'f', z[0], z[1]); });
        var days = {};
        all.forEach(function (z) { (days[dayKey(z[0].t)] = days[dayKey(z[0].t)] || []).push(z); });
        rows.big = Object.keys(days).sort().map(function (d) {
          var legs = rows.filter(function (x) { return dayKey(x.t) === d; }).sort(function (a, b) { return b.p - a.p; }).slice(0, D_BIG);
          // top-ups: the draws that give back the most (chance x price), from those with a 25%+ chance; ties go to the likelier draw
          days[d].filter(function (z) { return !chosen[z[0].eventId] && z[1].chance >= D_TOP_MIN; }).sort(function (a, b) { return b[1].chance * b[1].price - a[1].chance * a[1].price || b[1].chance - a[1].chance; }).slice(0, D_BIG - legs.length).forEach(function (z) {
            var ev = z[0], r = z[1];
            legs.push({ key: ev.eventId + '|1|2', eventId: ev.eventId, sport: 'f', mkt: 'Draw', t: ev.t, lg: ev.lg, match: ev.home + ' v ' + ev.away, pick: 'Draw', p: r.chance, price: r.price, topup: true,
              sel: { eventId: ev.eventId, marketId: '1', outcomeId: '2', specifier: null } });
          });
          return { day: d, legs: legs.sort(function (a, b) { return a.t - b.t; }) };
        }).filter(function (b) { return b.legs.length; });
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
      return hSettle().then(function () { return events(1, '18,52', ids, 30, 48); }).then(function (evs) {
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
        Object.keys(byDay).forEach(function (d) { byDay[d].filter(function (x) { return hasValue(x.p, x.price); }).sort(function (a, b) { return b.p - a.p; }).slice(0, H_TOP).forEach(function (x) { hLog[x.eventId][11] = 1; rows.push(x); }); });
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
  // A team's expected shots on target from SportyBet's own line (market 900546 home, 900547 away): take the margin off the
  // over/under pair, then find the Poisson mean that gives that chance of going over. Uses the line closest to even money.
  function gSot(e, id) {
    var best = null;
    (e.markets || []).forEach(function (m) {
      if (m.id !== id || m.status !== 0) return;
      var t = /total=([\d.]+)/.exec(m.specifier || ''); if (!t) return;
      var ov = 0, un = 0;
      (m.outcomes || []).forEach(function (z) { if (z.isActive === 0 || !(+z.odds > 1)) return; if (/^over/i.test(z.desc)) ov = +z.odds; else if (/^under/i.test(z.desc)) un = +z.odds; });
      if (!ov || !un) return;
      var p = (1 / ov) / (1 / ov + 1 / un), d = Math.abs(p - 0.5);
      if (!best || d < best.d) best = { line: +t[1], p: p, d: d };
    });
    if (!best) return null;
    var k = Math.floor(best.line), lo = 0.05, hi = 20;
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2, c = 0, term = Math.exp(-mid);
      for (var j = 0; j <= k; j++) { c += term; term *= mid / (j + 1); }
      if (1 - c < best.p) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  // A shot on target that isn't a goal is a save: about 70% of them. Halves split 46/54, as in the goals model.
  // Picks only from the top five leagues: EPL, LaLiga, Bundesliga, Serie A, Ligue 1. Other leagues are still tracked so the record learns.
  var G_TOP = { 'sr:tournament:17': 1, 'sr:tournament:8': 1, 'sr:tournament:35': 1, 'sr:tournament:23': 1, 'sr:tournament:34': 1 };
  // Team record for the saves market over the last 4 months: for every team in the top five leagues, how many of its games had
  // both keepers make a save in both halves. Teams come from the top-five games SportyBet lists now; games from Sportradar.
  var G_DAYS = 122;
  function gTeamTable() {
    var since = Date.now() - G_DAYS * DAY, teams = {};
    return tournaments(1).then(function (ts) {
      var ids = Object.keys(ts).filter(function (id) { return G_TOP[id]; });
      return ids.length ? events(1, '1', ids, 10) : [];
    }).then(function (evs) {
      return pool(evs, 6, function (e) {
        return srGet('match_info/' + srId(e.eventId)).then(function (mi) {
          var t = mi && mi.match && mi.match.teams; if (!t || !t.home || !t.away) return;
          [t.home, t.away].forEach(function (x) { if (x.uid && !teams[x.uid]) teams[x.uid] = { uid: x.uid, name: x.mediumname || x.name, lg: e._t.name }; });
        });
      });
    }).then(function () {
      var list = Object.keys(teams).map(function (k) { return teams[k]; });
      return pool(list, 3, function (T) {
        return srGet('stats_team_lastx/' + T.uid + '/20').then(function (d) {
          var ms = ((d && d.matches) || []).filter(function (m) { return m.result && m.result.home != null && m.teams && m.teams.home && !(m.time && m.time.uts * 1000 < since); });
          T.n = 0; T.hit = 0; T.own = 0; T.opp = 0;
          return pool(ms, 4, function (m) {
            return gTimeline(m._id).then(function (s2) {
              if (!s2) return;
              var home = m.teams.home.uid === T.uid, own = home ? [s2[0], s2[1]] : [s2[2], s2[3]], opp = home ? [s2[2], s2[3]] : [s2[0], s2[1]];
              T.n++; if (s2.every(function (v) { return v >= 1; })) T.hit++;
              if (own[0] >= 1 && own[1] >= 1) T.own++; if (opp[0] >= 1 && opp[1] >= 1) T.opp++;
            });
          });
        });
      }).then(function () {
        save(G_TL, gTl);
        return list.filter(function (T) { return T.n >= 5; }).sort(function (a, b) { return b.hit / b.n - a.hit / a.n || b.n - a.n; });
      });
    });
  }
  var G_SAVE = 0.7, G_HALF = [0.46, 0.54], G_SOT_MIN = 3.5;
  market({
    id: 'saves', sport: 'f', chip: 'Saves', name: 'Keeper saves, both halves',
    record: function () { return gRecord(); },
    run: function () {
      var now = Date.now();
      return gSettle().then(function () { return tournaments(1); }).then(function (ts) {
        var ids = Object.keys(ts).filter(function (id) { return !G_SKIP.test(ts[id].name + ' ' + ts[id].cat); });
        return events(1, '800829,900546,900547', ids, 40, 48);
      }).then(function (evs) {
        var list = evs.filter(function (e) {
          return e.estimateStartTime > now + 5 * 60e3 && e.estimateStartTime <= now + 48 * HOUR && (e.markets || []).some(function (m) { return m.id === '800829' && m.status === 0; });
        }).sort(function (a, b) { return a.estimateStartTime - b.estimateStartTime; }).slice(0, 120);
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
              // SportyBet's shots-on-target lines know team news and the matchup; history knows each keeper. Use both.
              var sh = gSot(e, '900546'), sa = gSot(e, '900547'), sot = sh != null && sa != null ? [sh, sa] : null;
              if (sot) lam = lam.map(function (v, i) { var opp = i < 2 ? sot[1] : sot[0]; return (v + opp * G_SAVE * G_HALF[i % 2]) / 2; });
              var p = lam.reduce(function (s, l) { return s * (1 - Math.exp(-l)); }, 1), pRaw = p;
              p = Math.max(0.02, Math.min(0.95, p + adj));
              var low = Math.min.apply(null, lam), busy = !!sot && Math.min(sot[0], sot[1]) >= G_SOT_MIN, top = !!G_TOP[e._t && e._t.id];
              if (!gLog[e.eventId]) gLog[e.eventId] = [e.estimateStartTime, e.homeTeamName, e.awayTeamName, e._t.name, Math.round(p * 1e4) / 1e4, o['74'], 0, null, lam.map(function (v) { return Math.round(v * 100) / 100; })];
              track('saves', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: e._t.name, home: e.homeTeamName, away: e.awayTeamName },
                { market: 800829, outcome: 74, label: 'Each keeper save both halves', chance: p, p0: pRaw, price: o['74'], keys: ['gk'], rule: { k: 'gk' }, picked: low >= 0.9 && busy && top && hasValue(p, o['74']) });
              rows.push({ key: e.eventId + '|800829|74', eventId: e.eventId, sport: 'f', mkt: 'Saves', t: e.estimateStartTime, lg: e._t.name, match: e.homeTeamName + ' v ' + e.awayTeamName,
                pick: 'Each keeper 1+ save, both halves', why: (sot ? 'On target ' + sot[0].toFixed(1) + ' v ' + sot[1].toFixed(1) : 'No shots line') + (busy ? '' : ' · one side shoots little') + (top ? '' : ' · not a top-5 league'),
                p: p, price: o['74'], low: low, busy: busy, top: top, sel: { eventId: e.eventId, marketId: '800829', outcomeId: '74', specifier: null } });
            });
          });
        }).then(function () {
          rows.sort(function (a, b) { return b.p - a.p; });
          var picks = rows.filter(function (x) { return x.low >= 0.9 && x.busy && x.top && hasValue(x.p, x.price); }).sort(function (a, b) { return b.p * b.price - a.p * a.price; });
          picks.forEach(function (x) { gLog[x.eventId][6] = 1; });
          // keep the timeline cache to the newest 4,000 matches
          var ks = Object.keys(gTl); if (ks.length > 4000) ks.slice(0, ks.length - 4000).forEach(function (k) { delete gTl[k]; });
          save(G_LOG, gLog); save(G_TL, gTl); save(G_TEAM, gTeam);
          return picks;
        });
      });
    }
  });


  // ---- Every football market, every league ----
  // Goal markets: expected goals for each side fitted to SportyBet's 1X2 and over/under 2.5 (margins removed), split 45% / 55% between the halves,
  // Dixon-Coles low-score tweak on the full-time score. Every outcome is a rule on the match (halves, full time, the order of goals), and the same
  // rule prices it before kickoff and settles it after. Order-of-goal markets are priced by simulating 3,000 matches. Corners, cards and shots use
  // SportyBet's own chance (margin removed). Every outcome then learns from everyone's results for that market and outcome.
  var FA_HALF = 0.45, FA_RHO = -0.04, FA_G = 7;
  var FA_NOT = /(women|u\d\d|youth|trophy|amateur|friendl|simulated|srl|virtual|esoccer|outright|reserve|club friendly)/i;
  // Match picks (27 Dec 2026, the user's call): the top 10 leagues only (UEFA ranking: England, Spain, Italy, Germany, France, Netherlands, Portugal,
  // Belgium, Turkey, Czechia) plus the Champions League, Europa League and Conference League, where those clubs also play.
  var FA_TOP = { 'sr:tournament:17': 'England · Premier League', 'sr:tournament:8': 'Spain · LaLiga', 'sr:tournament:23': 'Italy · Serie A', 'sr:tournament:35': 'Germany · Bundesliga',
    'sr:tournament:34': 'France · Ligue 1', 'sr:tournament:37': 'Netherlands · Eredivisie', 'sr:tournament:238': 'Portugal · Liga Portugal', 'sr:tournament:38': 'Belgium · Pro League',
    'sr:tournament:52': 'Turkey · Super Lig', 'sr:tournament:172': 'Czechia · 1. Liga', 'sr:tournament:7': 'UEFA Champions League', 'sr:tournament:679': 'UEFA Europa League',
    'sr:tournament:34480': 'UEFA Conference League' };
  // and those 10 countries' domestic cups and super cups, found by name each run (FA Cup, EFL Cup, Copa del Rey, Supercopa, Coppa Italia, DFB Pokal,
  // Coupe de France, KNVB beker, Beker van Belgie, Czech Cup on 27 Dec 2026; Taca de Portugal and the Turkish cup when SportyBet lists them)
  var FA_CUP_LAND = /^(england|spain|italy|germany|france|netherlands|portugal|belgium|turkiye|turkey|czechia|czech republic)$/i;
  var FA_CUP_NAME = /(\bcup\b|copa|coppa|pokal|coupe|beker|ta[cç]a|kupa|supercopa|supercoppa|super ?cup|supercup|shield|troph[eé]e des champions)/i, FA_CUP_NOT = /(trophy|women|u\d\d|youth|serie c|amateur|reserve|regional)/i;
  function faCup(t) { return t && FA_CUP_LAND.test(String(t.cat || '').trim()) && FA_CUP_NAME.test(t.name) && !FA_CUP_NOT.test(t.name) && !FA_NOT.test(t.name); }
  var FA_MAX = 150, FA_PRICE_MAX = 2.6, FA_HOURS = 48;   // 48 h: a Saturday-morning open covers Sunday's games

  // ---- 10-odds slips (27 Dec 2026, the user's plan): one from the top 10 leagues' Saturday and Sunday games, one from the Champions,
  // Europa and Conference League games when there are any. Each game offers its most efficient leg: the option that gives up the least
  // chance for the odds it adds (lowest ln(1/chance) / ln(price)), goal markets only, chance 60%+, price 1.15-2.20. Games join best first
  // until the slip reaches 10 odds; one leg per game. The chance all legs win is about (return per unit) / 10.
  var TEN_TARGET = 10, TEN_MAX = 13, TEN_UEFA = { 'sr:tournament:7': 1, 'sr:tournament:679': 1, 'sr:tournament:34480': 1 };
  var TEN_LEAGUE = { 'sr:tournament:17': 1, 'sr:tournament:8': 1, 'sr:tournament:23': 1, 'sr:tournament:35': 1, 'sr:tournament:34': 1, 'sr:tournament:37': 1, 'sr:tournament:238': 1, 'sr:tournament:38': 1, 'sr:tournament:52': 1, 'sr:tournament:172': 1 };
  // "The safest 10 odds" (27 Dec 2026, the user's call): of every way to reach 10-13 total odds with at most one leg per game,
  // take the one whose legs all winning is likeliest. Each game offers its 4 most efficient legs; an exact search over all games picks the set.
  var TEN_PER = 4, TEN_LEGS = 12;
  function tenLegs(x) {   // the game's most efficient legs, best first
    var e = x.e, all = [];
    x.c.cands.forEach(function (c) {
      if ((c.g !== 'G' && c.g !== 'H') || c.p < 0.6 || c.price < 1.15 || c.price > 2.2 || c.push > 0.15) return;
      all.push({ r: Math.log(1 / c.p) / Math.log(c.price), c: c });
    });
    all.sort(function (a, b) { return a.r - b.r || b.c.p - a.c.p; });
    var seen = {}, out = [];
    all.forEach(function (z) { var c = z.c, k = c.price.toFixed(2); if (out.length >= TEN_PER || seen[k]) return; seen[k] = 1;
      out.push({ r: z.r, key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: '10 odds', t: e.estimateStartTime, lg: x.comp,
        match: e.homeTeamName + ' v ' + e.awayTeamName, pick: String(c.label).replace(/^Home\b/, e.homeTeamName).replace(/^Away\b/, e.awayTeamName), p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } }); });
    return out;
  }
  function tenBuild(name, games) {
    var opts = games.map(tenLegs).filter(function (l) { return l.length; });
    if (!opts.length) return null;
    var LO = Math.log(TEN_TARGET), HI = Math.log(TEN_MAX), STEP = 0.001;
    // states keyed by total log-odds bucket: {o: log odds, q: log chance, legs}
    var S = { '0': { o: 0, q: 0, n: 0, legs: [] } }, best = null;
    opts.forEach(function (legs) {
      var nx = {};
      Object.keys(S).forEach(function (k) {
        var s = S[k];
        var put = function (t) { var kk = Math.round(t.o / STEP); if (!nx[kk] || t.q > nx[kk].q) nx[kk] = t; };
        put(s);
        if (s.n >= TEN_LEGS || s.o >= LO) return;
        legs.forEach(function (l) { var o = s.o + Math.log(l.price); if (o > HI + 1e-9) return; put({ o: o, q: s.q + Math.log(l.p), n: s.n + 1, legs: s.legs.concat([l]) }); });
      });
      S = nx;
    });
    Object.keys(S).forEach(function (k) { var s = S[k]; if (s.o >= LO - 1e-9 && s.o <= HI + 1e-9 && (!best || s.q > best.q)) best = s; });
    var legs;
    if (best) legs = best.legs.slice();
    else {   // not enough games to reach 10: take every game's safest leg
      legs = opts.map(function (l) { return l.reduce(function (a, b) { return b.p > a.p ? b : a; }); });
    }
    var odds = legs.reduce(function (t, l) { return t * l.price; }, 1);
    legs.sort(function (a, b) { return a.t - b.t; });
    return { name: name, legs: legs, odds: odds, short: odds < TEN_TARGET };
  }
  function faTen(ms) {
    var dow = function (t) { return new Date(t).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short' }); };
    var wk = ms.filter(function (x) { var d = dow(x.e.estimateStartTime); return TEN_LEAGUE[x.e._t.id] && (d === 'Sat' || d === 'Sun'); });
    var eu = ms.filter(function (x) { return TEN_UEFA[x.e._t.id]; });
    return [tenBuild('Weekend · top 10 leagues', wk), tenBuild('UEFA nights', eu)].filter(Boolean);
  }
  var FA_IDS = '1,8,9,10,11,12,13,14,15,16,18,19,20,21,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,62,63,64,65,66,68,69,70,71,74,75,76,77,78,79,81,83,84,85,86,87,88,90,91,92,93,94,95,96,97,98,' +
    '139,162,166,172,184,540,541,542,543,544,545,546,547,548,549,550,552,553,818,854,855,856,857,858,859,860,861,862,863,864,865,1179,1601,' +
    '60010,60011,60012,60020,60021,60022,60100,60110,60200,60300,60301,60302,60303,60304,60305,60306,60307,60308,800833,900027,900036,900037,900038,900041,900042,900043,900052,900300,900301,900304,900305,900318,900320,900393,900394,900546,900547,900552,900553,900984';
  // which chip each market shows under: G full-time goals, H halves, K corners, Y cards, S shots
  var FA_HALVES = { 47: 1, 48: 1, 49: 1, 50: 1, 51: 1, 52: 1, 53: 1, 54: 1, 55: 1, 56: 1, 57: 1, 58: 1, 59: 1, 540: 1, 541: 1, 542: 1, 543: 1, 544: 1, 545: 1, 552: 1, 553: 1, 818: 1, 900027: 1, 900036: 1, 900037: 1, 900038: 1, 900042: 1, 900043: 1, 900052: 1, 900984: 1, 1179: 1 };
  function faGroup(m) {
    m = +m;
    if (m === 162 || m === 166 || m === 172 || m === 900300 || m === 900301) return 'K';
    if (m === 139 || m === 900304 || m === 900305) return 'Y';
    if (m >= 900318 && m !== 900984 && m !== 900027 && !(m >= 900036 && m <= 900052)) return 'S';
    if (FA_HALVES[m] || (m >= 60 && m <= 98)) return 'H';
    return 'G';
  }

  // ---- outcome rules. S = {H: [home, away] 90 min, A: 1st half, B: 2nd half, seq: [1|2 ...] goals in order, st: {corners, shots, sot, book: [h, a]}}
  function faNum(spec, k) { var m = new RegExp('(?:^|\\|)' + k + '=([^|]+)').exec(spec || ''); return m ? m[1] : null; }
  function faRes(x) { return x[0] > x[1] ? '1' : x[0] < x[1] ? '2' : 'X'; }
  var FA_SIDE = { home: '1', draw: 'X', away: '2' };
  function faDc(d) { d = d.toLowerCase(); return d.indexOf('home or draw') === 0 || d.indexOf('home/draw') === 0 ? '1X' : d.indexOf('home or away') === 0 || d.indexOf('home/away') === 0 ? '12' : d.indexOf('draw or away') === 0 || d.indexOf('draw/away') === 0 ? 'X2' : null; }
  function faInDc(dc, r) { return dc.indexOf(r) >= 0; }
  function faOU(d, v) { var m = /^(over|under)\s+([\d.]+)/i.exec(d); if (!m) return null; var l = +m[2]; return v === l ? 'P' : ((v > l) === /over/i.test(m[1])) ? 'W' : 'L'; }
  function faYN(d) { return /^yes$/i.test(d) ? true : /^no$/i.test(d) ? false : null; }
  function faRange(d, v) {   // "1-3", "7+", "2", "No goal"
    if (/^no goal$/i.test(d)) return v === 0; var m = /^(\d+)(?:-(\d+))?(\+)?$/.exec(d.replace(/\s/g, '')); if (!m) return null;
    var lo = +m[1], hi = m[2] ? +m[2] : m[3] ? 99 : lo; if (m[2] && m[3]) hi = 99; return v >= lo && v <= hi;
  }
  function faWL(b) { return b == null ? null : b ? 'W' : 'L'; }
  function faLead(seq, who, n) { var d = 0, best = 0; seq.forEach(function (g) { d += g === 1 ? 1 : -1; best = Math.max(best, who === 1 ? d : -d); }); return best >= n; }
  function faRun(seq, who, n) { var run = 0, last = 0, ok = false; seq.forEach(function (g) { run = g === last ? run + 1 : 1; last = g; if (run >= n && (!who || g === who)) ok = true; }); return ok; }
  // returns {f: function(S) -> 'W'|'L'|'P'|null, seq, stat} or null when OddLab does not handle the outcome
  function faRule(mid, spec, desc) {
    var m = +mid, d = String(desc || '').trim(), dl = d.toLowerCase(), L = parseFloat(faNum(spec, 'total'));
    var part = function (S) { return m >= 60 && m <= 81 ? S.A : m >= 83 && m <= 98 ? S.B : S.H; };
    var r = function (f, o) { o = o || {}; o.f = f; return o; };
    if (m === 1 || m === 60 || m === 83) { var s = FA_SIDE[dl]; return s ? r(function (S) { return faWL(faRes(part(S)) === s); }) : null; }
    if (m === 1179) { var s2 = FA_SIDE[dl]; return s2 ? r(function (S) { return faWL(faRes(S.A) === s2 || faRes(S.H) === s2); }) : null; }
    if (m === 10 || m === 63 || m === 85) { var dc = faDc(d); return dc ? r(function (S) { return faWL(faInDc(dc, faRes(part(S)))); }) : null; }
    if (m === 11 || m === 64 || m === 86) { var s3 = FA_SIDE[dl]; return s3 ? r(function (S) { var x = faRes(part(S)); return x === 'X' ? 'P' : faWL(x === s3); }) : null; }
    if (m === 12 || m === 13) { var s4 = FA_SIDE[dl], nb = m === 12 ? '1' : '2'; return s4 ? r(function (S) { var x = faRes(S.H); return x === nb ? 'P' : faWL(x === s4); }) : null; }
    if (m === 14 || m === 65 || m === 87) {
      var hc = /(\d+):(\d+)/.exec(faNum(spec, 'hcp') || ''), hm0 = /^(home|draw|away)/i.exec(d), s5 = hm0 ? FA_SIDE[hm0[1].toLowerCase()] : null;
      return hc && s5 ? r(function (S) { var x = part(S); return faWL(faRes([x[0] + +hc[1], x[1] + +hc[2]]) === s5); }) : null;
    }
    if (m === 16 || m === 66 || m === 88) {
      var h = parseFloat(faNum(spec, 'hcp')), home = /^home/i.test(d);
      if (isNaN(h) || Math.abs(h * 2 - Math.round(h * 2)) > 1e-9) return null;   // quarter lines left out
      return r(function (S) { var x = part(S), diff = x[0] - x[1] + h; if (diff === 0) return 'P'; return faWL((diff > 0) === home); });
    }
    if (m === 15) {
      var wm = /^(home|away) by (\d)(\+)?$/i.exec(d);
      if (/^draw$/i.test(d)) return r(function (S) { return faWL(S.H[0] === S.H[1]); });
      return wm ? r(function (S) { var g = wm[1].toLowerCase() === 'home' ? S.H[0] - S.H[1] : S.H[1] - S.H[0]; return faWL(wm[3] ? g >= +wm[2] : g === +wm[2]); }) : null;
    }
    if ([18, 19, 20, 68, 69, 70, 90, 91, 92].indexOf(m) >= 0) {
      var who = [19, 69, 91].indexOf(m) >= 0 ? 0 : [20, 70, 92].indexOf(m) >= 0 ? 1 : -1;
      return /^(over|under)/i.test(d) ? r(function (S) { var x = part(S); return faOU(d, who < 0 ? x[0] + x[1] : x[who]); }) : null;
    }
    if ([21, 23, 24, 71, 93, 25, 548, 549, 550, 552, 553].indexOf(m) >= 0) {
      var tg = function (S) { var x = m === 552 ? S.A : m === 553 ? S.B : part(S); return m === 23 || m === 549 ? x[0] : m === 24 || m === 550 ? x[1] : x[0] + x[1]; };
      return faRange(d, 0) == null ? null : r(function (S) { return faWL(faRange(d, tg(S))); });
    }
    if (m === 26 || m === 74 || m === 94 || m === 27 || m === 28) {
      var odd = /^odd$/i.test(d); if (!odd && !/^even$/i.test(d)) return null;
      return r(function (S) { var x = part(S), v = m === 27 ? x[0] : m === 28 ? x[1] : x[0] + x[1]; return faWL((v % 2 === 1) === odd); });
    }
    if (m === 29 || m === 75 || m === 95) { var yn = faYN(d); return yn == null ? null : r(function (S) { var x = part(S); return faWL((x[0] > 0 && x[1] > 0) === yn); }); }
    if (m === 30) {
      var t = { 'none': [0, 0], 'only home': [1, 0], 'only away': [0, 1], 'both teams': [1, 1] }[dl];
      return t ? r(function (S) { return faWL((S.H[0] > 0 ? 1 : 0) === t[0] && (S.H[1] > 0 ? 1 : 0) === t[1]); }) : null;
    }
    if ([31, 32, 76, 77, 96, 97].indexOf(m) >= 0) { var y1 = faYN(d), hm = [31, 76, 96].indexOf(m) >= 0; return y1 == null ? null : r(function (S) { var x = part(S); return faWL(((hm ? x[1] : x[0]) === 0) === y1); }); }
    if ([33, 34, 900036, 900037, 900038, 900052].indexOf(m) >= 0) {
      var y2 = faYN(d), hm2 = m === 33 || m === 900036 || m === 900038, pp = m === 900036 || m === 900037 ? 'A' : m === 900038 || m === 900052 ? 'B' : 'H';
      return y2 == null ? null : r(function (S) { var x = S[pp]; return faWL((hm2 ? x[1] === 0 && x[0] > 0 : x[0] === 0 && x[1] > 0) === y2); });
    }
    if ([35, 78, 543, 36, 37, 79, 544].indexOf(m) >= 0) {
      var c = /^(home|draw|away|over\s+[\d.]+|under\s+[\d.]+)\s*&\s*(yes|no|over\s+[\d.]+|under\s+[\d.]+)$/i.exec(d); if (!c) return null;
      var pp2 = m === 78 || m === 79 ? 'A' : m === 543 || m === 544 ? 'B' : 'H';
      var one = function (k, x) { k = k.toLowerCase(); if (FA_SIDE[k]) return faRes(x) === FA_SIDE[k]; if (k === 'yes' || k === 'no') return (x[0] > 0 && x[1] > 0) === (k === 'yes'); return faOU(k, x[0] + x[1]) === 'W'; };
      return r(function (S) { var x = S[pp2]; return faWL(one(c[1], x) && one(c[2], x)); });
    }
    if ([540, 541, 542, 545, 546, 547, 900042, 900043].indexOf(m) >= 0) {
      var c2 = /^(home\/draw|home\/away|draw\/away)\s*&\s*(yes|no|over\s+[\d.]+|under\s+[\d.]+)$/i.exec(d); if (!c2) return null;
      var dc2 = faDc(c2[1]), k2 = c2[2].toLowerCase();
      var dcp = m === 542 || m === 900042 ? 'A' : m === 545 || m === 900043 ? 'B' : 'H', kp = m === 540 || m === 542 || m === 900042 ? 'A' : m === 541 || m === 545 || m === 900043 ? 'B' : 'H';
      return r(function (S) { var x = S[kp], ok = k2 === 'yes' || k2 === 'no' ? (x[0] > 0 && x[1] > 0) === (k2 === 'yes') : faOU(k2, x[0] + x[1]) === 'W'; return faWL(faInDc(dc2, faRes(S[dcp])) && ok); });
    }
    if (m === 45 || m === 81 || m === 98) { var cs = /^(\d+):(\d+)$/.exec(d); return cs ? r(function (S) { var x = part(S); return faWL(x[0] === +cs[1] && x[1] === +cs[2]); }) : null; }
    if (m === 47 || m === 818) {
      var hf = /^(home|draw|away)\/(home|draw|away)(?:\s*&\s*(over|under)\s+([\d.]+))?$/i.exec(d); if (!hf) return null;
      return r(function (S) { var ok = faRes(S.A) === FA_SIDE[hf[1].toLowerCase()] && faRes(S.H) === FA_SIDE[hf[2].toLowerCase()]; if (hf[3]) ok = ok && faOU(hf[3] + ' ' + hf[4], S.H[0] + S.H[1]) === 'W'; return faWL(ok); });
    }
    if (m === 48 || m === 49 || m === 50 || m === 51) {
      var y3 = faYN(d), w = m === 48 || m === 50 ? 0 : 1, both = m <= 49; if (y3 == null) return null;
      return r(function (S) { var a = S.A[w] > S.A[1 - w], b = S.B[w] > S.B[1 - w]; return faWL((both ? a && b : a || b) === y3); });
    }
    if (m === 52 || m === 53 || m === 54) {
      var hs = /^1st half$/i.test(d) ? 1 : /^2nd half$/i.test(d) ? 2 : /^equal$/i.test(d) ? 0 : -1; if (hs < 0) return null;
      return r(function (S) { var a = m === 52 ? S.A[0] + S.A[1] : m === 53 ? S.A[0] : S.A[1], b = m === 52 ? S.B[0] + S.B[1] : m === 53 ? S.B[0] : S.B[1]; return faWL((a > b ? 1 : b > a ? 2 : 0) === hs); });
    }
    if (m === 55) {
      var g2 = /^(yes|no)\/(yes|no)$/i.exec(d); if (!g2) return null;
      return r(function (S) { return faWL(((S.A[0] > 0 && S.A[1] > 0) === /yes/i.test(g2[1])) && ((S.B[0] > 0 && S.B[1] > 0) === /yes/i.test(g2[2]))); });
    }
    if (m === 56 || m === 57) { var y4 = faYN(d), w2 = m === 56 ? 0 : 1; return y4 == null ? null : r(function (S) { return faWL((S.A[w2] > 0 && S.B[w2] > 0) === y4); }); }
    if (m === 58 || m === 59) {
      var y5 = faYN(d), l2 = isNaN(L) ? 1.5 : L; if (y5 == null) return null;
      return r(function (S) { var a = S.A[0] + S.A[1], b = S.B[0] + S.B[1]; return faWL((m === 58 ? a > l2 && b > l2 : a < l2 && b < l2) === y5); });
    }
    if (m === 900984) { var y6 = faYN(d); return y6 == null ? null : r(function (S) { return faWL((S.A[0] + S.A[1] > 0 && S.B[0] + S.B[1] > 0) === y6); }); }
    if (m === 900027) { var y7 = /^(yes|39)$/i.test(d) ? true : /^(no|40)$/i.test(d) ? false : null; return y7 == null ? null : r(function (S) { return faWL((S.A[0] > 0 && S.A[1] > 0 && S.B[0] > 0 && S.B[1] > 0) === y7); }); }
    if (m === 900041) { var y8 = faYN(d); return y8 == null ? null : r(function (S) { return faWL((S.H[0] !== S.H[1] && S.H[0] > 0 && S.H[1] > 0) === y8); }); }
    if (m >= 854 && m <= 865) {
      var y9 = faYN(d); if (y9 == null) return null;
      var side = ['1', '1', 'X', 'X', '2', '2', '1', 'X', '2', '1', 'X', '2'][m - 854], l3 = isNaN(L) ? 2.5 : L;
      return r(function (S) {
        var x = S.H, alt = m <= 859 ? ((m - 854) % 2 === 0 ? x[0] + x[1] > l3 : x[0] + x[1] < l3) : m <= 862 ? x[0] > 0 && x[1] > 0 : x[0] === 0 || x[1] === 0;
        return faWL((faRes(x) === side || alt) === y9);
      });
    }
    if (m === 800833) { var y10 = faYN(d); return y10 == null ? null : r(function (S) { return faWL(((S.H[0] > 0 && S.H[1] > 0) || S.H[0] + S.H[1] > 2.5) === y10); }); }
    // the order of goals
    if (m === 8 || m === 9 || m === 62 || m === 84) {
      var fs = /^home$/i.test(d) ? 1 : /^away$/i.test(d) ? 2 : /^none$/i.test(d) ? 0 : -1; if (fs < 0 || (m === 8 && faNum(spec, 'goalnr') !== '1') || (m === 62 && faNum(spec, 'goalnr') !== '1') || (m === 84 && faNum(spec, 'goalnr') !== '1')) return null;
      return r(function (S) { var q = m === 62 ? S.seq.slice(0, S.A[0] + S.A[1]) : m === 84 ? S.seq.slice(S.A[0] + S.A[1]) : S.seq; var g = q.length ? (m === 9 ? q[q.length - 1] : q[0]) : 0; return faWL(g === fs); }, { seq: true });
    }
    if (m === 184) {
      var fg = /^(home|away) goal & (home|draw|away)$/i.exec(d);
      if (/^no goal$/i.test(d)) return r(function (S) { return faWL(S.H[0] + S.H[1] === 0); }, { seq: true });
      return fg ? r(function (S) { return faWL(S.seq[0] === (/home/i.test(fg[1]) ? 1 : 2) && faRes(S.H) === FA_SIDE[fg[2].toLowerCase()]); }, { seq: true }) : null;
    }
    if (m === 60100 || m === 60200 || m === 1601) {
      var up = m === 60200 ? 1 : 2, s6 = FA_SIDE[dl]; if (!s6) return null;
      return r(function (S) { if (s6 === 'X') return faWL(faRes(S.H) === 'X'); var who = s6 === '1' ? 1 : 2; return faWL(faLead(S.seq, who, up) || faRes(S.H) === s6); }, { seq: true });
    }
    if (m === 60110) {
      var dc3 = faDc(d); if (!dc3) return null;
      return r(function (S) { var x = faRes(S.H); return faWL(faInDc(dc3, x) || (dc3.indexOf('1') >= 0 && faLead(S.seq, 1, 1)) || (dc3.indexOf('2') >= 0 && faLead(S.seq, 2, 1))); }, { seq: true });
    }
    if (m >= 60010 && m <= 60022) {
      var y11 = faYN(d), n = m >= 60020 ? 3 : 2, w3 = m % 10 === 1 ? 1 : m % 10 === 2 ? 2 : 0; if (y11 == null) return null;
      return r(function (S) { return faWL(faRun(S.seq, w3, n) === y11); }, { seq: true });
    }
    if (m >= 60300 && m <= 60308) {
      var y12 = faYN(d), k3 = (m - 60300) % 3 + 1, w4 = m <= 60302 ? 0 : m <= 60305 ? 1 : 2; if (y12 == null) return null;
      return r(function (S) { return faWL((w4 === 0 ? faLead(S.seq, 1, k3) || faLead(S.seq, 2, k3) : faLead(S.seq, w4, k3)) === y12); }, { seq: true });
    }
    // match stats: SportyBet's own chance before kickoff, Sportradar's numbers after
    var stat = { 166: ['corners', -1], 900300: ['corners', 0], 900301: ['corners', 1], 139: ['book', -1], 900304: ['book', 0], 900305: ['book', 1], 900393: ['sot', -1], 900546: ['sot', 0], 900547: ['sot', 1],
      900394: ['shots', -1], 900552: ['shots', 0], 900553: ['shots', 1] }[m];
    if (stat) return /^(over|under)/i.test(d) ? r(function (S) { var v = S.st && S.st[stat[0]]; if (!v) return null; return faOU(d, stat[1] < 0 ? v[0] + v[1] : v[stat[1]]); }, { stat: true }) : null;
    if (m === 162 || m === 900318 || m === 900320) {
      var s7 = FA_SIDE[dl], k4 = m === 162 ? 'corners' : m === 900318 ? 'sot' : 'shots'; if (!s7) return null;
      return r(function (S) { var v = S.st && S.st[k4]; return v ? faWL(faRes(v) === s7) : null; }, { stat: true });
    }
    if (m === 172) { var odd2 = /^odd$/i.test(d); return /^(odd|even)$/i.test(d) ? r(function (S) { var v = S.st && S.st.corners; return v ? faWL(((v[0] + v[1]) % 2 === 1) === odd2) : null; }, { stat: true }) : null; }
    return null;
  }

  // ---- pricing ----
  function faPois(l) { var p = [Math.exp(-l)]; for (var k = 1; k < FA_G; k++) p.push(p[k - 1] * l / k); return p; }
  function faStates(L) {   // L = [home 1st half, away 1st half, home 2nd half, away 2nd half] expected goals; every half-by-half score with its chance
    var lh = L[0] + L[2], la = L[1] + L[3], a1 = faPois(L[0]), b1 = faPois(L[1]), a2 = faPois(L[2]), b2 = faPois(L[3]), out = [], tot = 0;
    for (var i = 0; i < FA_G; i++) for (var j = 0; j < FA_G; j++) for (var k = 0; k < FA_G; k++) for (var l = 0; l < FA_G; l++) {
      var p = a1[i] * b1[j] * a2[k] * b2[l]; if (p < 2e-7) continue;
      var h = i + k, a = j + l, t = h === 0 && a === 0 ? 1 - lh * la * FA_RHO : h === 0 && a === 1 ? 1 + lh * FA_RHO : h === 1 && a === 0 ? 1 + la * FA_RHO : h === 1 && a === 1 ? 1 - FA_RHO : 1;
      p *= t; tot += p; out.push({ A: [i, j], B: [k, l], H: [h, a], p: p });
    }
    out.forEach(function (s) { s.p /= tot; });
    return out;
  }
  // Goal-order markets (2 in a row, leads, first/last goal, win to nil by half...) priced exactly: every half-by-half score with chance 1e-5 or
  // more, and every order of its goals within each half, equally likely given the score (checked on 1,769 matches, see README). Replaces 3,000
  // random matches, whose noise (about 1 point) made some options look like value one run and not the next. Covers 99.8%+ of the chance.
  var FA_ORD = {};
  function faOrders(h, a) {
    var k = h + ':' + a; if (FA_ORD[k]) return FA_ORD[k];
    var out = [];
    (function rec(q, h, a) { if (!h && !a) { out.push(q.slice()); return; } if (h) { q.push(1); rec(q, h - 1, a); q.pop(); } if (a) { q.push(2); rec(q, h, a - 1); q.pop(); } })([], h, a);
    return (FA_ORD[k] = out);
  }
  function faSims(states) {
    var out = [], tot = 0;
    states.forEach(function (s) {
      if (s.p < 1e-5) return;
      var o1 = faOrders(s.A[0], s.A[1]), o2 = faOrders(s.B[0], s.B[1]), w = s.p / (o1.length * o2.length);
      o1.forEach(function (x) { o2.forEach(function (y) { out.push({ A: s.A, B: s.B, H: s.H, seq: x.concat(y), w: w }); tot += w; }); });
    });
    out.forEach(function (o) { o.w /= tot; });
    return out;
  }
  function faPrice(rule, states, sims) {   // [win chance, push chance]
    var w = 0, p = 0;
    if (rule.seq) { sims.forEach(function (s) { var o = rule.f(s); if (o === 'W') w += s.w; else if (o === 'P') p += s.w; }); return [w, p]; }
    states.forEach(function (s) { var o = rule.f(s); if (o === 'W') w += s.p; else if (o === 'P') p += s.p; });
    return [w, p];
  }
  function faFit(ph, pa, po) {   // expected goals that match the 1X2 and over 2.5 chances (Nelder-Mead on the log)
    function g(lh, la) { var A = faPois(lh), B = faPois(la), H = 0, Aw = 0, O = 0, s = 0, i, j; for (i = 0; i < FA_G + 3; i++) for (j = 0; j < FA_G + 3; j++) {
      var p = Math.exp(-lh) * Math.pow(lh, i) / fact(i) * Math.exp(-la) * Math.pow(la, j) / fact(j), t = i === 0 && j === 0 ? 1 - lh * la * FA_RHO : i === 0 && j === 1 ? 1 + lh * FA_RHO : i === 1 && j === 0 ? 1 + la * FA_RHO : i === 1 && j === 1 ? 1 - FA_RHO : 1;
      p *= t; s += p; if (i > j) H += p; if (i < j) Aw += p; if (i + j > 2) O += p; } return [H / s, Aw / s, O / s]; }
    function loss(v) { var q = g(Math.exp(v[0]), Math.exp(v[1])); return Math.pow(q[0] - ph, 2) + Math.pow(q[1] - pa, 2) + Math.pow(q[2] - po, 2); }
    var P = [[0.3, 0.1], [0.6, 0.1], [0.3, 0.4]].map(function (v) { return { v: v, f: loss(v) }; });
    for (var it = 0; it < 100; it++) {
      P.sort(function (a, b) { return a.f - b.f; }); if (P[2].f - P[0].f < 1e-11) break;
      var c = [(P[0].v[0] + P[1].v[0]) / 2, (P[0].v[1] + P[1].v[1]) / 2], r = [2 * c[0] - P[2].v[0], 2 * c[1] - P[2].v[1]], fr = loss(r);
      if (fr < P[0].f) { var e = [3 * c[0] - 2 * P[2].v[0], 3 * c[1] - 2 * P[2].v[1]], fe = loss(e); P[2] = fe < fr ? { v: e, f: fe } : { v: r, f: fr }; }
      else if (fr < P[1].f) P[2] = { v: r, f: fr };
      else { var k = [(c[0] + P[2].v[0]) / 2, (c[1] + P[2].v[1]) / 2], fk = loss(k); if (fk < P[2].f) P[2] = { v: k, f: fk }; else for (var q = 1; q < 3; q++) { P[q].v = [(P[q].v[0] + P[0].v[0]) / 2, (P[q].v[1] + P[0].v[1]) / 2]; P[q].f = loss(P[q].v); } }
    }
    P.sort(function (a, b) { return a.f - b.f; });
    return [Math.exp(P[0].v[0]), Math.exp(P[0].v[1])];
  }
  var FACT = [1]; function fact(n) { while (FACT.length <= n) FACT.push(FACT[FACT.length - 1] * FACT.length); return FACT[n]; }

  // ---- the two teams: each side's last 10 games from Sportradar (goals for and against in each half, results), newest counting most ----
  // Tested on 51,798 league games 2017-2026 (football-data.co.uk, Bet365 opening prices): moving the price's goals 10%, 20% or 35% towards
  // the last-10 form made every goal market's chances worse (1X2, over/under 1.5-3.5, GG, half-time, team goals), and the top pick per game
  // returned -4.2% with no form against -5.8% at 35%. So form is shown on each card but does not change any chance (FA_W = 0).
  // What does move a chance is each team's own record in the shared results (team learning below).
  var TP_KEY = 'xo_tp_v1', TP = load(TP_KEY), TP_N = 10, TP_MAX = 250, FA_W = 0;
  function tpUids(e) {
    var k = 'm' + srId(e.eventId), c = TP[k];
    if (c) return Promise.resolve(c.u);
    return srGet('match_info/' + srId(e.eventId)).then(function (d) {
      var t = d && d.match && d.match.teams; if (!t || !t.home || !t.away) return null;
      TP[k] = { at: Date.now(), u: [t.home.uid, t.away.uid] }; return TP[k].u;
    });
  }
  function tpTeam(uid) {
    var k = 't' + uid, c = TP[k];
    if (c && c.at > Date.now() - 12 * HOUR) return Promise.resolve(c.p);
    return srGet('stats_team_lastx/' + uid + '/' + TP_N).then(function (d) {
      var ms = ((d && d.matches) || []).filter(function (m) { return m.periods && m.periods.ft && m.periods.p1 && m.teams && m.teams.home && !m.canceled && !m.postponed; }).slice(0, TP_N);
      if (ms.length < 5) return null;
      var p = { n: ms.length, gf: [0, 0], ga: [0, 0], w: 0, d: 0, l: 0, fts: 0, cs: 0 }, wt = 0;
      ms.forEach(function (m, i) {
        var home = m.teams.home.uid === uid, ft = m.periods.ft, h1 = m.periods.p1, f = home ? 'home' : 'away', a = home ? 'away' : 'home', q = Math.pow(0.9, i);
        var f1 = +h1[f], a1 = +h1[a], f2 = +ft[f] - f1, a2 = +ft[a] - a1;
        p.gf[0] += q * f1; p.gf[1] += q * f2; p.ga[0] += q * a1; p.ga[1] += q * a2; wt += q;
        if (+ft[f] > +ft[a]) p.w++; else if (+ft[f] === +ft[a]) p.d++; else p.l++;
        if (+ft[f] === 0) p.fts++; if (+ft[a] === 0) p.cs++;
      });
      p.gf = p.gf.map(function (v) { return v / wt; }); p.ga = p.ga.map(function (v) { return v / wt; });
      TP[k] = { at: Date.now(), p: p }; return p;
    });
  }
  function tpCached(e) {   // both teams' form if it is already in the cache (12 h), else null
    var u = TP['m' + srId(e.eventId)], h = u && TP['t' + u.u[0]], a = u && TP['t' + u.u[1]], fresh = Date.now() - 12 * HOUR;
    return h && a && h.at > fresh && a.at > fresh && h.p && a.p ? { h: h.p, a: a.p } : null;
  }
  function tpLoad(e) { return tpUids(e).then(function (u) { return u ? Promise.all([tpTeam(u[0]), tpTeam(u[1])]) : null; }).then(function (r) { return r && r[0] && r[1] ? { h: r[0], a: r[1] } : null; }, function () { return null; }); }
  function tpSave() { var cut = Date.now() - 3 * DAY; Object.keys(TP).forEach(function (k) { if (TP[k].at < cut) delete TP[k]; }); save(TP_KEY, TP); }
  function tpLine(e, pr) {
    if (!pr) return '';
    var nm = function (s) { return String(s).split(' ').slice(0, 2).join(' '); }, f = function (p) { return 'W' + p.w + ' D' + p.d + ' L' + p.l; };
    return nm(e.homeTeamName) + ' ' + f(pr.h) + ' · ' + nm(e.awayTeamName) + ' ' + f(pr.a);
  }

  function faCands(e, pr) {   // every priced outcome OddLab handles, with its chance
    var mk = (e.markets || []).filter(function (m) { return m.status === 0; });
    var w = mk.filter(function (m) { return m.id === '1'; })[0], ou = mk.filter(function (m) { return m.id === '18' && m.specifier === 'total=2.5'; })[0];
    if (!w || !ou) return null;
    var o1 = outcomes(w), o2 = outcomes(ou); if (!(o1['1'] && o1['2'] && o1['3'] && o2['12'] && o2['13'])) return null;
    var f3 = powerFair([o1['1'], o1['2'], o1['3']]), lam = faFit(f3[0], f3[2], powerFair([o2['12'], o2['13']])[0]);
    // the price's expected goals split by half, moved part of the way (in log terms) towards what the two teams' last 10 games say
    var L = [lam[0] * FA_HALF, lam[1] * FA_HALF, lam[0] * (1 - FA_HALF), lam[1] * (1 - FA_HALF)];
    if (pr && FA_W > 0) {
      var w = FA_W * Math.min(1, Math.min(pr.h.n, pr.a.n) / TP_N), team = [(pr.h.gf[0] + pr.a.ga[0]) / 2, (pr.a.gf[0] + pr.h.ga[0]) / 2, (pr.h.gf[1] + pr.a.ga[1]) / 2, (pr.a.gf[1] + pr.h.ga[1]) / 2];
      L = L.map(function (v, i) { return Math.exp((1 - w) * Math.log(v) + w * Math.log(Math.max(0.05, team[i]))); });
    }
    var states = faStates(L), sims = null, out = [], th = 'tm:' + e.homeTeamName + ':', ta = 'tm:' + e.awayTeamName + ':';
    lam = [L[0] + L[2], L[1] + L[3]];
    mk.forEach(function (m) {
      var priced = (m.outcomes || []).filter(function (o) { return o.isActive !== 0 && +o.odds > 1; }); if (!priced.length) return;
      var fair = priced.length > 1 ? powerFair(priced.map(function (o) { return +o.odds; })) : null;
      priced.forEach(function (o, i) {
        // only options that can be picked or tracked: price 1.20-2.60 (above 2.60 a 50% chance would be 12+ points over the price); same picks, a third of the work
        if (+o.odds < 1.2 || +o.odds > FA_PRICE_MAX) return;
        var rule = faRule(m.id, m.specifier, o.desc); if (!rule) return;
        var q;
        if (rule.stat) { if (!fair) return; q = [fair[i], 0]; }
        else { if (rule.seq && !sims) sims = faSims(states); q = faPrice(rule, states, sims); }
        var key = 'fp:' + m.id + ':' + o.id, kh = th + m.id + ':' + o.id, ka = ta + m.id + ':' + o.id, p0 = q[0];
        var p = Math.max(0.01, Math.min(0.99, p0 + lean(key, 300) + (lean(kh, 40) + lean(ka, 40)) / 2)), price = +o.odds;
        out.push({ mk: m.id, spec: m.specifier || null, oid: o.id, desc: o.desc, label: faLabel(m, o), key: key, keys: [key, kh, ka], p0: p0, p: p, push: q[1], price: price, v: p * price + q[1], g: faGroup(m.id) });
      });
    });
    return { cands: out, lam: lam };
  }
  function faLabel(m, o) {
    var d = String(o.desc || ''), md = String(m.desc || '');
    if (m.id === '1') return d;
    if (m.id === '18') return d + ' goals';
    if (/^(over|under|yes|no|odd|even)\b/i.test(d) || /^\d/.test(d) || m.id === '45') return md + ': ' + d;
    if (m.id === '10') return d;
    return md + ': ' + d;
  }

  var FA_RULES = { T: { groups: 'GHKYS', min: 1.25 }, G: { groups: 'G', min: 1.3 }, H: { groups: 'H', min: 1.3 }, K: { groups: 'K', min: 1.3 }, Y: { groups: 'Y', min: 1.3 }, S: { groups: 'S', min: 1.3 } };
  // A pick must be likely (55%+) and give back close to the best this game offers (within 2 per 100 of its best-value likely option), so the
  // highest-chance option only wins when the bookmaker is not taking a bigger cut on it. Then the likeliest of those.
  // The best value for money: of every option this game offers in the chip's markets (about 150 kinds in football), with a 50%+ chance and value
  // (chance x price + refund >= 1), the one that gives back the most per unit staked; ties go to the likelier one.
  var FA_PMIN = 0.5;
  function faBest(cands, kind) {
    var r = FA_RULES[kind], best = null;
    cands.forEach(function (c) {
      if (r.groups.indexOf(c.g) < 0 || c.price < r.min || c.p < FA_PMIN || c.push > 0.15 || c.v < VALUE_MIN - 1e-9) return;
      if (!best || c.v > best.v + 1e-9 || (Math.abs(c.v - best.v) <= 1e-9 && c.p > best.p)) best = c;
    });
    return best;
  }
  var faPromise = null;
  function faLoad() {   // every football league SportyBet lists, next 36 hours, every market above, one read for all chips
    if (faPromise) return faPromise;
    var now = Date.now();
    faPromise = tournaments(1).then(function (ts) {
      var ids = Object.keys(FA_TOP).concat(Object.keys(ts).filter(function (id) { return !FA_TOP[id] && faCup(ts[id]); }));
      // asking for ~150 markets across many leagues in one call makes SportyBet send an error page (seen 27 Dec 2026): two competitions a call,
      // and events() splits any call SportyBet refuses. Checked on Man Utd v Nottingham Forest: this listing prices the same 807 options as the
      // game's full market list (2,700+ options, mostly player bets OddLab has no data for) at a tenth of the size.
      return events(1, FA_IDS, ids, 4, FA_HOURS).then(function (evs) {
        var list = evs.filter(function (e) { return e.estimateStartTime > now + 5 * 60e3 && e.estimateStartTime <= now + FA_HOURS * HOUR; })
          .sort(function (a, b) { return a.estimateStartTime - b.estimateStartTime; }).slice(0, FA_MAX), rows = [];
        var prof = {};
        list.forEach(function (e) { prof[e.eventId] = tpCached(e); });
        setTimeout(function () { pool(list.slice(0, TP_MAX), 4, tpLoad).then(tpSave); }, 4000);   // form for the next open, after the picks are up
        return Promise.resolve().then(function () {
          // one game at a time, letting the screen breathe between games: pricing ~800 options a game takes a moment on a phone
          return pool(list, 1, function (e) { return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () {
            var pr = prof[e.eventId] || null, c = faCands(e, pr); if (!c) return;
            var t = ts[e._t.id], comp = FA_TOP[e._t.id] || (t ? (t.cat ? t.cat + ' · ' : '') + t.name : e._t.name);
            rows.push({ e: e, comp: comp, c: c, pr: pr });
            // the game's 6 likeliest playable outcomes are tracked too (not shown), so each team's record per market builds up faster
            c.cands.filter(function (z) { return z.price >= 1.2 && z.v >= 0.85 && z.push <= 0.15; }).sort(function (a, b) { return b.p - a.p; }).slice(0, 6).forEach(function (z) {
              track('scan', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: comp, home: e.homeTeamName, away: e.awayTeamName },
                { market: z.mk, outcome: z.oid, spec: z.spec, label: z.label, chance: z.p, p0: z.p0, price: z.price, keys: z.keys, rule: { k: 'fb', m: z.mk, s: z.spec || '', o: z.desc }, picked: false });
            });
            e.markets = null;
          }); }).then(function () { return rows; });
        });
      });
    });
    return faPromise;
  }
  function faMarket(kind, id, chip, name) {
    return market({
      id: id, sport: 'f', chip: chip, name: name,
      record: function () { return { n: 0, w: 0, need: 0 }; },
      run: function () {
        return faLoad().then(function (ms) {
          var rows = [];
          ms.forEach(function (x) {
            var c = faBest(x.c.cands, kind), e = x.e; if (!c) return;
            track(id, 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: x.comp, home: e.homeTeamName, away: e.awayTeamName },
              { market: c.mk, outcome: c.oid, spec: c.spec, label: c.label, chance: c.p, p0: c.p0, price: c.price, keys: c.keys, rule: { k: 'fb', m: c.mk, s: c.spec || '', o: c.desc }, picked: true });
            rows.push({ key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: chip, t: e.estimateStartTime, lg: x.comp,
              match: e.homeTeamName + ' v ' + e.awayTeamName, pick: c.label, why: tpLine(e, x.pr) || (c.g === 'G' || c.g === 'H' ? 'Goals expected ' + x.c.lam[0].toFixed(1) + '–' + x.c.lam[1].toFixed(1) : ''),
              p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } });
          });
          rows.sort(function (a, b) { return b.p - a.p; });
          if (id === 'best') rows.ten = faTen(ms);
          return rows;
        });
      }
    });
  }
  faMarket('T', 'best', 'Best', 'Best pick per game');
  faMarket('G', 'goals', 'Goals', 'Goals');
  faMarket('H', 'halves', 'Halves', 'Halves');
  faMarket('K', 'corners', 'Corners', 'Corners');
  faMarket('Y', 'cards', 'Cards', 'Cards');
  faMarket('S', 'shots', 'Shots', 'Shots');

  // ---- No team scores 3 goals in a row (market 60020, No), asked for on 2 Jan 2027. Priced exactly over every goal order by faCands;
  // a pick needs a 50%+ chance and value, like every other football pick. Its record starts in January 2027. The id has letters only:
  // add_rows skips any mkt that is not 2-10 lowercase letters.
  function faNo3(c) { return String(c.mk) === '60020' && /^no$/i.test(String(c.desc || '').trim()); }
  market({
    id: 'nothree', sport: 'f', chip: 'No 3 in a row', name: 'No team 3 goals in a row',
    record: function () { return { n: 0, w: 0, need: 0 }; },
    run: function () {
      return faLoad().then(function (ms) {
        var rows = [];
        ms.forEach(function (x) {
          var e = x.e, c = x.c.cands.filter(faNo3)[0]; if (!c) return;
          var pick = c.p >= FA_PMIN && c.push <= 0.15 && hasValue(c.p, c.price, c.push);
          track('nothree', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: x.comp, home: e.homeTeamName, away: e.awayTeamName },
            { market: c.mk, outcome: c.oid, spec: c.spec, label: 'No team 3 in a row', chance: c.p, p0: c.p0, price: c.price, keys: c.keys, rule: { k: 'fb', m: c.mk, s: c.spec || '', o: c.desc }, picked: pick });
          if (!pick) return;
          rows.push({ key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: 'No 3 in a row', t: e.estimateStartTime, lg: x.comp,
            match: e.homeTeamName + ' v ' + e.awayTeamName, pick: 'No team scores 3 in a row', why: 'Goals expected ' + x.c.lam[0].toFixed(1) + '–' + x.c.lam[1].toFixed(1),
            p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } });
        });
        return rows.sort(function (a, b) { return b.p * b.price - a.p * a.price || b.p - a.p; });
      });
    }
  });

  // settling a football outcome from the finished match
  function faSettle(q, x, tl, ext) {
    var rule = faRule(q.m, q.s, q.o); if (!rule) return null;
    var gs = x.gs || []; if (!gs[0] || !gs[1]) return null;
    var S = { A: gs[0], B: gs[1], H: [gs[0][0] + gs[1][0], gs[0][1] + gs[1][1]] };
    if (rule.seq) {
      if (!tl || !tl.events || !tl.events.some(function (e) { return e.type === 'match_ended'; })) return null;
      S.seq = tl.events.filter(function (e) { return e.type === 'goal' && !e.disabled && e.time > 0 && e.time <= 90; })
        .sort(function (a, b) { return (a.time || 0) - (b.time || 0) || (a.injurytime || 0) - (b.injurytime || 0) || (a._id || 0) - (b._id || 0); }).map(function (e) { return e.team === 'home' ? 1 : 2; });
      if (S.seq.length !== S.H[0] + S.H[1]) return null;
    }
    if (rule.stat) {
      if (gs.length > 2) return null;
      var v = ext && ext.values, n = function (k, s) { return v && v[k] && v[k].value && v[k].value[s] != null ? +v[k].value[s] : null; };
      var two = function (f) { var a = f('home'), b = f('away'); return a == null || b == null ? null : [a, b]; };
      S.st = { corners: two(function (s) { return n('124', s); }), sot: two(function (s) { return n('125', s); }),
        shots: two(function (s) { return [n('125', s), n('126', s), n('171', s)].every(function (z) { return z != null; }) ? n('125', s) + n('126', s) + n('171', s) : null; }),
        book: two(function (s) { return n('40', s) != null ? n('40', s) + 2 * ((n('50', s) || 0) + (n('45', s) || 0)) : null; }) };
    }
    var res = rule.f(S);
    return res ? [res, S.H.join(':')] : null;
  }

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
      return events(2, '225', ids, 50, 36).then(function (evs) {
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
              keys: ['safe:' + g], rule: { k: 'pts', s: sl.side, l: sl.line }, picked: sProven(g) && hasValue(sl.p, sl.price) });
            if (sProven(g) && hasValue(sl.p, sl.price)) safe.push({ key: e.eventId + '|225|' + (sl.side === 'O' ? '12' : '13') + '|' + sl.spec, eventId: e.eventId, sport: 'b', mkt: 'Safe line', t: e.estimateStartTime, lg: lg, match: match,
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
        return events(5, '186,314', Object.keys(ts).filter(function (id) { return !TN_SKIP.test(ts[id].name); }), 50, 36);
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
          var sides = [['S', pS, s['13'], '13'], ['N', pN, s['12'], '12']].filter(function (z) { return z[2] >= 1.2 && hasValue(z[1], z[2]); }).sort(function (a, b) { return b[1] * b[2] - a[1] * a[2] || b[1] - a[1]; });   // best value first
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

  // ======================= MORE SPORTS =======================
  // OddLab has no stats model for these yet: the chance is SportyBet's own (margin removed), then each market and outcome learns from
  // everyone's results here. Each game's pick is its most likely outcome priced 1.20 or more.
  // part: which score settles it. ft = SportyBet's final score, reg = periods of regular time added up, pts = every period's points added up.
  // Markets read live on SportyBet 27 Dec 2026 (one game per sport). Besides winner / 1X2 / double chance / totals, OddLab now prices handicaps,
  // each team's total and draw-no-bet, and picks whichever option gives back the most.
  var SP = [
    { s: 4, id: 'hockey', chip: 'Ice hockey', reg: 3, m: { 1: 'reg', 10: 'reg', 18: 'reg', 406: 'ft', 16: 'reg', 19: 'reg', 20: 'reg' } },
    { s: 6, id: 'handball', chip: 'Handball', reg: 2, m: { 1: 'reg', 10: 'reg', 18: 'reg', 16: 'reg', 19: 'reg', 20: 'reg' } },
    { s: 23, id: 'volley', chip: 'Volleyball', m: { 186: 'ft', 238: 'pts', 188: 'ft', 237: 'pts', 314: 'ft', 19: 'pts', 20: 'pts' } },
    { s: 20, id: 'ttennis', chip: 'Table tennis', m: { 186: 'ft', 238: 'pts', 237: 'pts' } },
    { s: 16, id: 'nfl', chip: 'Am. football', m: { 219: 'ft', 225: 'ft', 223: 'ft' } },
    { s: 12, id: 'rugby', chip: 'Rugby', reg: 2, m: { 1: 'reg', 10: 'reg', 11: 'reg', 16: 'reg' } },
    { s: 19, id: 'snooker', chip: 'Snooker', m: { 186: 'ft', 494: 'ft', 493: 'ft' } },
    { s: 22, id: 'darts', chip: 'Darts', m: { 186: 'ft', 188: 'ft', 314: 'ft' } },
    { s: 117, id: 'mma', chip: 'MMA', m: { 186: 'ft' } },
    { s: 10, id: 'boxing', chip: 'Boxing', m: { 186: 'ft' } },
    { s: 29, id: 'futsal', chip: 'Futsal', reg: 2, m: { 1: 'reg', 10: 'reg', 18: 'reg' } }
  ];
  // the new kinds settle under rule 'sp2' (the server worker leaves those to the app): handicap (home score - away + hcp), one team's total, draw no bet
  var SP_KIND = { 16: 'hcp', 188: 'hcp', 237: 'hcp', 493: 'hcp', 223: 'hcp', 19: 'tt', 20: 'tt', 11: 'dnb' }, SP_TOTALS = { 18: 1, 238: 1, 225: 1, 494: 1, 314: 1, 19: 1, 20: 1 };
  function spScore(q, x) {
    var gs = x.gs || [];
    if (q.part === 'reg') { if (gs.length < q.n || gs.slice(0, q.n).some(function (z) { return !z; })) return null; return gs.slice(0, q.n).reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    if (q.part === 'pts') { if (!gs.length || gs.some(function (z) { return !z; })) return null; return gs.reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    return x.sets;
  }
  function sp2Settle(q, x) {
    var sc = spScore(q, x); if (!sc) return null;
    var f = sc.join(':');
    if (q.t === 'hcp') { var d = sc[0] - sc[1] + q.h; return [d === 0 ? 'P' : ((d > 0) === (q.s === 'H') ? 'W' : 'L'), f]; }
    if (q.t === 'tt') { var v = q.on === 'home' ? sc[0] : sc[1]; return [v === q.l ? 'P' : ((v > q.l) === (q.s === 'O') ? 'W' : 'L'), f]; }
    if (q.t === 'dnb') { var r = sc[0] > sc[1] ? '1' : sc[0] < sc[1] ? '2' : 'X'; return [r === 'X' ? 'P' : r === q.s ? 'W' : 'L', f]; }
    return null;
  }
  function spSide(mid, oid, desc) {   // W/X/L side or over/under
    var d = String(desc || '').toLowerCase();
    if (/^over/.test(d)) return 'O'; if (/^under/.test(d)) return 'U';
    if (mid === '10') return oid === '9' ? '1X' : oid === '10' ? '12' : oid === '11' ? 'X2' : null;
    if (oid === '1' || oid === '4' || d === 'home') return '1'; if (oid === '2' || d === 'draw') return 'X'; if (oid === '3' || oid === '5' || d === 'away') return '2';
    return null;
  }
  function spSettle(q, x) {
    var gs = x.gs || [], sc;
    if (q.part === 'reg') { if (gs.length < q.n || gs.slice(0, q.n).some(function (z) { return !z; })) return null; sc = gs.slice(0, q.n).reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    else if (q.part === 'pts') { if (!gs.length || gs.some(function (z) { return !z; })) return null; sc = gs.reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    else sc = x.sets;
    var f = sc.join(':');
    if (q.s === 'O' || q.s === 'U') { var t = sc[0] + sc[1]; return [t === q.l ? 'P' : ((t > q.l) === (q.s === 'O') ? 'W' : 'L'), f]; }
    var r = sc[0] > sc[1] ? '1' : sc[0] < sc[1] ? '2' : 'X';
    return [q.s.indexOf(r) >= 0 ? 'W' : 'L', f];
  }
  SP.forEach(function (sp) {
    market({
      id: sp.id, sport: 'm', chip: sp.chip, name: sp.chip,
      record: function () { return { n: 0, w: 0, need: 0 }; },
      run: function () {
        var now = Date.now();
        return tournaments(sp.s).then(function (ts) {
          var ids = Object.keys(ts).filter(function (id) { return !/(srl|simulated|virtual|esport|cyber|e-)/i.test(ts[id].name + ' ' + ts[id].cat); });
          return events(sp.s, Object.keys(sp.m).join(','), ids, 40, 36).then(function (evs) {
            var rows = [];
            evs.forEach(function (e) {
              if (e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 36 * HOUR) return;
              var best = null, bestV = null;   // likeliest option; best value among options with a 50%+ chance
              (e.markets || []).forEach(function (m) {
                var part = sp.m[m.id]; if (!part || m.status !== 0) return;
                var priced = (m.outcomes || []).filter(function (o) { return o.isActive !== 0 && +o.odds > 1; }); if (priced.length < 2) return;
                var fair = powerFair(priced.map(function (o) { return +o.odds; })), L = parseFloat(String(m.specifier || '').split('total=')[1]), kind = SP_KIND[m.id] || '';
                var H = parseFloat((/(?:^|\|)hcp=(-?[\d.]+)/.exec(m.specifier || '') || [])[1]);
                if (SP_TOTALS[m.id] && isNaN(L)) return;
                if (kind === 'hcp' && (isNaN(H) || Math.abs(H * 2 - Math.round(H * 2)) > 1e-9)) return;   // quarter lines left out
                priced.forEach(function (o, i) {
                  var dl = String(o.desc || '').toLowerCase(), side = kind === 'hcp' ? (/^home/.test(dl) ? 'H' : /^away/.test(dl) ? 'A' : null) : spSide(m.id, o.id, o.desc); if (!side) return;
                  if (kind === 'dnb' && side !== '1' && side !== '2') return;
                  var key = 'sp:' + sp.s + ':' + m.id + ':' + side, kh = 'tm:' + e.homeTeamName + ':sp' + m.id + ':' + side, ka = 'tm:' + e.awayTeamName + ':sp' + m.id + ':' + side;
                  var p = Math.max(0.01, Math.min(0.99, fair[i] + lean(key, 200) + (lean(kh, 40) + lean(ka, 40)) / 2)), price = +o.odds;
                  if (price < 1.2 || p * price < 0.9) return;
                  var c = { m: m, o: o, side: side, key: key, keys: [key, kh, ka], p0: fair[i], p: p, price: price, L: L, part: part, kind: kind, H: H };
                  if (!best || p > best.p) best = c;
                  if (p >= 0.5 && hasValue(p, price) && (!bestV || p * price > bestV.p * bestV.price + 1e-9)) bestV = c;
                });
              });
              if (!best) return;
              var picked = !!bestV; if (bestV) best = bestV;   // the best-value option is the pick; with none, the likeliest is tracked for learning
              var reg = best.part === 'reg' ? ' (regular time)' : '', unit = best.m.id === '238' || best.m.id === '237' || (best.kind === 'tt' && best.part === 'pts') ? ' points' : best.m.id === '494' || best.m.id === '493' ? ' frames' : best.m.id === '314' || best.m.id === '188' ? ' sets' : '';
              var who = function (s) { return s === '1' || s === 'H' ? e.homeTeamName : s === '2' || s === 'A' ? e.awayTeamName : 'Draw'; };
              var label = best.kind === 'hcp' ? who(best.side) + ' ' + String(best.o.desc).replace(/^(home|away)\s*/i, '') + unit + ' handicap' + reg :
                best.kind === 'tt' ? (best.m.id === '19' ? e.homeTeamName : e.awayTeamName) + ' ' + best.o.desc + unit + reg :
                best.kind === 'dnb' ? who(best.side) + ' · draw no bet' + reg :
                best.side === 'O' || best.side === 'U' ? best.o.desc + unit + reg :
                best.side === '1X' || best.side === '12' || best.side === 'X2' ? best.o.desc + reg : who(best.side) + (best.part === 'reg' ? ' (regular time)' : ' to win');
              var rule = best.kind ? { k: 'sp2', t: best.kind, part: best.part, n: sp.reg || 0, s: best.side, h: isNaN(best.H) ? null : best.H, l: isNaN(best.L) ? null : best.L, on: best.m.id === '19' ? 'home' : best.m.id === '20' ? 'away' : null }
                : { k: 'sp', part: best.part, n: sp.reg || 0, s: best.side, l: isNaN(best.L) ? null : best.L };
              var evo = { eventId: e.eventId, t: e.estimateStartTime, lg: e._t.name, home: e.homeTeamName, away: e.awayTeamName };
              track(sp.id, 'm', evo, { market: best.m.id, outcome: best.o.id, spec: best.m.specifier, label: label, chance: best.p, p0: best.p0, price: best.price, keys: best.keys,
                rule: rule, picked: picked });
              if (!picked) return;   // tracked for learning, not shown
              rows.push({ key: e.eventId + '|' + best.m.id + '|' + best.o.id + '|' + (best.m.specifier || ''), eventId: e.eventId, sport: 'm', mkt: sp.chip, t: e.estimateStartTime, lg: e._t.name,
                match: e.homeTeamName + ' v ' + e.awayTeamName, pick: label, why: '', p: best.p, price: best.price,
                sel: { eventId: e.eventId, marketId: best.m.id, outcomeId: best.o.id, specifier: best.m.specifier || null } });
            });
            return rows.sort(function (a, b) { return b.p * b.price - a.p * a.price; });
          });
        });
      }
    });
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
    var mLog = load('xo_fp_log_v1');
    Object.keys(mLog).forEach(function (id) {
      var r = mLog[id]; if (!past(r.t) || !r.picks) return;
      r.picks.forEach(function (pk) {
        if (!/^[WLP]$/.test(pk[8] || '') || !(pk[5] > 1)) return;
        var kinds = String(pk[9]).split('').map(function (k) { return KIND[k]; }).filter(Boolean);
        (kinds.length ? kinds : ['fpold']).forEach(function (mk) {
          track(mk, 'f', ev(id, r.t, r.comp, r.h, r.a), { market: pk[1], outcome: pk[10], spec: pk[7], label: pk[6], chance: pk[4], p0: pk[4], price: pk[5],
            keys: ['fp:' + pk[0]], rule: { k: 'old' }, picked: mk !== 'fpold', result: pk[8], final: r.res });
        });
      });
    });
    var n = OUT.length;
    return flush().then(function () { save('xo_moved_v1', { at: Date.now(), n: n }); });
  }
  // ======================= SCREEN =======================
  // Bottom tabs (Today, Football, Basket, Tennis, More, Results), market chips on top, every pick shows its chance as a bar with a tick where the
  // price breaks even, lists sort by best value first. The slip is a sheet with a stake box, what it pays, the chance all win and the average return.
  var ORDER = ['saves', 'nothree', 'best', 'draws', 'hsh', 'goals', 'halves', 'corners', 'cards', 'shots', 'bb', 'safe', 'sets', 'hockey', 'handball', 'volley', 'ttennis', 'nfl', 'rugby', 'snooker', 'darts', 'mma', 'boxing', 'futsal'];
  MARKETS.sort(function (a, b) { return ORDER.indexOf(a.id) - ORDER.indexOf(b.id); });
  var FONT = '-apple-system,Segoe UI,Roboto,Inter,Arial,sans-serif', NUM = '"Barlow Condensed","Arial Narrow",' + FONT;
  var css = '#oddlab{position:fixed;z-index:2147483647;top:0;right:0;bottom:0;width:100%;max-width:460px;background:' + C.bg + ';color:' + C.fg + ';font:15px/1.4 ' + FONT + ';display:flex;flex-direction:column;box-shadow:0 0 40px rgba(0,0,0,.5);padding-top:env(safe-area-inset-top)}' +
    '#oddlab *{box-sizing:border-box}#oddlab button{font:inherit;cursor:pointer;border:0;color:inherit}#oddlab button:focus-visible,#oddlab input:focus-visible{outline:2px solid ' + C.f + ';outline-offset:2px}' +
    '#oddlab .hd{display:flex;align-items:center;gap:8px;padding:12px 16px 8px;flex:none}' +
    '#oddlab .logo{font:700 26px/1 ' + NUM + ';flex:1;letter-spacing:.3px}#oddlab .logo b{color:' + C.f + '}' +
    '#oddlab .date{font-size:13px;color:' + C.mute + '}' +
    '#oddlab .ic{background:' + C.card + ';border-radius:12px;min-width:44px;height:44px;padding:0 12px;font-weight:600;display:flex;align-items:center;justify-content:center}' +
    '#oddlab .chips{display:flex;gap:8px;padding:4px 16px 8px;overflow-x:auto;scrollbar-width:none;flex:none}#oddlab .chips::-webkit-scrollbar{display:none}' +
    '#oddlab .chip{white-space:nowrap;background:' + C.card + ';color:' + C.fg + ';border-radius:999px;padding:0 16px;height:40px;font-size:14px;font-weight:600;display:flex;align-items:center;gap:6px}' +
    '#oddlab .chip.on{color:#08130d}#oddlab .chip .st{font-size:11px;opacity:.75}' +
    '#oddlab .bd{flex:1;overflow-y:auto;padding:4px 16px 110px;-webkit-overflow-scrolling:touch}' +
    '#oddlab .tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 10px}#oddlab .q{flex:1 1 100%;min-width:0;height:44px;background:' + C.card + ';color:' + C.fg + ';border:1px solid ' + C.line + ';border-radius:12px;padding:0 12px;font:inherit;font-size:15px}' +
    '#oddlab .seg{display:flex;background:' + C.card + ';border-radius:12px;padding:3px;flex:1 1 100%}#oddlab .seg button{flex:1;background:transparent;color:' + C.mute + ';border-radius:9px;height:38px;padding:0 10px;font-size:13px;font-weight:600}#oddlab .seg button.on{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .list{display:grid;grid-template-columns:1fr;gap:10px}' +
    '#oddlab .h{display:flex;align-items:center;gap:8px;margin:16px 2px 8px;font-weight:700;font-size:13px;color:' + C.mute + ';text-transform:uppercase;letter-spacing:.6px}' +
    '#oddlab .tag{font-size:11px;padding:3px 8px;border-radius:6px;background:' + C.card2 + ';color:' + C.mute + ';text-transform:none;letter-spacing:0}' +
    '#oddlab .card{background:' + C.card + ';border-radius:16px;padding:12px 12px 12px 14px;display:flex;flex-direction:column;gap:10px}' +
    '#oddlab .card .top{display:flex;gap:12px;align-items:center}' +
    '#oddlab .card .m{flex:1;min-width:0}#oddlab .card .t{font-size:12px;color:' + C.mute + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#oddlab .card .n{font-weight:600;overflow-wrap:anywhere}#oddlab .card .p{font-weight:700;margin-top:2px;overflow-wrap:anywhere}' +
    '#oddlab .card .w{font-size:12px;color:' + C.mute + ';margin-top:2px}' +
    '#oddlab .pr{text-align:right;min-width:52px}#oddlab .pr .c{font:700 26px/1 ' + NUM + '}#oddlab .pr .o{font-size:12px;color:' + C.mute + ';margin-top:2px}' +
    '#oddlab .add{width:44px;height:44px;border-radius:12px;font-size:24px;font-weight:600;background:' + C.card2 + ';color:' + C.f + ';flex:none}' +
    '#oddlab .add.on{color:#08130d}' +
    '#oddlab .meter{display:flex;align-items:center;gap:10px}#oddlab .mt{position:relative;flex:1;height:8px;border-radius:4px;background:' + C.line + '}' +
    '#oddlab .mt i{position:absolute;left:0;top:0;bottom:0;border-radius:4px}#oddlab .mt b{position:absolute;top:-4px;bottom:-4px;width:2px;background:' + C.fg + '}' +
    '#oddlab .edge{font-size:12px;font-weight:700;min-width:78px;text-align:right}' +
    '#oddlab .note{color:' + C.mute + ';text-align:center;padding:26px 10px}' +
    '#oddlab .hero{background:' + C.card + ';border-radius:18px;padding:16px;margin:4px 0 4px}#oddlab .hero h2{margin:0 0 12px;font:700 24px/1.1 ' + NUM + '}' +
    '#oddlab .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#oddlab .stats div{background:' + C.card2 + ';border-radius:12px;padding:10px}' +
    '#oddlab .stats b{display:block;font:700 22px/1.1 ' + NUM + ';white-space:nowrap}#oddlab .stats span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .slipbar{position:absolute;left:12px;right:12px;bottom:calc(78px + env(safe-area-inset-bottom));font-size:15px;border-radius:16px;padding:0 18px;height:54px;display:none;align-items:center;gap:10px;font-weight:700;color:#08130d;background:' + C.f + ';box-shadow:0 6px 24px rgba(0,0,0,.4)}' +
    '#oddlab .slipbar .od{font:700 24px/1 ' + NUM + '}' +
    '#oddlab .nav{flex:none;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));border-top:1px solid ' + C.line + ';background:' + C.bg + ';padding:4px 4px calc(8px + env(safe-area-inset-bottom))}' +
    '#oddlab .nav button{background:transparent;color:' + C.mute + ';display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0;min-height:52px;font-size:11px;font-weight:600}#oddlab .nav button.on{color:' + C.f + '}' +
    '#oddlab .nav svg{width:22px;height:22px}' +
    '#oddlab .sheet{position:absolute;inset:0;background:' + C.bg + ';display:none;flex-direction:column;z-index:2}' +
    '#oddlab .row{display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .x{background:transparent;color:' + C.bad + ';font-size:18px;width:44px;height:44px;border-radius:12px;flex:none}' +
    '#oddlab .sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}#oddlab .sum div{background:' + C.card + ';border-radius:14px;padding:12px}' +
    '#oddlab .sum b{display:block;font:700 26px/1.1 ' + NUM + '}#oddlab .sum span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .stake{display:flex;gap:8px;margin-top:14px}#oddlab .stake input{flex:1;min-width:0;height:48px;border-radius:12px;border:1px solid ' + C.line + ';background:' + C.card + ';color:' + C.fg + ';padding:0 14px;font:600 17px ' + FONT + '}' +
    '#oddlab .stake button{width:64px;height:48px;border-radius:12px;background:' + C.card2 + ';font-weight:600}' +
    '#oddlab .warn{background:#3a2a12;color:#ffd08a;border-radius:12px;padding:10px 12px;font-size:13px;margin-top:10px}' +
    '#oddlab .big{width:100%;border-radius:14px;height:52px;font-weight:800;background:' + C.f + ';color:#08130d;margin-top:8px}' +
    '#oddlab .big.alt{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .code{text-align:center;margin-top:12px;padding:12px;border:1px dashed ' + C.f + ';border-radius:14px;font:700 34px/1.1 ' + NUM + ';letter-spacing:3px}' +
    '#oddlab .rec{background:' + C.card + ';border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}#oddlab .rec .mt{flex:none}#oddlab .rec .l{display:flex;align-items:baseline;gap:8px}' +
    '#oddlab .rec .nm{flex:1;font-weight:600}#oddlab .rec .k{font-size:12px;color:' + C.mute + '}#oddlab .rec .s{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;min-width:52px;text-align:right}' +
    '#oddlab .bigs .leg{display:flex;gap:8px;align-items:center;padding:7px 0;border-top:1px solid ' + C.line + ';font-size:13px}' +
    '#oddlab-pill{position:fixed;z-index:2147483647;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));background:' + C.f + ';color:#08130d;border:0;border-radius:999px;padding:14px 20px;font:800 15px ' + FONT + ';box-shadow:0 6px 24px rgba(0,0,0,.4);cursor:pointer;display:none}' +
    // laptops: a wider panel, two or three columns of picks, the slip opens as a side sheet
    '@media (min-width:820px){#oddlab{max-width:880px}#oddlab .list{grid-template-columns:1fr 1fr}' +
    '#oddlab .sheet{left:auto;width:420px;border-left:1px solid ' + C.line + ';box-shadow:-20px 0 40px rgba(0,0,0,.4)}#oddlab .slipbar{left:auto;width:360px}#oddlab .bd{padding:6px 24px 110px}#oddlab .chips{padding:4px 24px 8px}}' +
    '@media (min-width:1400px){#oddlab{max-width:1240px}#oddlab .list{grid-template-columns:1fr 1fr 1fr}}' +
    '@media (hover:hover){#oddlab .add:hover,#oddlab .chip:hover,#oddlab .nav button:hover,#oddlab .ic:hover{filter:brightness(1.2)}}';
  var ICON = {
    today: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    f: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
    b: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
    t: '<circle cx="12" cy="12" r="9"/><path d="M5 6c4 3 4 9 0 12M19 6c-4 3-4 9 0 12"/>',
    m: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    res: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
  };
  function svg(k) { return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>'; }
  var TABS = [['today', 'Today'], ['f', 'Football'], ['b', 'Basket'], ['t', 'Tennis'], ['m', 'More'], ['res', 'Results']];
  var root = document.createElement('div');
  root.id = 'oddlab';
  root.innerHTML = '<style>' + css + '</style>' +
    '<div class="hd"><div class="logo">Odd<b>Lab</b></div><span class="date" id="ol-date"></span><button class="ic" id="ol-ref" aria-label="Refresh picks">↻</button><button class="ic" id="ol-min" aria-label="Hide OddLab">–</button><button class="ic" id="ol-x" aria-label="Close OddLab">✕</button></div>' +
    '<div class="chips" id="ol-chips"></div><div class="bd" id="ol-bd"></div>' +
    '<button class="slipbar" id="ol-bar"></button>' +
    '<nav class="nav" aria-label="Sections">' + TABS.map(function (t) { return '<button class="tab" data-v="' + t[0] + '">' + svg(t[0]) + t[1] + '</button>'; }).join('') + '</nav>' +
    '<div class="sheet" id="ol-sheet" role="dialog" aria-label="Slip"></div>';
  document.body.appendChild(root);
  var oldPill = document.getElementById('oddlab-pill'); if (oldPill) oldPill.remove();
  var pill = document.createElement('button'); pill.id = 'oddlab-pill'; pill.textContent = 'OddLab'; document.body.appendChild(pill);
  var $ = function (id) { return document.getElementById(id); };
  var SPORT_COLOR = { f: C.f, b: C.b, t: C.t, m: '#b48cff' }, view = 'today', chip = {}, rowsShown = {};
  $('ol-date').textContent = new Date().toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  $('ol-x').onclick = function () { root.remove(); pill.remove(); };
  // hide the panel to use SportyBet underneath; the green button brings it back
  $('ol-min').onclick = function () { root.style.display = 'none'; pill.style.display = 'block'; };
  pill.onclick = function () { pill.style.display = 'none'; root.style.display = 'flex'; refreshSlip(); };
  $('ol-bar').onclick = openSlip;
  $('ol-ref').onclick = function () {   // read SportyBet again: drop the kept picks and every shared read
    save(ROWS_KEY, {}); RUNS = {}; faPromise = null; bPromise = null; show(view);
  };
  Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.onclick = function () { show(b.getAttribute('data-v')); }; });

  function oddsOf(legs) { return legs.reduce(function (s, x) { return s * x.price; }, 1); }
  function chanceOf(legs) { return legs.reduce(function (s, x) { return s * x.p; }, 1); }
  function backOf(legs) { return legs.reduce(function (s, x) { return s * x.p * x.price; }, 1); }
  function chanceText(p) { return p >= 0.1 ? pct(p) : p >= 0.01 ? (100 * p).toFixed(1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-GB'); }
  function naira(v) { return '₦' + Math.round(v).toLocaleString('en-GB'); }
  function valueOf(x) { return x.p * x.price; }
  function refreshSlip() {
    var legs = slipGet(), n = legs.length;
    pill.textContent = n ? 'OddLab · ' + n + (n === 1 ? ' pick' : ' picks') : 'OddLab';
    var bar = $('ol-bar');
    bar.style.display = n && $('ol-sheet').style.display !== 'flex' ? 'flex' : 'none';
    if (n) bar.innerHTML = '<span style="flex:1;text-align:left">Slip · ' + n + (n === 1 ? ' pick' : ' picks') + '</span><span class="od">' + oddsOf(legs).toFixed(2) + '</span><span aria-hidden="true">›</span>';
    Array.prototype.forEach.call(root.querySelectorAll('.add'), function (b) {
      var row = rowsShown[b.getAttribute('data-k')], on = row && slipHas(row);
      b.className = 'add' + (on ? ' on' : ''); b.textContent = on ? '✓' : '+';
      b.setAttribute('aria-label', on ? 'Remove from slip' : 'Add to slip');
      b.style.background = on ? SPORT_COLOR[row.sport] : C.card2;
    });
  }
  function edgeText(x) {   // chance x price - 1: above 0 means the price pays more than OddLab's chance says it should
    var e = valueOf(x) - 1;
    return e >= 0 ? '<span class="edge" style="color:' + C.f + '">+' + Math.round(100 * e) + '% edge</span>' : '<span class="edge" style="color:' + C.mute + '">' + Math.round(100 * e) + '% vs fair</span>';
  }
  function meter(x, color) {
    return '<div class="meter"><div class="mt" aria-hidden="true"><i style="width:' + (100 * Math.min(1, x.p)).toFixed(1) + '%;background:' + color + '"></i><b style="left:' + Math.min(99, 100 / x.price).toFixed(1) + '%"></b></div>' + edgeText(x) + '</div>';
  }
  function card(x, showMkt) {
    rowsShown[x.key] = x;
    var col = SPORT_COLOR[x.sport];
    return '<div class="card"><div class="top"><div class="m"><div class="t">' + whenOf(x.t) + ' · ' + esc(showMkt ? x.mkt : x.lg) + '</div><div class="n">' + esc(x.match) + '</div>' +
      '<div class="p" style="color:' + col + '">' + esc(x.pick) + '</div>' + (x.why ? '<div class="w">' + esc(x.why) + '</div>' : '') + '</div>' +
      '<div class="pr"><div class="c">' + pct(x.p) + '</div><div class="o">@ ' + x.price.toFixed(2) + '</div></div>' +
      '<button class="add" data-k="' + esc(x.key) + '" aria-label="Add to slip">+</button></div>' + meter(x, col) + '</div>';
  }
  function wireCards(box) {
    Array.prototype.forEach.call(box.querySelectorAll('.add'), function (b) {
      b.onclick = function () { slipToggle(rowsShown[b.getAttribute('data-k')]); refreshSlip(); };
    });
    refreshSlip();
  }
  function head(m, st) {
    return '<div class="h"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) +
      '<span class="tag" style="' + (st.label === 'Testing' ? 'color:' + C.b : '') + '">' + st.label + '</span></div>';
  }
  // the Draws section's 6-draw slips, one per day: value legs and top-up legs, total odds, chance all draw, average return
  function bigHtml(big) {
    return (big || []).map(function (g, i) {
      var legs = upcoming(g.legs); if (!legs.length) return '';
      var tops = legs.filter(function (x) { return x.topup; }).length;
      var day = new Date(Date.parse(g.day + 'T12:00:00Z')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      return '<div class="hero bigs" style="margin-top:10px"><div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><b style="flex:1;font-size:17px">' + legs.length + '-draw slip · ' + esc(day) + '</b>' +
        '<span class="date">' + (legs.length - tops) + ' value · ' + tops + ' top-up</span></div>' +
        legs.map(function (x) {
          return '<div class="leg"><span style="color:' + C.mute + ';width:40px">' + timeOf(x.t) + '</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.match) + '</span>' +
            '<span style="font-weight:600">' + x.price.toFixed(2) + '</span><span style="width:34px;text-align:right;color:' + C.mute + '">' + pct(x.p) + '</span>' +
            '<span style="width:52px;text-align:right;font-size:11px;font-weight:700;text-transform:uppercase;color:' + (x.topup ? C.b : C.f) + '">' + (x.topup ? 'top-up' : 'value') + '</span></div>';
        }).join('') +
        '<div class="stats" style="margin-top:10px"><div><b>' + oddsOf(legs).toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(chanceOf(legs)) + '</b><span>All draw</span></div>' +
        '<div><b>' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100</span></div></div>' +
        '<button class="big" data-big="' + i + '">Put on slip</button></div>';
    }).join('');
  }
  // the 10-odds slips: legs with day and time, total odds, chance all win, average return, the stake that wins ₦50,000
  function tenHtml(ten) {
    return (ten || []).map(function (g, i) {
      var legs = upcoming(g.legs); if (!legs.length) return '';
      var odds = oddsOf(legs), p = chanceOf(legs), stake = Math.ceil(50000 / Math.max(1.01, odds - 1) / 50) * 50;
      return '<div class="hero bigs" style="margin-top:10px"><div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><b style="flex:1;font-size:17px">' + (odds >= 9.5 ? '10 odds' : odds.toFixed(1) + ' odds') + ' · ' + esc(g.name) + '</b>' +
        '<span class="date">' + legs.length + ' legs</span></div>' +
        legs.map(function (x) {
          return '<div class="leg" style="align-items:flex-start"><span style="color:' + C.mute + ';width:62px;flex:none">' + whenOf(x.t) + '</span><span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.match) + '</span>' +
            '<span style="display:block;color:' + C.f + ';font-weight:600">' + esc(x.pick) + '</span></span><span style="font-weight:600">' + x.price.toFixed(2) + '</span><span style="width:34px;text-align:right;color:' + C.mute + '">' + pct(x.p) + '</span></div>';
        }).join('') +
        (odds < 9.5 ? '<div class="warn">Only ' + odds.toFixed(2) + ' odds: not enough games with a 60%+ leg in this window yet.</div>' : '') +
        '<div class="stats" style="margin-top:10px"><div><b>' + odds.toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(p) + '</b><span>All win</span></div>' +
        '<div><b>' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100</span></div></div>' +
        '<div class="date" style="margin-top:8px">To win ₦50,000: stake about ' + naira(stake) + ' (pays ' + naira(stake * odds) + ').</div>' +
        '<button class="big" data-ten="' + i + '">Put on slip</button></div>';
    }).join('');
  }
  function wireTen(box, ten) {
    Array.prototype.forEach.call(box.querySelectorAll('[data-ten]'), function (b) {
      b.onclick = function () {
        var g = (ten || [])[+b.getAttribute('data-ten')], legs = g ? upcoming(g.legs) : [];
        if (!legs.length) { b.textContent = 'These games have started'; return; }
        slipSet(legs.map(function (x) { return { key: x.key, eventId: x.eventId, sport: x.sport, match: x.match, pick: x.pick, p: x.p, price: x.price, t: x.t, sel: x.sel }; }));
        refreshSlip(); openSlip();
      };
    });
  }
  function loading(box, text) { box.innerHTML = '<div class="note">' + (text || 'Loading…') + '</div>'; }
  function upcoming(rows) { var now = Date.now(); return (rows || []).filter(function (x) { return x.t > now; }); }

  function show(v) {
    view = v;
    Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { var on = b.getAttribute('data-v') === v; b.className = 'tab' + (on ? ' on' : ''); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var chips = $('ol-chips'), bd = $('ol-bd');
    chips.innerHTML = ''; chips.style.display = 'none'; bd.scrollTop = 0;
    if (v === 'today') return showToday(bd);
    if (v === 'res') return showResults(bd);
    var ms = MARKETS.filter(function (m) { return m.sport === v; });
    chips.style.display = 'flex';
    if (!chip[v]) chip[v] = ms[0].id;
    chips.innerHTML = ms.map(function (m) {
      var st = status(m), on = m.id === chip[v];
      return '<button class="chip' + (on ? ' on' : '') + '" data-m="' + m.id + '"' + (on ? ' style="background:' + SPORT_COLOR[v] + '"' : '') + (on ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(m.chip) +
        (st.label === 'Testing' ? '<span class="st">· testing</span>' : '') + '</button>';
    }).join('');
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) { b.onclick = function () { chip[v] = b.getAttribute('data-m'); show(v); }; });
    var cur = chips.querySelector('.chip.on'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
    showMarket(bd, MARKETS.filter(function (m) { return m.id === chip[v]; })[0]);
  }
  var SORT_KEY = 'xo_sort_v2', query = '';
  function sorter(s) { return s === 't' ? function (a, b) { return a.t - b.t; } : s === 'p' ? function (a, b) { return b.p - a.p; } : function (a, b) { return valueOf(b) - valueOf(a) || b.p - a.p; }; }
  function loadingText(m) {
    if (m.id === 'saves') return 'Reading both teams\' last games… (first time takes about a minute)';
    if (m.sport === 'f' && ['best', 'goals', 'halves', 'corners', 'cards', 'shots'].indexOf(m.id) >= 0) return 'Pricing every market in the top 10 leagues… (first open takes about 30 seconds)';
    return 'Loading…';
  }
  function showMarket(bd, m) {
    loading(bd, loadingText(m));
    runMarket(m).then(function (rows) {
      if (view === 'today' || chip[m.sport] !== m.id || view !== m.sport) return;
      if (rows && rows.error) { bd.innerHTML = '<div class="note">Could not load: ' + esc(rows.error) + '. Check your connection and tap the tab again.</div>'; return; }
      var all = upcoming(rows), st = status(m), sort = load(SORT_KEY).s || 'v';
      var extra = m.id === 'best' ? tenHtml(rows.ten) : m.id === 'draws' ? bigHtml(rows.big) : m.id === 'saves' ? '<button class="chip" id="ol-gkt" style="margin:8px 0 4px">Team record · last 4 months</button><div id="ol-gktb"></div>' : '';
      var empty = st.label === 'Testing' ? 'No picks: this market is in Testing until its record beats what the prices need.' : 'No pick with value right now. OddLab only picks when its chance × the price is 1 or more.';
      var age = rows && rows.at ? Math.round((Date.now() - rows.at) / 60e3) : 0;
      bd.innerHTML = head(m, st) + (age >= 1 ? '<div class="date" style="margin:-4px 2px 6px">Updated ' + age + ' min ago · ↻ to refresh</div>' : '') + extra + (all.length ? '<div class="tools"><input class="q" id="ol-q" type="search" aria-label="Search team or league" placeholder="Search team or league" value="' + esc(query) + '">' +
        '<div class="seg" role="group" aria-label="Sort">' + [['v', 'Value'], ['p', 'Likeliest'], ['t', 'Soonest']].map(function (s) { return '<button data-s="' + s[0] + '" class="' + (sort === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') +
        '</div></div><div class="list" id="ol-list"></div>' : '<div class="note">' + empty + '</div>');
      if ($('ol-gkt')) $('ol-gkt').onclick = function () { gkTeams($('ol-gktb')); };
      wireTen(bd, rows.ten);
      Array.prototype.forEach.call(bd.querySelectorAll('[data-big]'), function (b) {
        b.onclick = function () {
          var g = (rows.big || [])[+b.getAttribute('data-big')], legs = g ? upcoming(g.legs) : [];
          if (!legs.length) { b.textContent = 'These games have started'; return; }
          slipSet(legs.map(function (x) { return { key: x.key, eventId: x.eventId, sport: x.sport, match: x.match, pick: x.pick, p: x.p, price: x.price, t: x.t, sel: x.sel }; }));
          refreshSlip(); openSlip();
        };
      });
      if (!all.length) return;
      function draw() {
        var q = query.toLowerCase().trim(), list = all.filter(function (x) { return !q || (x.match + ' ' + x.lg).toLowerCase().indexOf(q) >= 0; });
        list.sort(sorter(sort));
        var box = $('ol-list');
        box.innerHTML = list.length ? list.slice(0, 300).map(function (x) { return card(x, m.id === 'best'); }).join('') : '<div class="note">No game matches "' + esc(query) + '".</div>';
        wireCards(box);
      }
      $('ol-q').oninput = function () { query = this.value; draw(); };
      Array.prototype.forEach.call(bd.querySelectorAll('.seg button'), function (b) {
        b.onclick = function () { sort = b.getAttribute('data-s'); save(SORT_KEY, { s: sort }); Array.prototype.forEach.call(bd.querySelectorAll('.seg button'), function (o) { o.className = o === b ? 'on' : ''; }); draw(); };
      });
      draw();
    });
  }
  function gkTeams(box) {
    box.innerHTML = '<div class="note">Reading every top-5 team\'s games… (first time takes a few minutes)</div>';
    gTeamTable().then(function (list) {
      if (!list.length) { box.innerHTML = '<div class="note">No games found.</div>'; return; }
      box.innerHTML = '<div class="note" style="text-align:left">Both keepers saved in both halves · own keeper · other keeper</div><table style="width:100%;border-collapse:collapse;font-size:14px">' +
        list.map(function (T) {
          return '<tr style="border-bottom:1px solid ' + C.line + '"><td style="padding:8px 4px">' + esc(T.name) + '<div style="color:' + C.mute + ';font-size:12px">' + esc(T.lg) + ' · ' + T.n + ' games</div></td>' +
            '<td style="text-align:right;font-weight:700">' + T.hit + '/' + T.n + '</td><td style="text-align:right;color:' + C.mute + '">' + Math.round(100 * T.hit / T.n) + '%</td>' +
            '<td style="text-align:right;color:' + C.mute + '">' + Math.round(100 * T.own / T.n) + '% · ' + Math.round(100 * T.opp / T.n) + '%</td></tr>';
        }).join('') + '</table>';
    }).catch(function (e) { box.innerHTML = '<div class="note">Could not load: ' + esc(e.message || String(e)) + '</div>'; });
  }
  // Today: a summary, then each market that is On with its 3 best-value picks
  function showToday(bd) {   // waits for the shared record first: before it loads every market looks New, and Testing ones would show here
    loading(bd, 'Loading…');
    SYNC.then(function () { if (view === 'today') showTodayNow(bd); });
  }
  function showTodayNow(bd) {
    var on = MARKETS.filter(function (m) { return status(m).on; }), seen = {}, done = 0;
    bd.innerHTML = '<div class="hero"><h2 id="ol-hh">Finding today\'s value…</h2><div class="stats"><div><b id="ol-h1">–</b><span>Picks with value</span></div><div><b id="ol-h2">–</b><span>Average edge</span></div><div><b id="ol-h3">' + on.length + '</b><span>Markets on</span></div></div></div><div id="ol-ten"></div>' +
      on.map(function (m) { return '<div id="ol-t-' + m.id + '">' + head(m, status(m)) + '<div class="note" style="padding:10px">Loading…</div></div>'; }).join('');
    function hero() {
      var ks = Object.keys(seen), n = ks.length, e = n ? ks.reduce(function (s, k) { return s + valueOf(seen[k]) - 1; }, 0) / n : 0;
      if (!$('ol-h1')) return;
      $('ol-h1').textContent = n; $('ol-h2').textContent = n ? (e >= 0 ? '+' : '') + (100 * e).toFixed(1) + '%' : '–';
      $('ol-hh').textContent = done < on.length ? 'Finding today\'s value… ' + done + '/' + on.length : n ? n + (n === 1 ? ' pick' : ' picks') + ' with value today' : 'No value picks right now';
    }
    var bestM = MARKETS.filter(function (m) { return m.id === 'best'; })[0];
    if (bestM && on.indexOf(bestM) < 0) runMarket(bestM).then(function (rows) {   // the 10-odds slips show on Today even while Best is in Testing
      if (view === 'today' && rows && rows.ten && $('ol-ten')) { $('ol-ten').innerHTML = tenHtml(rows.ten); wireTen($('ol-ten'), rows.ten); }
    });
    on.forEach(function (m) {
      runMarket(m).then(function (rows) {
        done++;
        var box = $('ol-t-' + m.id); if (!box || view !== 'today') return;
        var all = rows && !rows.error ? upcoming(rows) : [];
        all.forEach(function (x) { if (valueOf(x) >= VALUE_MIN - 1e-9) seen[x.key] = x; });
        hero();
        if (m.id === 'best' && rows && rows.ten && $('ol-ten')) { $('ol-ten').innerHTML = tenHtml(rows.ten); wireTen($('ol-ten'), rows.ten); }
        var list = all.slice().sort(sorter('v')).slice(0, 3);
        if (!list.length) { box.innerHTML = ''; return; }
        box.innerHTML = head(m, status(m)) + '<div class="list">' + list.map(function (x) { return card(x, m.id === 'best'); }).join('') + '</div>';
        wireCards(box);
      });
    });
  }
  function showResults(bd) {
    var rows = MARKETS.map(function (m) { var st = status(m); return { m: m, st: st, r: st.r }; });
    var has = rows.filter(function (x) { return x.r.n > 0; }).sort(function (a, b) { return b.r.n - a.r.n; }), none = rows.filter(function (x) { return !x.r.n; });
    bd.innerHTML = '<div class="h" style="margin-top:6px">Results<span class="tag">' + (SHARED ? 'everyone\'s picks' : 'this device only') + '</span></div>' +
      '<div class="note" style="text-align:left;padding:0 2px 10px;font-size:13px">Bar = share won. Tick = what the prices needed. Past the tick is profit. Close = price when picked vs just before kickoff.</div>' +
      '<div class="list">' + has.map(function (x) {
        var r = x.r, won = r.w / r.n, need = r.need / r.n, d = won - need, newm = r.n < 30;
        var col = newm ? C.mute : d >= 0.01 ? C.f : d > -0.01 ? C.t : C.bad, tag = newm ? 'New' : d >= 0.01 ? 'Ahead' : d > -0.01 ? 'Even' : 'Behind';
        return '<div class="rec"><div class="l"><span class="nm">' + esc(x.m.name) + '</span><span class="k">' + r.w + '/' + r.n + '</span><b>' + (100 * won).toFixed(1) + '%</b>' +
          '<span class="s" style="color:' + col + '">' + tag + '</span></div>' +
          '<div class="mt" aria-hidden="true"><i style="width:' + (100 * won).toFixed(1) + '%;background:' + col + '"></i><b style="left:' + Math.min(99, 100 * need).toFixed(1) + '%"></b></div>' +
          '<div class="k">Needed ' + (100 * need).toFixed(1) + '%' + (r.nc >= 10 ? ' · Close ' + (r.clv >= 0 ? '+' : '−') + Math.abs(100 * r.clv).toFixed(1) + '%' : '') + (x.st.label === 'Testing' ? ' · <span style="color:' + C.b + '">Testing: not in Today</span>' : '') + '</div></div>';
      }).join('') + '</div>' +
      (none.length ? '<div class="note" style="text-align:left;padding:12px 2px;font-size:13px">No results yet: ' + none.map(function (x) { return esc(x.m.name); }).join(', ') + '.</div>' : '') +
      '<button class="big alt" id="ol-copy">Copy record for Claude</button><div class="note" id="ol-copied" style="padding:8px"></div>';
    $('ol-copy').onclick = function () {
      var all = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(drawiq_|xo_)/.test(k) && !/(_tl_|_state_|_days_|_team_v)/.test(k)) all[k] = localStorage.getItem(k); }
      var text = JSON.stringify({ app: 'OddLab', copied: new Date().toISOString(), data: all });
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { $('ol-copied').textContent = 'Copied. Paste it into the chat.'; }, function () { $('ol-copied').textContent = 'Copy blocked by the browser.'; });
    };
  }

  var STAKE_KEY = 'xo_stake_v1';
  function stakeGet() { var v = +load(STAKE_KEY).v; return v > 0 ? v : 100; }
  function openSlip() {
    var sh = $('ol-sheet'), legs = slipGet(), stake = stakeGet();
    sh.style.display = 'flex'; $('ol-bar').style.display = 'none';
    var below = legs.filter(function (x) { return valueOf(x) < VALUE_MIN - 1e-9; }).length;
    sh.innerHTML = '<div class="hd"><button class="ic" id="ol-back" aria-label="Back">‹</button><div class="logo" style="font-size:24px">Slip</div>' + (legs.length ? '<button class="ic" id="ol-clear" style="color:' + C.bad + '">Clear</button>' : '') + '</div>' +
      '<div class="bd" style="padding-bottom:30px">' + (legs.length ? '<div style="background:' + C.card + ';border-radius:16px;padding:0 12px">' + legs.map(function (x, i) {
        return '<div class="row"' + (i === legs.length - 1 ? ' style="border-bottom:0"' : '') + '><span style="width:8px;height:8px;border-radius:50%;flex:none;background:' + SPORT_COLOR[x.sport] + '"></span><div style="flex:1;min-width:0"><div style="font-size:12px;color:' + C.mute + '">' + whenOf(x.t) + ' · ' + esc(x.match) + '</div>' +
          '<div style="font-weight:600">' + esc(x.pick) + '</div></div><div style="text-align:right"><b>' + x.price.toFixed(2) + '</b><div style="font-size:12px;color:' + C.mute + '">' + pct(x.p) + '</div></div>' +
          '<button class="x" data-i="' + i + '" aria-label="Remove ' + esc(x.match) + '">✕</button></div>';
      }).join('') + '</div>' +
        '<label for="ol-stake" style="display:block;margin-top:14px;font-size:13px;font-weight:600;color:' + C.mute + '">Stake (₦)</label>' +
        '<div class="stake" style="margin-top:6px"><input id="ol-stake" type="number" inputmode="numeric" min="1" step="50" value="' + stake + '"><button data-st="100">₦100</button><button data-st="1000">₦1k</button></div>' +
        '<div class="sum"><div><b>' + oddsOf(legs).toFixed(2) + '</b><span>Total odds</span></div><div><b id="ol-pays">' + naira(stake * oddsOf(legs)) + '</b><span>Pays if all win</span></div>' +
        '<div><b>' + chanceText(chanceOf(legs)) + '</b><span>Chance all win</span></div><div><b style="color:' + (backOf(legs) >= 1 ? C.f : C.fg) + '">' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100, average</span></div></div>' +
        (below ? '<div class="warn">' + below + (below === 1 ? ' leg is' : ' legs are') + ' priced below OddLab\'s fair price, so they lower the average return.</div>' : '') +
        '<button class="big" id="ol-book">Get booking code</button><div id="ol-code"></div>' : '<div class="note">Your slip is empty. Tap + on any pick to add it.</div>') + '</div>';
    $('ol-back').onclick = function () { sh.style.display = 'none'; refreshSlip(); };
    if (!legs.length) return;
    var clearArmed = false;
    $('ol-clear').onclick = function () {   // two taps, so one slip of the thumb doesn't wipe the slip
      if (!clearArmed) { clearArmed = true; this.textContent = 'Tap again'; var b = this; setTimeout(function () { clearArmed = false; if (b.isConnected) b.textContent = 'Clear'; }, 3000); return; }
      slipSet([]); openSlip();
    };
    function setStake(v) { v = Math.max(1, Math.round(+v || 0)); save(STAKE_KEY, { v: v }); $('ol-pays').textContent = naira(v * oddsOf(slipGet())); return v; }
    $('ol-stake').oninput = function () { if (+this.value > 0) setStake(this.value); };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-st]'), function (b) { b.onclick = function () { $('ol-stake').value = setStake(b.getAttribute('data-st')); }; });
    Array.prototype.forEach.call(sh.querySelectorAll('.x'), function (b) { b.onclick = function () { var l = slipGet(); l.splice(+b.getAttribute('data-i'), 1); slipSet(l); openSlip(); }; });
    $('ol-book').onclick = function () {
      var out = $('ol-code'), now = slipGet(), btn = this;
      if (now.length < legs.length) { openSlip(); return; }   // a game started while the slip was open: show the slip again without it
      btn.disabled = true; out.innerHTML = '<div class="note" style="padding:10px">Creating code…</div>';
      book(now).then(function (code) {
        btn.disabled = false;
        out.innerHTML = '<div class="code" aria-label="Booking code">' + esc(code) + '</div><button class="big" id="ol-load">Load into betslip</button><button class="big alt" id="ol-cp">Copy code</button>';
        $('ol-load').onclick = function () { location.href = location.origin + '/ng/?shareCode=' + encodeURIComponent(code) + '&c=ng'; };
        $('ol-cp').onclick = function () { var b = this; (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Copy blocked: write ' + code; }); };
      }, function (e) { btn.disabled = false; out.innerHTML = '<div class="warn">Could not create a code: ' + esc(e.message) + '. Check the legs are still open and try again.</div>'; });
    };
  }

  show('today');
  SYNC.then(migrate).then(settleShared);
})();
