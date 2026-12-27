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
