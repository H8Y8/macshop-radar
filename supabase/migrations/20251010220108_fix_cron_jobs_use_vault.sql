-- Migration: Fix cron jobs to use Supabase Vault for credentials
-- This migration replaces the database settings approach with Vault-based secrets

-- Drop the old functions
drop function if exists invoke_edge_function(text);
drop function if exists cron_scrape_ptt();
drop function if exists cron_calculate_stats();

-- Create an improved helper function that uses Vault for the service key
create or replace function invoke_edge_function(
  function_name text,
  api_url text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  service_key text;
  response_id bigint;
begin
  -- Get service role key from Vault
  -- Note: The secret must be stored in Vault with name 'service_role_key'
  select decrypted_secret into service_key
  from vault.decrypted_secrets
  where name = 'service_role_key'
  limit 1;

  if service_key is null then
    raise exception 'Service role key not found in Vault. Please add it with name "service_role_key"';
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

  return jsonb_build_object('request_id', response_id, 'function', function_name);
end;
$$;

grant execute on function invoke_edge_function(text, text) to postgres;

-- Create cron job wrapper for scrape-ptt
-- URL is hardcoded as it's not sensitive
create or replace function cron_scrape_ptt()
returns jsonb
language sql
security definer
as $$
  select invoke_edge_function('scrape-ptt', 'https://qjznbrwecucymzjizxyd.supabase.co');
$$;

-- Create cron job wrapper for calculate-stats
create or replace function cron_calculate_stats()
returns jsonb
language sql
security definer
as $$
  select invoke_edge_function('calculate-stats', 'https://qjznbrwecucymzjizxyd.supabase.co');
$$;

grant execute on function cron_scrape_ptt() to postgres;
grant execute on function cron_calculate_stats() to postgres;

-- Update function comments with new instructions
comment on function cron_scrape_ptt() is
'Triggers scrape-ptt Edge Function via HTTP request.
Uses service_role_key from Vault for authentication.
Schedule: */5 * * * * (every 5 minutes)
Setup: Create cron job in Dashboard with SQL: SELECT cron_scrape_ptt();';

comment on function cron_calculate_stats() is
'Triggers calculate-stats Edge Function via HTTP request.
Uses service_role_key from Vault for authentication.
Schedule: */30 * * * * (every 30 minutes)
Setup: Create cron job in Dashboard with SQL: SELECT cron_calculate_stats();';

-- Instructions for storing the service role key in Vault:
comment on function invoke_edge_function(text, text) is
'Helper function to invoke Edge Functions using Vault credentials.
Before use, store the service role key in Vault:
1. Go to Supabase Dashboard → Project Settings → Vault
2. Click "Add new secret"
3. Name: service_role_key
4. Value: Your service role key from Settings → API
5. Click "Save"';
