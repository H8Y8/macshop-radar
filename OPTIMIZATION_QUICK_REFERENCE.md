# Performance Optimization Quick Reference

One-page reference for the MacShop Radar performance optimization project.

---

## The Problem (30-Second Summary)

Current stats queries are **500-1000ms slow** because:
1. JavaScript aggregates 500 database rows (should be SQL)
2. No caching (every request hits database)
3. String parsing happens 1000+ times per query
4. Inefficient filtering (fetches 200 rows, uses 10)

**Fix these 4 things → 60-70% faster**

---

## The Solution (Priority 1 - This Sprint)

### 1. Database Aggregation (3 hours)

**Change**: Move aggregation from JavaScript to SQL

**Files**:
- `/supabase/migrations/20251022_optimize_popular_models_aggregation.sql` (NEW)
- `/apps/web/src/lib/statsQueries.ts` (UPDATE)

**Impact**: 500ms → 150ms (70% faster)

**Before**:
```typescript
// Fetch 500 rows, aggregate in JS
const { data } = await supabase.from("rolling_14d_stats").select("*");
// ... 200 lines of Map/reduce operations
```

**After**:
```typescript
// Database does aggregation, return 6 rows
const { data } = await supabase.rpc("get_popular_models_aggregated", { p_intent: "sale", p_limit: 6 });
```

---

### 2. Generated Columns (2 hours)

**Change**: Add `model_name` and `category_name` columns with indexes

**Files**:
- `/supabase/migrations/20251022_add_model_extraction_columns.sql` (NEW)
- `/apps/web/src/lib/statsQueries.ts` (UPDATE)

**Impact**: 400ms → 120ms (70% faster)

**Before**:
```typescript
// Pattern match, fetch 200 rows, filter in JS
.ilike("normalized_key", "iphone::%")
// ... filter in JS to get 10 rows
```

**After**:
```typescript
// Exact match on indexed column, fetch 10 rows
.eq("model_name", "iPhone 15 Pro")
// Database returns exact matches, no JS filtering
```

---

### 3. Query Caching (2 hours)

**Change**: Add Next.js cache layer with auto-revalidation

**Files**:
- `/apps/web/src/lib/cache.ts` (NEW)
- `/apps/web/src/lib/statsQueries.ts` (UPDATE)

**Impact**: 800ms → 40-100ms on cache hits (80-95% faster)

**Before**:
```typescript
// Every request hits database
export async function fetchPopularModels() { ... }
```

**After**:
```typescript
// Cached with 5-min TTL, auto-revalidation
export const fetchPopularModelsCached = unstable_cache(
  fetchPopularModels,
  ["popular-models"],
  { revalidate: 300, tags: ["stats"] }
);
```

---

### 4. String Parsing Memoization (30 minutes)

**Change**: Cache `normalized_key` parsing results

**Files**:
- `/apps/web/src/lib/formatters.ts` (UPDATE)

**Impact**: 50ms → 5ms (90% faster)

**Before**:
```typescript
export function extractModelFromKey(key: string) {
  return key.split("::")[1];  // Parsed every time!
}
```

**After**:
```typescript
const cache = new Map();
export function extractModelFromKey(key: string) {
  if (cache.has(key)) return cache.get(key);  // 100x faster
  const result = key.split("::")[1];
  cache.set(key, result);
  return result;
}
```

---

## Testing Before Deployment

### 1. Local Migration Test
```bash
cd /Users/ethan/code/macshop-radar
supabase db reset  # Test locally first
```

### 2. Run Benchmarks
```bash
cd apps/web
pnpm benchmark  # Should show <300ms avg
```

### 3. Check Indexes
```sql
-- Verify indexes created
\di listings*
-- Should see: listings_model_name_intent_time_idx
```

### 4. Validate Cache
```bash
# First request (cache miss)
curl -w "%{time_total}\n" http://localhost:3000/

# Second request (cache hit - should be faster)
curl -w "%{time_total}\n" http://localhost:3000/
```

---

## Performance Targets

| Metric | Before | After | Status |
|--------|--------|-------|--------|
| Homepage P95 | 1200ms | <400ms | Target |
| Model Detail P95 | 600ms | <200ms | Target |
| API Response P95 | 800ms | <300ms | Target |
| Cache Hit Ratio | 0% | >80% | Target |
| Database CPU | 45% | <30% | Target |

