-- Migration: create listings schema and supporting summary structures
-- Source requirements: .kiro/specs/macshop-radar/requirements.md (6.3, 6.4, 8.4)

-- Ensure required extensions are available for UUID generation
create extension if not exists "pgcrypto";

-- Enumerations derived from data model in mac_shop_radar_summary_brd_prd（最終版_v_1_）.md
create type post_intent_enum as enum ('sale', 'wanted');
create type category_enum as enum ('iphone', 'ipad', 'mac', 'watch', 'airpods');
create type trade_type_enum as enum ('face_to_face', 'shipping', 'both');
create type color_family_enum as enum (
  'black',
  'white',
  'silver',
  'gray',
  'gold',
  'blue',
  'green',
  'purple',
  'red',
  'pink',
  'titanium',
  'other'
);

-- Core listings table capturing normalized PTT MacShop posts
create table listings (
  id uuid primary key default gen_random_uuid(),
  post_url text not null unique,
  post_intent post_intent_enum not null,
  category category_enum not null,
  model text not null,
  capacity integer,
  color_raw text,
  color_series text,
  color_family color_family_enum,
  price_twd integer not null check (price_twd > 0),
  trade_type trade_type_enum,
  post_time timestamptz not null,
  seller_id text,
  sold_or_acquired boolean not null default false,
  chip text,
  ram_gb integer,
  ssd_gb integer,
  year integer,
  normalized_key text not null,
  stats_included boolean not null default true,
  overall_confidence double precision not null check (overall_confidence between 0 and 1),
  raw_title text not null,
  raw_content text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint listings_capacity_positive check (capacity is null or capacity > 0),
  constraint listings_ram_positive check (ram_gb is null or ram_gb > 0),
  constraint listings_ssd_positive check (ssd_gb is null or ssd_gb > 0),
  constraint listings_year_reasonable check (
    year is null or (year between 2000 and extract(year from timezone('utc', now()))::integer + 1)
  )
);

-- Helpful indexes to optimize listing queries
create index listings_category_model_capacity_intent_post_time_idx
  on listings (category, model, capacity, post_intent, post_time desc);

create index listings_normalized_key_intent_post_time_idx
  on listings (normalized_key, post_intent, post_time desc);

create index listings_post_time_idx
  on listings (post_time desc);

-- 14-day rolling stats materialized view for quick lookups
create materialized view rolling_14d_stats as
select
  l.normalized_key,
  l.post_intent,
  percentile_cont(0.5) within group (order by l.price_twd) as median,
  percentile_cont(0.25) within group (order by l.price_twd) as p25,
  percentile_cont(0.75) within group (order by l.price_twd) as p75,
  count(*)::integer as sample_size,
  timezone('utc', now()) as updated_at
from listings l
where l.stats_included
  and l.post_time >= timezone('utc', now()) - interval '14 days'
group by l.normalized_key, l.post_intent;

create index rolling_14d_stats_key_intent_idx
  on rolling_14d_stats (normalized_key, post_intent);

-- Daily median and volume summary tables populated by scheduled jobs
create table daily_median (
  id bigserial primary key,
  normalized_key text not null,
  post_intent post_intent_enum not null,
  day date not null,
  median numeric(12,2) not null,
  sample_size integer not null check (sample_size >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create unique index daily_median_key_intent_day_idx
  on daily_median (normalized_key, post_intent, day);

create table daily_volume (
  id bigserial primary key,
  normalized_key text not null,
  post_intent post_intent_enum not null,
  day date not null,
  volume_count integer not null check (volume_count >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create unique index daily_volume_key_intent_day_idx
  on daily_volume (normalized_key, post_intent, day);

