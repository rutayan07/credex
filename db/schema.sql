-- Meterline: the two tables and three functions the AI intake needs.
-- Run once in the Supabase SQL editor on the project the intake points at.
-- Nothing here is used by the manual calculator, which runs entirely in the browser.

-- One row per UTC day. spent_usd is the running total of reserved estimates,
-- requests is the number of intakes that day.
create table if not exists llm_spend (
  day date primary key,
  spent_usd numeric not null default 0,
  requests int not null default 0
);

-- One row per (salted ip hash, window index). No raw address is ever stored.
create table if not exists ip_requests (
  bucket text primary key,
  window_start timestamptz not null default now(),
  count int not null default 0
);

-- Reserve one request's estimated cost.
--
-- This is a single statement on purpose. INSERT ... ON CONFLICT DO UPDATE takes
-- a row lock on the day's row, re-reads it under that lock, and applies the
-- WHERE guard to the *current* values. Two concurrent requests therefore
-- serialise: the second one sees the first one's increment. If the guard fails
-- the update is skipped, RETURNING yields no row, and the caller reads that as
-- "cap reached". Reading the total first and writing it afterwards would let
-- both requests pass the same check, which is the bug this avoids.
create or replace function reserve_llm_budget(
  p_estimate numeric,
  p_cap numeric,
  p_max_requests int
) returns table (spent_usd numeric, requests int)
language sql
as $$
  insert into llm_spend (day, spent_usd, requests)
  values ((now() at time zone 'utc')::date, p_estimate, 1)
  on conflict (day) do update
    set spent_usd = llm_spend.spent_usd + p_estimate,
        requests = llm_spend.requests + 1
    where llm_spend.spent_usd + p_estimate <= p_cap
      and llm_spend.requests < p_max_requests
  returning llm_spend.spent_usd, llm_spend.requests;
$$;

-- Give the estimate back when the provider call failed, so a broken key or a
-- timeout does not eat the day's budget. Never lets a counter go negative.
create or replace function release_llm_budget(p_estimate numeric)
returns void
language sql
as $$
  update llm_spend
     set spent_usd = greatest(spent_usd - p_estimate, 0),
         requests = greatest(requests - 1, 0)
   where day = (now() at time zone 'utc')::date;
$$;

-- Per-window per-ip counter. Same single-statement trick: the ON CONFLICT
-- update is conditional on the stored count, so the limit cannot be exceeded by
-- two requests arriving at once.
create or replace function hit_ip_limit(
  p_bucket text,
  p_limit int,
  p_window_seconds int
) returns table (allowed boolean)
language sql
as $$
  insert into ip_requests (bucket, window_start, count)
  values (p_bucket, now(), 1)
  on conflict (bucket) do update
    set count = case
          when ip_requests.window_start < now() - make_interval(secs => p_window_seconds)
            then 1
          else ip_requests.count + 1
        end,
        window_start = case
          when ip_requests.window_start < now() - make_interval(secs => p_window_seconds)
            then now()
          else ip_requests.window_start
        end
  returning ip_requests.count <= p_limit as allowed;
$$;
