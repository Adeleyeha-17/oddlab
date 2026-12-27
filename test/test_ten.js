// 10 Champions League games tonight: the UEFA 10-odds slip reaches 10-13 odds, one leg per game, every leg 60%+; shown on Today and Best; Put on slip fills the slip.
const { JSDOM } = require('jsdom'); const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const T = Date.now() + 4 * 3600e3;
const mk = (id, spec, outs, desc) => ({ id, specifier: spec, status: 0, desc, outcomes: outs.map(o => ({ id: o[0], desc: o[1], odds: String(o[2]), isActive: 1 })) });
const games = Array.from({ length: 10 }, (_, i) => { const h = 1.45 + i * 0.07; return { eventId: 'sr:match:80' + i, homeTeamName: 'Home' + i, awayTeamName: 'Away' + i, estimateStartTime: T + i * 60e3, markets: [
  mk('1', '', [['1', 'Home', h], ['2', 'Draw', 4.3], ['3', 'Away', 7.0]], '1X2'), mk('18', 'total=2.5', [['12', 'Over 2.5', 1.75], ['13', 'Under 2.5', 2.05]], 'Over/Under'),
  mk('18', 'total=1.5', [['12', 'Over 1.5', 1.24 + i * 0.01], ['13', 'Under 1.5', 3.9]], 'Over/Under'), mk('10', '', [['9', 'Home or Draw', 1.16], ['10', 'Home or Away', 1.22], ['11', 'Draw or Away', 2.6]], 'Double chance')] }; });
function reply(m, url, body) {
  if (/\/rpc\//.test(url)) return [];
  if (/pcEvents/.test(url)) { const b = JSON.parse(body)[0]; if (b.sportId === 'sr:sport:1' && b.marketId.length > 300) return { bizCode: 10000, data: b.tournamentId[0].includes('sr:tournament:7') ? [{ id: 'sr:tournament:7', name: 'UEFA Champions League', events: JSON.parse(JSON.stringify(games)) }] : [] }; return { bizCode: 10000, data: [] }; }
  if (/popularAndSportList/.test(url)) return { bizCode: 10000, data: {} };
  if (/espn/.test(url)) return { events: [] }; if (/sportradar/.test(url)) return { doc: [{ event: 'exception' }] };
  return { bizCode: 10000, data: [] };
}
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.sportybet.com/ng/', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
w.XMLHttpRequest = class { open(m, u) { this.m = m; this.u = u; } setRequestHeader() {} send(b) { setTimeout(() => { this.status = 200; this.responseText = JSON.stringify(reply(this.m, this.u, b)); this.onload && this.onload(); }, 1); } };
w.alert = () => {}; w.Element.prototype.scrollIntoView = function () {}; w.eval(src);
const wait = (ms) => new Promise(r => setTimeout(r, ms)), $ = (s) => w.document.querySelector(s);
(async () => {
  const fails = [];
  await wait(4000);
  const card = $('#ol-ten .bigs');
  if (!card) { console.log('FAIL no 10-odds card on Today'); process.exit(1); }
  const legs = [...card.querySelectorAll('.leg')].map(l => ({ text: l.textContent, price: +l.children[2].textContent, p: parseInt(l.children[3].textContent) }));
  const odds = legs.reduce((s, l) => s * l.price, 1);
  console.log(card.querySelector('b').textContent, '|', legs.length, 'legs | odds', odds.toFixed(2), '|', card.querySelector('.stats').textContent, '|', card.querySelector('.date:last-of-type') && [...card.querySelectorAll('.date')].pop().textContent);
  legs.forEach(l => console.log('  ', l.text));
  if (odds < 10 || odds > 13) fails.push('odds ' + odds);
  if (legs.some(l => l.p < 60)) fails.push('leg under 60%');
  if (new Set(legs.map(l => l.text.slice(0, 20))).size !== legs.length) fails.push('two legs from one game');
  card.querySelector('[data-ten]').click(); await wait(50);
  const slip = JSON.parse(w.localStorage.getItem('xo_slip_v2')).legs;
  if (slip.length !== legs.length) fails.push('slip has ' + slip.length);
  $('#ol-back').click(); $('.tab[data-v="f"]').click(); await wait(50);
  [...w.document.querySelectorAll('.chip')].find(b => /^Best/.test(b.textContent)).click(); await wait(300);
  if (!w.document.querySelector('#ol-bd .bigs [data-ten]')) fails.push('no 10-odds card on Best');
  console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
