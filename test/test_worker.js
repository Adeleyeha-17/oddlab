// Worker settling: a football game with a final score but no half scores settles its full-time rows and leaves half rows;
// a row still open 4 days after kickoff (hockey with no period scores, a game with no score) is voided; normal games settle as before.
// Run: node test/test_worker.js server/worker.ts   (needs esbuild: npm i esbuild)
const fs = require('fs'), esbuild = require('esbuild');
const js = esbuild.transformSync(fs.readFileSync(process.argv[2], 'utf8'), { loader: 'ts', format: 'cjs' }).code;
let handler; globalThis.Deno = { env: { get: () => 'https://db.test' }, serve: (f) => { handler = f; } };
const now = Date.now(), H = 36e5;
const due = [
  { id: 1, event_id: 'e1', kickoff: new Date(now - 5 * H).toISOString(), rule: { k: 'fb', m: '18', s: 'total=0.5', o: 'Over 0.5' } },   // no halves, full time: W
  { id: 2, event_id: 'e1', kickoff: new Date(now - 5 * H).toISOString(), rule: { k: 'fb', m: '68', s: 'total=0.5', o: 'Over 0.5' } },   // 1st half O0.5: stays open
  { id: 3, event_id: 'e2', kickoff: new Date(now - 5 * 24 * H).toISOString(), rule: { k: 'sp', l: null, n: 3, part: 'reg', s: '1' } }, // hockey, no periods, 5 days: V
  { id: 4, event_id: 'e3', kickoff: new Date(now - 5 * 24 * H).toISOString(), rule: { k: 'fb', m: '18', s: 'total=2.5', o: 'Over 2.5' } }, // no score at all, 5 days: V
  { id: 5, event_id: 'e4', kickoff: new Date(now - 5 * H).toISOString(), rule: { k: 'fb', m: '68', s: 'total=0.5', o: 'Under 0.5' } },  // halves known: 1st half 0:0, W
  { id: 6, event_id: 'e5', kickoff: new Date(now - 5 * H).toISOString(), rule: { k: 'fb', m: '18', s: 'total=2.5', o: 'Over 2.5' } },   // AET with no halves: stays open
];
const ev = { e1: { status: 4, matchStatus: 'Ended', setScore: '0:2', gameScore: [] }, e2: { status: 3, matchStatus: 'PostMatch', setScore: '4:1', gameScore: [] },
  e3: { status: 9, matchStatus: 'Not start', setScore: '' }, e4: { status: 3, matchStatus: 'Ended', setScore: '2:1', gameScore: ['0:0', '2:1'] }, e5: { status: 4, matchStatus: 'AET', setScore: '3:2', gameScore: [] } };
const set = [];
globalThis.fetch = async (url, init) => {
  const u = String(url), ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  if (u.includes('rpc/due')) return ok(due);
  if (u.includes('rpc/set_results')) { const r = JSON.parse(init.body).r; set.push(...r); return ok(r.length); }
  if (u.includes('/rest/v1/rows')) return ok([]);
  const id = decodeURIComponent(/eventId=([^&]+)/.exec(u)[1]); return ok({ data: ev[id] });
};
new Function('require', 'module', 'exports', js)(require, { exports: {} }, {});
(async () => {
  await handler();
  const got = Object.fromEntries(set.map((r) => [r.id, r.result + (r.final ? ' ' + r.final : '')]));
  console.log(got);
  const want = { 1: 'W 0:2', 3: 'V no result', 4: 'V no result', 5: 'W 2:1' };
  const bad = Object.keys(want).filter((k) => got[k] !== want[k]).concat([2, 6].filter((k) => got[k]).map((k) => 'row ' + k + ' should stay open'));
  console.log(bad.length ? 'FAIL ' + bad.join(', ') : 'PASS');
})();
