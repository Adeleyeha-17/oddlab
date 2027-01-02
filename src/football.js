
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

