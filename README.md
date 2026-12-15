# OddLab

Picks for SportyBet: football, basketball and tennis, with one slip and one shared results record.

The bookmark only loads `oddlab.js` from this repo, so updates reach every phone without changing the bookmark.

- `src/` the parts, joined in this order: core, sync, football, basketball, tennis, migrate, ui
- `oddlab.js` the joined file the bookmark loads
- `db/shared.sql` the shared results database (Supabase)

Build: `cat src/core.js src/sync.js src/football.js src/basketball.js src/tennis.js src/migrate.js src/ui.js > oddlab.js`
