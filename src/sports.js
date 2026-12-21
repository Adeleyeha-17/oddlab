
  // ======================= MORE SPORTS =======================
  // OddLab has no stats model for these yet: the chance is SportyBet's own (margin removed), then each market and outcome learns from
  // everyone's results here. Each game's pick is its most likely outcome priced 1.20 or more.
  // part: which score settles it. ft = SportyBet's final score, reg = periods of regular time added up, pts = every period's points added up.
  var SP = [
    { s: 4, id: 'hockey', chip: 'Ice hockey', reg: 3, m: { 1: 'reg', 10: 'reg', 18: 'reg', 406: 'ft' } },
    { s: 6, id: 'handball', chip: 'Handball', reg: 2, m: { 1: 'reg', 10: 'reg', 18: 'reg' } },
    { s: 23, id: 'volley', chip: 'Volleyball', m: { 186: 'ft', 238: 'pts' } },
    { s: 20, id: 'ttennis', chip: 'Table tennis', m: { 186: 'ft', 238: 'pts' } },
    { s: 16, id: 'nfl', chip: 'Am. football', m: { 219: 'ft', 225: 'ft' } },
    { s: 12, id: 'rugby', chip: 'Rugby', reg: 2, m: { 1: 'reg', 10: 'reg' } },
    { s: 19, id: 'snooker', chip: 'Snooker', m: { 186: 'ft', 494: 'ft' } },
    { s: 22, id: 'darts', chip: 'Darts', m: { 186: 'ft' } },
    { s: 117, id: 'mma', chip: 'MMA', m: { 186: 'ft' } },
    { s: 10, id: 'boxing', chip: 'Boxing', m: { 186: 'ft' } },
    { s: 29, id: 'futsal', chip: 'Futsal', reg: 2, m: { 1: 'reg', 10: 'reg' } }
  ];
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
          return events(sp.s, Object.keys(sp.m).join(','), ids, 40).then(function (evs) {
            var rows = [];
            evs.forEach(function (e) {
              if (e.estimateStartTime <= now + 5 * 60e3 || e.estimateStartTime > now + 36 * HOUR) return;
              var best = null;
              (e.markets || []).forEach(function (m) {
                var part = sp.m[m.id]; if (!part || m.status !== 0) return;
                var priced = (m.outcomes || []).filter(function (o) { return o.isActive !== 0 && +o.odds > 1; }); if (priced.length < 2) return;
                var fair = powerFair(priced.map(function (o) { return +o.odds; })), L = parseFloat(String(m.specifier || '').split('total=')[1]);
                if ((m.id === '18' || m.id === '238' || m.id === '225' || m.id === '494') && isNaN(L)) return;
                priced.forEach(function (o, i) {
                  var side = spSide(m.id, o.id, o.desc); if (!side) return;
                  var key = 'sp:' + sp.s + ':' + m.id + ':' + side, kh = 'tm:' + e.homeTeamName + ':sp' + m.id + ':' + side, ka = 'tm:' + e.awayTeamName + ':sp' + m.id + ':' + side;
                  var p = Math.max(0.01, Math.min(0.99, fair[i] + lean(key, 200) + (lean(kh, 40) + lean(ka, 40)) / 2)), price = +o.odds;
                  if (price < 1.2 || p * price < 0.9) return;
                  var c = { m: m, o: o, side: side, key: key, keys: [key, kh, ka], p0: fair[i], p: p, price: price, L: L, part: part };
                  if (!best || p > best.p) best = c;
                });
              });
              if (!best) return;
              var picked = hasValue(best.p, best.price);   // the game's likeliest option, picked only when it has value
              var label = best.side === 'O' || best.side === 'U' ? best.o.desc + (best.m.id === '238' ? ' points' : best.m.id === '494' ? ' frames' : '') :
                best.side === '1X' || best.side === '12' || best.side === 'X2' ? best.o.desc : (best.side === '1' ? e.homeTeamName : best.side === '2' ? e.awayTeamName : 'Draw') + (best.part === 'reg' ? ' (regular time)' : ' to win');
              var evo = { eventId: e.eventId, t: e.estimateStartTime, lg: e._t.name, home: e.homeTeamName, away: e.awayTeamName };
              track(sp.id, 'm', evo, { market: best.m.id, outcome: best.o.id, spec: best.m.specifier, label: label, chance: best.p, p0: best.p0, price: best.price, keys: best.keys,
                rule: { k: 'sp', part: best.part, n: sp.reg || 0, s: best.side, l: isNaN(best.L) ? null : best.L }, picked: picked });
              if (!picked) return;   // tracked for learning, not shown
              rows.push({ key: e.eventId + '|' + best.m.id + '|' + best.o.id + '|' + (best.m.specifier || ''), eventId: e.eventId, sport: 'm', mkt: sp.chip, t: e.estimateStartTime, lg: e._t.name,
                match: e.homeTeamName + ' v ' + e.awayTeamName, pick: label, why: '', p: best.p, price: best.price,
                sel: { eventId: e.eventId, marketId: best.m.id, outcomeId: best.o.id, specifier: best.m.specifier || null } });
            });
            return rows.sort(function (a, b) { return b.p - a.p; });
          });
        });
      }
    });
  });
