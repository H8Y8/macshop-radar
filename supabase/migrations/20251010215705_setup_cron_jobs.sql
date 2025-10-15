-- Migration: Setup cron jobs for Edge Functions
-- Requirements: Task 12 (scrape-ptt every 5 minutes), Task 13 (calculate-stats every 30 minutes)
--
-- Note: This migration sets up the pg_cron extension and creates placeholder jobs.
-- The actual cron jobs should be configured via Supabase Dashboard for security.
--
-- To configure via Dashboard:
-- 1. Go to Database → Integrations → Cron
-- 2. Create job for scrape-ptt: */5 * * * * (every 5 minutes)
-- 3. Create job for calculate-stats: */30 * * * * (every 30 minutes)

-- Enable pg_cron extension if not already enabled
create extension if not exists pg_cron with schema extensions;

-- Grant necessary permissions
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Enable pg_net extension for HTTP requests
create extension if not exists pg_net with schema extensions;

-- Create a helper function to invoke Edge Functions
-- This can be called from cron jobs set up in the Dashboard
create or replace function invoke_edge_function(function_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  api_url text;
  service_key text;
  response_id bigint;
begin
  -- Get project URL (should be set as database setting)
  api_url := current_setting('app.supabase_url', true);
  service_key := current_setting('app.service_role_key', true);

  if api_url is null or service_key is null then
    raise exception 'Database settings app.supabase_url and app.service_role_key must be configured';
  end if;

  -- Make async HTTP request to Edge Function
  select net.http_post(
    url := api_url || '/functions/v1/' || function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_key
    ),
    body := '{}'::jsonb
  ) into response_id;

  return jsonb_build_object('request_id', response_id);
end;
$$;

-- Grant execute permission
grant execute on function invoke_edge_function(text) to postgres;

-- Create cron job wrappers
create or replace function cron_scrape_ptt()
returns void
language sql
security definer
as $$
  select invoke_edge_function('scrape-ptt');
$$;

create or replace function cron_calculate_stats()
returns void
language sql
security definer
as $$
  select invoke_edge_function('calculate-stats');
$$;

-- Grant execute permissions
grant execute on function cron_scrape_ptt() to postgres;
grant execute on function cron_calculate_stats() to postgres;

-- Instructions for setting up cron jobs:
comment on function cron_scrape_ptt() is
'Call this function from pg_cron to trigger scrape-ptt Edge Function.
Recommended schedule: */5 * * * * (every 5 minutes).
Setup via Dashboard: Database → Integrations → Cron → Create job with SQL: SELECT cron_scrape_ptt();';

comment on function cron_calculate_stats() is
'Call this function from pg_cron to trigger calculate-stats Edge Function.
Recommended schedule: */30 * * * * (every 30 minutes).
Setup via Dashboard: Database → Integrations → Cron → Create job with SQL: SELECT cron_calculate_stats();';

-- Note: Before using these functions, set the database configuration:
--
-- ALTER DATABASE postgres SET app.supabase_url = 'https://qjznbrwecucymzjizxyd.supabase.co';
-- ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key';
--
-- Or set them at session level for testing:
-- SET app.supabase_url = 'https://qjznbrwecucymzjizxyd.supabase.co';
-- SET app.service_role_key = 'your-service-role-key';
