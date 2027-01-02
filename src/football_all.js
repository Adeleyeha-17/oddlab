
  // ---- Every football market, every league ----
  // Goal markets: expected goals for each side fitted to SportyBet's 1X2 and over/under 2.5 (margins removed), split 45% / 55% between the halves,
  // Dixon-Coles low-score tweak on the full-time score. Every outcome is a rule on the match (halves, full time, the order of goals), and the same
  // rule prices it before kickoff and settles it after. Order-of-goal markets are priced by simulating 3,000 matches. Corners, cards and shots use
  // SportyBet's own chance (margin removed). Every outcome then learns from everyone's results for that market and outcome.
  var FA_HALF = 0.45, FA_RHO = -0.04, FA_G = 7;
  var FA_NOT = /(women|u\d\d|youth|trophy|amateur|friendl|simulated|srl|virtual|esoccer|outright|reserve|club friendly)/i;
  // Match picks (27 Dec 2026, the user's call): the top 10 leagues only (UEFA ranking: England, Spain, Italy, Germany, France, Netherlands, Portugal,
  // Belgium, Turkey, Czechia) plus the Champions League, Europa League and Conference League, where those clubs also play.
  var FA_TOP = { 'sr:tournament:17': 'England · Premier League', 'sr:tournament:8': 'Spain · LaLiga', 'sr:tournament:23': 'Italy · Serie A', 'sr:tournament:35': 'Germany · Bundesliga',
    'sr:tournament:34': 'France · Ligue 1', 'sr:tournament:37': 'Netherlands · Eredivisie', 'sr:tournament:238': 'Portugal · Liga Portugal', 'sr:tournament:38': 'Belgium · Pro League',
    'sr:tournament:52': 'Turkey · Super Lig', 'sr:tournament:172': 'Czechia · 1. Liga', 'sr:tournament:7': 'UEFA Champions League', 'sr:tournament:679': 'UEFA Europa League',
    'sr:tournament:34480': 'UEFA Conference League' };
  // and those 10 countries' domestic cups and super cups, found by name each run (FA Cup, EFL Cup, Copa del Rey, Supercopa, Coppa Italia, DFB Pokal,
  // Coupe de France, KNVB beker, Beker van Belgie, Czech Cup on 27 Dec 2026; Taca de Portugal and the Turkish cup when SportyBet lists them)
  var FA_CUP_LAND = /^(england|spain|italy|germany|france|netherlands|portugal|belgium|turkiye|turkey|czechia|czech republic)$/i;
  var FA_CUP_NAME = /(\bcup\b|copa|coppa|pokal|coupe|beker|ta[cç]a|kupa|supercopa|supercoppa|super ?cup|supercup|shield|troph[eé]e des champions)/i, FA_CUP_NOT = /(trophy|women|u\d\d|youth|serie c|amateur|reserve|regional)/i;
  function faCup(t) { return t && FA_CUP_LAND.test(String(t.cat || '').trim()) && FA_CUP_NAME.test(t.name) && !FA_CUP_NOT.test(t.name) && !FA_NOT.test(t.name); }
  var FA_MAX = 150, FA_PRICE_MAX = 2.6, FA_HOURS = 48;   // 48 h: a Saturday-morning open covers Sunday's games

  // ---- 10-odds slips (27 Dec 2026, the user's plan): one from the top 10 leagues' Saturday and Sunday games, one from the Champions,
  // Europa and Conference League games when there are any. Each game offers its most efficient leg: the option that gives up the least
  // chance for the odds it adds (lowest ln(1/chance) / ln(price)), goal markets only, chance 60%+, price 1.15-2.20. Games join best first
  // until the slip reaches 10 odds; one leg per game. The chance all legs win is about (return per unit) / 10.
  var TEN_TARGET = 10, TEN_MAX = 13, TEN_UEFA = { 'sr:tournament:7': 1, 'sr:tournament:679': 1, 'sr:tournament:34480': 1 };
  var TEN_LEAGUE = { 'sr:tournament:17': 1, 'sr:tournament:8': 1, 'sr:tournament:23': 1, 'sr:tournament:35': 1, 'sr:tournament:34': 1, 'sr:tournament:37': 1, 'sr:tournament:238': 1, 'sr:tournament:38': 1, 'sr:tournament:52': 1, 'sr:tournament:172': 1 };
  // "The safest 10 odds" (27 Dec 2026, the user's call): of every way to reach 10-13 total odds with at most one leg per game,
  // take the one whose legs all winning is likeliest. Each game offers its 4 most efficient legs; an exact search over all games picks the set.
  var TEN_PER = 4, TEN_LEGS = 12;
  function tenLegs(x) {   // the game's most efficient legs, best first
    var e = x.e, all = [];
    x.c.cands.forEach(function (c) {
      if ((c.g !== 'G' && c.g !== 'H') || c.p < 0.6 || c.price < 1.15 || c.price > 2.2 || c.push > 0.15) return;
      all.push({ r: Math.log(1 / c.p) / Math.log(c.price), c: c });
    });
    all.sort(function (a, b) { return a.r - b.r || b.c.p - a.c.p; });
    var seen = {}, out = [];
    all.forEach(function (z) { var c = z.c, k = c.price.toFixed(2); if (out.length >= TEN_PER || seen[k]) return; seen[k] = 1;
      out.push({ r: z.r, key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: '10 odds', t: e.estimateStartTime, lg: x.comp,
        match: e.homeTeamName + ' v ' + e.awayTeamName, pick: String(c.label).replace(/^Home\b/, e.homeTeamName).replace(/^Away\b/, e.awayTeamName), p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } }); });
    return out;
  }
  function tenBuild(name, games) {
    var opts = games.map(tenLegs).filter(function (l) { return l.length; });
    if (!opts.length) return null;
    var LO = Math.log(TEN_TARGET), HI = Math.log(TEN_MAX), STEP = 0.001;
    // states keyed by total log-odds bucket: {o: log odds, q: log chance, legs}
    var S = { '0': { o: 0, q: 0, n: 0, legs: [] } }, best = null;
    opts.forEach(function (legs) {
      var nx = {};
      Object.keys(S).forEach(function (k) {
        var s = S[k];
        var put = function (t) { var kk = Math.round(t.o / STEP); if (!nx[kk] || t.q > nx[kk].q) nx[kk] = t; };
        put(s);
        if (s.n >= TEN_LEGS || s.o >= LO) return;
        legs.forEach(function (l) { var o = s.o + Math.log(l.price); if (o > HI + 1e-9) return; put({ o: o, q: s.q + Math.log(l.p), n: s.n + 1, legs: s.legs.concat([l]) }); });
      });
      S = nx;
    });
    Object.keys(S).forEach(function (k) { var s = S[k]; if (s.o >= LO - 1e-9 && s.o <= HI + 1e-9 && (!best || s.q > best.q)) best = s; });
    var legs;
    if (best) legs = best.legs.slice();
    else {   // not enough games to reach 10: take every game's safest leg
      legs = opts.map(function (l) { return l.reduce(function (a, b) { return b.p > a.p ? b : a; }); });
    }
    var odds = legs.reduce(function (t, l) { return t * l.price; }, 1);
    legs.sort(function (a, b) { return a.t - b.t; });
    return { name: name, legs: legs, odds: odds, short: odds < TEN_TARGET };
  }
  function faTen(ms) {
    var dow = function (t) { return new Date(t).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short' }); };
    var wk = ms.filter(function (x) { var d = dow(x.e.estimateStartTime); return TEN_LEAGUE[x.e._t.id] && (d === 'Sat' || d === 'Sun'); });
    var eu = ms.filter(function (x) { return TEN_UEFA[x.e._t.id]; });
    return [tenBuild('Weekend · top 10 leagues', wk), tenBuild('UEFA nights', eu)].filter(Boolean);
  }
  var FA_IDS = '1,8,9,10,11,12,13,14,15,16,18,19,20,21,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,62,63,64,65,66,68,69,70,71,74,75,76,77,78,79,81,83,84,85,86,87,88,90,91,92,93,94,95,96,97,98,' +
    '139,162,166,172,184,540,541,542,543,544,545,546,547,548,549,550,552,553,818,854,855,856,857,858,859,860,861,862,863,864,865,1179,1601,' +
    '60010,60011,60012,60020,60021,60022,60100,60110,60200,60300,60301,60302,60303,60304,60305,60306,60307,60308,800833,900027,900036,900037,900038,900041,900042,900043,900052,900300,900301,900304,900305,900318,900320,900393,900394,900546,900547,900552,900553,900984';
  // which chip each market shows under: G full-time goals, H halves, K corners, Y cards, S shots
  var FA_HALVES = { 47: 1, 48: 1, 49: 1, 50: 1, 51: 1, 52: 1, 53: 1, 54: 1, 55: 1, 56: 1, 57: 1, 58: 1, 59: 1, 540: 1, 541: 1, 542: 1, 543: 1, 544: 1, 545: 1, 552: 1, 553: 1, 818: 1, 900027: 1, 900036: 1, 900037: 1, 900038: 1, 900042: 1, 900043: 1, 900052: 1, 900984: 1, 1179: 1 };
  function faGroup(m) {
    m = +m;
    if (m === 162 || m === 166 || m === 172 || m === 900300 || m === 900301) return 'K';
    if (m === 139 || m === 900304 || m === 900305) return 'Y';
    if (m >= 900318 && m !== 900984 && m !== 900027 && !(m >= 900036 && m <= 900052)) return 'S';
    if (FA_HALVES[m] || (m >= 60 && m <= 98)) return 'H';
    return 'G';
  }

  // ---- outcome rules. S = {H: [home, away] 90 min, A: 1st half, B: 2nd half, seq: [1|2 ...] goals in order, st: {corners, shots, sot, book: [h, a]}}
  function faNum(spec, k) { var m = new RegExp('(?:^|\\|)' + k + '=([^|]+)').exec(spec || ''); return m ? m[1] : null; }
  function faRes(x) { return x[0] > x[1] ? '1' : x[0] < x[1] ? '2' : 'X'; }
  var FA_SIDE = { home: '1', draw: 'X', away: '2' };
  function faDc(d) { d = d.toLowerCase(); return d.indexOf('home or draw') === 0 || d.indexOf('home/draw') === 0 ? '1X' : d.indexOf('home or away') === 0 || d.indexOf('home/away') === 0 ? '12' : d.indexOf('draw or away') === 0 || d.indexOf('draw/away') === 0 ? 'X2' : null; }
  function faInDc(dc, r) { return dc.indexOf(r) >= 0; }
  function faOU(d, v) { var m = /^(over|under)\s+([\d.]+)/i.exec(d); if (!m) return null; var l = +m[2]; return v === l ? 'P' : ((v > l) === /over/i.test(m[1])) ? 'W' : 'L'; }
  function faYN(d) { return /^yes$/i.test(d) ? true : /^no$/i.test(d) ? false : null; }
  function faRange(d, v) {   // "1-3", "7+", "2", "No goal"
    if (/^no goal$/i.test(d)) return v === 0; var m = /^(\d+)(?:-(\d+))?(\+)?$/.exec(d.replace(/\s/g, '')); if (!m) return null;
    var lo = +m[1], hi = m[2] ? +m[2] : m[3] ? 99 : lo; if (m[2] && m[3]) hi = 99; return v >= lo && v <= hi;
  }
  function faWL(b) { return b == null ? null : b ? 'W' : 'L'; }
  function faLead(seq, who, n) { var d = 0, best = 0; seq.forEach(function (g) { d += g === 1 ? 1 : -1; best = Math.max(best, who === 1 ? d : -d); }); return best >= n; }
  function faRun(seq, who, n) { var run = 0, last = 0, ok = false; seq.forEach(function (g) { run = g === last ? run + 1 : 1; last = g; if (run >= n && (!who || g === who)) ok = true; }); return ok; }
  // returns {f: function(S) -> 'W'|'L'|'P'|null, seq, stat} or null when OddLab does not handle the outcome
  function faRule(mid, spec, desc) {
    var m = +mid, d = String(desc || '').trim(), dl = d.toLowerCase(), L = parseFloat(faNum(spec, 'total'));
    var part = function (S) { return m >= 60 && m <= 81 ? S.A : m >= 83 && m <= 98 ? S.B : S.H; };
    var r = function (f, o) { o = o || {}; o.f = f; return o; };
    if (m === 1 || m === 60 || m === 83) { var s = FA_SIDE[dl]; return s ? r(function (S) { return faWL(faRes(part(S)) === s); }) : null; }
    if (m === 1179) { var s2 = FA_SIDE[dl]; return s2 ? r(function (S) { return faWL(faRes(S.A) === s2 || faRes(S.H) === s2); }) : null; }
    if (m === 10 || m === 63 || m === 85) { var dc = faDc(d); return dc ? r(function (S) { return faWL(faInDc(dc, faRes(part(S)))); }) : null; }
    if (m === 11 || m === 64 || m === 86) { var s3 = FA_SIDE[dl]; return s3 ? r(function (S) { var x = faRes(part(S)); return x === 'X' ? 'P' : faWL(x === s3); }) : null; }
    if (m === 12 || m === 13) { var s4 = FA_SIDE[dl], nb = m === 12 ? '1' : '2'; return s4 ? r(function (S) { var x = faRes(S.H); return x === nb ? 'P' : faWL(x === s4); }) : null; }
    if (m === 14 || m === 65 || m === 87) {
      var hc = /(\d+):(\d+)/.exec(faNum(spec, 'hcp') || ''), hm0 = /^(home|draw|away)/i.exec(d), s5 = hm0 ? FA_SIDE[hm0[1].toLowerCase()] : null;
      return hc && s5 ? r(function (S) { var x = part(S); return faWL(faRes([x[0] + +hc[1], x[1] + +hc[2]]) === s5); }) : null;
    }
    if (m === 16 || m === 66 || m === 88) {
      var h = parseFloat(faNum(spec, 'hcp')), home = /^home/i.test(d);
      if (isNaN(h) || Math.abs(h * 2 - Math.round(h * 2)) > 1e-9) return null;   // quarter lines left out
      return r(function (S) { var x = part(S), diff = x[0] - x[1] + h; if (diff === 0) return 'P'; return faWL((diff > 0) === home); });
    }
    if (m === 15) {
      var wm = /^(home|away) by (\d)(\+)?$/i.exec(d);
      if (/^draw$/i.test(d)) return r(function (S) { return faWL(S.H[0] === S.H[1]); });
      return wm ? r(function (S) { var g = wm[1].toLowerCase() === 'home' ? S.H[0] - S.H[1] : S.H[1] - S.H[0]; return faWL(wm[3] ? g >= +wm[2] : g === +wm[2]); }) : null;
    }
    if ([18, 19, 20, 68, 69, 70, 90, 91, 92].indexOf(m) >= 0) {
      var who = [19, 69, 91].indexOf(m) >= 0 ? 0 : [20, 70, 92].indexOf(m) >= 0 ? 1 : -1;
      return /^(over|under)/i.test(d) ? r(function (S) { var x = part(S); return faOU(d, who < 0 ? x[0] + x[1] : x[who]); }) : null;
    }
    if ([21, 23, 24, 71, 93, 25, 548, 549, 550, 552, 553].indexOf(m) >= 0) {
      var tg = function (S) { var x = m === 552 ? S.A : m === 553 ? S.B : part(S); return m === 23 || m === 549 ? x[0] : m === 24 || m === 550 ? x[1] : x[0] + x[1]; };
      return faRange(d, 0) == null ? null : r(function (S) { return faWL(faRange(d, tg(S))); });
    }
    if (m === 26 || m === 74 || m === 94 || m === 27 || m === 28) {
      var odd = /^odd$/i.test(d); if (!odd && !/^even$/i.test(d)) return null;
      return r(function (S) { var x = part(S), v = m === 27 ? x[0] : m === 28 ? x[1] : x[0] + x[1]; return faWL((v % 2 === 1) === odd); });
    }
    if (m === 29 || m === 75 || m === 95) { var yn = faYN(d); return yn == null ? null : r(function (S) { var x = part(S); return faWL((x[0] > 0 && x[1] > 0) === yn); }); }
    if (m === 30) {
      var t = { 'none': [0, 0], 'only home': [1, 0], 'only away': [0, 1], 'both teams': [1, 1] }[dl];
      return t ? r(function (S) { return faWL((S.H[0] > 0 ? 1 : 0) === t[0] && (S.H[1] > 0 ? 1 : 0) === t[1]); }) : null;
    }
    if ([31, 32, 76, 77, 96, 97].indexOf(m) >= 0) { var y1 = faYN(d), hm = [31, 76, 96].indexOf(m) >= 0; return y1 == null ? null : r(function (S) { var x = part(S); return faWL(((hm ? x[1] : x[0]) === 0) === y1); }); }
    if ([33, 34, 900036, 900037, 900038, 900052].indexOf(m) >= 0) {
      var y2 = faYN(d), hm2 = m === 33 || m === 900036 || m === 900038, pp = m === 900036 || m === 900037 ? 'A' : m === 900038 || m === 900052 ? 'B' : 'H';
      return y2 == null ? null : r(function (S) { var x = S[pp]; return faWL((hm2 ? x[1] === 0 && x[0] > 0 : x[0] === 0 && x[1] > 0) === y2); });
    }
    if ([35, 78, 543, 36, 37, 79, 544].indexOf(m) >= 0) {
      var c = /^(home|draw|away|over\s+[\d.]+|under\s+[\d.]+)\s*&\s*(yes|no|over\s+[\d.]+|under\s+[\d.]+)$/i.exec(d); if (!c) return null;
      var pp2 = m === 78 || m === 79 ? 'A' : m === 543 || m === 544 ? 'B' : 'H';
      var one = function (k, x) { k = k.toLowerCase(); if (FA_SIDE[k]) return faRes(x) === FA_SIDE[k]; if (k === 'yes' || k === 'no') return (x[0] > 0 && x[1] > 0) === (k === 'yes'); return faOU(k, x[0] + x[1]) === 'W'; };
      return r(function (S) { var x = S[pp2]; return faWL(one(c[1], x) && one(c[2], x)); });
    }
    if ([540, 541, 542, 545, 546, 547, 900042, 900043].indexOf(m) >= 0) {
      var c2 = /^(home\/draw|home\/away|draw\/away)\s*&\s*(yes|no|over\s+[\d.]+|under\s+[\d.]+)$/i.exec(d); if (!c2) return null;
      var dc2 = faDc(c2[1]), k2 = c2[2].toLowerCase();
      var dcp = m === 542 || m === 900042 ? 'A' : m === 545 || m === 900043 ? 'B' : 'H', kp = m === 540 || m === 542 || m === 900042 ? 'A' : m === 541 || m === 545 || m === 900043 ? 'B' : 'H';
      return r(function (S) { var x = S[kp], ok = k2 === 'yes' || k2 === 'no' ? (x[0] > 0 && x[1] > 0) === (k2 === 'yes') : faOU(k2, x[0] + x[1]) === 'W'; return faWL(faInDc(dc2, faRes(S[dcp])) && ok); });
    }
    if (m === 45 || m === 81 || m === 98) { var cs = /^(\d+):(\d+)$/.exec(d); return cs ? r(function (S) { var x = part(S); return faWL(x[0] === +cs[1] && x[1] === +cs[2]); }) : null; }
    if (m === 47 || m === 818) {
      var hf = /^(home|draw|away)\/(home|draw|away)(?:\s*&\s*(over|under)\s+([\d.]+))?$/i.exec(d); if (!hf) return null;
      return r(function (S) { var ok = faRes(S.A) === FA_SIDE[hf[1].toLowerCase()] && faRes(S.H) === FA_SIDE[hf[2].toLowerCase()]; if (hf[3]) ok = ok && faOU(hf[3] + ' ' + hf[4], S.H[0] + S.H[1]) === 'W'; return faWL(ok); });
    }
    if (m === 48 || m === 49 || m === 50 || m === 51) {
      var y3 = faYN(d), w = m === 48 || m === 50 ? 0 : 1, both = m <= 49; if (y3 == null) return null;
      return r(function (S) { var a = S.A[w] > S.A[1 - w], b = S.B[w] > S.B[1 - w]; return faWL((both ? a && b : a || b) === y3); });
    }
    if (m === 52 || m === 53 || m === 54) {
      var hs = /^1st half$/i.test(d) ? 1 : /^2nd half$/i.test(d) ? 2 : /^equal$/i.test(d) ? 0 : -1; if (hs < 0) return null;
      return r(function (S) { var a = m === 52 ? S.A[0] + S.A[1] : m === 53 ? S.A[0] : S.A[1], b = m === 52 ? S.B[0] + S.B[1] : m === 53 ? S.B[0] : S.B[1]; return faWL((a > b ? 1 : b > a ? 2 : 0) === hs); });
    }
    if (m === 55) {
      var g2 = /^(yes|no)\/(yes|no)$/i.exec(d); if (!g2) return null;
      return r(function (S) { return faWL(((S.A[0] > 0 && S.A[1] > 0) === /yes/i.test(g2[1])) && ((S.B[0] > 0 && S.B[1] > 0) === /yes/i.test(g2[2]))); });
    }
    if (m === 56 || m === 57) { var y4 = faYN(d), w2 = m === 56 ? 0 : 1; return y4 == null ? null : r(function (S) { return faWL((S.A[w2] > 0 && S.B[w2] > 0) === y4); }); }
    if (m === 58 || m === 59) {
      var y5 = faYN(d), l2 = isNaN(L) ? 1.5 : L; if (y5 == null) return null;
      return r(function (S) { var a = S.A[0] + S.A[1], b = S.B[0] + S.B[1]; return faWL((m === 58 ? a > l2 && b > l2 : a < l2 && b < l2) === y5); });
    }
    if (m === 900984) { var y6 = faYN(d); return y6 == null ? null : r(function (S) { return faWL((S.A[0] + S.A[1] > 0 && S.B[0] + S.B[1] > 0) === y6); }); }
    if (m === 900027) { var y7 = /^(yes|39)$/i.test(d) ? true : /^(no|40)$/i.test(d) ? false : null; return y7 == null ? null : r(function (S) { return faWL((S.A[0] > 0 && S.A[1] > 0 && S.B[0] > 0 && S.B[1] > 0) === y7); }); }
    if (m === 900041) { var y8 = faYN(d); return y8 == null ? null : r(function (S) { return faWL((S.H[0] !== S.H[1] && S.H[0] > 0 && S.H[1] > 0) === y8); }); }
    if (m >= 854 && m <= 865) {
      var y9 = faYN(d); if (y9 == null) return null;
      var side = ['1', '1', 'X', 'X', '2', '2', '1', 'X', '2', '1', 'X', '2'][m - 854], l3 = isNaN(L) ? 2.5 : L;
      return r(function (S) {
        var x = S.H, alt = m <= 859 ? ((m - 854) % 2 === 0 ? x[0] + x[1] > l3 : x[0] + x[1] < l3) : m <= 862 ? x[0] > 0 && x[1] > 0 : x[0] === 0 || x[1] === 0;
        return faWL((faRes(x) === side || alt) === y9);
      });
    }
    if (m === 800833) { var y10 = faYN(d); return y10 == null ? null : r(function (S) { return faWL(((S.H[0] > 0 && S.H[1] > 0) || S.H[0] + S.H[1] > 2.5) === y10); }); }
    // the order of goals
    if (m === 8 || m === 9 || m === 62 || m === 84) {
      var fs = /^home$/i.test(d) ? 1 : /^away$/i.test(d) ? 2 : /^none$/i.test(d) ? 0 : -1; if (fs < 0 || (m === 8 && faNum(spec, 'goalnr') !== '1') || (m === 62 && faNum(spec, 'goalnr') !== '1') || (m === 84 && faNum(spec, 'goalnr') !== '1')) return null;
      return r(function (S) { var q = m === 62 ? S.seq.slice(0, S.A[0] + S.A[1]) : m === 84 ? S.seq.slice(S.A[0] + S.A[1]) : S.seq; var g = q.length ? (m === 9 ? q[q.length - 1] : q[0]) : 0; return faWL(g === fs); }, { seq: true });
    }
    if (m === 184) {
      var fg = /^(home|away) goal & (home|draw|away)$/i.exec(d);
      if (/^no goal$/i.test(d)) return r(function (S) { return faWL(S.H[0] + S.H[1] === 0); }, { seq: true });
      return fg ? r(function (S) { return faWL(S.seq[0] === (/home/i.test(fg[1]) ? 1 : 2) && faRes(S.H) === FA_SIDE[fg[2].toLowerCase()]); }, { seq: true }) : null;
    }
    if (m === 60100 || m === 60200 || m === 1601) {
      var up = m === 60200 ? 1 : 2, s6 = FA_SIDE[dl]; if (!s6) return null;
      return r(function (S) { if (s6 === 'X') return faWL(faRes(S.H) === 'X'); var who = s6 === '1' ? 1 : 2; return faWL(faLead(S.seq, who, up) || faRes(S.H) === s6); }, { seq: true });
    }
    if (m === 60110) {
      var dc3 = faDc(d); if (!dc3) return null;
      return r(function (S) { var x = faRes(S.H); return faWL(faInDc(dc3, x) || (dc3.indexOf('1') >= 0 && faLead(S.seq, 1, 1)) || (dc3.indexOf('2') >= 0 && faLead(S.seq, 2, 1))); }, { seq: true });
    }
    if (m >= 60010 && m <= 60022) {
      var y11 = faYN(d), n = m >= 60020 ? 3 : 2, w3 = m % 10 === 1 ? 1 : m % 10 === 2 ? 2 : 0; if (y11 == null) return null;
      return r(function (S) { return faWL(faRun(S.seq, w3, n) === y11); }, { seq: true });
    }
    if (m >= 60300 && m <= 60308) {
      var y12 = faYN(d), k3 = (m - 60300) % 3 + 1, w4 = m <= 60302 ? 0 : m <= 60305 ? 1 : 2; if (y12 == null) return null;
      return r(function (S) { return faWL((w4 === 0 ? faLead(S.seq, 1, k3) || faLead(S.seq, 2, k3) : faLead(S.seq, w4, k3)) === y12); }, { seq: true });
    }
    // match stats: SportyBet's own chance before kickoff, Sportradar's numbers after
    var stat = { 166: ['corners', -1], 900300: ['corners', 0], 900301: ['corners', 1], 139: ['book', -1], 900304: ['book', 0], 900305: ['book', 1], 900393: ['sot', -1], 900546: ['sot', 0], 900547: ['sot', 1],
      900394: ['shots', -1], 900552: ['shots', 0], 900553: ['shots', 1] }[m];
    if (stat) return /^(over|under)/i.test(d) ? r(function (S) { var v = S.st && S.st[stat[0]]; if (!v) return null; return faOU(d, stat[1] < 0 ? v[0] + v[1] : v[stat[1]]); }, { stat: true }) : null;
    if (m === 162 || m === 900318 || m === 900320) {
      var s7 = FA_SIDE[dl], k4 = m === 162 ? 'corners' : m === 900318 ? 'sot' : 'shots'; if (!s7) return null;
      return r(function (S) { var v = S.st && S.st[k4]; return v ? faWL(faRes(v) === s7) : null; }, { stat: true });
    }
    if (m === 172) { var odd2 = /^odd$/i.test(d); return /^(odd|even)$/i.test(d) ? r(function (S) { var v = S.st && S.st.corners; return v ? faWL(((v[0] + v[1]) % 2 === 1) === odd2) : null; }, { stat: true }) : null; }
    return null;
  }

  // ---- pricing ----
  function faPois(l) { var p = [Math.exp(-l)]; for (var k = 1; k < FA_G; k++) p.push(p[k - 1] * l / k); return p; }
  function faStates(L) {   // L = [home 1st half, away 1st half, home 2nd half, away 2nd half] expected goals; every half-by-half score with its chance
    var lh = L[0] + L[2], la = L[1] + L[3], a1 = faPois(L[0]), b1 = faPois(L[1]), a2 = faPois(L[2]), b2 = faPois(L[3]), out = [], tot = 0;
    for (var i = 0; i < FA_G; i++) for (var j = 0; j < FA_G; j++) for (var k = 0; k < FA_G; k++) for (var l = 0; l < FA_G; l++) {
      var p = a1[i] * b1[j] * a2[k] * b2[l]; if (p < 2e-7) continue;
      var h = i + k, a = j + l, t = h === 0 && a === 0 ? 1 - lh * la * FA_RHO : h === 0 && a === 1 ? 1 + lh * FA_RHO : h === 1 && a === 0 ? 1 + la * FA_RHO : h === 1 && a === 1 ? 1 - FA_RHO : 1;
      p *= t; tot += p; out.push({ A: [i, j], B: [k, l], H: [h, a], p: p });
    }
    out.forEach(function (s) { s.p /= tot; });
    return out;
  }
  // Goal-order markets (2 in a row, leads, first/last goal, win to nil by half...) priced exactly: every half-by-half score with chance 1e-5 or
  // more, and every order of its goals within each half, equally likely given the score (checked on 1,769 matches, see README). Replaces 3,000
  // random matches, whose noise (about 1 point) made some options look like value one run and not the next. Covers 99.8%+ of the chance.
  var FA_ORD = {};
  function faOrders(h, a) {
    var k = h + ':' + a; if (FA_ORD[k]) return FA_ORD[k];
    var out = [];
    (function rec(q, h, a) { if (!h && !a) { out.push(q.slice()); return; } if (h) { q.push(1); rec(q, h - 1, a); q.pop(); } if (a) { q.push(2); rec(q, h, a - 1); q.pop(); } })([], h, a);
    return (FA_ORD[k] = out);
  }
  function faSims(states) {
    var out = [], tot = 0;
    states.forEach(function (s) {
      if (s.p < 1e-5) return;
      var o1 = faOrders(s.A[0], s.A[1]), o2 = faOrders(s.B[0], s.B[1]), w = s.p / (o1.length * o2.length);
      o1.forEach(function (x) { o2.forEach(function (y) { out.push({ A: s.A, B: s.B, H: s.H, seq: x.concat(y), w: w }); tot += w; }); });
    });
    out.forEach(function (o) { o.w /= tot; });
    return out;
  }
  function faPrice(rule, states, sims) {   // [win chance, push chance]
    var w = 0, p = 0;
    if (rule.seq) { sims.forEach(function (s) { var o = rule.f(s); if (o === 'W') w += s.w; else if (o === 'P') p += s.w; }); return [w, p]; }
    states.forEach(function (s) { var o = rule.f(s); if (o === 'W') w += s.p; else if (o === 'P') p += s.p; });
    return [w, p];
  }
  function faFit(ph, pa, po) {   // expected goals that match the 1X2 and over 2.5 chances (Nelder-Mead on the log)
    function g(lh, la) { var A = faPois(lh), B = faPois(la), H = 0, Aw = 0, O = 0, s = 0, i, j; for (i = 0; i < FA_G + 3; i++) for (j = 0; j < FA_G + 3; j++) {
      var p = Math.exp(-lh) * Math.pow(lh, i) / fact(i) * Math.exp(-la) * Math.pow(la, j) / fact(j), t = i === 0 && j === 0 ? 1 - lh * la * FA_RHO : i === 0 && j === 1 ? 1 + lh * FA_RHO : i === 1 && j === 0 ? 1 + la * FA_RHO : i === 1 && j === 1 ? 1 - FA_RHO : 1;
      p *= t; s += p; if (i > j) H += p; if (i < j) Aw += p; if (i + j > 2) O += p; } return [H / s, Aw / s, O / s]; }
    function loss(v) { var q = g(Math.exp(v[0]), Math.exp(v[1])); return Math.pow(q[0] - ph, 2) + Math.pow(q[1] - pa, 2) + Math.pow(q[2] - po, 2); }
    var P = [[0.3, 0.1], [0.6, 0.1], [0.3, 0.4]].map(function (v) { return { v: v, f: loss(v) }; });
    for (var it = 0; it < 100; it++) {
      P.sort(function (a, b) { return a.f - b.f; }); if (P[2].f - P[0].f < 1e-11) break;
      var c = [(P[0].v[0] + P[1].v[0]) / 2, (P[0].v[1] + P[1].v[1]) / 2], r = [2 * c[0] - P[2].v[0], 2 * c[1] - P[2].v[1]], fr = loss(r);
      if (fr < P[0].f) { var e = [3 * c[0] - 2 * P[2].v[0], 3 * c[1] - 2 * P[2].v[1]], fe = loss(e); P[2] = fe < fr ? { v: e, f: fe } : { v: r, f: fr }; }
      else if (fr < P[1].f) P[2] = { v: r, f: fr };
      else { var k = [(c[0] + P[2].v[0]) / 2, (c[1] + P[2].v[1]) / 2], fk = loss(k); if (fk < P[2].f) P[2] = { v: k, f: fk }; else for (var q = 1; q < 3; q++) { P[q].v = [(P[q].v[0] + P[0].v[0]) / 2, (P[q].v[1] + P[0].v[1]) / 2]; P[q].f = loss(P[q].v); } }
    }
    P.sort(function (a, b) { return a.f - b.f; });
    return [Math.exp(P[0].v[0]), Math.exp(P[0].v[1])];
  }
  var FACT = [1]; function fact(n) { while (FACT.length <= n) FACT.push(FACT[FACT.length - 1] * FACT.length); return FACT[n]; }

  // ---- the two teams: each side's last 10 games from Sportradar (goals for and against in each half, results), newest counting most ----
  // Tested on 51,798 league games 2017-2026 (football-data.co.uk, Bet365 opening prices): moving the price's goals 10%, 20% or 35% towards
  // the last-10 form made every goal market's chances worse (1X2, over/under 1.5-3.5, GG, half-time, team goals), and the top pick per game
  // returned -4.2% with no form against -5.8% at 35%. So form is shown on each card but does not change any chance (FA_W = 0).
  // What does move a chance is each team's own record in the shared results (team learning below).
  var TP_KEY = 'xo_tp_v1', TP = load(TP_KEY), TP_N = 10, TP_MAX = 250, FA_W = 0;
  function tpUids(e) {
    var k = 'm' + srId(e.eventId), c = TP[k];
    if (c) return Promise.resolve(c.u);
    return srGet('match_info/' + srId(e.eventId)).then(function (d) {
      var t = d && d.match && d.match.teams; if (!t || !t.home || !t.away) return null;
      TP[k] = { at: Date.now(), u: [t.home.uid, t.away.uid] }; return TP[k].u;
    });
  }
  function tpTeam(uid) {
    var k = 't' + uid, c = TP[k];
    if (c && c.at > Date.now() - 12 * HOUR) return Promise.resolve(c.p);
    return srGet('stats_team_lastx/' + uid + '/' + TP_N).then(function (d) {
      var ms = ((d && d.matches) || []).filter(function (m) { return m.periods && m.periods.ft && m.periods.p1 && m.teams && m.teams.home && !m.canceled && !m.postponed; }).slice(0, TP_N);
      if (ms.length < 5) return null;
      var p = { n: ms.length, gf: [0, 0], ga: [0, 0], w: 0, d: 0, l: 0, fts: 0, cs: 0 }, wt = 0;
      ms.forEach(function (m, i) {
        var home = m.teams.home.uid === uid, ft = m.periods.ft, h1 = m.periods.p1, f = home ? 'home' : 'away', a = home ? 'away' : 'home', q = Math.pow(0.9, i);
        var f1 = +h1[f], a1 = +h1[a], f2 = +ft[f] - f1, a2 = +ft[a] - a1;
        p.gf[0] += q * f1; p.gf[1] += q * f2; p.ga[0] += q * a1; p.ga[1] += q * a2; wt += q;
        if (+ft[f] > +ft[a]) p.w++; else if (+ft[f] === +ft[a]) p.d++; else p.l++;
        if (+ft[f] === 0) p.fts++; if (+ft[a] === 0) p.cs++;
      });
      p.gf = p.gf.map(function (v) { return v / wt; }); p.ga = p.ga.map(function (v) { return v / wt; });
      TP[k] = { at: Date.now(), p: p }; return p;
    });
  }
  function tpCached(e) {   // both teams' form if it is already in the cache (12 h), else null
    var u = TP['m' + srId(e.eventId)], h = u && TP['t' + u.u[0]], a = u && TP['t' + u.u[1]], fresh = Date.now() - 12 * HOUR;
    return h && a && h.at > fresh && a.at > fresh && h.p && a.p ? { h: h.p, a: a.p } : null;
  }
  function tpLoad(e) { return tpUids(e).then(function (u) { return u ? Promise.all([tpTeam(u[0]), tpTeam(u[1])]) : null; }).then(function (r) { return r && r[0] && r[1] ? { h: r[0], a: r[1] } : null; }, function () { return null; }); }
  function tpSave() { var cut = Date.now() - 3 * DAY; Object.keys(TP).forEach(function (k) { if (TP[k].at < cut) delete TP[k]; }); save(TP_KEY, TP); }
  function tpLine(e, pr) {
    if (!pr) return '';
    var nm = function (s) { return String(s).split(' ').slice(0, 2).join(' '); }, f = function (p) { return 'W' + p.w + ' D' + p.d + ' L' + p.l; };
    return nm(e.homeTeamName) + ' ' + f(pr.h) + ' · ' + nm(e.awayTeamName) + ' ' + f(pr.a);
  }

  function faCands(e, pr) {   // every priced outcome OddLab handles, with its chance
    var mk = (e.markets || []).filter(function (m) { return m.status === 0; });
    var w = mk.filter(function (m) { return m.id === '1'; })[0], ou = mk.filter(function (m) { return m.id === '18' && m.specifier === 'total=2.5'; })[0];
    if (!w || !ou) return null;
    var o1 = outcomes(w), o2 = outcomes(ou); if (!(o1['1'] && o1['2'] && o1['3'] && o2['12'] && o2['13'])) return null;
    var f3 = powerFair([o1['1'], o1['2'], o1['3']]), lam = faFit(f3[0], f3[2], powerFair([o2['12'], o2['13']])[0]);
    // the price's expected goals split by half, moved part of the way (in log terms) towards what the two teams' last 10 games say
    var L = [lam[0] * FA_HALF, lam[1] * FA_HALF, lam[0] * (1 - FA_HALF), lam[1] * (1 - FA_HALF)];
    if (pr && FA_W > 0) {
      var w = FA_W * Math.min(1, Math.min(pr.h.n, pr.a.n) / TP_N), team = [(pr.h.gf[0] + pr.a.ga[0]) / 2, (pr.a.gf[0] + pr.h.ga[0]) / 2, (pr.h.gf[1] + pr.a.ga[1]) / 2, (pr.a.gf[1] + pr.h.ga[1]) / 2];
      L = L.map(function (v, i) { return Math.exp((1 - w) * Math.log(v) + w * Math.log(Math.max(0.05, team[i]))); });
    }
    var states = faStates(L), sims = null, out = [], th = 'tm:' + e.homeTeamName + ':', ta = 'tm:' + e.awayTeamName + ':';
    lam = [L[0] + L[2], L[1] + L[3]];
    mk.forEach(function (m) {
      var priced = (m.outcomes || []).filter(function (o) { return o.isActive !== 0 && +o.odds > 1; }); if (!priced.length) return;
      var fair = priced.length > 1 ? powerFair(priced.map(function (o) { return +o.odds; })) : null;
      priced.forEach(function (o, i) {
        // only options that can be picked or tracked: price 1.20-2.60 (above 2.60 a 50% chance would be 12+ points over the price); same picks, a third of the work
        if (+o.odds < 1.2 || +o.odds > FA_PRICE_MAX) return;
        var rule = faRule(m.id, m.specifier, o.desc); if (!rule) return;
        var q;
        if (rule.stat) { if (!fair) return; q = [fair[i], 0]; }
        else { if (rule.seq && !sims) sims = faSims(states); q = faPrice(rule, states, sims); }
        var key = 'fp:' + m.id + ':' + o.id, kh = th + m.id + ':' + o.id, ka = ta + m.id + ':' + o.id, p0 = q[0];
        var p = Math.max(0.01, Math.min(0.99, p0 + lean(key, 300) + (lean(kh, 40) + lean(ka, 40)) / 2)), price = +o.odds;
        out.push({ mk: m.id, spec: m.specifier || null, oid: o.id, desc: o.desc, label: faLabel(m, o), key: key, keys: [key, kh, ka], p0: p0, p: p, push: q[1], price: price, v: p * price + q[1], g: faGroup(m.id) });
      });
    });
    return { cands: out, lam: lam };
  }
  function faLabel(m, o) {
    var d = String(o.desc || ''), md = String(m.desc || '');
    if (m.id === '1') return d;
    if (m.id === '18') return d + ' goals';
    if (/^(over|under|yes|no|odd|even)\b/i.test(d) || /^\d/.test(d) || m.id === '45') return md + ': ' + d;
    if (m.id === '10') return d;
    return md + ': ' + d;
  }

  var FA_RULES = { T: { groups: 'GHKYS', min: 1.25 }, G: { groups: 'G', min: 1.3 }, H: { groups: 'H', min: 1.3 }, K: { groups: 'K', min: 1.3 }, Y: { groups: 'Y', min: 1.3 }, S: { groups: 'S', min: 1.3 } };
  // A pick must be likely (55%+) and give back close to the best this game offers (within 2 per 100 of its best-value likely option), so the
  // highest-chance option only wins when the bookmaker is not taking a bigger cut on it. Then the likeliest of those.
  // The best value for money: of every option this game offers in the chip's markets (about 150 kinds in football), with a 50%+ chance and value
  // (chance x price + refund >= 1), the one that gives back the most per unit staked; ties go to the likelier one.
  var FA_PMIN = 0.5;
  function faBest(cands, kind) {
    var r = FA_RULES[kind], best = null;
    cands.forEach(function (c) {
      if (r.groups.indexOf(c.g) < 0 || c.price < r.min || c.p < FA_PMIN || c.push > 0.15 || c.v < VALUE_MIN - 1e-9) return;
      if (!best || c.v > best.v + 1e-9 || (Math.abs(c.v - best.v) <= 1e-9 && c.p > best.p)) best = c;
    });
    return best;
  }
  var faPromise = null;
  function faLoad() {   // every football league SportyBet lists, next 36 hours, every market above, one read for all chips
    if (faPromise) return faPromise;
    var now = Date.now();
    faPromise = tournaments(1).then(function (ts) {
      var ids = Object.keys(FA_TOP).concat(Object.keys(ts).filter(function (id) { return !FA_TOP[id] && faCup(ts[id]); }));
      // asking for ~150 markets across many leagues in one call makes SportyBet send an error page (seen 27 Dec 2026): two competitions a call,
      // and events() splits any call SportyBet refuses. Checked on Man Utd v Nottingham Forest: this listing prices the same 807 options as the
      // game's full market list (2,700+ options, mostly player bets OddLab has no data for) at a tenth of the size.
      return events(1, FA_IDS, ids, 4, FA_HOURS).then(function (evs) {
        var list = evs.filter(function (e) { return e.estimateStartTime > now + 5 * 60e3 && e.estimateStartTime <= now + FA_HOURS * HOUR; })
          .sort(function (a, b) { return a.estimateStartTime - b.estimateStartTime; }).slice(0, FA_MAX), rows = [];
        var prof = {};
        list.forEach(function (e) { prof[e.eventId] = tpCached(e); });
        setTimeout(function () { pool(list.slice(0, TP_MAX), 4, tpLoad).then(tpSave); }, 4000);   // form for the next open, after the picks are up
        return Promise.resolve().then(function () {
          // one game at a time, letting the screen breathe between games: pricing ~800 options a game takes a moment on a phone
          return pool(list, 1, function (e) { return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () {
            var pr = prof[e.eventId] || null, c = faCands(e, pr); if (!c) return;
            var t = ts[e._t.id], comp = FA_TOP[e._t.id] || (t ? (t.cat ? t.cat + ' · ' : '') + t.name : e._t.name);
            rows.push({ e: e, comp: comp, c: c, pr: pr });
            // the game's 6 likeliest playable outcomes are tracked too (not shown), so each team's record per market builds up faster
            c.cands.filter(function (z) { return z.price >= 1.2 && z.v >= 0.85 && z.push <= 0.15; }).sort(function (a, b) { return b.p - a.p; }).slice(0, 6).forEach(function (z) {
              track('scan', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: comp, home: e.homeTeamName, away: e.awayTeamName },
                { market: z.mk, outcome: z.oid, spec: z.spec, label: z.label, chance: z.p, p0: z.p0, price: z.price, keys: z.keys, rule: { k: 'fb', m: z.mk, s: z.spec || '', o: z.desc }, picked: false });
            });
            e.markets = null;
          }); }).then(function () { return rows; });
        });
      });
    });
    return faPromise;
  }
  function faMarket(kind, id, chip, name) {
    return market({
      id: id, sport: 'f', chip: chip, name: name,
      record: function () { return { n: 0, w: 0, need: 0 }; },
      run: function () {
        return faLoad().then(function (ms) {
          var rows = [];
          ms.forEach(function (x) {
            var c = faBest(x.c.cands, kind), e = x.e; if (!c) return;
            track(id, 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: x.comp, home: e.homeTeamName, away: e.awayTeamName },
              { market: c.mk, outcome: c.oid, spec: c.spec, label: c.label, chance: c.p, p0: c.p0, price: c.price, keys: c.keys, rule: { k: 'fb', m: c.mk, s: c.spec || '', o: c.desc }, picked: true });
            rows.push({ key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: chip, t: e.estimateStartTime, lg: x.comp,
              match: e.homeTeamName + ' v ' + e.awayTeamName, pick: c.label, why: tpLine(e, x.pr) || (c.g === 'G' || c.g === 'H' ? 'Goals expected ' + x.c.lam[0].toFixed(1) + '–' + x.c.lam[1].toFixed(1) : ''),
              p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } });
          });
          rows.sort(function (a, b) { return b.p - a.p; });
          if (id === 'best') rows.ten = faTen(ms);
          return rows;
        });
      }
    });
  }
  faMarket('T', 'best', 'Best', 'Best pick per game');
  faMarket('G', 'goals', 'Goals', 'Goals');
  faMarket('H', 'halves', 'Halves', 'Halves');
  faMarket('K', 'corners', 'Corners', 'Corners');
  faMarket('Y', 'cards', 'Cards', 'Cards');
  faMarket('S', 'shots', 'Shots', 'Shots');

  // ---- No team scores 3 goals in a row (market 60020, No), asked for on 2 Jan 2027. Priced exactly over every goal order by faCands;
  // a pick needs a 50%+ chance and value, like every other football pick. Its record starts in January 2027. The id has letters only:
  // add_rows skips any mkt that is not 2-10 lowercase letters.
  function faNo3(c) { return String(c.mk) === '60020' && /^no$/i.test(String(c.desc || '').trim()); }
  market({
    id: 'nothree', sport: 'f', chip: 'No 3 in a row', name: 'No team 3 goals in a row',
    record: function () { return { n: 0, w: 0, need: 0 }; },
    run: function () {
      return faLoad().then(function (ms) {
        var rows = [];
        ms.forEach(function (x) {
          var e = x.e, c = x.c.cands.filter(faNo3)[0]; if (!c) return;
          var pick = c.p >= FA_PMIN && c.push <= 0.15 && hasValue(c.p, c.price, c.push);
          track('nothree', 'f', { eventId: e.eventId, t: e.estimateStartTime, lg: x.comp, home: e.homeTeamName, away: e.awayTeamName },
            { market: c.mk, outcome: c.oid, spec: c.spec, label: 'No team 3 in a row', chance: c.p, p0: c.p0, price: c.price, keys: c.keys, rule: { k: 'fb', m: c.mk, s: c.spec || '', o: c.desc }, picked: pick });
          if (!pick) return;
          rows.push({ key: e.eventId + '|' + c.mk + '|' + c.oid + '|' + (c.spec || ''), eventId: e.eventId, sport: 'f', mkt: 'No 3 in a row', t: e.estimateStartTime, lg: x.comp,
            match: e.homeTeamName + ' v ' + e.awayTeamName, pick: 'No team scores 3 in a row', why: 'Goals expected ' + x.c.lam[0].toFixed(1) + '–' + x.c.lam[1].toFixed(1),
            p: c.p, price: c.price, sel: { eventId: e.eventId, marketId: c.mk, outcomeId: c.oid, specifier: c.spec } });
        });
        return rows.sort(function (a, b) { return b.p * b.price - a.p * a.price || b.p - a.p; });
      });
    }
  });

  // settling a football outcome from the finished match
  function faSettle(q, x, tl, ext) {
    var rule = faRule(q.m, q.s, q.o); if (!rule) return null;
    var gs = x.gs || []; if (!gs[0] || !gs[1]) return null;
    var S = { A: gs[0], B: gs[1], H: [gs[0][0] + gs[1][0], gs[0][1] + gs[1][1]] };
    if (rule.seq) {
      if (!tl || !tl.events || !tl.events.some(function (e) { return e.type === 'match_ended'; })) return null;
      S.seq = tl.events.filter(function (e) { return e.type === 'goal' && !e.disabled && e.time > 0 && e.time <= 90; })
        .sort(function (a, b) { return (a.time || 0) - (b.time || 0) || (a.injurytime || 0) - (b.injurytime || 0) || (a._id || 0) - (b._id || 0); }).map(function (e) { return e.team === 'home' ? 1 : 2; });
      if (S.seq.length !== S.H[0] + S.H[1]) return null;
    }
    if (rule.stat) {
      if (gs.length > 2) return null;
      var v = ext && ext.values, n = function (k, s) { return v && v[k] && v[k].value && v[k].value[s] != null ? +v[k].value[s] : null; };
      var two = function (f) { var a = f('home'), b = f('away'); return a == null || b == null ? null : [a, b]; };
      S.st = { corners: two(function (s) { return n('124', s); }), sot: two(function (s) { return n('125', s); }),
        shots: two(function (s) { return [n('125', s), n('126', s), n('171', s)].every(function (z) { return z != null; }) ? n('125', s) + n('126', s) + n('171', s) : null; }),
        book: two(function (s) { return n('40', s) != null ? n('40', s) + 2 * ((n('50', s) || 0) + (n('45', s) || 0)) : null; }) };
    }
    var res = rule.f(S);
    return res ? [res, S.H.join(':')] : null;
  }
