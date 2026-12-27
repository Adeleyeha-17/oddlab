// Football: only top-10 league + UEFA cup ids are asked for; Best picks the option that gives back the most (chance 50%+).
// Slip: stake box changes what it pays; Clear needs two taps; Results draws the record.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const asked = new Set(), T = Date.now() + 5 * 3600e3;
const mk = (id, spec, outs, desc) => ({ id, specifier: spec, status: 0, desc, outcomes: outs.map(o => ({ id: o[0], desc: o[1], odds: String(o[2]), isActive: 1 })) });
const ev = { eventId: 'sr:match:900', homeTeamName: 'Arsenal', awayTeamName: 'Chelsea', estimateStartTime: T, markets: [
  mk('1', '', [['1', 'Home', 2.0], ['2', 'Draw', 3.4], ['3', 'Away', 3.8]], '1X2'),
  mk('18', 'total=2.5', [['12', 'Over 2.5', 1.9], ['13', 'Under 2.5', 1.9]], 'Over/Under'),
  mk('18', 'total=1.5', [['12', 'Over 1.5', 1.60], ['13', 'Under 1.5', 3.2]], 'Over/Under'),
  mk('10', '', [['9', 'Home or Draw', 1.50], ['10', 'Home or Away', 1.30], ['11', 'Draw or Away', 1.85]], 'Double chance')] };
function reply(m, url, body) {
  if (/\/rpc\/records/.test(url)) return [{ mkt: 'draws', n: 114, w: 45, need: 38.6, nc: 4, clv: -0.01 }, { mkt: 'ttennis', n: 907, w: 543, need: 577, nc: 479, clv: -0.003 }, { mkt: 'best', n: 300, w: 150, need: 230, nc: 0, clv: 0 }];
  if (/\/rpc\//.test(url)) return [];
  if (/pcEvents/.test(url)) { const b = JSON.parse(body)[0]; if (b.sportId === 'sr:sport:1' && b.marketId.length > 300) { if (b.tournamentId[0].length > 2) return '<html>too big</html>'; b.tournamentId[0].forEach(i => asked.add(i)); return { bizCode: 10000, data: b.tournamentId[0].includes('sr:tournament:17') ? [{ id: 'sr:tournament:17', name: 'Premier League', events: [JSON.parse(JSON.stringify(ev))] }] : [] }; } return { bizCode: 10000, data: [] }; }
  if (/factsCenter\/event\?eventId=sr%3Amatch%3A900/.test(url)) return { bizCode: 10000, data: { markets: JSON.parse(JSON.stringify(ev.markets)) } };
  if (/popularAndSportList/.test(url)) return { bizCode: 10000, data: { sportList: [{ name: 'England', tournaments: [{ id: 'sr:tournament:17', name: 'Premier League' }, { id: 'sr:tournament:19', name: 'FA Cup' }, { id: 'sr:tournament:334', name: 'EFL Trophy 26/27' }, { id: 'sr:tournament:18', name: 'Championship' }] }, { name: 'Ghana', tournaments: [{ id: 'sr:tournament:999', name: 'Ghana FA Cup' }] }] } };
  if (/espn/.test(url)) return { events: [] }; if (/sportradar/.test(url)) return { doc: [{ event: 'exception' }] };
  return { bizCode: 10000, data: [] };
}
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.sportybet.com/ng/', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
w.XMLHttpRequest = class { open(m, u) { this.m = m; this.u = u; } setRequestHeader() {} send(b) { setTimeout(() => { this.status = 200; const rr = reply(this.m, this.u, b); this.responseText = typeof rr === 'string' ? rr : JSON.stringify(rr); this.onload && this.onload(); }, /rpc\/(records|learn)/.test(this.u) ? 400 : 1); } };
w.alert = () => {}; w.Element.prototype.scrollIntoView = function () {}; w.eval(src);
const $ = (s) => w.document.querySelector(s), wait = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const fails = [];
  await wait(2500);   // the first screen, as OddLab opens
  const first = [...w.document.querySelectorAll('#ol-bd .h')].map(h => h.textContent);
  console.log('first Today sections:', first.join(' | '));
  if (first.some(t => /Testing/.test(t))) fails.push('Testing market on first Today');
  if (w.document.querySelectorAll('.nav .tab').length !== 6) fails.push('bottom tabs');
  $('.tab[data-v="f"]').click(); await wait(50);
  [...w.document.querySelectorAll('.chip')].find(b => /^Best/.test(b.textContent)).click(); await wait(1500);
  const top = ['17','8','23','35','34','37','238','38','52','172','7','679','34480','19'].map(n => 'sr:tournament:' + n);
  if (![...asked].every(i => top.includes(i)) || !asked.has('sr:tournament:17') || !asked.has('sr:tournament:19')) fails.push('football leagues asked: ' + [...asked].join(','));
  const cards = [...w.document.querySelectorAll('#ol-list .card')];
  const pick = cards[0] && cards[0].querySelector('.p').textContent, edge = cards[0] && cards[0].querySelector('.edge').textContent;
  console.log('Best pick:', pick, '|', edge, '|', cards[0] && cards[0].querySelector('.c').textContent, cards[0] && cards[0].querySelector('.o').textContent);
  if (!/Over 1\.5/.test(pick || '')) fails.push('best value pick was ' + pick);
  if (!cards[0] || !cards[0].querySelector('.mt b')) fails.push('no break-even tick');
  cards[0].querySelector('.add').click(); await wait(20);
  if ($('#ol-bar').style.display !== 'flex') fails.push('slip bar not shown');
  $('#ol-bar').click(); await wait(20);
  const st = $('#ol-stake'); st.value = '500'; st.dispatchEvent(new w.Event('input')); await wait(10);
  console.log('Pays at 500:', $('#ol-pays').textContent);
  if ($('#ol-pays').textContent !== '₦800') fails.push('pays ' + $('#ol-pays').textContent);
  $('#ol-clear').click(); await wait(10);
  if (JSON.parse(w.localStorage.getItem('xo_slip_v2')).legs.length !== 1) fails.push('one tap cleared');
  $('#ol-clear').click(); await wait(10);
  if (JSON.parse(w.localStorage.getItem('xo_slip_v2')).legs.length !== 0) fails.push('two taps did not clear');
  $('#ol-back').click(); $('.tab[data-v="res"]').click(); await wait(50);
  const recs = [...w.document.querySelectorAll('.rec')].map(r => r.querySelector('.nm').textContent + ' ' + r.querySelector('.s').textContent);
  console.log('Results:', recs.join(' | '));
  if (!recs.includes('Draws Ahead') || !recs.includes('Table tennis Behind')) fails.push('results ' + recs);
  $('.tab[data-v="today"]').click(); await wait(2000);
  const todayHeads = [...w.document.querySelectorAll('#ol-bd .h')].map(h => h.textContent);
  if (todayHeads.some(t => /Testing/.test(t))) fails.push('Testing market on Today: ' + todayHeads.join(','));
  console.log('Today:', $('#ol-hh').textContent, '|', $('#ol-h1').textContent, 'picks,', $('#ol-h2').textContent);
  console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
