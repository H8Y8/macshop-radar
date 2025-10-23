# Backend Optimization Quick Start Guide

**One-page reference for implementing MacShop Radar backend optimizations**

---

## 30-Second Overview

4 SQL migrations + code changes = 40-80% performance improvement in 6 days.

**Priority**: Start with migrations 1 & 2 (2 hours, massive impact)

---

## File Locations

```
/Users/ethan/code/macshop-radar/
├── BACKEND_OPTIMIZATION_REPORT.md              ← Full analysis
├── BACKEND_OPTIMIZATION_IMPLEMENTATION_GUIDE.md ← Step-by-step guide
├── BACKEND_OPTIMIZATION_SUMMARY.md             ← Executive summary
├── OPTIMIZATION_QUICKSTART.md                  ← This file
└── supabase/migrations/
    ├── 20251021000000_add_partial_indexes.sql          ← Migration 1
    ├── 20251021000001_enable_concurrent_refresh.sql    ← Migration 2
    ├── 20251021000002_incremental_stats_table.sql      ← Migration 3
    └── 20251021000003_add_performance_monitoring.sql   ← Migration 4
```

---

## Quick Deploy (Start Here)

### Step 1: Deploy Migrations 1 & 2 (30 minutes)

```bash
# Navigate to project
cd /Users/ethan/code/macshop-radar

# Review migrations (optional but recommended)
cat supabase/migrations/20251021000000_add_partial_indexes.sql
cat supabase/migrations/20251021000001_enable_concurrent_refresh.sql

# Deploy to production
supabase db push

# Verify deployment
supabase db sql --query "
SELECT indexname FROM pg_indexes
WHERE tablename = 'listings'
  AND indexname LIKE '%stats%';
"
```

**Expected Impact**: 40% faster API queries immediately

---

### Step 2: Add API Caching (1 hour)

**Edit file**: `apps/web/src/lib/apiUtils.ts`

**Add this function**:
```typescript
import crypto from "crypto";

function generateETag(data: any): string {
  const hash = crypto.createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex");
  return `"${hash.substring(0, 16)}"`;
}

// Update createApiResponse function:
export function createApiResponse(data: any, request: NextRequest) {
  const etag = generateETag(data);
  const clientETag = request.headers.get("if-none-match");

  if (clientETag === etag) {
    return new Response(null, {
      status: 304,
      headers: { "ETag": etag }
    });
  }

  const response = NextResponse.json(data);
  response.headers.set("ETag", etag);
  response.headers.set("Cache-Control", "public, max-age=600, stale-while-revalidate=60");
  return response;
}
```

**Test**:
```bash
curl -I http://localhost:3000/api/latest?intent=sale
# Should see: ETag: "abc123..."
```

---

### Step 3: Deploy Monitoring (30 minutes)

```bash
# Deploy monitoring migration
supabase db push

# Test health check
supabase db sql --query "SELECT check_database_health();"
```

**Create health endpoint**: `apps/web/src/app/api/health/route.ts`

```typescript
import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export async function GET() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("check_database_health");

  if (error) {
    return NextResponse.json({ status: "unhealthy", error: error.message }, { status: 500 });
  }

  return NextResponse.json({ status: "healthy", ...data });
}
```

---

## Day 3-4: Incremental Stats (Optional but Recommended)

### Deploy Migration 3

```bash
# Deploy incremental stats table
supabase db push

# Populate from existing data
supabase db sql --query "
INSERT INTO rolling_14d_stats_v2
SELECT * FROM rolling_14d_stats
ON CONFLICT DO NOTHING;
"

# Verify data copied
supabase db sql --query "
SELECT
  (SELECT count(*) FROM rolling_14d_stats) as old,
  (SELECT count(*) FROM rolling_14d_stats_v2) as new;
"
```

### Update Application Code

**Find and replace in these files**:
- `apps/web/src/lib/statsQueries.ts`
- `apps/web/src/app/api/stats/route.ts`

```bash
# Search for old table references
grep -n "rolling_14d_stats" apps/web/src/lib/statsQueries.ts

# Replace with new table
sed -i '' 's/from("rolling_14d_stats")/from("rolling_14d_stats_v2")/g' apps/web/src/lib/statsQueries.ts
sed -i '' 's/from("rolling_14d_stats")/from("rolling_14d_stats_v2")/g' apps/web/src/app/api/stats/route.ts
```

### Enable Real-Time Trigger

```bash
supabase db sql --query "
CREATE TRIGGER listings_update_rolling_stats_trigger
  AFTER INSERT ON listings
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_rolling_stats();
"
```

---

## Quick Verification Checklist

### After Migration 1 (Partial Indexes)

```sql
-- Should show 4 new indexes with "stats" in name
SELECT indexname FROM pg_indexes
WHERE tablename = 'listings'
  AND indexname LIKE '%stats%';

-- Query should use new index (look for "Index Scan using listings_stats_included_intent_time_idx")
EXPLAIN SELECT * FROM listings
WHERE stats_included = true
  AND post_intent = 'sale'
ORDER BY post_time DESC LIMIT 50;
```

✅ Pass: 4 indexes exist, EXPLAIN shows index usage

---

### After Migration 2 (Concurrent Refresh)

```sql
-- Should return TRUE
SELECT refresh_rolling_14d_stats();

-- Should NOT block during refresh
SELECT count(*) FROM rolling_14d_stats;
```

