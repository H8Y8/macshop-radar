# Backend Optimization Implementation Guide

**Target Timeline**: 6 days
**Risk Level**: Low to Medium
**Estimated Performance Improvement**: 40-80%

---

## Quick Reference

### Migration Files Created
1. `/supabase/migrations/20251021000000_add_partial_indexes.sql` - Partial indexes (HIGH priority)
2. `/supabase/migrations/20251021000001_enable_concurrent_refresh.sql` - Concurrent materialized view (HIGH priority)
3. `/supabase/migrations/20251021000002_incremental_stats_table.sql` - Incremental stats (HIGH priority)
4. `/supabase/migrations/20251021000003_add_performance_monitoring.sql` - Monitoring (MEDIUM priority)

### Performance Targets

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Latest listings API | 200ms | 80ms | 60% |
| Rolling stats query | 80ms | 30ms | 62% |
| Stats refresh time | 8s | 1s | 87% |
| Stats update lag | 30min | <1s | 99.9% |

---

## Day 1-2: Quick Wins (High Priority)

### Task 1.1: Deploy Partial Indexes

**Time**: 2-3 hours
**Risk**: Low
**Impact**: Immediate 30-50% query speedup

#### Steps:

1. **Review the migration file**:
```bash
cat /Users/ethan/code/macshop-radar/supabase/migrations/20251021000000_add_partial_indexes.sql
```

2. **Run migration**:
```bash
# Local testing
supabase db reset

# Production deployment
supabase db push
```

3. **Verify indexes created**:
```sql
-- Check index creation
SELECT
  schemaname,
  tablename,
  indexname,
  pg_size_pretty(pg_relation_size(indexname::regclass)) as index_size
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'listings'
ORDER BY indexname;
```

4. **Test query performance**:
```sql
-- Before optimization (should NOT use partial index):
EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM listings
WHERE post_intent = 'sale'
  AND post_time >= now() - interval '72 hours'
ORDER BY post_time DESC
LIMIT 50;

-- After optimization (should use listings_stats_included_intent_time_idx):
EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM listings
WHERE stats_included = true
  AND post_intent = 'sale'
  AND post_time >= now() - interval '72 hours'
ORDER BY post_time DESC
LIMIT 50;
```

**Expected Result**: Query plan shows "Index Scan using listings_stats_included_intent_time_idx"

**Success Criteria**:
- [ ] All 4 partial indexes created successfully
- [ ] Query plan uses new indexes
- [ ] Query execution time reduced by 30%+
- [ ] No errors in application logs

---

### Task 1.2: Enable Concurrent Materialized View Refresh

**Time**: 1-2 hours
**Risk**: Low
**Impact**: Eliminates read blocking during refresh

#### Steps:

1. **Review the migration**:
```bash
cat /Users/ethan/code/macshop-radar/supabase/migrations/20251021000001_enable_concurrent_refresh.sql
```

2. **Deploy migration**:
```bash
supabase db push
```

3. **Test concurrent refresh**:
```sql
-- In one session, start refresh:
SELECT refresh_rolling_14d_stats();

-- In another session, immediately try to read (should NOT block):
SELECT count(*) FROM rolling_14d_stats WHERE post_intent = 'sale';
```

4. **Monitor refresh performance**:
```sql
-- Check if refresh is running:
SELECT
  pid,
  query,
  state,
  age(now(), query_start) as duration
FROM pg_stat_activity
WHERE query LIKE '%rolling_14d_stats%';
```

**Success Criteria**:
- [ ] UNIQUE index created on materialized view
- [ ] Refresh function updated to use CONCURRENTLY
- [ ] Read queries don't block during refresh
- [ ] Refresh completes successfully

---

### Task 1.3: Add Response Caching

**Time**: 2-3 hours
**Risk**: Low
**Impact**: 60-80% reduction in server load

#### Code Changes:

