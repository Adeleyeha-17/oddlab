# OddLab

Picks for SportyBet: football, basketball and tennis, with one slip and one shared results record.

The bookmark only loads `oddlab.js` from this repo, so updates reach every phone without changing the bookmark.

- `src/` the parts, joined in this order: core, sync, football, football_all, basketball, tennis, sports, migrate, ui
- `oddlab.js` the joined file the bookmark loads
- `db/shared.sql` the shared results database (Supabase)

Build: `cat src/core.js src/sync.js src/football.js src/football_all.js src/basketball.js src/tennis.js src/sports.js src/migrate.js src/ui.js > oddlab.js`

## Server

`server/worker.ts` runs on Supabase (Edge Function `worker`) every 15 minutes, started by pg_cron:

- fills in results from SportyBet's scores, so the shared record keeps learning even when nobody opens OddLab
- saves the price of every open pick in the last 3 hours before kickoff as its closing price

Corners, cards, shots, keeper saves and order-of-goals markets need Sportradar, which refuses server requests, so those are still settled by the app when someone opens it.

## How picks are chosen (27 Dec 2026)

- A pick needs OddLab's learned chance × price (+ refund chance) ≥ 1 (`VALUE_MIN` in `src/core.js`). Games that fail are still tracked (picked: false) so the shared record keeps learning.
- Football match picks: the top 10 UEFA-ranked leagues, the Champions/Europa/Conference League, and those countries' domestic cups (found by name). Each chip picks the option with the best value among those with a 50%+ chance; goal-order markets are priced exactly over every goal order.
- More sports: winner/1X2, double chance, totals, handicaps, team totals, draw-no-bet; the best-value option with a 50%+ chance. New kinds settle as rule `sp2` (app and worker).
- Draws: up to 6 a day with value; the Draws section also offers a 6-draw slip topped up with the draws closest to fair (top-ups are not picks).
- Listings ask SportyBet only for the next 36–48 hours (`timeline`), two competitions a call for football, and split any call SportyBet refuses. `learn()` is read page by page (Supabase returns 1,000 rows a call). Picks are kept 10 minutes; ↻ refreshes.

## Tests

`npm i jsdom`, then run each against a built file, e.g. `node test/test_ui.js oddlab.js`:

- `test_value.js` value rule (table tennis), `test_paging.js` learning pages and refused listings
- `test_big.js` 6-draw slip, `test_ui.js` top-10 leagues and cups, best-value pick, slip stake, two-tap Clear, Results
- `test_sports.js` handicap pick, label and settling (sp2), `test_speed.js` timeline, kept picks, Refresh
- `test_today.js` Today leaves out Testing markets even when the shared record loads slowly
