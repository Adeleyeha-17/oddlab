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
