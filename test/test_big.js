const { JSDOM } = require('jsdom'); const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8'); const added = [];
// tomorrow 15:00 Lagos so every game is the same Lagos day
const d = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }), T = Date.parse(d + 'T15:00:00+01:00');
// home, draw, away prices: first two have value (short draws), the rest not
const P = [[3.0,2.5,3.0],[2.7,2.6,2.9],[2.0,3.1,4.0],[1.9,3.2,4.3],[1.8,3.3,4.6],[1.7,3.5,5.0],[1.6,3.7,5.6],[1.5,4.0,6.5],[1.4,4.5,7.5]];
const evs = P.map((p, i) => ({ eventId: 'sr:match:' + (100 + i), homeTeamName: 'H' + i, awayTeamName: 'A' + i, estimateStartTime: T + i * 60e3,
  markets: [{ id: '1', status: 0, outcomes: [{ id: '1', odds: String(p[0]) }, { id: '2', odds: String(p[1]) }, { id: '3', odds: String(p[2]) }] }] }));
function reply(m, url, body) {
  if (/\/rpc\/add_rows/.test(url)) { added.push(...JSON.parse(body).r); return 1; }
  if (/\/rpc\//.test(url)) return [];
  if (/pcEvents/.test(url)) { const b = JSON.parse(body)[0]; return b.sportId === 'sr:sport:1' && b.marketId === '1' ? { bizCode: 10000, data: [{ id: 'sr:tournament:808', name: 'Premier League', events: JSON.parse(JSON.stringify(evs)) }] } : { bizCode: 10000, data: [] }; }
  if (/espn/.test(url)) return { events: [] }; if (/sportradar/.test(url)) return { doc: [{ event: 'exception' }] };
  return { bizCode: 10000, data: [] };
}
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.sportybet.com/ng/', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
w.XMLHttpRequest = class { open(m, u) { this.m = m; this.u = u; } setRequestHeader() {} send(b) { setTimeout(() => { this.status = 200; this.responseText = JSON.stringify(reply(this.m, this.u, b)); this.onload && this.onload(); }, 1); } };
w.alert = () => {}; w.eval(src);
setTimeout(() => {
  w.document.querySelector('.tab[data-v="f"]').click();
  [...w.document.querySelectorAll('.chip')].find(b => /^Draws/.test(b.textContent)).click();
  setTimeout(() => {
    const box = w.document.querySelector('#ol-bd .bigs');
    console.log(box ? box.textContent.replace(/(\d\d:\d\d)/g, '\n$1') : 'NO BIG SLIP');
    const legsEl = box ? [...box.querySelectorAll('.leg')] : [], v = legsEl.filter(l => /value$/.test(l.textContent)).length, t = legsEl.filter(l => /top-up$/.test(l.textContent)).length + 1;
    box.querySelector('[data-big]').click();
    const slip = JSON.parse(w.localStorage.getItem('xo_slip_v2')).legs;
    const picked = added.filter(r => r.mkt === 'draws' && r.picked).map(r => r.home);
    console.log('\nvalue', v, 'top-up legs', t - 1, 'slip legs', slip.length, 'picked in record', picked);
    const ok = v === 2 && slip.length === 6 && picked.length === 2 && picked.every(h => h === 'H0' || h === 'H1');
    console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
  }, 1500);
}, 500);
