-- Migration: create scrape execution log table
-- Purpose: Track execution status and failures for the scrape-ptt Edge Function
-- Requirements: 4.1, 4.2

-- Create status enum for scrape executions
create type scrape_status_enum as enum ('running', 'success', 'failed', 'partial');

-- Execution log table to track scrape runs
create table scrape_execution_log (
  id uuid primary key default gen_random_uuid(),
  function_name text not null default 'scrape-ptt',
  status scrape_status_enum not null,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  posts_processed integer default 0,
  posts_inserted integer default 0,
  posts_failed integer default 0,
  stopped_early boolean default false,
  error_message text,
  error_details jsonb,
  created_at timestamptz not null default timezone('utc', now()),

  constraint execution_log_posts_positive check (
    posts_processed >= 0 and
    posts_inserted >= 0 and
    posts_failed >= 0
  ),
  constraint execution_log_completed_after_start check (
    completed_at is null or completed_at >= started_at
  )
);

-- Index for querying recent executions
create index scrape_execution_log_function_started_idx
  on scrape_execution_log (function_name, started_at desc);

-- Index for finding failed executions
create index scrape_execution_log_status_started_idx
  on scrape_execution_log (status, started_at desc);

-- Create a view for monitoring recent scrape activity
create view scrape_execution_summary as
select
  function_name,
  count(*) filter (where status = 'success') as success_count,
  count(*) filter (where status = 'failed') as failed_count,
  count(*) filter (where status = 'partial') as partial_count,
  sum(posts_inserted) as total_posts_inserted,
  sum(posts_failed) as total_posts_failed,
  max(started_at) as last_run_at,
  max(completed_at) filter (where status = 'success') as last_success_at
from scrape_execution_log
where started_at >= timezone('utc', now()) - interval '24 hours'
group by function_name;

-- Comment on table and important columns
comment on table scrape_execution_log is 'Tracks execution status and metrics for scheduled scrape jobs';
comment on column scrape_execution_log.status is 'Execution status: running, success (completed normally), failed (error occurred), partial (some posts failed)';
comment on column scrape_execution_log.stopped_early is 'True if scraping stopped early due to encountering existing post_url';
comment on column scrape_execution_log.error_details is 'JSON array of detailed error messages for debugging';
