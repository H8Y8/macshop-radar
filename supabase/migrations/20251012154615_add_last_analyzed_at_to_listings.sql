-- Migration: Add last_analyzed_at column to listings table
-- Purpose: Track when each listing was last analyzed by LM Studio
-- This prevents re-analyzing the same records repeatedly

-- Add the last_analyzed_at column if it doesn't exist
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_name = 'listings' and column_name = 'last_analyzed_at'
  ) then
    alter table listings add column last_analyzed_at timestamptz;
  end if;
end $$;

-- Create index for efficient querying of unanalyzed or stale records (if not exists)
create index if not exists listings_last_analyzed_at_idx
  on listings (last_analyzed_at nulls first);

-- Add comment to explain the column's purpose
comment on column listings.last_analyzed_at is
  'Timestamp of the last LM Studio analysis. NULL means never analyzed, or analyzed before this column was added.';
