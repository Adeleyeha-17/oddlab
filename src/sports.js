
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