---

## Common Issues & Fixes

### Issue: "Column already exists"
```sql
-- Add IF NOT EXISTS to migration
ALTER TABLE listings ADD COLUMN IF NOT EXISTS model_name text ...
```

### Issue: Cache not invalidating
```typescript
import { revalidateTag } from "next/cache";
revalidateTag("stats");  // Manual invalidation
```

### Issue: Generated columns empty
```sql
-- Force recalculation
UPDATE listings SET normalized_key = normalized_key;
```

### Issue: Index not being used
```sql
-- Check query plan
EXPLAIN ANALYZE SELECT * FROM listings WHERE model_name = 'iPhone 15 Pro';
-- Should show: "Index Scan using listings_model_name_intent_time_idx"
```

---

## Deployment Checklist

- [ ] All migrations tested locally
- [ ] Benchmarks show >50% improvement
- [ ] No errors in console logs
- [ ] Cache working (check response times)
- [ ] Generated columns populated
- [ ] Indexes created (verify with `\di`)
- [ ] Tests passing
- [ ] Rollback plan ready
- [ ] Team notified

---

## Rollback Plan

If something breaks:

### 1. Disable Optimizations (Quick)
```typescript
// In statsQueries.ts
// Change cached versions back to uncached
export { fetchPopularModels as fetchPopularModelsCached };
```

### 2. Rollback Migrations (Safe)
```bash
# List migrations
supabase migration list

# Rollback last migration
supabase db reset --to 20251021000003  # Previous migration number
```

### 3. Drop Generated Columns (Nuclear)
```sql
ALTER TABLE listings DROP COLUMN IF EXISTS model_name;
ALTER TABLE listings DROP COLUMN IF EXISTS category_name;
DROP INDEX IF EXISTS listings_model_name_intent_time_idx;
```

---

## Monitoring After Deployment

### Check Performance Dashboard
```
http://localhost:3000/admin/performance
```

### Query Database Health
```sql
SELECT check_database_health();
SELECT * FROM get_cache_hit_ratio();
SELECT * FROM check_stats_freshness();
```

### Application Logs
```bash
# Look for performance metrics
tail -f logs/app.log | grep "query_duration"
```

---

## Key Files Modified

```
/Users/ethan/code/macshop-radar/
├── supabase/migrations/
│   ├── 20251022_optimize_popular_models_aggregation.sql  (NEW)
│   └── 20251022_add_model_extraction_columns.sql          (NEW)
├── apps/web/src/
│   └── lib/
│       ├── cache.ts                                       (NEW)
│       ├── statsQueries.ts                                (UPDATED)
│       └── formatters.ts                                  (UPDATED)
└── scripts/
    └── benchmark-stats-queries.ts                         (NEW)
```

---

## Resources

- **Full Analysis**: `/Users/ethan/code/macshop-radar/STATS_PERFORMANCE_ANALYSIS.md`
- **Implementation Guide**: `/Users/ethan/code/macshop-radar/PERFORMANCE_OPTIMIZATION_QUICKSTART.md`
- **Executive Summary**: `/Users/ethan/code/macshop-radar/PERFORMANCE_AUDIT_SUMMARY.md`

---

## Quick Commands

```bash
# Benchmark queries
pnpm benchmark

# Test migrations locally
supabase db reset

# Deploy to production
supabase db push

# Check database health
supabase db connect
SELECT check_database_health();

# Invalidate cache
curl -X POST http://localhost:3000/api/admin/cache/invalidate
```

---

## Timeline

**Sprint 1** (This Week): 9.5 hours
- Day 1: Database aggregation (3h)
- Day 2: Generated columns (2h)
- Day 3: Caching (2h)
- Day 4: String parsing (0.5h) + Testing (2h)

**Expected**: 60-70% performance improvement

---

## Success Indicators

After deployment, you should see:

1. Homepage loads in <400ms (was 1200ms)
2. Cache hit ratio >80% in logs
3. Database CPU drops to ~30% (was 45%)
4. User engagement increases (lower bounce rate)
5. Zero blocking database operations

---

**Questions?** Check the full documentation or contact the team.

**Last Updated**: October 22, 2025
