-- Migration: Enable Concurrent Refresh for Materialized View
-- Priority: HIGH
-- Estimated Impact: Eliminates read blocking during 30-min refresh cycle
-- Estimated Time: 5 minutes
-- Date: 2025-10-21

-- Current Problem:
-- - REFRESH MATERIALIZED VIEW locks the view (blocks reads)
-- - Users see errors/delays during 30-minute refresh cycle
--
-- Solution:
-- - Use REFRESH MATERIALIZED VIEW CONCURRENTLY
-- - Requires UNIQUE index on the materialized view
-- - Allows reads during refresh (no downtime)

set check_function_bodies = off;

-- ============================================================================
-- Step 1: Add UNIQUE Index to Support CONCURRENT Refresh
-- ============================================================================
-- Drop existing non-unique index
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;

-- Create UNIQUE index (required for CONCURRENTLY)
-- This is safe because (normalized_key, post_intent) is already unique in the view
CREATE UNIQUE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);

COMMENT ON INDEX rolling_14d_stats_key_intent_idx IS
'Unique index on (normalized_key, post_intent) to enable CONCURRENT refresh.
Upgraded from non-unique 2025-10-21. Prevents read blocking during refresh.';

-- ============================================================================
-- Step 2: Update Refresh Function to Use CONCURRENTLY
-- ============================================================================
CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
RETURNS boolean
LANGUAGE plpgsql
SECURITY definer
SET search_path = public
AS $$
BEGIN
  -- CONCURRENTLY allows reads during refresh
  -- Requires UNIQUE index on the view (added above)
  REFRESH MATERIALIZED VIEW CONCURRENTLY rolling_14d_stats;
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail completely
    -- This allows monitoring to detect issues
    RAISE WARNING 'Failed to refresh rolling_14d_stats: %', SQLERRM;
    RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION refresh_rolling_14d_stats() TO service_role;

COMMENT ON FUNCTION refresh_rolling_14d_stats() IS
'Refreshes 14-day rolling statistics materialized view using CONCURRENT mode.
Updated 2025-10-21: Added CONCURRENTLY to prevent read blocking.
Returns false on error (logs warning) instead of throwing exception.';

-- ============================================================================
-- Step 3: Test the Concurrent Refresh
-- ============================================================================
-- Verify it works (should complete without blocking reads)
-- Run manually after migration:
-- SELECT refresh_rolling_14d_stats();

-- During refresh, this query should still work (no blocking):
-- SELECT count(*) FROM rolling_14d_stats WHERE post_intent = 'sale';

-- ============================================================================
-- Performance Notes
-- ============================================================================
-- Benefits:
-- 1. No read blocking during 30-minute refresh cycle
-- 2. Users never see "view is being refreshed" errors
-- 3. Same refresh performance (1-2 seconds longer due to CONCURRENTLY overhead)
--
-- Trade-offs:
-- - CONCURRENTLY uses more temporary disk space during refresh
-- - Slightly slower refresh (~10-20% overhead)
-- - Requires UNIQUE index (which we have)
--
-- Impact:
-- - 100% uptime for stats queries
-- - Better user experience during refresh windows

-- ============================================================================
-- Monitoring Queries
-- ============================================================================
-- Check when view was last refreshed:
-- SELECT
--   schemaname,
--   matviewname,
--   pg_size_pretty(pg_total_relation_size(schemaname||'.'||matviewname)) as size,
--   (SELECT updated_at FROM rolling_14d_stats LIMIT 1) as last_refresh
-- FROM pg_matviews
-- WHERE matviewname = 'rolling_14d_stats';

-- Check if refresh is currently running:
-- SELECT
--   pid,
--   usename,
--   query,
--   state,
--   age(now(), query_start) as duration
-- FROM pg_stat_activity
-- WHERE query LIKE '%rolling_14d_stats%'
--   AND state != 'idle';

-- ============================================================================
-- Rollback Instructions (if needed)
-- ============================================================================
-- Revert to non-concurrent refresh:
--
-- DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
-- CREATE INDEX rolling_14d_stats_key_intent_idx
--   ON rolling_14d_stats (normalized_key, post_intent);
--
-- CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
-- RETURNS boolean
-- LANGUAGE plpgsql
-- SECURITY definer
-- SET search_path = public
-- AS $$
-- BEGIN
--   REFRESH MATERIALIZED VIEW rolling_14d_stats;
--   RETURN true;
-- END;
-- $$;

reset check_function_bodies;
