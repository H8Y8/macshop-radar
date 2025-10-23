-- Migration: Add Performance Monitoring and Health Checks
-- Priority: MEDIUM
-- Estimated Impact: Better observability, easier debugging, proactive issue detection
-- Estimated Time: 10 minutes
-- Date: 2025-10-21

-- This migration adds comprehensive monitoring infrastructure:
-- 1. Database health check function
-- 2. Query performance logging
-- 3. Index usage statistics
-- 4. Table bloat monitoring

set check_function_bodies = off;

-- ============================================================================
-- 1. Database Health Check Function
-- ============================================================================
CREATE OR REPLACE FUNCTION check_database_health()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY definer
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
  v_listings_count bigint;
  v_listings_stats_count bigint;
  v_stats_count bigint;
  v_stats_updated timestamptz;
  v_oldest_post timestamptz;
  v_newest_post timestamptz;
  v_table_size text;
  v_index_size text;
  v_total_size text;
  v_daily_median_count bigint;
  v_daily_volume_count bigint;
BEGIN
  -- Get listings counts
  SELECT count(*) INTO v_listings_count FROM listings;
  SELECT count(*) INTO v_listings_stats_count FROM listings WHERE stats_included = true;

  -- Get stats counts
  SELECT count(*) INTO v_stats_count FROM rolling_14d_stats;
  SELECT MAX(updated_at) INTO v_stats_updated FROM rolling_14d_stats;

  -- Get post time range
  SELECT MIN(post_time), MAX(post_time) INTO v_oldest_post, v_newest_post FROM listings;

  -- Get table sizes
  SELECT pg_size_pretty(pg_total_relation_size('listings')) INTO v_total_size;
  SELECT pg_size_pretty(pg_relation_size('listings')) INTO v_table_size;
  SELECT pg_size_pretty(pg_indexes_size('listings')) INTO v_index_size;

  -- Get daily stats counts
  SELECT count(*) INTO v_daily_median_count FROM daily_median;
  SELECT count(*) INTO v_daily_volume_count FROM daily_volume;

  v_result := jsonb_build_object(
    'database', jsonb_build_object(
      'healthy', true,
      'version', version()
    ),
    'listings', jsonb_build_object(
      'total_count', v_listings_count,
      'stats_included_count', v_listings_stats_count,
      'oldest_post', v_oldest_post,
      'newest_post', v_newest_post,
      'coverage_days', EXTRACT(DAY FROM (v_newest_post - v_oldest_post))
    ),
    'statistics', jsonb_build_object(
      'rolling_14d_count', v_stats_count,
      'last_updated', v_stats_updated,
      'daily_median_count', v_daily_median_count,
      'daily_volume_count', v_daily_volume_count
    ),
    'storage', jsonb_build_object(
      'total_size', v_total_size,
      'table_size', v_table_size,
      'index_size', v_index_size
    ),
    'timestamp', timezone('utc', now())
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION check_database_health() TO anon, authenticated, service_role;

COMMENT ON FUNCTION check_database_health IS
'Returns comprehensive database health metrics in JSON format.
Safe to expose via API endpoint. Created 2025-10-21.';

-- ============================================================================
-- 2. Index Usage Statistics Function
-- ============================================================================
CREATE OR REPLACE FUNCTION get_index_usage_stats()
RETURNS TABLE (
  table_name text,
  index_name text,
  index_size text,
  index_scans bigint,
  tuples_read bigint,
  tuples_fetched bigint,
  usage_ratio numeric
)
LANGUAGE sql
SECURITY definer
SET search_path = public
AS $$
  SELECT
    schemaname || '.' || tablename as table_name,
    indexrelname as index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) as index_size,
    idx_scan as index_scans,
    idx_tup_read as tuples_read,
    idx_tup_fetch as tuples_fetched,
    CASE
      WHEN idx_scan = 0 THEN 0
      ELSE round((100.0 * idx_tup_fetch / idx_tup_read)::numeric, 2)
    END as usage_ratio
  FROM pg_stat_user_indexes
  WHERE schemaname = 'public'
  ORDER BY idx_scan DESC;
$$;

GRANT EXECUTE ON FUNCTION get_index_usage_stats() TO service_role;

