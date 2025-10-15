-- Migration: define database routines for scheduled statistics calculations
-- Requirements: 2.1, 2.2, 8.5

set check_function_bodies = off;

create or replace function refresh_rolling_14d_stats()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  refresh materialized view rolling_14d_stats;
  return true;
end;
$$;

grant execute on function refresh_rolling_14d_stats() to service_role;

drop function if exists update_daily_median();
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

drop function if exists update_daily_volume();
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

create or replace function calculate_popular_models(
  p_intent post_intent_enum default 'sale',
  p_limit integer default 50
)
returns table (
  normalized_key text,
  post_intent post_intent_enum,
  median numeric,
  p25 numeric,
  p75 numeric,
  sample_size integer,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.normalized_key,
    r.post_intent,
    r.median,
    r.p25,
    r.p75,
    r.sample_size,
    r.updated_at
  from rolling_14d_stats r
  where r.post_intent = p_intent
  order by r.sample_size desc, r.median desc
  limit least(p_limit, 200);
$$;

grant execute on function calculate_popular_models(post_intent_enum, integer) to service_role;

reset check_function_bodies;
