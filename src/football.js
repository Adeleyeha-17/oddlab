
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