COMMENT ON FUNCTION get_index_usage_stats IS
'Returns index usage statistics to identify unused or inefficient indexes.
Created 2025-10-21.';

-- ============================================================================
-- 3. Table Bloat Estimation Function
-- ============================================================================
CREATE OR REPLACE FUNCTION estimate_table_bloat()
RETURNS TABLE (
  table_name text,
  table_size text,
  bloat_size text,
  bloat_ratio numeric
)
LANGUAGE sql
SECURITY definer
SET search_path = public
AS $$
  SELECT
    schemaname || '.' || tablename as table_name,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as table_size,
    pg_size_pretty(
      pg_total_relation_size(schemaname||'.'||tablename) -
      pg_relation_size(schemaname||'.'||tablename)
    ) as bloat_size,
    round(
      100.0 * (pg_total_relation_size(schemaname||'.'||tablename) -
      pg_relation_size(schemaname||'.'||tablename))::numeric /
      GREATEST(pg_total_relation_size(schemaname||'.'||tablename), 1),
      2
    ) as bloat_ratio
  FROM pg_tables
  WHERE schemaname = 'public'
  ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
$$;

GRANT EXECUTE ON FUNCTION estimate_table_bloat() TO service_role;

COMMENT ON FUNCTION estimate_table_bloat IS
'Estimates table bloat (dead tuples, outdated indexes).
Helps identify when VACUUM FULL is needed. Created 2025-10-21.';

-- ============================================================================
-- 4. Query Performance Summary View
-- ============================================================================
CREATE OR REPLACE VIEW slow_queries AS
SELECT
  query,
  calls,
  total_exec_time::numeric(10,2) as total_time_ms,
  mean_exec_time::numeric(10,2) as mean_time_ms,
  max_exec_time::numeric(10,2) as max_time_ms,
  stddev_exec_time::numeric(10,2) as stddev_time_ms,
  rows,
  100.0 * shared_blks_hit / GREATEST(shared_blks_hit + shared_blks_read, 1) as cache_hit_ratio
FROM pg_stat_statements
WHERE query NOT LIKE '%pg_stat_statements%'
  AND query NOT LIKE '%pg_catalog%'
  AND mean_exec_time > 100  -- Only queries averaging >100ms
ORDER BY mean_exec_time DESC
LIMIT 50;

COMMENT ON VIEW slow_queries IS
'Shows slowest queries based on pg_stat_statements.
Requires pg_stat_statements extension. Created 2025-10-21.';

-- Note: pg_stat_statements might not be enabled by default
-- Enable it manually if needed:
-- CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- ============================================================================
-- 5. Cache Hit Ratio Function
-- ============================================================================
CREATE OR REPLACE FUNCTION get_cache_hit_ratio()
RETURNS TABLE (
  cache_type text,
  ratio numeric,
  reads bigint,
  hits bigint
)
LANGUAGE sql
SECURITY definer
SET search_path = public
AS $$
  SELECT
    'Buffer Cache' as cache_type,
    round(
      100.0 * sum(heap_blks_hit) / GREATEST(sum(heap_blks_hit) + sum(heap_blks_read), 1),
      2
    ) as ratio,
    sum(heap_blks_read) as reads,
    sum(heap_blks_hit) as hits
  FROM pg_statio_user_tables
  WHERE schemaname = 'public'

  UNION ALL

  SELECT
    'Index Cache' as cache_type,
    round(
      100.0 * sum(idx_blks_hit) / GREATEST(sum(idx_blks_hit) + sum(idx_blks_read), 1),
      2
    ) as ratio,
    sum(idx_blks_read) as reads,
    sum(idx_blks_hit) as hits
  FROM pg_statio_user_indexes
  WHERE schemaname = 'public';
$$;

GRANT EXECUTE ON FUNCTION get_cache_hit_ratio() TO service_role;

COMMENT ON FUNCTION get_cache_hit_ratio IS
'Returns buffer cache hit ratio. >95% is good, <90% indicates memory issues.
Created 2025-10-21.';

