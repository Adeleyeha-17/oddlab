
  // ======================= SCREEN =======================
  var ORDER = ['best', 'draws', 'saves', 'hsh', 'goals', 'halves', 'corners', 'cards', 'shots', 'bb', 'safe', 'sets', 'hockey', 'handball', 'volley', 'ttennis', 'nfl', 'rugby', 'snooker', 'darts', 'mma', 'boxing', 'futsal'];
  MARKETS.sort(function (a, b) { return ORDER.indexOf(a.id) - ORDER.indexOf(b.id); });
  var css = '#oddlab{position:fixed;z-index:2147483647;top:0;right:0;bottom:0;width:100%;max-width:460px;background:' + C.bg + ';color:' + C.fg + ';font:14px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;display:flex;flex-direction:column;box-shadow:0 0 40px rgba(0,0,0,.5)}' +
    '#oddlab *{box-sizing:border-box}#oddlab button{font:inherit;cursor:pointer;border:0}' +
    '#oddlab .hd{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .logo{font-weight:800;font-size:19px;flex:1;letter-spacing:.3px}#oddlab .logo b{color:' + C.f + '}' +
    '#oddlab .ic{background:' + C.card2 + ';color:' + C.fg + ';border-radius:10px;padding:7px 11px;font-weight:600}' +
    '#oddlab .tabs{display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .tab{flex:1;background:transparent;color:' + C.mute + ';border-radius:10px;padding:8px 4px;font-weight:600;font-size:13px}' +
    '#oddlab .tab.on{background:' + C.card + ';color:' + C.fg + '}' +
    '#oddlab .chips{display:flex;gap:6px;padding:10px 12px 2px;overflow-x:auto}' +
    '#oddlab .chip{white-space:nowrap;background:' + C.card + ';color:' + C.mute + ';border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600}' +
    '#oddlab .chip.on{color:#0f1412}' +
    '#oddlab .bd{flex:1;overflow-y:auto;padding:8px 12px 90px}' +
    '#oddlab .h{display:flex;align-items:center;gap:8px;margin:14px 2px 6px;font-weight:700;font-size:13px;color:' + C.mute + ';text-transform:uppercase;letter-spacing:.6px}' +
    '#oddlab .tag{font-size:11px;padding:2px 7px;border-radius:6px;background:' + C.card2 + ';color:' + C.mute + ';text-transform:none;letter-spacing:0}' +
    '#oddlab .card{display:flex;gap:10px;align-items:center;background:' + C.card + ';border-radius:14px;padding:11px 12px;margin-bottom:7px}' +
    '#oddlab .card .m{flex:1;min-width:0}#oddlab .card .t{font-size:12px;color:' + C.mute + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#oddlab .card .n{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#oddlab .card .p{font-weight:700;margin-top:2px}' +
    '#oddlab .card .w{font-size:12px;color:' + C.mute + ';margin-top:1px}' +
    '#oddlab .pr{text-align:right;min-width:52px}#oddlab .pr .c{font-weight:800;font-size:17px}#oddlab .pr .o{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .add{width:36px;height:36px;border-radius:50%;font-size:20px;font-weight:700;background:' + C.card2 + ';color:' + C.fg + ';flex:none}' +
    '#oddlab .add.on{color:#0f1412}' +
    '#oddlab .note{color:' + C.mute + ';text-align:center;padding:26px 10px}' +
    '#oddlab .bar{position:absolute;left:10px;right:10px;bottom:10px;border-radius:14px;padding:12px 14px;display:none;align-items:center;gap:10px;font-weight:700;color:#0f1412;background:' + C.f + '}' +
    '#oddlab .sheet{position:absolute;inset:0;background:' + C.bg + ';display:none;flex-direction:column}' +
    '#oddlab .row{display:flex;gap:10px;align-items:center;padding:10px 2px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .x{background:transparent;color:' + C.bad + ';font-size:18px;padding:4px 8px}' +
    '#oddlab .sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}#oddlab .sum div{background:' + C.card + ';border-radius:12px;padding:10px}' +
    '#oddlab .sum b{display:block;font-size:19px}#oddlab .sum span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .big{width:100%;border-radius:12px;padding:13px;font-weight:800;background:' + C.f + ';color:#0f1412;margin-top:6px}' +
    '#oddlab .big.alt{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .code{text-align:center;margin-top:12px;font-size:24px;font-weight:800;letter-spacing:2px}' +
    '#oddlab table{width:100%;border-collapse:collapse;font-size:13px}#oddlab td{padding:9px 4px;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}';
  var root = document.createElement('div');
  root.id = 'oddlab';
  root.innerHTML = '<style>' + css + '</style>' +
    '<div class="hd"><div class="logo">Odd<b>Lab</b></div><button class="ic" id="ol-slip">Slip · 0</button><button class="ic" id="ol-x">✕</button></div>' +
    '<div class="tabs">' + [['today', 'Today'], ['f', 'Football'], ['b', 'Basket'], ['t', 'Tennis'], ['m', 'More'], ['res', 'Results']].map(function (t) {
      return '<button class="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
    '<div class="chips" id="ol-chips"></div><div class="bd" id="ol-bd"></div>' +
    '<button class="bar" id="ol-bar"></button><div class="sheet" id="ol-sheet"></div>';
  document.body.appendChild(root);
  var $ = function (id) { return document.getElementById(id); };
  var SPORT_COLOR = { f: C.f, b: C.b, t: C.t, m: '#b48cff' }, view = 'today', chip = {}, rowsShown = {};
  $('ol-x').onclick = function () { root.remove(); };
  $('ol-slip').onclick = openSlip; $('ol-bar').onclick = openSlip;
  Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.onclick = function () { show(b.getAttribute('data-v')); }; });

  function oddsOf(legs) { return legs.reduce(function (s, x) { return s * x.price; }, 1); }
  function chanceOf(legs) { return legs.reduce(function (s, x) { return s * x.p; }, 1); }
  function chanceText(p) { return p >= 0.1 ? pct(p) : p >= 0.001 ? (100 * p).toFixed(1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-GB'); }
  function refreshSlip() {
    var legs = slipGet(), n = legs.length;
    $('ol-slip').textContent = 'Slip · ' + n;
    var bar = $('ol-bar');
    bar.style.display = n ? 'flex' : 'none';
    if (n) bar.innerHTML = '<span style="flex:1;text-align:left">' + n + (n === 1 ? ' pick' : ' picks') + '</span><span>' + oddsOf(legs).toFixed(2) + ' odds</span><span>›</span>';
    Array.prototype.forEach.call(root.querySelectorAll('.add'), function (b) {
      var row = rowsShown[b.getAttribute('data-k')], on = row && slipHas(row);
      b.className = 'add' + (on ? ' on' : ''); b.textContent = on ? '✓' : '+';
      b.style.background = on ? SPORT_COLOR[row.sport] : C.card2;
    });
  }
  function edgeTag(x) {   // chance x price - 1: above 0 means the price pays more than OddLab's chance says it should
    var e = x.p * x.price - 1;
    return '<div class="o" style="color:' + (e >= 0 ? C.f : C.mute) + '">' + (e >= 0 ? '+' : '−') + Math.abs(Math.round(100 * e)) + '% edge</div>';
  }
  function card(x, showMkt) {
    rowsShown[x.key] = x;
    return '<div class="card"><div class="m"><div class="t">' + whenOf(x.t) + ' · ' + esc(showMkt ? x.mkt : x.lg) + '</div><div class="n">' + esc(x.match) + '</div>' +
      '<div class="p" style="color:' + SPORT_COLOR[x.sport] + '">' + esc(x.pick) + '</div>' + (x.why ? '<div class="w">' + esc(x.why) + '</div>' : '') + '</div>' +
      '<div class="pr"><div class="c">' + pct(x.p) + '</div><div class="o">@' + x.price.toFixed(2) + '</div>' + edgeTag(x) + '</div>' +
      '<button class="add" data-k="' + esc(x.key) + '">+</button></div>';
  }
  function wireCards(box) {
    Array.prototype.forEach.call(box.querySelectorAll('.add'), function (b) {
      b.onclick = function () { slipToggle(rowsShown[b.getAttribute('data-k')]); refreshSlip(); };
    });
    refreshSlip();
  }
  function head(m, st) {
    return '<div class="h"><span class="dot" style="background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) +
      '<span class="tag" style="' + (st.label === 'Testing' ? 'color:' + C.b : '') + '">' + st.label + '</span></div>';
  }
  function loading(box, text) { box.innerHTML = '<div class="note">' + (text || 'Loading…') + '</div>'; }
  function upcoming(rows) { var now = Date.now(); return (rows || []).filter(function (x) { return x.t > now; }); }

  function show(v) {
    view = v;
    Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.className = 'tab' + (b.getAttribute('data-v') === v ? ' on' : ''); });
    var chips = $('ol-chips'), bd = $('ol-bd');
    chips.innerHTML = ''; chips.style.display = 'none'; bd.scrollTop = 0;
    if (v === 'today') return showToday(bd);
    if (v === 'res') return showResults(bd);
    var ms = MARKETS.filter(function (m) { return m.sport === v; });
    chips.style.display = 'flex';
    if (!chip[v]) chip[v] = ms[0].id;
    chips.innerHTML = ms.map(function (m) { return '<button class="chip' + (m.id === chip[v] ? ' on' : '') + '" data-m="' + m.id + '"' + (m.id === chip[v] ? ' style="background:' + SPORT_COLOR[v] + '"' : '') + '>' + esc(m.chip) + '</button>'; }).join('');
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) { b.onclick = function () { chip[v] = b.getAttribute('data-m'); show(v); }; });
    showMarket(bd, MARKETS.filter(function (m) { return m.id === chip[v]; })[0]);
  }
  function showMarket(bd, m) {
    loading(bd, m.id === 'saves' ? 'Reading both teams\' last games… (first time takes a minute)' : 'Loading…');
    runMarket(m).then(function (rows) {
      if (view === 'today' || chip[m.sport] !== m.id || view !== m.sport) return;
      if (rows && rows.error) { bd.innerHTML = '<div class="note">Could not load: ' + esc(rows.error) + '</div>'; return; }
      var list = upcoming(rows), st = status(m);
      bd.innerHTML = head(m, st) + (list.length ? list.map(function (x) { return card(x, m.id === 'best'); }).join('') : '<div class="note">Nothing for now.</div>');
      wireCards(bd);
    });
  }
  function showToday(bd) {
    var on = MARKETS.filter(function (m) { return status(m).on; });
    bd.innerHTML = on.map(function (m) { return '<div id="ol-t-' + m.id + '">' + head(m, status(m)) + '<div class="note" style="padding:10px">Loading…</div></div>'; }).join('');
    on.forEach(function (m) {
      runMarket(m).then(function (rows) {
        var box = $('ol-t-' + m.id); if (!box || view !== 'today') return;
        var list = rows && !rows.error ? upcoming(rows).slice(0, 3) : [];
        if (!list.length) { box.innerHTML = ''; return; }
        box.innerHTML = head(m, status(m)) + list.map(function (x) { return card(x, m.id === 'best'); }).join('');
        wireCards(box);
      });
    });
  }
  function showResults(bd) {
    var h = '<table><tr style="color:' + C.mute + ';font-size:12px"><td>Market</td><td>Won</td><td>Need</td><td>Close</td><td></td></tr>';
    MARKETS.forEach(function (m) {
      var st = status(m), r = st.r, won = r.n ? r.w / r.n : 0, need = r.n ? r.need / r.n : 0;
      h += '<tr><td><span class="dot" style="background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) + '</td><td>' + (r.n ? r.w + '/' + r.n + ' · <b style="color:' + (won >= need ? C.f : C.bad) + '">' + pct(won) + '</b>' : '–') +
        '</td><td>' + (r.n ? pct(need) : '–') + '</td><td>' + (r.nc >= 10 ? '<b style="color:' + (r.clv >= 0 ? C.f : C.bad) + '">' + (r.clv >= 0 ? '+' : '−') + Math.abs(100 * r.clv).toFixed(1) + '%</b>' : '–') +
        '</td><td style="color:' + (st.label === 'Testing' ? C.b : C.mute) + '">' + st.label + '</td></tr>';
    });
    bd.innerHTML = '<div class="note" style="text-align:left;padding:4px 4px 10px">' + (SHARED ? 'Everyone\'s results, from every phone and computer using OddLab.' : 'Shared record not reachable right now: showing this device only.') + '</div>' + h + '</table><div class="note" style="text-align:left;padding:12px 4px;font-size:12px">Need = what the prices need to break even. Close = how the price when picked compared with the price just before kickoff (plus means OddLab got better odds than the market settled on, the surest early sign of a real edge). Under 30 results: New. A market that falls clearly short goes to Testing and leaves Today until it recovers.</div>' +
      '<button class="big alt" id="ol-copy">Copy record for Claude</button><div class="note" id="ol-copied" style="padding:8px"></div>';
    $('ol-copy').onclick = function () {
      var all = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(drawiq_|xo_)/.test(k) && !/(_tl_|_state_|_days_|_team_v)/.test(k)) all[k] = localStorage.getItem(k); }
      var text = JSON.stringify({ app: 'OddLab', copied: new Date().toISOString(), data: all });
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { $('ol-copied').textContent = 'Copied. Paste it into the chat.'; }, function () { $('ol-copied').textContent = 'Copy blocked by the browser.'; });
    };
  }

  function openSlip() {
    var sh = $('ol-sheet'), legs = slipGet();
    sh.style.display = 'flex';
    var p = chanceOf(legs), odds = oddsOf(legs);
    sh.innerHTML = '<div class="hd"><button class="ic" id="ol-back">‹</button><div class="logo" style="font-size:17px">Slip</div>' + (legs.length ? '<button class="ic" id="ol-clear">Clear</button>' : '') + '</div>' +
      '<div class="bd">' + (legs.length ? legs.map(function (x, i) {
        return '<div class="row"><span class="dot" style="background:' + SPORT_COLOR[x.sport] + '"></span><div style="flex:1;min-width:0"><div style="font-size:12px;color:' + C.mute + '">' + whenOf(x.t) + ' · ' + esc(x.match) + '</div>' +
          '<div style="font-weight:600">' + esc(x.pick) + '</div></div><div style="text-align:right"><b>' + x.price.toFixed(2) + '</b><div style="font-size:12px;color:' + C.mute + '">' + pct(x.p) + '</div></div>' +
          '<button class="x" data-i="' + i + '">✕</button></div>';
      }).join('') +
        '<div class="sum"><div><b>' + odds.toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(p) + '</b><span>Chance all win</span></div></div>' +
        '<button class="big" id="ol-book">Get booking code</button><div id="ol-code"></div>' : '<div class="note">Tap + on any pick to add it.</div>') + '</div>';
    $('ol-back').onclick = function () { sh.style.display = 'none'; refreshSlip(); };
    if (!legs.length) return;
    $('ol-clear').onclick = function () { slipSet([]); openSlip(); };
    Array.prototype.forEach.call(sh.querySelectorAll('.x'), function (b) { b.onclick = function () { var l = slipGet(); l.splice(+b.getAttribute('data-i'), 1); slipSet(l); openSlip(); }; });
    $('ol-book').onclick = function () {
      var out = $('ol-code'); out.innerHTML = '<div class="note" style="padding:10px">Creating code…</div>';
      book(slipGet()).then(function (code) {
        out.innerHTML = '<div class="code">' + esc(code) + '</div><button class="big" id="ol-load">Load into betslip</button><button class="big alt" id="ol-cp">Copy code</button>';
        $('ol-load').onclick = function () { location.href = location.origin + '/ng/?shareCode=' + encodeURIComponent(code) + '&c=ng'; };
        $('ol-cp').onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(code); this.textContent = 'Copied'; };
      }, function (e) { out.innerHTML = '<div class="note" style="color:' + C.bad + '">' + esc(e.message) + '</div>'; });
    };
  }

  show('today');
  SYNC.then(migrate).then(settleShared);
})();