**File**: `/Users/ethan/code/macshop-radar/apps/web/src/lib/apiUtils.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

// Generate ETag from response data
function generateETag(data: any): string {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex");
  return `"${hash.substring(0, 16)}"`;
}

export function createApiResponse(data: any, request: NextRequest) {
  // Check client's cached version
  const etag = generateETag(data);
  const clientETag = request.headers.get("if-none-match");

  if (clientETag === etag) {
    // Client has fresh cached version
    return new Response(null, {
      status: 304,
      headers: {
        "ETag": etag,
        "Cache-Control": "public, max-age=600",
      },
    });
  }

  const response = NextResponse.json(data);

  // Add caching headers
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("ETag", etag);
  response.headers.set(
    "Cache-Control",
    "public, max-age=600, s-maxage=600, stale-while-revalidate=60"
  );
  response.headers.set("Vary", "Accept-Encoding");

  return response;
}
```

**Testing**:
```bash
# First request (cache miss)
curl -i http://localhost:3000/api/latest?intent=sale

# Note the ETag header, then make second request with it
curl -i -H 'If-None-Match: "abc123..."' http://localhost:3000/api/latest?intent=sale

# Should return 304 Not Modified
```

**Success Criteria**:
- [ ] ETag header present in all API responses
- [ ] 304 responses returned for unchanged data
- [ ] Cache-Control headers set correctly
- [ ] CDN properly caches responses

---

### Task 1.4: Add Performance Monitoring

**Time**: 1-2 hours
**Risk**: Low
**Impact**: Better observability

#### Steps:

1. **Deploy monitoring migration**:
```bash
supabase db push
```

2. **Test health check endpoint**:

**Create file**: `/Users/ethan/code/macshop-radar/apps/web/src/app/api/health/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase.rpc("check_database_health");

    if (error) {
      return NextResponse.json(
        {
          status: "unhealthy",
          error: error.message,
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "healthy",
      ...data,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
```

3. **Test monitoring queries**:
```sql
-- Check database health
SELECT check_database_health();

-- Check stats freshness
SELECT * FROM check_stats_freshness();

-- Check cache hit ratio (should be >95%)
SELECT * FROM get_cache_hit_ratio();
```

**Success Criteria**:
- [ ] Health check endpoint returns 200 OK
- [ ] All monitoring functions work
- [ ] No errors in logs

---

## Day 3-4: Incremental Stats (High Priority)

### Task 2.1: Deploy Incremental Stats Table

**Time**: 4-6 hours
**Risk**: Medium
**Impact**: 90% reduction in stats calculation time

#### Steps:

1. **Review migration carefully**:
```bash
cat /Users/ethan/code/macshop-radar/supabase/migrations/20251021000002_incremental_stats_table.sql
```

2. **Deploy migration** (creates table, does NOT enable trigger yet):
```bash
supabase db push
```

3. **Populate initial data from existing materialized view**:
```sql
-- Copy existing stats to new table
INSERT INTO rolling_14d_stats_v2 (
  normalized_key, post_intent, median, p25, p75,
  min_price, max_price, sample_size, updated_at
)
SELECT
  normalized_key, post_intent, median, p25, p75,
  min_price, max_price, sample_size, updated_at
FROM rolling_14d_stats
ON CONFLICT (normalized_key, post_intent) DO NOTHING;
```

4. **Verify data integrity**:
```sql
-- Compare row counts
SELECT
  (SELECT count(*) FROM rolling_14d_stats) as old_count,
  (SELECT count(*) FROM rolling_14d_stats_v2) as new_count;

-- Compare sample stats (should be identical)
SELECT
  old.normalized_key,
  old.median as old_median,
  new.median as new_median,
  old.sample_size as old_samples,
  new.sample_size as new_samples
FROM rolling_14d_stats old
INNER JOIN rolling_14d_stats_v2 new USING (normalized_key, post_intent)
WHERE old.normalized_key LIKE 'iphone::iPhone 15%'
  AND old.post_intent = 'sale'
LIMIT 10;
```

