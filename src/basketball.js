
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
