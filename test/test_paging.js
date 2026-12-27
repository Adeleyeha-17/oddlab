// Runs the real oddlab.js in a fake SportyBet page with canned replies and checks the value rule on table tennis.
// Event A: fair prices only -> likeliest side gives back < 1 -> tracked (picked false), not shown.
// Event B: the shared learning has the home side winning well above its price -> chance x price >= 1 -> picked and shown.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const added = [], pages = [];
const T = Date.now() + 3 * 3600e3;
const ev = (id, home, away, o1, o2) => ({ eventId: id, homeTeamName: home, awayTeamName: away, estimateStartTime: T,
  markets: [{ id: '186', status: 0, specifier: '', outcomes: [{ id: '4', desc: 'Home', odds: String(o1), isActive: 1 }, { id: '5', desc: 'Away', odds: String(o2), isActive: 1 }] }] });
function reply(method, url, body) {
  if (/\/rpc\/learn/.test(url)) { const off = +(/offset=(\d+)/.exec(url) || [0, 0])[1]; pages.push(off);
    if (off === 0) return Array.from({ length: 1000 }, (_, i) => ({ k: 'filler:' + i, n: 1, w: 0, e: 0.5 }));
    if (off === 1000) return [{ k: 'tm:Bravo:sp186:1', n: 400, w: 380, e: 240 }];
    return []; }
  if (/\/rpc\/records/.test(url)) return [];
  if (/\/rpc\/add_rows/.test(url)) { added.push(...JSON.parse(body).r); return 1; }
  if (/\/rpc\//.test(url)) return [];
  if (/popularAndSportList/.test(url)) return /sr%3Asport%3A20/.test(url) ? { bizCode: 10000, data: { sportList: [{ name: 'International', tournaments: [{ id: 'sr:tournament:9001', name: 'TT Elite Series' }, { id: 'sr:tournament:9002', name: 'TT Cup' }, { id: 'sr:tournament:9003', name: 'Setka Cup' }] }] } } : { bizCode: 10000, data: {} };
  if (/pcEvents/.test(url)) { const b = JSON.parse(body)[0]; if (b.tournamentId[0].length > 1) return '<html>error</html>'; return b.sportId === 'sr:sport:20' ? { bizCode: 10000, data: [{ id: 'sr:tournament:9001', name: 'TT Elite Series', events: [ev('sr:match:1', 'Alpha', 'Zulu', 1.5, 2.5), ev('sr:match:2', 'Bravo', 'Yankee', 1.5, 2.5)] }] } : { bizCode: 10000, data: [] }; }
  if (/espn/.test(url)) return { events: [] };
  if (/sportradar/.test(url)) return { doc: [{ event: 'exception' }] };
  return { bizCode: 10000, data: [] };
}
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.sportybet.com/ng/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.XMLHttpRequest = class { open(m, u) { this.m = m; this.u = u; } setRequestHeader() {} send(b) { setTimeout(() => { this.status = 200; const rr = reply(this.m, this.u, b); this.responseText = typeof rr === 'string' ? rr : JSON.stringify(rr); this.onload && this.onload(); }, 1); } };
w.alert = (m) => console.log('ALERT', m);
w.eval(src);
setTimeout(() => {
  w.document.querySelector('.tab[data-v="m"]').click();   // More tab
  const chip = [...w.document.querySelectorAll('.chip')].find(b => b.textContent === 'Table tennis'); chip.click();
  setTimeout(() => {
    const cards = [...w.document.querySelectorAll('#ol-bd .card')].map(c => c.querySelector('.n').textContent + ' | ' + c.querySelector('.p').textContent + ' | ' + c.querySelector('.c').textContent + ' @' + c.querySelector('.pr .o').textContent);
    const tt = added.filter(r => r.mkt === 'ttennis').map(r => r.home + ' v ' + r.away + ' ' + r.label + ' chance ' + r.chance + ' x ' + r.price + ' = ' + (r.chance * r.price).toFixed(3) + ' picked ' + r.picked);
    console.log('shown:', cards); console.log('tracked:', tt);
    const ok = cards.length === 1 && /Bravo/.test(cards[0]) && tt.length === 2 && tt.some(s => /Alpha.*picked false/.test(s)) && tt.some(s => /Bravo.*picked true/.test(s));
    console.log('learn pages read:', pages.join(',')); console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
  }, 1500);
}, 500);
