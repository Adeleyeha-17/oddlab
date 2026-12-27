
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