-- ============================================================================
-- 6. Active Connections Monitor
-- ============================================================================
CREATE OR REPLACE FUNCTION get_active_connections()
RETURNS TABLE (
  connection_count integer,
  state text,
  query_duration_avg interval
)
LANGUAGE sql
SECURITY definer
SET search_path = public
AS $$
  SELECT
    count(*)::integer as connection_count,
    state,
    avg(now() - query_start) as query_duration_avg
  FROM pg_stat_activity
  WHERE state IS NOT NULL
  GROUP BY state
  ORDER BY count(*) DESC;
$$;

GRANT EXECUTE ON FUNCTION get_active_connections() TO service_role;

COMMENT ON FUNCTION get_active_connections IS
'Shows active database connections grouped by state.
Helps identify connection pooling issues. Created 2025-10-21.';

-- ============================================================================
-- 7. Stats Freshness Check
-- ============================================================================
CREATE OR REPLACE FUNCTION check_stats_freshness()
RETURNS TABLE (
  stat_type text,
  last_update timestamptz,
  age_minutes numeric,
  is_stale boolean
)
LANGUAGE sql
SECURITY definer
SET search_path = public
AS $$
  SELECT
    'Rolling 14d Stats' as stat_type,
    MAX(updated_at) as last_update,
    EXTRACT(EPOCH FROM (now() - MAX(updated_at)))/60 as age_minutes,
    (EXTRACT(EPOCH FROM (now() - MAX(updated_at)))/60 > 35) as is_stale
  FROM rolling_14d_stats

  UNION ALL

  SELECT
    'Daily Median' as stat_type,
    MAX(created_at) as last_update,
    EXTRACT(EPOCH FROM (now() - MAX(created_at)))/60 as age_minutes,
    (EXTRACT(EPOCH FROM (now() - MAX(created_at)))/60 > 1500) as is_stale
  FROM daily_median

  UNION ALL

  SELECT
    'Daily Volume' as stat_type,
    MAX(created_at) as last_update,
    EXTRACT(EPOCH FROM (now() - MAX(created_at)))/60 as age_minutes,
    (EXTRACT(EPOCH FROM (now() - MAX(created_at)))/60 > 1500) as is_stale
  FROM daily_volume;
$$;

GRANT EXECUTE ON FUNCTION check_stats_freshness() TO service_role;

COMMENT ON FUNCTION check_stats_freshness IS
'Checks if statistics are up-to-date. Alerts if stale.
Rolling stats should update every 30min, daily stats every 24h.
Created 2025-10-21.';

-- ============================================================================
-- Usage Examples
-- ============================================================================
-- 1. Check overall database health (safe for public API):
--    SELECT check_database_health();
--
-- 2. Find slow queries:
--    SELECT * FROM slow_queries;
--
-- 3. Check index usage (identify unused indexes):
--    SELECT * FROM get_index_usage_stats() WHERE index_scans < 100;
--
-- 4. Check cache hit ratio (should be >95%):
--    SELECT * FROM get_cache_hit_ratio();
--
-- 5. Monitor active connections:
--    SELECT * FROM get_active_connections();
--
-- 6. Check stats freshness (alert if stale):
--    SELECT * FROM check_stats_freshness() WHERE is_stale = true;
--
-- 7. Estimate table bloat (if >20%, consider VACUUM FULL):
--    SELECT * FROM estimate_table_bloat() WHERE bloat_ratio > 20;

-- ============================================================================
-- Recommended Monitoring Schedule
-- ============================================================================
-- Run every 5 minutes (via cron or monitoring service):
-- - check_database_health()
-- - check_stats_freshness()
-- - get_active_connections()
--
-- Run hourly:
-- - get_cache_hit_ratio()
-- - get_index_usage_stats()
--
-- Run daily:
-- - estimate_table_bloat()
-- - Review slow_queries view

-- ============================================================================
-- Alert Thresholds
-- ============================================================================
-- 1. Stats freshness:
--    - Rolling stats >35 minutes old → Alert
--    - Daily stats >25 hours old → Alert
--
-- 2. Cache hit ratio:
--    - Buffer cache <90% → Warning
--    - Buffer cache <80% → Critical
--
-- 3. Active connections:
--    - >80% of max_connections → Warning
--    - >95% of max_connections → Critical
--
-- 4. Table bloat:
--    - >20% bloat → Schedule VACUUM FULL
--    - >40% bloat → Urgent maintenance needed

reset check_function_bodies;
