const { JSDOM } = require('jsdom'); const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8'), added = [], results = [];
const T = Date.now() + 4 * 3600e3;
const mk = (id, spec, outs, desc) => ({ id, specifier: spec, status: 0, desc, outcomes: outs.map(o => ({ id: o[0], desc: o[1], odds: String(o[2]), isActive: 1 })) });
const ev = { eventId: 'sr:match:700', homeTeamName: 'Graz', awayTeamName: 'Ljubljana', estimateStartTime: T, markets: [
  mk('1', '', [['1', 'Home', 2.1], ['2', 'Draw', 4.2], ['3', 'Away', 2.9]], '1X2'),
  mk('16', 'hcp=-1.5', [['1714', 'Home (-1.5)', 3.1], ['1715', 'Away (+1.5)', 1.36]], 'Asian Handicap'),
  mk('16', 'hcp=-0.25', [['1714', 'Home (-0.25)', 2.0], ['1715', 'Away (+0.25)', 1.8]], 'Asian Handicap'),
  mk('19', 'total=2.5', [['12', 'Over 2.5', 1.9], ['13', 'Under 2.5', 1.85]], 'Graz Over/Under')] };
// the shared record: Ljubljana-side +1.5 lines have won far more than their prices said
const learn = [{ k: 'sp:4:16:A', n: 300, w: 290, e: 225 }];
const due = [
  { id: 1, event_id: 'sr:match:600', rule: { k: 'sp2', t: 'hcp', part: 'reg', n: 3, s: 'A', h: -1.5, l: null } },
  { id: 2, event_id: 'sr:match:600', rule: { k: 'sp2', t: 'tt', part: 'reg', n: 3, s: 'O', h: null, l: 2.5, on: 'home' } },
  { id: 3, event_id: 'sr:match:600', rule: { k: 'sp2', t: 'dnb', part: 'reg', n: 2, s: '1', h: null, l: null } },
  { id: 4, event_id: 'sr:match:600', rule: { k: 'sp', part: 'reg', n: 3, s: '1' } }];
function reply(m, url, body) {
  if (/\/rpc\/learn/.test(url)) return learn;
  if (/\/rpc\/due/.test(url)) return due.splice(0);
  if (/\/rpc\/set_results/.test(url)) { results.push(...JSON.parse(body).r); return 1; }
  if (/\/rpc\/add_rows/.test(url)) { added.push(...JSON.parse(body).r); return 1; }
  if (/\/rpc\//.test(url)) return [];
  // finished game: periods 1:0, 1:1, 1:1 = 3:2 in regular time; first two periods 2:1
  if (/factsCenter\/event\?eventId=sr%3Amatch%3A600/.test(url)) return { data: { matchStatus: 'Ended', status: 3, setScore: '3:2', gameScore: ['1:0', '1:1', '1:1'] } };
  if (/popularAndSportList/.test(url)) return /sport%3A4&/.test(url) ? { bizCode: 10000, data: { sportList: [{ name: 'Austria', tournaments: [{ id: 'sr:tournament:256', name: 'ICE Hockey League' }] }] } } : { bizCode: 10000, data: {} };
  if (/pcEvents/.test(url)) { const b = JSON.parse(body)[0]; return b.sportId === 'sr:sport:4' ? { bizCode: 10000, data: [{ id: 'sr:tournament:256', name: 'ICE Hockey League', events: [JSON.parse(JSON.stringify(ev))] }] } : { bizCode: 10000, data: [] }; }
  if (/espn/.test(url)) return { events: [] }; if (/sportradar/.test(url)) return { doc: [{ event: 'exception' }] };
  return { bizCode: 10000, data: [] };
}
const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://www.sportybet.com/ng/', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window;
w.XMLHttpRequest = class { open(m, u) { this.m = m; this.u = u; } setRequestHeader() {} send(b) { setTimeout(() => { this.status = 200; this.responseText = JSON.stringify(reply(this.m, this.u, b)); this.onload && this.onload(); }, 1); } };
w.alert = () => {}; w.Element.prototype.scrollIntoView = function () {}; w.eval(src);
const wait = (ms) => new Promise(r => setTimeout(r, ms)), $ = (s) => w.document.querySelector(s);
(async () => {
  const fails = [];
  await wait(400);
  $('.tab[data-v="m"]').click(); await wait(50);
  [...w.document.querySelectorAll('.chip')].find(b => /^Ice hockey/.test(b.textContent)).click(); await wait(800);
  const c = $('#ol-list .card'), pick = c && c.querySelector('.p').textContent;
  console.log('Hockey pick:', pick, '|', c && c.querySelector('.c').textContent, c && c.querySelector('.o').textContent, c && c.querySelector('.edge').textContent);
  if (pick !== 'Ljubljana (+1.5) handicap (regular time)') fails.push('pick ' + pick);
  const row = added.find(r => r.mkt === 'hockey');
  console.log('Tracked rule:', JSON.stringify(row && row.rule), 'picked', row && row.picked);
  if (!row || row.rule.k !== 'sp2' || row.rule.h !== -1.5 || row.rule.s !== 'A' || !row.picked) fails.push('rule');
  if (added.some(r => r.spec === 'hcp=-0.25')) fails.push('quarter line used');
  await wait(1500);
  const got = Object.fromEntries(results.map(r => [r.id, r.result + ' ' + r.final]));
  console.log('Settled:', JSON.stringify(got));
  // 3:2 regular time: Ljubljana +1.5 -> 3-2-1.5 = -0.5 -> A wins; Graz over 2.5 with 3 -> W; DNB over two periods 2:1 -> home W; 1X2 home -> W
  if (got[1] !== 'W 3:2' || got[2] !== 'W 3:2' || got[3] !== 'W 2:1' || got[4] !== 'W 3:2') fails.push('settle');
  console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
