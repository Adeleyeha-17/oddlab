// OddLab worker: runs on Supabase every 30 minutes.
// 1. Fills in results for picks whose games are over, from SportyBet's own scores (halves included).
//    Markets that need Sportradar (corners, cards, shots, keeper saves, order of goals) are left for the app on phones,
//    because Sportradar refuses requests from servers.
// 2. Keeps the price of every open pick seen in the last 3 hours before kickoff as its closing price.
const DB = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const STALE = 4 * 864e5;
const SB = "https://www.sportybet.com/api/ng/factsCenter/event?productId=3&eventId=";
const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(DB + "/rest/v1/" + path, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(path + " " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function event(id: string) {
  try { const r = await fetch(SB + encodeURIComponent(id) + "&_t=" + Date.now()); if (!r.ok) return null; const j = await r.json(); return j && j.data; } catch { return null; }
}
function readScore(d: any) {
  if (!d) return null;
  const ms = String(d.matchStatus || "");
  if (/postpon|cancel|abandon|interrupt|walkover/i.test(ms) || d.status === 5) return { void: 1 };
  const m = /^(\d+)\s*:\s*(\d+)$/.exec(String(d.setScore || "").trim()), ended = /^(ended|aet|ap)$/i.test(ms) || /retired/i.test(ms) || d.status === 3 || d.status === 4;
  if (!m || !ended) return null;
  const gs = (d.gameScore || []).map((x: string) => { const z = /^(\d+)\s*:\s*(\d+)$/.exec(String(x).trim()); return z ? [+z[1], +z[2]] : null; });
  const two = gs.length >= 2 && gs[0] && gs[1], more = gs.length > 2 || /^(aet|ap)$/i.test(ms);
  return { score: two && more ? [gs[0][0] + gs[1][0], gs[0][1] + gs[1][1]] : [+m[1], +m[2]], halves: two ? [gs[0][0] + gs[0][1], gs[1][0] + gs[1][1]] : null,
    sets: [+m[1], +m[2]], gs, played: gs.length, retired: /retired/i.test(ms), more };
}
async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  let i = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const x = items[i++]; try { await fn(x); } catch (_) { /* next */ } } }));
}
// ---- outcome rules, the same code the app uses ----
// deno-lint-ignore-file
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


  function overUnder(v, l, s) { return v === l ? 'P' : ((v > l) === (s === 'O') ? 'W' : 'L'); }
  function settleRule(q, x, tl, ext) {   // ['W'|'L'|'P'|'V', what happened] or null when it cannot be told yet
    var sc = x.score, h = sc[0], a = sc[1], f = h + ':' + a, two = x.played > 2;
    switch (q.k) {
      case '1x2': return [(q.s === '1' ? h > a : q.s === 'X' ? h === a : a > h) ? 'W' : 'L', f];
      case 'dc': return [(q.s === '1X' ? h >= a : q.s === '12' ? h !== a : a >= h) ? 'W' : 'L', f];
      case 'dnb': return [h === a ? 'P' : ((q.s === '1') === (h > a) ? 'W' : 'L'), f];
      case 'gg': return [((h > 0 && a > 0) === (q.s === 'Y')) ? 'W' : 'L', f];
      case 'tot': return [overUnder(q.on === 'home' ? h : q.on === 'away' ? a : h + a, q.l, q.s), f];
      case 'hsh':
        if (!x.halves) return null;
        return [(x.halves[0] > x.halves[1] ? 'H1' : x.halves[1] > x.halves[0] ? 'H2' : 'HE') === q.s ? 'W' : 'L', x.halves.join('-')];
      case 'gk':
        if (!tl) return null;
        return [tl.every(function (v) { return v >= 1; }) ? 'W' : 'L', tl.join(',')];
      case 'stat': {
        if (two) return null;   // stats after extra time are not the 90-minute stats
        var v = ext && ext.values, n = function (k, s) { return v && v[k] && v[k].value && v[k].value[s] != null ? +v[k].value[s] : null; };
        var one = function (s) { return q.st === 'corners' ? n('124', s) : q.st === 'sot' ? n('125', s) : n('40', s) != null ? n('40', s) + 2 * ((n('50', s) || 0) + (n('45', s) || 0)) : null; };
        var hv = one('home'), av = one('away'); if (hv == null || av == null) return null;
        var val = q.part === 'home' ? hv : q.part === 'away' ? av : hv + av;
        return [overUnder(val, q.l, q.s), String(val)];
      }
      case 'pts': { var t = x.sets[0] + x.sets[1]; return [overUnder(t, q.l, q.s), String(t)]; }
      case 'sets': {
        var tot = x.sets[0] + x.sets[1], res = !x.retired ? (tot > q.l ? 'N' : 'S') : (x.played > q.l ? 'N' : null);
        if (!res) return ['V', 'retired'];
        return [res === q.s ? 'W' : 'L', x.sets.join(':')];
      }
    }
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

  // same as the app's src/sports.js: handicap, one team's total, draw no bet
  function sp2Settle(q, x) {
    var gs = x.gs || [], sc;
    if (q.part === 'reg') { if (gs.length < q.n || gs.slice(0, q.n).some(function (z) { return !z; })) return null; sc = gs.slice(0, q.n).reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    else if (q.part === 'pts') { if (!gs.length || gs.some(function (z) { return !z; })) return null; sc = gs.reduce(function (t, z) { return [t[0] + z[0], t[1] + z[1]]; }, [0, 0]); }
    else sc = x.sets;
    var f = sc.join(':');
    if (q.t === 'hcp') { var d = sc[0] - sc[1] + q.h; return [d === 0 ? 'P' : ((d > 0) === (q.s === 'H') ? 'W' : 'L'), f]; }
    if (q.t === 'tt') { var v = q.on === 'home' ? sc[0] : sc[1]; return [v === q.l ? 'P' : ((v > q.l) === (q.s === 'O') ? 'W' : 'L'), f]; }
    if (q.t === 'dnb') { var r = sc[0] > sc[1] ? '1' : sc[0] < sc[1] ? '2' : 'X'; return [r === 'X' ? 'P' : r === q.s ? 'W' : 'L', f]; }
    return null;
  }

function settleOne(q: any, x: any) {
  if (q.k === "fb") {
    const rule = faRule(q.m, q.s, q.o); if (!rule || rule.seq || rule.stat) return null;
    const gs = x.gs || [];
    if (!gs[0] || !gs[1]) {   // some leagues get a final score but no half scores: full-time rules can still be told
      if (gs.length || x.more || !x.score) return null;
      try { const S0: any = { H: x.score }; ['A', 'B', 'seq', 'st'].forEach((k) => Object.defineProperty(S0, k, { get() { throw new Error('half'); } })); const r0 = rule.f(S0); return r0 ? [r0, x.score.join(":")] : null; } catch (_) { return null; }
    }
    const S = { A: gs[0], B: gs[1], H: [gs[0][0] + gs[1][0], gs[0][1] + gs[1][1]] };
    const r = rule.f(S); return r ? [r, S.H.join(":")] : null;
  }
  if (q.k === "sp") return spSettle(q, x);
  if (q.k === "sp2") return sp2Settle(q, x);
  if (q.k === "gk" || q.k === "stat" || q.k === "old") return null;
  return settleRule(q, x, null, null);
}

Deno.serve(async () => {
  const t0 = Date.now(), log: Record<string, number> = { settled: 0, closes: 0, events: 0 };
  // 1. results
  for (let round = 0; round < 4 && Date.now() - t0 < 60000; round++) {
    const due = await db("rpc/due", { method: "POST", body: JSON.stringify({ lim: 400 }) });
    if (!due || !due.length) break;
    const by: Record<string, any[]> = {};
    due.forEach((r: any) => (by[r.event_id] = by[r.event_id] || []).push(r));
    const out: any[] = [];
    await pool(Object.keys(by), 8, async (id) => {
      log.events++;
      // a row still open 4 days after kickoff has no result source (no half or period scores, extra time on a stats market, never played): void it
      const stale = (r: any) => Date.now() - new Date(r.kickoff).getTime() > STALE;
      const x = readScore(await event(id));
      if (!x) { by[id].forEach((r) => { if (stale(r)) out.push({ id: r.id, result: "V", final: "no result" }); }); return; }
      if ((x as any).void) { by[id].forEach((r) => out.push({ id: r.id, result: "V" })); return; }
      by[id].forEach((r) => { const s = settleOne(r.rule, x); if (s) out.push({ id: r.id, result: s[0], final: s[1] }); else if (stale(r)) out.push({ id: r.id, result: "V", final: "no result" }); });
    });
    for (let i = 0; i < out.length; i += 300) { const n = await db("rpc/set_results", { method: "POST", body: JSON.stringify({ r: out.slice(i, i + 300) }) }); log.settled += n || 0; }
    if (due.length < 400 || !out.length) break;
  }
  // 2. closing prices for picks starting within 3 hours
  const now = new Date(), soon = new Date(Date.now() + 3 * 3600e3);
  const open = await db("rows?select=id,event_id,market_id,outcome_id,spec&result=is.null&kickoff=gt." + now.toISOString() + "&kickoff=lt." + soon.toISOString() + "&limit=3000");
  const by: Record<string, any[]> = {};
  (open || []).forEach((r: any) => (by[r.event_id] = by[r.event_id] || []).push(r));
  await pool(Object.keys(by), 8, async (id) => {
    const d = await event(id); if (!d || !d.markets) return;
    const price: Record<string, number> = {};
    d.markets.forEach((m: any) => (m.outcomes || []).forEach((o: any) => { if (o.isActive !== 0 && +o.odds > 1) price[m.id + "|" + (m.specifier || "") + "|" + o.id] = +o.odds; }));
    for (const r of by[id]) {
      const p = price[r.market_id + "|" + (r.spec || "") + "|" + r.outcome_id]; if (!p) continue;
      await db("rows?id=eq." + r.id, { method: "PATCH", body: JSON.stringify({ close: p }), headers: { Prefer: "return=minimal" } }); log.closes++;
    }
  });
  return new Response(JSON.stringify({ ...log, seconds: Math.round((Date.now() - t0) / 1000) }), { headers: { "Content-Type": "application/json" } });
});
