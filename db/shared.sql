-- OddLab shared record. Every pick or tracked outcome from every user, one row each.
-- Users can read everything, add rows and fill in results only through the two functions below.

create table if not exists rows (
  id bigint generated always as identity primary key,
  mkt text not null,                 -- OddLab market: best, draws, saves, hsh, goals, corners, cards, bb, safe, sets
  event_id text not null,
  market_id text not null,
  outcome_id text not null,
  spec text not null default '',
  sport text not null,
  kickoff timestamptz not null,
  league text not null default '',
  home text not null default '',
  away text not null default '',
  label text not null default '',
  chance real not null,              -- what OddLab showed
  p0 real not null,                  -- chance before learning (what the learning compares results with)
  price real not null,
  keys text[] not null default '{}', -- learning groups this row counts in
  rule jsonb not null,               -- how to settle it
  picked boolean not null default false,
  result text,                       -- W won, L lost, P push, V void
  final text,
  close real,                        -- price in the last 3 hours before kickoff
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (mkt, event_id, market_id, outcome_id, spec)
);
create index if not exists rows_due on rows (kickoff) where result is null;
create index if not exists rows_mkt on rows (mkt) where result is not null;

alter table rows enable row level security;
drop policy if exists "read all" on rows;
create policy "read all" on rows for select using (true);
revoke insert, update, delete on rows from anon, authenticated;
grant select on rows to anon, authenticated;

-- add rows (up to 300 a call). A row already there keeps its first chance and price; picked only ever turns on.
-- Rows for games already played may arrive with their result (records moved over from a phone or laptop).
create or replace function add_rows(r jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare x jsonb; n int := 0; k timestamptz; res text;
begin
  if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) > 300 then raise exception 'bad batch'; end if;
  for x in select * from jsonb_array_elements(r) loop
    k := to_timestamp((x->>'kickoff')::double precision / 1000);
    res := nullif(x->>'result', '');
    if x->>'mkt' !~ '^[a-z]{2,10}$' or x->>'sport' !~ '^[fbtm]$'
      or length(x->>'event_id') > 40 or length(x->>'market_id') > 12 or length(x->>'outcome_id') > 12 or length(coalesce(x->>'spec', '')) > 40
      or (x->>'chance')::real not between 0 and 1 or (x->>'p0')::real not between 0 and 1 or (x->>'price')::real not between 1 and 1000
      or k < now() - interval '400 days' or k > now() + interval '10 days'
      or length(x::text) > 2000
      or (res is not null and (res not in ('W', 'L', 'P', 'V') or k > now() - interval '90 minutes')) then
      continue;
    end if;
    insert into rows (mkt, event_id, market_id, outcome_id, spec, sport, kickoff, league, home, away, label, chance, p0, price, keys, rule, picked, result, final, settled_at)
    values (x->>'mkt', x->>'event_id', x->>'market_id', x->>'outcome_id', coalesce(x->>'spec', ''), x->>'sport', k,
      left(coalesce(x->>'league', ''), 80), left(coalesce(x->>'home', ''), 80), left(coalesce(x->>'away', ''), 80), left(coalesce(x->>'label', ''), 120),
      (x->>'chance')::real, (x->>'p0')::real, (x->>'price')::real,
      coalesce((select array_agg(left(v, 80)) from (select jsonb_array_elements_text(x->'keys') v limit 6) s), '{}'),
      coalesce(x->'rule', '{}'), coalesce((x->>'picked')::boolean, false), res, left(x->>'final', 20), case when res is null then null else now() end)
    on conflict (mkt, event_id, market_id, outcome_id, spec) do update
      set picked = rows.picked or excluded.picked,
          close = case when rows.kickoff > now() and rows.kickoff < now() + interval '3 hours' then excluded.price else rows.close end,
          result = coalesce(rows.result, excluded.result), final = coalesce(rows.final, excluded.final),
          settled_at = coalesce(rows.settled_at, excluded.settled_at);
    n := n + 1;
  end loop;
  return n;
end $$;

-- fill in results: [{id, result, final}]. Only for rows with no result whose game started 90+ minutes ago.
create or replace function set_results(r jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) > 300 then raise exception 'bad batch'; end if;
  for x in select * from jsonb_array_elements(r) loop
    if x->>'result' not in ('W', 'L', 'P', 'V') then continue; end if;
    update rows set result = x->>'result', final = left(x->>'final', 20), settled_at = now()
      where id = (x->>'id')::bigint and result is null and kickoff < now() - interval '90 minutes';
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- games waiting for a result, oldest first (one event's rows together)
create or replace function due(lim int default 150) returns table (id bigint, event_id text, sport text, market_id text, outcome_id text, spec text, kickoff timestamptz, rule jsonb)
language sql stable security definer set search_path = public as $$
  select id, event_id, sport, market_id, outcome_id, spec, kickoff, rule from rows
  where result is null and kickoff < now() - interval '150 minutes' and kickoff > now() - interval '10 days'
  order by kickoff, event_id limit least(lim, 400)
$$;

-- learning: per group, settled outcomes counted once each, won, and what p0 expected
create or replace function learn() returns table (k text, n bigint, w bigint, e double precision)
language sql stable security definer set search_path = public as $$
  select k, count(*), count(*) filter (where result = 'W'), sum(p0) from (
    select distinct on (event_id, market_id, outcome_id, spec, k) k, result, p0
    from rows, unnest(keys) k where result in ('W', 'L')
  ) s group by k
$$;

-- records: per market, picks settled, won, what the prices needed, and how the pick price compared with the closing price
create or replace function records() returns table (mkt text, n bigint, w bigint, need double precision, nc bigint, clv double precision)
language sql stable security definer set search_path = public as $$
  select mkt, count(*) filter (where result in ('W', 'L')), count(*) filter (where result = 'W'), sum(1 / price) filter (where result in ('W', 'L')),
    count(*) filter (where close is not null), avg(price / close - 1) filter (where close is not null)
  from rows where picked group by mkt
$$;

grant execute on function add_rows(jsonb), set_results(jsonb), due(int), learn(), records() to anon, authenticated;

-- the server worker (server/worker.ts, deployed as the Supabase Edge Function "worker") runs every 15 minutes
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('oddlab-worker', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://mpeffmkroridwxosvehf.supabase.co/functions/v1/worker',
    headers := jsonb_build_object('Authorization', 'Bearer <anon key>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 140000)
$job$);