5. **Test incremental update for one product**:
```sql
-- Manually test the update function
SELECT update_rolling_stats_for_key('iphone::iPhone 15 Pro::256', 'sale');

-- Verify it updated
SELECT * FROM rolling_14d_stats_v2
WHERE normalized_key = 'iphone::iPhone 15 Pro::256'
  AND post_intent = 'sale';
```

**Success Criteria**:
- [ ] New table created successfully
- [ ] All data copied from old materialized view
- [ ] No data discrepancies (median values match)
- [ ] Manual update function works

---

### Task 2.2: Parallel Testing Phase

**Time**: 4-6 hours
**Risk**: Medium
**Impact**: Validates new system before cutover

#### Steps:

1. **Run both systems in parallel for 24 hours**:

**Update stats calculation function** to update BOTH old and new:

```sql
-- Temporarily modify calculate-stats Edge Function to update both
-- (This ensures both stay in sync during testing)

-- In /supabase/functions/calculate-stats/index.ts:
// Add after refreshing old materialized view:
const { data: refreshV2, error: refreshV2Error } = await supabase.rpc(
  "refresh_rolling_14d_stats_v2"
);

if (refreshV2Error) {
  console.warn("Failed to refresh v2 stats:", refreshV2Error);
}
```

2. **Monitor for discrepancies**:
```sql
-- Run every hour to check for drift
SELECT
  count(*) as discrepancy_count,
  max(abs(old.median - new.median)) as max_median_diff
FROM rolling_14d_stats old
INNER JOIN rolling_14d_stats_v2 new USING (normalized_key, post_intent)
WHERE abs(old.median - new.median) > 50;
```

3. **Performance comparison**:
```sql
-- Time old refresh
SELECT
  clock_timestamp(),
  refresh_rolling_14d_stats() as old_refresh,
  clock_timestamp();

-- Time new refresh
SELECT
  clock_timestamp(),
  refresh_rolling_14d_stats_v2() as new_refresh,
  clock_timestamp();

-- New should be 10-20% faster
```

**Success Criteria**:
- [ ] Both systems run without errors for 24 hours
- [ ] No median discrepancies >50 TWD
- [ ] New system is faster or same speed

---

### Task 2.3: Enable Real-Time Trigger

**Time**: 2-3 hours
**Risk**: Medium
**Impact**: Real-time stats updates

#### Steps:

1. **Enable trigger** (currently commented out in migration):
```sql
-- Enable the trigger to start real-time updates
CREATE TRIGGER listings_update_rolling_stats_trigger
  AFTER INSERT ON listings
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_rolling_stats();
```

2. **Test trigger with manual insert**:
```sql
-- Insert test listing
INSERT INTO listings (
  post_url, post_intent, category, model, capacity,
  price_twd, normalized_key, stats_included,
  overall_confidence, raw_title, raw_content, post_time
)
VALUES (
  'https://test.com/test-trigger-' || floor(random() * 10000),
  'sale',
  'iphone',
  'iPhone 15 Pro',
  256,
  35000,
  'iphone::iPhone 15 Pro::256',
  true,
  0.8,
  'Test listing',
  'Test content',
  now()
);

-- Check if stats updated (should happen within seconds)
SELECT normalized_key, median, sample_size, updated_at
FROM rolling_14d_stats_v2
WHERE normalized_key = 'iphone::iPhone 15 Pro::256'
  AND post_intent = 'sale';
```

3. **Monitor trigger performance**:
```sql
-- Trigger should add <100ms to insert time
-- Test by timing inserts:
\timing on
INSERT INTO listings (...) VALUES (...);
\timing off
```

**Success Criteria**:
- [ ] Trigger fires on new listings
- [ ] Stats update within 1 second of insert
- [ ] Insert performance impact <10%
- [ ] No deadlocks or errors

---

### Task 2.4: Application Code Cutover

**Time**: 2-3 hours
**Risk**: Low
**Impact**: Use new fast stats system

#### Code Changes:

**Update all queries from `rolling_14d_stats` to `rolling_14d_stats_v2`**:

