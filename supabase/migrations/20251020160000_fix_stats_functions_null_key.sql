-- Migration: Fix update_daily_median and update_daily_volume to handle null normalized_key
-- Issue: Functions fail when listings have stats_included=true but normalized_key=null
-- Solution: Filter out null normalized_key records in the stats calculation
-- Date: 2025-10-20

set check_function_bodies = off;

-- Fix update_daily_median to exclude null normalized_key
drop function if exists update_daily_median(integer);
create or replace function update_daily_median(p_days integer default 365)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_threshold interval := interval '1 day' * greatest(p_days, 30);
  v_now timestamptz := timezone('utc', now());
  v_count integer := 0;
begin
  with stats as (
    select
      l.normalized_key,
      l.post_intent,
      date_trunc('day', l.post_time at time zone 'utc')::date as day,
      round(percentile_cont(0.5) within group (order by l.price_twd)::numeric, 2) as median,
      count(*)::integer as sample_size
    from listings l
    where l.stats_included
      and l.price_twd is not null
      and l.normalized_key is not null  -- Filter out null normalized_key
      and l.post_time >= v_now - v_threshold
    group by 1, 2, 3
  ), upsert as (
    insert into daily_median (normalized_key, post_intent, day, median, sample_size, created_at)
    select s.normalized_key, s.post_intent, s.day, s.median, s.sample_size, v_now
    from stats s
    on conflict (normalized_key, post_intent, day)
    do update
      set median = excluded.median,
          sample_size = excluded.sample_size,
          created_at = v_now
    returning 1
  )
  select count(*) into v_count from upsert;

  -- Retain rolling window plus safety buffer to satisfy trend queries
  delete from daily_median
  where day < (v_now::date - (greatest(p_days, 30) + 14));

  return coalesce(v_count, 0);
end;
$$;

grant execute on function update_daily_median(integer) to service_role;

-- Fix update_daily_volume to exclude null normalized_key
drop function if exists update_daily_volume(integer);
create or replace function update_daily_volume(p_days integer default 365)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_threshold interval := interval '1 day' * greatest(p_days, 30);
  v_now timestamptz := timezone('utc', now());
  v_count integer := 0;
begin
  with volumes as (
    select
      l.normalized_key,
      l.post_intent,
      date_trunc('day', l.post_time at time zone 'utc')::date as day,
      count(*)::integer as volume_count
    from listings l
    where l.stats_included
      and l.normalized_key is not null  -- Filter out null normalized_key
      and l.post_time >= v_now - v_threshold
    group by 1, 2, 3
  ), upsert as (
    insert into daily_volume (normalized_key, post_intent, day, volume_count, created_at)
    select v.normalized_key, v.post_intent, v.day, v.volume_count, v_now
    from volumes v
    on conflict (normalized_key, post_intent, day)
    do update
      set volume_count = excluded.volume_count,
          created_at = v_now
    returning 1
  )
  select count(*) into v_count from upsert;

  delete from daily_volume
  where day < (v_now::date - (greatest(p_days, 30) + 14));

  return coalesce(v_count, 0);
end;
$$;

grant execute on function update_daily_volume(integer) to service_role;

reset check_function_bodies;

-- Comment explaining the fix
comment on function update_daily_median(integer) is
'Calculates daily median prices for products.
Updated 2025-10-20: Added filter to exclude null normalized_key to prevent constraint violations.';

comment on function update_daily_volume(integer) is
'Calculates daily transaction volume for products.
Updated 2025-10-20: Added filter to exclude null normalized_key to prevent constraint violations.';
