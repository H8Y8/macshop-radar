-- Migration: Add min_price and max_price to rolling_14d_stats materialized view
-- Task 18: Fix rolling_14d_stats to include min and max price fields

-- Drop the existing materialized view and its index
drop index if exists rolling_14d_stats_key_intent_idx;
drop materialized view if exists rolling_14d_stats;

-- Recreate the materialized view with min_price and max_price
create materialized view rolling_14d_stats as
select
  l.normalized_key,
  l.post_intent,
  percentile_cont(0.5) within group (order by l.price_twd) as median,
  percentile_cont(0.25) within group (order by l.price_twd) as p25,
  percentile_cont(0.75) within group (order by l.price_twd) as p75,
  min(l.price_twd) as min_price,
  max(l.price_twd) as max_price,
  count(*)::integer as sample_size,
  timezone('utc', now()) as updated_at
from listings l
where l.stats_included
  and l.post_time >= timezone('utc', now()) - interval '14 days'
group by l.normalized_key, l.post_intent;

-- Recreate the index
create index rolling_14d_stats_key_intent_idx
  on rolling_14d_stats (normalized_key, post_intent);