**Files to update**:
- `/Users/ethan/code/macshop-radar/apps/web/src/lib/statsQueries.ts`
- `/Users/ethan/code/macshop-radar/apps/web/src/app/api/stats/route.ts`

**Search and replace**:
```bash
# Find all references to old table
grep -r "rolling_14d_stats" apps/web/src/

# Replace with new table
sed -i '' 's/rolling_14d_stats/rolling_14d_stats_v2/g' apps/web/src/lib/statsQueries.ts
sed -i '' 's/rolling_14d_stats/rolling_14d_stats_v2/g' apps/web/src/app/api/stats/route.ts
```

**Manual verification**:
Check these files manually:
1. `apps/web/src/lib/statsQueries.ts` - line 21, 65, 208
2. `apps/web/src/app/api/stats/route.ts` - line 65

**Testing**:
```bash
# Start dev server
cd apps/web && pnpm dev

# Test homepage (uses rolling stats)
curl http://localhost:3000/

# Test stats API
curl http://localhost:3000/api/stats?key=iphone::iPhone%2015%20Pro::256&intent=sale
```

**Success Criteria**:
- [ ] All API endpoints return correct data
- [ ] No references to old table in active code
- [ ] Performance improved (check browser DevTools)

---

## Day 5-6: Edge Function Optimization (Medium Priority)

### Task 3.1: Optimize Scraper Connection Pooling

**Time**: 3-4 hours
**Risk**: Low
**Impact**: 20-30% faster scraping

#### Code Changes:

**File**: `/Users/ethan/code/macshop-radar/supabase/functions/scrape-ptt/index.ts`

**Add at top of file** (around line 20):
```typescript
// Singleton Supabase client for connection reuse
let supabaseClientSingleton: any = null;

function getSupabaseSingleton() {
  if (!supabaseClientSingleton) {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    supabaseClientSingleton = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      db: {
        schema: 'public'
      }
    });
  }
  return supabaseClientSingleton;
}
```

**Replace line 1289**:
```typescript
// OLD:
const supabase = createClient(supabaseUrl, supabaseKey);

// NEW:
const supabase = getSupabaseSingleton();
```

**Success Criteria**:
- [ ] Scraper creates only 1 Supabase connection
- [ ] Scraper execution time reduced by 20%+
- [ ] No connection errors

---

### Task 3.2: Implement Batch Inserts

**Time**: 3-4 hours
**Risk**: Low
**Impact**: 30-40% faster inserts

#### Code Changes:

**In scrape-ptt/index.ts, around line 1330**:

**Replace sequential inserts with batching**:

```typescript
// Add batch collection
const BATCH_SIZE = 10;
const listingBatch: ListingRow[] = [];

async function flushBatch() {
  if (listingBatch.length === 0) return;

  const { error } = await supabase
    .from("listings")
    .insert(listingBatch);

  if (error) {
    console.error(`Batch insert failed: ${error.message}`);
    result.postsFailed += listingBatch.length;
  } else {
    console.log(`✓ Batch inserted ${listingBatch.length} listings`);
    result.postsInserted += listingBatch.length;
  }

  listingBatch.length = 0; // Clear batch
}

// In the processing loop (replace lines 1365-1385):
const listing = await processPost(post, geminiApiKey, openaiApiKey);
if (!listing) {
  console.log(`Post filtered out: ${post.url}`);
  result.postsFailed++;
  continue;
}

// Add to batch instead of immediate insert
listingBatch.push(listing);

if (listingBatch.length >= BATCH_SIZE) {
  await flushBatch();
}

// After loop ends, flush remaining:
await flushBatch();
```

**Success Criteria**:
- [ ] Listings inserted in batches of 10
- [ ] Fewer database roundtrips
- [ ] 30%+ faster overall scraping

---

### Task 3.3: Parallel Stats Calculation

**Time**: 2-3 hours
**Risk**: Low
**Impact**: 25-30% faster stats updates

#### Code Changes:

**File**: `/Users/ethan/code/macshop-radar/supabase/functions/calculate-stats/index.ts`

**Replace sequential execution (lines 66-127) with parallel**:

