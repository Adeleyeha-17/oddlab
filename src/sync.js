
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
