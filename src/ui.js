  // ======================= SCREEN =======================
  // Bottom tabs (Today, Football, Basket, Tennis, More, Results), market chips on top, every pick shows its chance as a bar with a tick where the
  // price breaks even, lists sort by best value first. The slip is a sheet with a stake box, what it pays, the chance all win and the average return.
  var ORDER = ['saves', 'nothree', 'best', 'draws', 'hsh', 'goals', 'halves', 'corners', 'cards', 'shots', 'bb', 'safe', 'sets', 'hockey', 'handball', 'volley', 'ttennis', 'nfl', 'rugby', 'snooker', 'darts', 'mma', 'boxing', 'futsal'];
  MARKETS.sort(function (a, b) { return ORDER.indexOf(a.id) - ORDER.indexOf(b.id); });
  var FONT = '-apple-system,Segoe UI,Roboto,Inter,Arial,sans-serif', NUM = '"Barlow Condensed","Arial Narrow",' + FONT;
  var css = '#oddlab{position:fixed;z-index:2147483647;top:0;right:0;bottom:0;width:100%;max-width:460px;background:' + C.bg + ';color:' + C.fg + ';font:15px/1.4 ' + FONT + ';display:flex;flex-direction:column;box-shadow:0 0 40px rgba(0,0,0,.5);padding-top:env(safe-area-inset-top)}' +
    '#oddlab *{box-sizing:border-box}#oddlab button{font:inherit;cursor:pointer;border:0;color:inherit}#oddlab button:focus-visible,#oddlab input:focus-visible{outline:2px solid ' + C.f + ';outline-offset:2px}' +
    '#oddlab .hd{display:flex;align-items:center;gap:8px;padding:12px 16px 8px;flex:none}' +
    '#oddlab .logo{font:700 26px/1 ' + NUM + ';flex:1;letter-spacing:.3px}#oddlab .logo b{color:' + C.f + '}' +
    '#oddlab .date{font-size:13px;color:' + C.mute + '}' +
    '#oddlab .ic{background:' + C.card + ';border-radius:12px;min-width:44px;height:44px;padding:0 12px;font-weight:600;display:flex;align-items:center;justify-content:center}' +
    '#oddlab .chips{display:flex;gap:8px;padding:4px 16px 8px;overflow-x:auto;scrollbar-width:none;flex:none}#oddlab .chips::-webkit-scrollbar{display:none}' +
    '#oddlab .chip{white-space:nowrap;background:' + C.card + ';color:' + C.fg + ';border-radius:999px;padding:0 16px;height:40px;font-size:14px;font-weight:600;display:flex;align-items:center;gap:6px}' +
    '#oddlab .chip.on{color:#08130d}#oddlab .chip .st{font-size:11px;opacity:.75}' +
    '#oddlab .bd{flex:1;overflow-y:auto;padding:4px 16px 110px;-webkit-overflow-scrolling:touch}' +
    '#oddlab .tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 10px}#oddlab .q{flex:1 1 100%;min-width:0;height:44px;background:' + C.card + ';color:' + C.fg + ';border:1px solid ' + C.line + ';border-radius:12px;padding:0 12px;font:inherit;font-size:15px}' +
    '#oddlab .seg{display:flex;background:' + C.card + ';border-radius:12px;padding:3px;flex:1 1 100%}#oddlab .seg button{flex:1;background:transparent;color:' + C.mute + ';border-radius:9px;height:38px;padding:0 10px;font-size:13px;font-weight:600}#oddlab .seg button.on{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .list{display:grid;grid-template-columns:1fr;gap:10px}' +
    '#oddlab .h{display:flex;align-items:center;gap:8px;margin:16px 2px 8px;font-weight:700;font-size:13px;color:' + C.mute + ';text-transform:uppercase;letter-spacing:.6px}' +
    '#oddlab .tag{font-size:11px;padding:3px 8px;border-radius:6px;background:' + C.card2 + ';color:' + C.mute + ';text-transform:none;letter-spacing:0}' +
    '#oddlab .card{background:' + C.card + ';border-radius:16px;padding:12px 12px 12px 14px;display:flex;flex-direction:column;gap:10px}' +
    '#oddlab .card .top{display:flex;gap:12px;align-items:center}' +
    '#oddlab .card .m{flex:1;min-width:0}#oddlab .card .t{font-size:12px;color:' + C.mute + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#oddlab .card .n{font-weight:600;overflow-wrap:anywhere}#oddlab .card .p{font-weight:700;margin-top:2px;overflow-wrap:anywhere}' +
    '#oddlab .card .w{font-size:12px;color:' + C.mute + ';margin-top:2px}' +
    '#oddlab .pr{text-align:right;min-width:52px}#oddlab .pr .c{font:700 26px/1 ' + NUM + '}#oddlab .pr .o{font-size:12px;color:' + C.mute + ';margin-top:2px}' +
    '#oddlab .add{width:44px;height:44px;border-radius:12px;font-size:24px;font-weight:600;background:' + C.card2 + ';color:' + C.f + ';flex:none}' +
    '#oddlab .add.on{color:#08130d}' +
    '#oddlab .meter{display:flex;align-items:center;gap:10px}#oddlab .mt{position:relative;flex:1;height:8px;border-radius:4px;background:' + C.line + '}' +
    '#oddlab .mt i{position:absolute;left:0;top:0;bottom:0;border-radius:4px}#oddlab .mt b{position:absolute;top:-4px;bottom:-4px;width:2px;background:' + C.fg + '}' +
    '#oddlab .edge{font-size:12px;font-weight:700;min-width:78px;text-align:right}' +
    '#oddlab .note{color:' + C.mute + ';text-align:center;padding:26px 10px}' +
    '#oddlab .hero{background:' + C.card + ';border-radius:18px;padding:16px;margin:4px 0 4px}#oddlab .hero h2{margin:0 0 12px;font:700 24px/1.1 ' + NUM + '}' +
    '#oddlab .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#oddlab .stats div{background:' + C.card2 + ';border-radius:12px;padding:10px}' +
    '#oddlab .stats b{display:block;font:700 22px/1.1 ' + NUM + ';white-space:nowrap}#oddlab .stats span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .slipbar{position:absolute;left:12px;right:12px;bottom:calc(78px + env(safe-area-inset-bottom));font-size:15px;border-radius:16px;padding:0 18px;height:54px;display:none;align-items:center;gap:10px;font-weight:700;color:#08130d;background:' + C.f + ';box-shadow:0 6px 24px rgba(0,0,0,.4)}' +
    '#oddlab .slipbar .od{font:700 24px/1 ' + NUM + '}' +
    '#oddlab .nav{flex:none;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));border-top:1px solid ' + C.line + ';background:' + C.bg + ';padding:4px 4px calc(8px + env(safe-area-inset-bottom))}' +
    '#oddlab .nav button{background:transparent;color:' + C.mute + ';display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0;min-height:52px;font-size:11px;font-weight:600}#oddlab .nav button.on{color:' + C.f + '}' +
    '#oddlab .nav svg{width:22px;height:22px}' +
    '#oddlab .sheet{position:absolute;inset:0;background:' + C.bg + ';display:none;flex-direction:column;z-index:2}' +
    '#oddlab .row{display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid ' + C.line + '}' +
    '#oddlab .x{background:transparent;color:' + C.bad + ';font-size:18px;width:44px;height:44px;border-radius:12px;flex:none}' +
    '#oddlab .sum{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0}#oddlab .sum div{background:' + C.card + ';border-radius:14px;padding:12px}' +
    '#oddlab .sum b{display:block;font:700 26px/1.1 ' + NUM + '}#oddlab .sum span{font-size:12px;color:' + C.mute + '}' +
    '#oddlab .stake{display:flex;gap:8px;margin-top:14px}#oddlab .stake input{flex:1;min-width:0;height:48px;border-radius:12px;border:1px solid ' + C.line + ';background:' + C.card + ';color:' + C.fg + ';padding:0 14px;font:600 17px ' + FONT + '}' +
    '#oddlab .stake button{width:64px;height:48px;border-radius:12px;background:' + C.card2 + ';font-weight:600}' +
    '#oddlab .warn{background:#3a2a12;color:#ffd08a;border-radius:12px;padding:10px 12px;font-size:13px;margin-top:10px}' +
    '#oddlab .big{width:100%;border-radius:14px;height:52px;font-weight:800;background:' + C.f + ';color:#08130d;margin-top:8px}' +
    '#oddlab .big.alt{background:' + C.card2 + ';color:' + C.fg + '}' +
    '#oddlab .code{text-align:center;margin-top:12px;padding:12px;border:1px dashed ' + C.f + ';border-radius:14px;font:700 34px/1.1 ' + NUM + ';letter-spacing:3px}' +
    '#oddlab .rec{background:' + C.card + ';border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}#oddlab .rec .mt{flex:none}#oddlab .rec .l{display:flex;align-items:baseline;gap:8px}' +
    '#oddlab .rec .nm{flex:1;font-weight:600}#oddlab .rec .k{font-size:12px;color:' + C.mute + '}#oddlab .rec .s{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;min-width:52px;text-align:right}' +
    '#oddlab .bigs .leg{display:flex;gap:8px;align-items:center;padding:7px 0;border-top:1px solid ' + C.line + ';font-size:13px}' +
    '#oddlab-pill{position:fixed;z-index:2147483647;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));background:' + C.f + ';color:#08130d;border:0;border-radius:999px;padding:14px 20px;font:800 15px ' + FONT + ';box-shadow:0 6px 24px rgba(0,0,0,.4);cursor:pointer;display:none}' +
    // laptops: a wider panel, two or three columns of picks, the slip opens as a side sheet
    '@media (min-width:820px){#oddlab{max-width:880px}#oddlab .list{grid-template-columns:1fr 1fr}' +
    '#oddlab .sheet{left:auto;width:420px;border-left:1px solid ' + C.line + ';box-shadow:-20px 0 40px rgba(0,0,0,.4)}#oddlab .slipbar{left:auto;width:360px}#oddlab .bd{padding:6px 24px 110px}#oddlab .chips{padding:4px 24px 8px}}' +
    '@media (min-width:1400px){#oddlab{max-width:1240px}#oddlab .list{grid-template-columns:1fr 1fr 1fr}}' +
    '@media (hover:hover){#oddlab .add:hover,#oddlab .chip:hover,#oddlab .nav button:hover,#oddlab .ic:hover{filter:brightness(1.2)}}';
  var ICON = {
    today: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    f: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
    b: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
    t: '<circle cx="12" cy="12" r="9"/><path d="M5 6c4 3 4 9 0 12M19 6c-4 3-4 9 0 12"/>',
    m: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    res: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
  };
  function svg(k) { return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>'; }
  var TABS = [['today', 'Today'], ['f', 'Football'], ['b', 'Basket'], ['t', 'Tennis'], ['m', 'More'], ['res', 'Results']];
  var root = document.createElement('div');
  root.id = 'oddlab';
  root.innerHTML = '<style>' + css + '</style>' +
    '<div class="hd"><div class="logo">Odd<b>Lab</b></div><span class="date" id="ol-date"></span><button class="ic" id="ol-ref" aria-label="Refresh picks">↻</button><button class="ic" id="ol-min" aria-label="Hide OddLab">–</button><button class="ic" id="ol-x" aria-label="Close OddLab">✕</button></div>' +
    '<div class="chips" id="ol-chips"></div><div class="bd" id="ol-bd"></div>' +
    '<button class="slipbar" id="ol-bar"></button>' +
    '<nav class="nav" aria-label="Sections">' + TABS.map(function (t) { return '<button class="tab" data-v="' + t[0] + '">' + svg(t[0]) + t[1] + '</button>'; }).join('') + '</nav>' +
    '<div class="sheet" id="ol-sheet" role="dialog" aria-label="Slip"></div>';
  document.body.appendChild(root);
  var oldPill = document.getElementById('oddlab-pill'); if (oldPill) oldPill.remove();
  var pill = document.createElement('button'); pill.id = 'oddlab-pill'; pill.textContent = 'OddLab'; document.body.appendChild(pill);
  var $ = function (id) { return document.getElementById(id); };
  var SPORT_COLOR = { f: C.f, b: C.b, t: C.t, m: '#b48cff' }, view = 'today', chip = {}, rowsShown = {};
  $('ol-date').textContent = new Date().toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  $('ol-x').onclick = function () { root.remove(); pill.remove(); };
  // hide the panel to use SportyBet underneath; the green button brings it back
  $('ol-min').onclick = function () { root.style.display = 'none'; pill.style.display = 'block'; };
  pill.onclick = function () { pill.style.display = 'none'; root.style.display = 'flex'; refreshSlip(); };
  $('ol-bar').onclick = openSlip;
  $('ol-ref').onclick = function () {   // read SportyBet again: drop the kept picks and every shared read
    save(ROWS_KEY, {}); RUNS = {}; faPromise = null; bPromise = null; show(view);
  };
  Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { b.onclick = function () { show(b.getAttribute('data-v')); }; });

  function oddsOf(legs) { return legs.reduce(function (s, x) { return s * x.price; }, 1); }
  function chanceOf(legs) { return legs.reduce(function (s, x) { return s * x.p; }, 1); }
  function backOf(legs) { return legs.reduce(function (s, x) { return s * x.p * x.price; }, 1); }
  function chanceText(p) { return p >= 0.1 ? pct(p) : p >= 0.01 ? (100 * p).toFixed(1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-GB'); }
  function naira(v) { return '₦' + Math.round(v).toLocaleString('en-GB'); }
  function valueOf(x) { return x.p * x.price; }
  function refreshSlip() {
    var legs = slipGet(), n = legs.length;
    pill.textContent = n ? 'OddLab · ' + n + (n === 1 ? ' pick' : ' picks') : 'OddLab';
    var bar = $('ol-bar');
    bar.style.display = n && $('ol-sheet').style.display !== 'flex' ? 'flex' : 'none';
    if (n) bar.innerHTML = '<span style="flex:1;text-align:left">Slip · ' + n + (n === 1 ? ' pick' : ' picks') + '</span><span class="od">' + oddsOf(legs).toFixed(2) + '</span><span aria-hidden="true">›</span>';
    Array.prototype.forEach.call(root.querySelectorAll('.add'), function (b) {
      var row = rowsShown[b.getAttribute('data-k')], on = row && slipHas(row);
      b.className = 'add' + (on ? ' on' : ''); b.textContent = on ? '✓' : '+';
      b.setAttribute('aria-label', on ? 'Remove from slip' : 'Add to slip');
      b.style.background = on ? SPORT_COLOR[row.sport] : C.card2;
    });
  }
  function edgeText(x) {   // chance x price - 1: above 0 means the price pays more than OddLab's chance says it should
    var e = valueOf(x) - 1;
    return e >= 0 ? '<span class="edge" style="color:' + C.f + '">+' + Math.round(100 * e) + '% edge</span>' : '<span class="edge" style="color:' + C.mute + '">' + Math.round(100 * e) + '% vs fair</span>';
  }
  function meter(x, color) {
    return '<div class="meter"><div class="mt" aria-hidden="true"><i style="width:' + (100 * Math.min(1, x.p)).toFixed(1) + '%;background:' + color + '"></i><b style="left:' + Math.min(99, 100 / x.price).toFixed(1) + '%"></b></div>' + edgeText(x) + '</div>';
  }
  function card(x, showMkt) {
    rowsShown[x.key] = x;
    var col = SPORT_COLOR[x.sport];
    return '<div class="card"><div class="top"><div class="m"><div class="t">' + whenOf(x.t) + ' · ' + esc(showMkt ? x.mkt : x.lg) + '</div><div class="n">' + esc(x.match) + '</div>' +
      '<div class="p" style="color:' + col + '">' + esc(x.pick) + '</div>' + (x.why ? '<div class="w">' + esc(x.why) + '</div>' : '') + '</div>' +
      '<div class="pr"><div class="c">' + pct(x.p) + '</div><div class="o">@ ' + x.price.toFixed(2) + '</div></div>' +
      '<button class="add" data-k="' + esc(x.key) + '" aria-label="Add to slip">+</button></div>' + meter(x, col) + '</div>';
  }
  function wireCards(box) {
    Array.prototype.forEach.call(box.querySelectorAll('.add'), function (b) {
      b.onclick = function () { slipToggle(rowsShown[b.getAttribute('data-k')]); refreshSlip(); };
    });
    refreshSlip();
  }
  function head(m, st) {
    return '<div class="h"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + SPORT_COLOR[m.sport] + '"></span>' + esc(m.name) +
      '<span class="tag" style="' + (st.label === 'Testing' ? 'color:' + C.b : '') + '">' + st.label + '</span></div>';
  }
  // the Draws section's 6-draw slips, one per day: value legs and top-up legs, total odds, chance all draw, average return
  function bigHtml(big) {
    return (big || []).map(function (g, i) {
      var legs = upcoming(g.legs); if (!legs.length) return '';
      var tops = legs.filter(function (x) { return x.topup; }).length;
      var day = new Date(Date.parse(g.day + 'T12:00:00Z')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      return '<div class="hero bigs" style="margin-top:10px"><div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><b style="flex:1;font-size:17px">' + legs.length + '-draw slip · ' + esc(day) + '</b>' +
        '<span class="date">' + (legs.length - tops) + ' value · ' + tops + ' top-up</span></div>' +
        legs.map(function (x) {
          return '<div class="leg"><span style="color:' + C.mute + ';width:40px">' + timeOf(x.t) + '</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.match) + '</span>' +
            '<span style="font-weight:600">' + x.price.toFixed(2) + '</span><span style="width:34px;text-align:right;color:' + C.mute + '">' + pct(x.p) + '</span>' +
            '<span style="width:52px;text-align:right;font-size:11px;font-weight:700;text-transform:uppercase;color:' + (x.topup ? C.b : C.f) + '">' + (x.topup ? 'top-up' : 'value') + '</span></div>';
        }).join('') +
        '<div class="stats" style="margin-top:10px"><div><b>' + oddsOf(legs).toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(chanceOf(legs)) + '</b><span>All draw</span></div>' +
        '<div><b>' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100</span></div></div>' +
        '<button class="big" data-big="' + i + '">Put on slip</button></div>';
    }).join('');
  }
  // the 10-odds slips: legs with day and time, total odds, chance all win, average return, the stake that wins ₦50,000
  function tenHtml(ten) {
    return (ten || []).map(function (g, i) {
      var legs = upcoming(g.legs); if (!legs.length) return '';
      var odds = oddsOf(legs), p = chanceOf(legs), stake = Math.ceil(50000 / Math.max(1.01, odds - 1) / 50) * 50;
      return '<div class="hero bigs" style="margin-top:10px"><div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px"><b style="flex:1;font-size:17px">' + (odds >= 9.5 ? '10 odds' : odds.toFixed(1) + ' odds') + ' · ' + esc(g.name) + '</b>' +
        '<span class="date">' + legs.length + ' legs</span></div>' +
        legs.map(function (x) {
          return '<div class="leg" style="align-items:flex-start"><span style="color:' + C.mute + ';width:62px;flex:none">' + whenOf(x.t) + '</span><span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.match) + '</span>' +
            '<span style="display:block;color:' + C.f + ';font-weight:600">' + esc(x.pick) + '</span></span><span style="font-weight:600">' + x.price.toFixed(2) + '</span><span style="width:34px;text-align:right;color:' + C.mute + '">' + pct(x.p) + '</span></div>';
        }).join('') +
        (odds < 9.5 ? '<div class="warn">Only ' + odds.toFixed(2) + ' odds: not enough games with a 60%+ leg in this window yet.</div>' : '') +
        '<div class="stats" style="margin-top:10px"><div><b>' + odds.toFixed(2) + '</b><span>Total odds</span></div><div><b>' + chanceText(p) + '</b><span>All win</span></div>' +
        '<div><b>' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100</span></div></div>' +
        '<div class="date" style="margin-top:8px">To win ₦50,000: stake about ' + naira(stake) + ' (pays ' + naira(stake * odds) + ').</div>' +
        '<button class="big" data-ten="' + i + '">Put on slip</button></div>';
    }).join('');
  }
  function wireTen(box, ten) {
    Array.prototype.forEach.call(box.querySelectorAll('[data-ten]'), function (b) {
      b.onclick = function () {
        var g = (ten || [])[+b.getAttribute('data-ten')], legs = g ? upcoming(g.legs) : [];
        if (!legs.length) { b.textContent = 'These games have started'; return; }
        slipSet(legs.map(function (x) { return { key: x.key, eventId: x.eventId, sport: x.sport, match: x.match, pick: x.pick, p: x.p, price: x.price, t: x.t, sel: x.sel }; }));
        refreshSlip(); openSlip();
      };
    });
  }
  function loading(box, text) { box.innerHTML = '<div class="note">' + (text || 'Loading…') + '</div>'; }
  function upcoming(rows) { var now = Date.now(); return (rows || []).filter(function (x) { return x.t > now; }); }

  function show(v) {
    view = v;
    Array.prototype.forEach.call(root.querySelectorAll('.tab'), function (b) { var on = b.getAttribute('data-v') === v; b.className = 'tab' + (on ? ' on' : ''); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var chips = $('ol-chips'), bd = $('ol-bd');
    chips.innerHTML = ''; chips.style.display = 'none'; bd.scrollTop = 0;
    if (v === 'today') return showToday(bd);
    if (v === 'res') return showResults(bd);
    var ms = MARKETS.filter(function (m) { return m.sport === v; });
    chips.style.display = 'flex';
    if (!chip[v]) chip[v] = ms[0].id;
    chips.innerHTML = ms.map(function (m) {
      var st = status(m), on = m.id === chip[v];
      return '<button class="chip' + (on ? ' on' : '') + '" data-m="' + m.id + '"' + (on ? ' style="background:' + SPORT_COLOR[v] + '"' : '') + (on ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(m.chip) +
        (st.label === 'Testing' ? '<span class="st">· testing</span>' : '') + '</button>';
    }).join('');
    Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) { b.onclick = function () { chip[v] = b.getAttribute('data-m'); show(v); }; });
    var cur = chips.querySelector('.chip.on'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
    showMarket(bd, MARKETS.filter(function (m) { return m.id === chip[v]; })[0]);
  }
  var SORT_KEY = 'xo_sort_v2', query = '';
  function sorter(s) { return s === 't' ? function (a, b) { return a.t - b.t; } : s === 'p' ? function (a, b) { return b.p - a.p; } : function (a, b) { return valueOf(b) - valueOf(a) || b.p - a.p; }; }
  function loadingText(m) {
    if (m.id === 'saves') return 'Reading both teams\' last games… (first time takes about a minute)';
    if (m.sport === 'f' && ['best', 'goals', 'halves', 'corners', 'cards', 'shots'].indexOf(m.id) >= 0) return 'Pricing every market in the top 10 leagues… (first open takes about 30 seconds)';
    return 'Loading…';
  }
  function showMarket(bd, m) {
    loading(bd, loadingText(m));
    runMarket(m).then(function (rows) {
      if (view === 'today' || chip[m.sport] !== m.id || view !== m.sport) return;
      if (rows && rows.error) { bd.innerHTML = '<div class="note">Could not load: ' + esc(rows.error) + '. Check your connection and tap the tab again.</div>'; return; }
      var all = upcoming(rows), st = status(m), sort = load(SORT_KEY).s || 'v';
      var extra = m.id === 'best' ? tenHtml(rows.ten) : m.id === 'draws' ? bigHtml(rows.big) : m.id === 'saves' ? '<button class="chip" id="ol-gkt" style="margin:8px 0 4px">Team record · last 4 months</button><div id="ol-gktb"></div>' : '';
      var empty = st.label === 'Testing' ? 'No picks: this market is in Testing until its record beats what the prices need.' : 'No pick with value right now. OddLab only picks when its chance × the price is 1 or more.';
      var age = rows && rows.at ? Math.round((Date.now() - rows.at) / 60e3) : 0;
      bd.innerHTML = head(m, st) + (age >= 1 ? '<div class="date" style="margin:-4px 2px 6px">Updated ' + age + ' min ago · ↻ to refresh</div>' : '') + extra + (all.length ? '<div class="tools"><input class="q" id="ol-q" type="search" aria-label="Search team or league" placeholder="Search team or league" value="' + esc(query) + '">' +
        '<div class="seg" role="group" aria-label="Sort">' + [['v', 'Value'], ['p', 'Likeliest'], ['t', 'Soonest']].map(function (s) { return '<button data-s="' + s[0] + '" class="' + (sort === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') +
        '</div></div><div class="list" id="ol-list"></div>' : '<div class="note">' + empty + '</div>');
      if ($('ol-gkt')) $('ol-gkt').onclick = function () { gkTeams($('ol-gktb')); };
      wireTen(bd, rows.ten);
      Array.prototype.forEach.call(bd.querySelectorAll('[data-big]'), function (b) {
        b.onclick = function () {
          var g = (rows.big || [])[+b.getAttribute('data-big')], legs = g ? upcoming(g.legs) : [];
          if (!legs.length) { b.textContent = 'These games have started'; return; }
          slipSet(legs.map(function (x) { return { key: x.key, eventId: x.eventId, sport: x.sport, match: x.match, pick: x.pick, p: x.p, price: x.price, t: x.t, sel: x.sel }; }));
          refreshSlip(); openSlip();
        };
      });
      if (!all.length) return;
      function draw() {
        var q = query.toLowerCase().trim(), list = all.filter(function (x) { return !q || (x.match + ' ' + x.lg).toLowerCase().indexOf(q) >= 0; });
        list.sort(sorter(sort));
        var box = $('ol-list');
        box.innerHTML = list.length ? list.slice(0, 300).map(function (x) { return card(x, m.id === 'best'); }).join('') : '<div class="note">No game matches "' + esc(query) + '".</div>';
        wireCards(box);
      }
      $('ol-q').oninput = function () { query = this.value; draw(); };
      Array.prototype.forEach.call(bd.querySelectorAll('.seg button'), function (b) {
        b.onclick = function () { sort = b.getAttribute('data-s'); save(SORT_KEY, { s: sort }); Array.prototype.forEach.call(bd.querySelectorAll('.seg button'), function (o) { o.className = o === b ? 'on' : ''; }); draw(); };
      });
      draw();
    });
  }
  function gkTeams(box) {
    box.innerHTML = '<div class="note">Reading every top-5 team\'s games… (first time takes a few minutes)</div>';
    gTeamTable().then(function (list) {
      if (!list.length) { box.innerHTML = '<div class="note">No games found.</div>'; return; }
      box.innerHTML = '<div class="note" style="text-align:left">Both keepers saved in both halves · own keeper · other keeper</div><table style="width:100%;border-collapse:collapse;font-size:14px">' +
        list.map(function (T) {
          return '<tr style="border-bottom:1px solid ' + C.line + '"><td style="padding:8px 4px">' + esc(T.name) + '<div style="color:' + C.mute + ';font-size:12px">' + esc(T.lg) + ' · ' + T.n + ' games</div></td>' +
            '<td style="text-align:right;font-weight:700">' + T.hit + '/' + T.n + '</td><td style="text-align:right;color:' + C.mute + '">' + Math.round(100 * T.hit / T.n) + '%</td>' +
            '<td style="text-align:right;color:' + C.mute + '">' + Math.round(100 * T.own / T.n) + '% · ' + Math.round(100 * T.opp / T.n) + '%</td></tr>';
        }).join('') + '</table>';
    }).catch(function (e) { box.innerHTML = '<div class="note">Could not load: ' + esc(e.message || String(e)) + '</div>'; });
  }
  // Today: a summary, then each market that is On with its 3 best-value picks
  function showToday(bd) {   // waits for the shared record first: before it loads every market looks New, and Testing ones would show here
    loading(bd, 'Loading…');
    SYNC.then(function () { if (view === 'today') showTodayNow(bd); });
  }
  function showTodayNow(bd) {
    var on = MARKETS.filter(function (m) { return status(m).on; }), seen = {}, done = 0;
    bd.innerHTML = '<div class="hero"><h2 id="ol-hh">Finding today\'s value…</h2><div class="stats"><div><b id="ol-h1">–</b><span>Picks with value</span></div><div><b id="ol-h2">–</b><span>Average edge</span></div><div><b id="ol-h3">' + on.length + '</b><span>Markets on</span></div></div></div><div id="ol-ten"></div>' +
      on.map(function (m) { return '<div id="ol-t-' + m.id + '">' + head(m, status(m)) + '<div class="note" style="padding:10px">Loading…</div></div>'; }).join('');
    function hero() {
      var ks = Object.keys(seen), n = ks.length, e = n ? ks.reduce(function (s, k) { return s + valueOf(seen[k]) - 1; }, 0) / n : 0;
      if (!$('ol-h1')) return;
      $('ol-h1').textContent = n; $('ol-h2').textContent = n ? (e >= 0 ? '+' : '') + (100 * e).toFixed(1) + '%' : '–';
      $('ol-hh').textContent = done < on.length ? 'Finding today\'s value… ' + done + '/' + on.length : n ? n + (n === 1 ? ' pick' : ' picks') + ' with value today' : 'No value picks right now';
    }
    var bestM = MARKETS.filter(function (m) { return m.id === 'best'; })[0];
    if (bestM && on.indexOf(bestM) < 0) runMarket(bestM).then(function (rows) {   // the 10-odds slips show on Today even while Best is in Testing
      if (view === 'today' && rows && rows.ten && $('ol-ten')) { $('ol-ten').innerHTML = tenHtml(rows.ten); wireTen($('ol-ten'), rows.ten); }
    });
    on.forEach(function (m) {
      runMarket(m).then(function (rows) {
        done++;
        var box = $('ol-t-' + m.id); if (!box || view !== 'today') return;
        var all = rows && !rows.error ? upcoming(rows) : [];
        all.forEach(function (x) { if (valueOf(x) >= VALUE_MIN - 1e-9) seen[x.key] = x; });
        hero();
        if (m.id === 'best' && rows && rows.ten && $('ol-ten')) { $('ol-ten').innerHTML = tenHtml(rows.ten); wireTen($('ol-ten'), rows.ten); }
        var list = all.slice().sort(sorter('v')).slice(0, 3);
        if (!list.length) { box.innerHTML = ''; return; }
        box.innerHTML = head(m, status(m)) + '<div class="list">' + list.map(function (x) { return card(x, m.id === 'best'); }).join('') + '</div>';
        wireCards(box);
      });
    });
  }
  function showResults(bd) {
    var rows = MARKETS.map(function (m) { var st = status(m); return { m: m, st: st, r: st.r }; });
    var has = rows.filter(function (x) { return x.r.n > 0; }).sort(function (a, b) { return b.r.n - a.r.n; }), none = rows.filter(function (x) { return !x.r.n; });
    bd.innerHTML = '<div class="h" style="margin-top:6px">Results<span class="tag">' + (SHARED ? 'everyone\'s picks' : 'this device only') + '</span></div>' +
      '<div class="note" style="text-align:left;padding:0 2px 10px;font-size:13px">Bar = share won. Tick = what the prices needed. Past the tick is profit. Close = price when picked vs just before kickoff.</div>' +
      '<div class="list">' + has.map(function (x) {
        var r = x.r, won = r.w / r.n, need = r.need / r.n, d = won - need, newm = r.n < 30;
        var col = newm ? C.mute : d >= 0.01 ? C.f : d > -0.01 ? C.t : C.bad, tag = newm ? 'New' : d >= 0.01 ? 'Ahead' : d > -0.01 ? 'Even' : 'Behind';
        return '<div class="rec"><div class="l"><span class="nm">' + esc(x.m.name) + '</span><span class="k">' + r.w + '/' + r.n + '</span><b>' + (100 * won).toFixed(1) + '%</b>' +
          '<span class="s" style="color:' + col + '">' + tag + '</span></div>' +
          '<div class="mt" aria-hidden="true"><i style="width:' + (100 * won).toFixed(1) + '%;background:' + col + '"></i><b style="left:' + Math.min(99, 100 * need).toFixed(1) + '%"></b></div>' +
          '<div class="k">Needed ' + (100 * need).toFixed(1) + '%' + (r.nc >= 10 ? ' · Close ' + (r.clv >= 0 ? '+' : '−') + Math.abs(100 * r.clv).toFixed(1) + '%' : '') + (x.st.label === 'Testing' ? ' · <span style="color:' + C.b + '">Testing: not in Today</span>' : '') + '</div></div>';
      }).join('') + '</div>' +
      (none.length ? '<div class="note" style="text-align:left;padding:12px 2px;font-size:13px">No results yet: ' + none.map(function (x) { return esc(x.m.name); }).join(', ') + '.</div>' : '') +
      '<button class="big alt" id="ol-copy">Copy record for Claude</button><div class="note" id="ol-copied" style="padding:8px"></div>';
    $('ol-copy').onclick = function () {
      var all = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(drawiq_|xo_)/.test(k) && !/(_tl_|_state_|_days_|_team_v)/.test(k)) all[k] = localStorage.getItem(k); }
      var text = JSON.stringify({ app: 'OddLab', copied: new Date().toISOString(), data: all });
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { $('ol-copied').textContent = 'Copied. Paste it into the chat.'; }, function () { $('ol-copied').textContent = 'Copy blocked by the browser.'; });
    };
  }

  var STAKE_KEY = 'xo_stake_v1';
  function stakeGet() { var v = +load(STAKE_KEY).v; return v > 0 ? v : 100; }
  function openSlip() {
    var sh = $('ol-sheet'), legs = slipGet(), stake = stakeGet();
    sh.style.display = 'flex'; $('ol-bar').style.display = 'none';
    var below = legs.filter(function (x) { return valueOf(x) < VALUE_MIN - 1e-9; }).length;
    sh.innerHTML = '<div class="hd"><button class="ic" id="ol-back" aria-label="Back">‹</button><div class="logo" style="font-size:24px">Slip</div>' + (legs.length ? '<button class="ic" id="ol-clear" style="color:' + C.bad + '">Clear</button>' : '') + '</div>' +
      '<div class="bd" style="padding-bottom:30px">' + (legs.length ? '<div style="background:' + C.card + ';border-radius:16px;padding:0 12px">' + legs.map(function (x, i) {
        return '<div class="row"' + (i === legs.length - 1 ? ' style="border-bottom:0"' : '') + '><span style="width:8px;height:8px;border-radius:50%;flex:none;background:' + SPORT_COLOR[x.sport] + '"></span><div style="flex:1;min-width:0"><div style="font-size:12px;color:' + C.mute + '">' + whenOf(x.t) + ' · ' + esc(x.match) + '</div>' +
          '<div style="font-weight:600">' + esc(x.pick) + '</div></div><div style="text-align:right"><b>' + x.price.toFixed(2) + '</b><div style="font-size:12px;color:' + C.mute + '">' + pct(x.p) + '</div></div>' +
          '<button class="x" data-i="' + i + '" aria-label="Remove ' + esc(x.match) + '">✕</button></div>';
      }).join('') + '</div>' +
        '<label for="ol-stake" style="display:block;margin-top:14px;font-size:13px;font-weight:600;color:' + C.mute + '">Stake (₦)</label>' +
        '<div class="stake" style="margin-top:6px"><input id="ol-stake" type="number" inputmode="numeric" min="1" step="50" value="' + stake + '"><button data-st="100">₦100</button><button data-st="1000">₦1k</button></div>' +
        '<div class="sum"><div><b>' + oddsOf(legs).toFixed(2) + '</b><span>Total odds</span></div><div><b id="ol-pays">' + naira(stake * oddsOf(legs)) + '</b><span>Pays if all win</span></div>' +
        '<div><b>' + chanceText(chanceOf(legs)) + '</b><span>Chance all win</span></div><div><b style="color:' + (backOf(legs) >= 1 ? C.f : C.fg) + '">' + naira(100 * backOf(legs)) + '</b><span>Back per ₦100, average</span></div></div>' +
        (below ? '<div class="warn">' + below + (below === 1 ? ' leg is' : ' legs are') + ' priced below OddLab\'s fair price, so they lower the average return.</div>' : '') +
        '<button class="big" id="ol-book">Get booking code</button><div id="ol-code"></div>' : '<div class="note">Your slip is empty. Tap + on any pick to add it.</div>') + '</div>';
    $('ol-back').onclick = function () { sh.style.display = 'none'; refreshSlip(); };
    if (!legs.length) return;
    var clearArmed = false;
    $('ol-clear').onclick = function () {   // two taps, so one slip of the thumb doesn't wipe the slip
      if (!clearArmed) { clearArmed = true; this.textContent = 'Tap again'; var b = this; setTimeout(function () { clearArmed = false; if (b.isConnected) b.textContent = 'Clear'; }, 3000); return; }
      slipSet([]); openSlip();
    };
    function setStake(v) { v = Math.max(1, Math.round(+v || 0)); save(STAKE_KEY, { v: v }); $('ol-pays').textContent = naira(v * oddsOf(slipGet())); return v; }
    $('ol-stake').oninput = function () { if (+this.value > 0) setStake(this.value); };
    Array.prototype.forEach.call(sh.querySelectorAll('[data-st]'), function (b) { b.onclick = function () { $('ol-stake').value = setStake(b.getAttribute('data-st')); }; });
    Array.prototype.forEach.call(sh.querySelectorAll('.x'), function (b) { b.onclick = function () { var l = slipGet(); l.splice(+b.getAttribute('data-i'), 1); slipSet(l); openSlip(); }; });
    $('ol-book').onclick = function () {
      var out = $('ol-code'), now = slipGet(), btn = this;
      if (now.length < legs.length) { openSlip(); return; }   // a game started while the slip was open: show the slip again without it
      btn.disabled = true; out.innerHTML = '<div class="note" style="padding:10px">Creating code…</div>';
      book(now).then(function (code) {
        btn.disabled = false;
        out.innerHTML = '<div class="code" aria-label="Booking code">' + esc(code) + '</div><button class="big" id="ol-load">Load into betslip</button><button class="big alt" id="ol-cp">Copy code</button>';
        $('ol-load').onclick = function () { location.href = location.origin + '/ng/?shareCode=' + encodeURIComponent(code) + '&c=ng'; };
        $('ol-cp').onclick = function () { var b = this; (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Copy blocked: write ' + code; }); };
      }, function (e) { btn.disabled = false; out.innerHTML = '<div class="warn">Could not create a code: ' + esc(e.message) + '. Check the legs are still open and try again.</div>'; });
    };
  }

  show('today');
  SYNC.then(migrate).then(settleShared);
})();