```typescript
// OLD: Sequential execution
await supabase.rpc("refresh_rolling_14d_stats");
await supabase.rpc("update_daily_median");
await supabase.rpc("update_daily_volume");

// NEW: Parallel execution
const [refreshResult, medianResult, volumeResult] = await Promise.allSettled([
  supabase.rpc("refresh_rolling_14d_stats_v2"),
  supabase.rpc("update_daily_median"),
  supabase.rpc("update_daily_volume")
]);

// Handle results
if (refreshResult.status === "fulfilled") {
  result.operations.refreshedMaterializedView = true;
  console.log("[Stats] ✓ Materialized view refreshed");
} else {
  console.error("[Stats] Materialized view refresh failed:", refreshResult.reason);
  // Don't throw - continue with other operations
}

if (medianResult.status === "fulfilled") {
  result.operations.updatedDailyMedian = true;
  result.stats!.dailyMedianRecords = medianResult.value.data || 0;
  console.log(`[Stats] ✓ Daily median updated`);
} else {
  console.error("[Stats] Daily median update failed:", medianResult.reason);
}

if (volumeResult.status === "fulfilled") {
  result.operations.updatedDailyVolume = true;
  result.stats!.dailyVolumeRecords = volumeResult.value.data || 0;
  console.log(`[Stats] ✓ Daily volume updated`);
} else {
  console.error("[Stats] Daily volume update failed:", volumeResult.reason);
}

// Return partial success (207) if some operations failed
const statusCode =
  result.operations.refreshedMaterializedView &&
  result.operations.updatedDailyMedian &&
  result.operations.updatedDailyVolume
    ? 200
    : 207; // Multi-Status

return new Response(JSON.stringify(result), {
  headers: { ...corsHeaders, "Content-Type": "application/json" },
  status: statusCode,
});
```

**Success Criteria**:
- [ ] Stats operations run in parallel
- [ ] 25%+ faster total execution
- [ ] Partial failures don't block other operations

---

## Monitoring & Validation

### Daily Health Checks

Run these queries daily to ensure everything is working:

```sql
-- 1. Check stats freshness
SELECT * FROM check_stats_freshness() WHERE is_stale = true;

-- 2. Check database health
SELECT check_database_health();

-- 3. Check cache hit ratio (should be >90%)
SELECT * FROM get_cache_hit_ratio();

-- 4. Check for slow queries
SELECT query, mean_time_ms, calls
FROM slow_queries
WHERE mean_time_ms > 500
LIMIT 10;
```

### Performance Benchmarks

**Before and after each phase, run**:

```sql
-- Benchmark latest listings query
EXPLAIN (ANALYZE, BUFFERS, TIMING)
SELECT *
FROM listings
WHERE stats_included = true
  AND post_intent = 'sale'
  AND post_time >= now() - interval '72 hours'
ORDER BY post_time DESC
LIMIT 50;

-- Benchmark rolling stats query
EXPLAIN (ANALYZE, BUFFERS, TIMING)
SELECT *
FROM rolling_14d_stats_v2
WHERE post_intent = 'sale'
ORDER BY sample_size DESC
LIMIT 50;
```

**Record results**:
- Execution time
- Buffers hit/read ratio
- Index used
- Total rows scanned

---

## Rollback Procedures

### If Task 1.1 (Partial Indexes) Fails:

```sql
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_included_intent_time_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_category_intent_time_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_normalized_key_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_trade_type_idx;
```

### If Task 1.2 (Concurrent Refresh) Fails:

```sql
-- Revert to non-concurrent refresh
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
CREATE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);

CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW rolling_14d_stats;
  RETURN true;
END;
$$;
```

### If Task 2.1-2.4 (Incremental Stats) Fails:

```sql
-- Disable trigger
DROP TRIGGER IF EXISTS listings_update_rolling_stats_trigger ON listings;

-- Revert code changes to use old table
-- git checkout apps/web/src/lib/statsQueries.ts
-- git checkout apps/web/src/app/api/stats/route.ts

-- Keep using old materialized view (no action needed)
```

