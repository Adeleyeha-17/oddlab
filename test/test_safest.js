// The 10-odds slip is the safest way to 10-13 odds: on 200 random sets of up to 7 games, the exact search matches a brute-force check
// of every combination (at most one leg per game, each game's 4 best legs) to within 0.5% of the chance.
const fs = require('fs'), s = fs.readFileSync(process.argv[2], 'utf8');
const a = s.indexOf('  var TEN_TARGET'), b = s.indexOf('  function faTen(ms)');
const { tenBuild, tenLegs } = new Function(s.slice(a, b) + ';return {tenBuild, tenLegs};')();
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fails = 0, worst = 0;
for (let k = 0; k < 200; k++) {
  const games = [], ng = 3 + Math.floor(rnd() * 5);
  for (let g = 0; g < ng; g++) { const cands = []; for (let j = 0; j < 10; j++) { const p = 0.55 + rnd() * 0.4; cands.push({ g: 'G', p, price: +(1 / p * (0.92 + rnd() * 0.12)).toFixed(2), push: 0, mk: 1, oid: j, label: 'L' + j }); }
    games.push({ e: { eventId: 'e' + g, homeTeamName: 'H', awayTeamName: 'A', estimateStartTime: g }, comp: 'x', c: { cands } }); }
  const opts = games.map(tenLegs); let best = 0;
  (function go(i, o, q) { if (i === opts.length) { if (o >= 10 - 1e-9 && o <= 13 + 1e-9) best = Math.max(best, q); return; } go(i + 1, o, q); opts[i].forEach(l => go(i + 1, o * l.price, q * l.p)); })(0, 1, 1);
  const r = tenBuild('t', games), q = r && !r.short ? r.legs.reduce((t, l) => t * l.p, 1) : 0;
  if (r && !r.short && (r.odds < 10 - 1e-9 || r.odds > 13 + 1e-9)) fails++;
  if (best > 0) { const gap = (best - q) / best; worst = Math.max(worst, gap); if (gap > 0.005) fails++; }
}
console.log('worst gap to brute force', (worst * 100).toFixed(3) + '%');
console.log(fails ? 'FAIL ' + fails : 'PASS');
