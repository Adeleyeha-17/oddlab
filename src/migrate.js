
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