---

## Success Metrics

### Performance Targets

At the end of 6 days, verify:

| Metric | Target | How to Measure |
|--------|--------|----------------|
| Latest listings API | <100ms (p95) | Browser DevTools Network tab |
| Rolling stats query | <30ms | EXPLAIN ANALYZE |
| Stats refresh | <2s | Function execution logs |
| Stats update lag | <5s | Insert test listing, check stats |
| Cache hit ratio | >95% | `SELECT * FROM get_cache_hit_ratio()` |
| API cache hit rate | >70% | CDN analytics or logs |

### Data Integrity Checks

```sql
-- No data loss
SELECT
  (SELECT count(*) FROM listings) as listing_count,
  (SELECT count(*) FROM rolling_14d_stats_v2) as stats_count;

-- Stats accuracy (median shouldn't differ by >100)
SELECT count(*) as discrepancies
FROM rolling_14d_stats old
INNER JOIN rolling_14d_stats_v2 new USING (normalized_key, post_intent)
WHERE abs(old.median - new.median) > 100;
-- Should be 0
```

---

## Post-Implementation Tasks

### Week 2: Cleanup

After 1 week of stable operation:

1. **Remove old materialized view**:
```sql
DROP MATERIALIZED VIEW IF EXISTS rolling_14d_stats;
```

2. **Remove unused indexes** (if any are not being used):
```sql
-- Check index usage first:
SELECT * FROM get_index_usage_stats()
WHERE index_scans = 0;

-- Drop unused ones (if safe)
-- DROP INDEX IF EXISTS <unused_index_name>;
```

3. **Schedule regular maintenance**:
```sql
-- Add to cron (daily):
SELECT cleanup_stale_rolling_stats();
```

### Week 3: Optimization Tuning

1. **Analyze query patterns**:
```sql
SELECT * FROM slow_queries LIMIT 20;
```

2. **Adjust cache TTLs** based on actual usage

3. **Fine-tune batch sizes** in scraper

---

## Troubleshooting

### Issue: Partial indexes not being used

**Diagnosis**:
```sql
EXPLAIN SELECT * FROM listings
WHERE stats_included = true AND post_intent = 'sale'
ORDER BY post_time DESC LIMIT 50;
```

**Solution**: Run ANALYZE to update query planner statistics:
```sql
ANALYZE listings;
```

### Issue: Concurrent refresh fails

**Symptoms**: "REFRESH MATERIALIZED VIEW CONCURRENTLY cannot be executed" error

**Diagnosis**:
```sql
-- Check if UNIQUE index exists
SELECT indexname FROM pg_indexes
WHERE tablename = 'rolling_14d_stats'
  AND indexdef LIKE '%UNIQUE%';
```

**Solution**: Recreate UNIQUE index:
```sql
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
CREATE UNIQUE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);
```

### Issue: Trigger causing slow inserts

**Diagnosis**:
```sql
-- Time an insert
\timing on
INSERT INTO listings (...) VALUES (...);
```

**Solution**: Temporarily disable trigger, insert batch, re-enable:
```sql
ALTER TABLE listings DISABLE TRIGGER listings_update_rolling_stats_trigger;
-- Insert batch
ALTER TABLE listings ENABLE TRIGGER listings_update_rolling_stats_trigger;
```

---

## Contact & Support

For issues during implementation:
1. Check function logs: `SELECT * FROM pg_stat_activity`
2. Review error logs in Supabase dashboard
3. Check migration history: `SELECT * FROM schema_migrations`
4. Rollback if needed (see Rollback Procedures above)

**Key Files**:
- Main report: `/Users/ethan/code/macshop-radar/BACKEND_OPTIMIZATION_REPORT.md`
- Migrations: `/Users/ethan/code/macshop-radar/supabase/migrations/20251021*.sql`
- This guide: `/Users/ethan/code/macshop-radar/BACKEND_OPTIMIZATION_IMPLEMENTATION_GUIDE.md`
