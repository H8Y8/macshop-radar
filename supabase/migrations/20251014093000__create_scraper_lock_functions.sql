-- Expose advisory lock helpers for scraper concurrency control
-- Enables Edge Functions to coordinate without repeated Gemini invocations

create or replace function public.acquire_scraper_lock(lock_key bigint)
returns boolean
language sql
security definer
set search_path = public
as $$
  select pg_try_advisory_lock(lock_key);
$$;

comment on function public.acquire_scraper_lock(bigint)
  is 'Attempt to acquire a global scraper lock; returns true when lock granted.';

grant execute on function public.acquire_scraper_lock(bigint)
  to authenticated, service_role, anon;


create or replace function public.release_scraper_lock(lock_key bigint)
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_unlock(lock_key);
$$;

comment on function public.release_scraper_lock(bigint)
  is 'Release the global scraper advisory lock if held by the current session.';

grant execute on function public.release_scraper_lock(bigint)
  to authenticated, service_role, anon;