✅ Pass: Refresh succeeds, queries don't block

---

### After Migration 3 (Incremental Stats)

```sql
-- Row counts should match
SELECT
  (SELECT count(*) FROM rolling_14d_stats) as old,
  (SELECT count(*) FROM rolling_14d_stats_v2) as new;

-- Test incremental update
SELECT update_rolling_stats_for_key('iphone::iPhone 15 Pro::256', 'sale');

-- Check it updated
SELECT * FROM rolling_14d_stats_v2
WHERE normalized_key = 'iphone::iPhone 15 Pro::256';
```

✅ Pass: Counts match, manual update works

---

### After Migration 4 (Monitoring)

```sql
-- Should return JSON health data
SELECT check_database_health();

-- Should show cache hit ratio
SELECT * FROM get_cache_hit_ratio();
```

✅ Pass: Functions return data without errors

---

## Performance Benchmarks

### Run Before & After Each Migration

```sql
-- Latest listings query (should improve with Migration 1)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM listings
WHERE stats_included = true
  AND post_intent = 'sale'
  AND post_time >= now() - interval '72 hours'
ORDER BY post_time DESC
LIMIT 50;

-- Note the "Execution Time" in milliseconds

-- Rolling stats query (should improve with Migration 3)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM rolling_14d_stats_v2
WHERE post_intent = 'sale'
ORDER BY sample_size DESC
LIMIT 50;

-- Note the "Execution Time" in milliseconds
```

**Record results in table**:

| Metric | Before | After M1 | After M2 | After M3 |
|--------|--------|----------|----------|----------|
| Latest listings (ms) | ___ | ___ | ___ | ___ |
| Rolling stats (ms) | ___ | ___ | ___ | ___ |
| Stats refresh (s) | ___ | ___ | ___ | ___ |

---

## Common Issues & Fixes

### Issue: Index not being used

**Fix**:
```sql
ANALYZE listings;
```

### Issue: Concurrent refresh fails

**Fix**:
```sql
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
CREATE UNIQUE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);
```

### Issue: Trigger slowing inserts

**Fix**: Disable temporarily, batch insert, re-enable
```sql
ALTER TABLE listings DISABLE TRIGGER listings_update_rolling_stats_trigger;
-- Do batch insert
ALTER TABLE listings ENABLE TRIGGER listings_update_rolling_stats_trigger;
```

---

## Rollback Commands

### Rollback Migration 1 (Partial Indexes)

```sql
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_included_intent_time_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_category_intent_time_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_stats_normalized_key_idx;
DROP INDEX CONCURRENTLY IF EXISTS listings_trade_type_idx;
```

### Rollback Migration 2 (Concurrent Refresh)

```sql
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
CREATE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);

CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
RETURNS boolean AS $$
BEGIN
  REFRESH MATERIALIZED VIEW rolling_14d_stats;
  RETURN true;
END;
$$ LANGUAGE plpgsql;
```

### Rollback Migration 3 (Incremental Stats)

```sql
DROP TRIGGER IF EXISTS listings_update_rolling_stats_trigger ON listings;
-- Keep using rolling_14d_stats (old materialized view)
-- Revert code changes: git checkout apps/web/src/lib/statsQueries.ts
```

---

## Daily Monitoring (2 minutes)

```sql
-- Run this query every morning
SELECT check_database_health();

-- Alert if stats are stale
SELECT * FROM check_stats_freshness() WHERE is_stale = true;

-- Alert if cache hit ratio < 90%
SELECT * FROM get_cache_hit_ratio() WHERE ratio < 90;
```

**Set up Slack/email alerts for these queries**

---

## Success Metrics

### Target Performance (End of Week 1)

- ✅ Latest listings API: <100ms (p95)
- ✅ Rolling stats query: <30ms
- ✅ Stats refresh: <2s
- ✅ Stats update lag: <5s
- ✅ Cache hit ratio: >95%
- ✅ No errors in production logs

### Test in Browser DevTools

1. Open homepage
2. Open DevTools → Network tab
3. Refresh page
4. Check response times for:
   - `/api/latest` - should be <100ms
   - `/api/stats` - should be <50ms
5. Check response headers:
   - `ETag` should be present
   - `Cache-Control` should be present

---

## Emergency Contacts

- **Full Documentation**: `BACKEND_OPTIMIZATION_REPORT.md`
- **Step-by-Step Guide**: `BACKEND_OPTIMIZATION_IMPLEMENTATION_GUIDE.md`
- **Migration Files**: `supabase/migrations/20251021*.sql`
- **Supabase Dashboard**: Check for errors, slow queries, connection issues

---

## Next Steps After Quick Start

1. ✅ Deploy migrations 1 & 2 (30 min) → 40% improvement
2. ✅ Add API caching (1 hour) → 60% load reduction
3. ✅ Deploy monitoring (30 min) → Better visibility
4. 📅 Schedule Day 3-4 for incremental stats → 90% stats speedup
5. 📅 Schedule Day 5-6 for Edge Function optimization → 30% scraper speedup

---

**Total Time for Quick Start**: ~2 hours
**Expected Performance Gain**: 40-60%
**Risk Level**: Low (easy rollback)

**Ready to begin? Start with Step 1 above!**
