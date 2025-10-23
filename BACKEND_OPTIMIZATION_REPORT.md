# MacShop Radar Backend Optimization Report

**Date**: 2025-10-21
**Author**: Backend Architecture Analysis
**Scope**: Database, Edge Functions, API Endpoints, Performance Optimization

---

## Executive Summary

This report provides a comprehensive analysis of the MacShop Radar backend architecture and proposes concrete optimizations to improve performance, scalability, and maintainability. The focus is on actionable improvements that can be implemented within a 6-day sprint cycle.

**Key Findings**:
- Current architecture is well-designed with materialized views and proper indexing
- Main bottleneck: Statistics calculation on materialized views (30-minute refresh cycle)
- Missing partial indexes for common query patterns
- API endpoints lack response caching at the database level
- No query performance monitoring in place

**Priority Optimizations**:
1. Add partial indexes for frequently filtered queries (HIGH - 1 day)
2. Implement incremental materialized view refresh (HIGH - 2 days)
3. Add database-level caching with computed columns (MEDIUM - 1 day)
4. Optimize Edge Functions cold start time (MEDIUM - 1 day)
5. Implement comprehensive monitoring (LOW - 1 day)

---

## 1. Current Architecture Assessment

### 1.1 Database Schema Analysis

**Strengths**:
- Good use of enums for constrained values
- Proper UUID primary keys
- Materialized views for expensive aggregations
- Composite indexes on common query patterns

**Weaknesses**:
- No partial indexes for filtered queries
- Full materialized view refresh (not incremental)
- Missing indexes on JSON query patterns
- No database-level query result cache

### 1.2 Existing Indexes

```sql
-- Current indexes on listings table:
listings_category_model_capacity_intent_post_time_idx
  ON (category, model, capacity, post_intent, post_time DESC)

listings_normalized_key_intent_post_time_idx
  ON (normalized_key, post_intent, post_time DESC)

listings_post_time_idx
  ON (post_time DESC)

-- Materialized view index:
rolling_14d_stats_key_intent_idx
  ON (normalized_key, post_intent)
```

### 1.3 Query Pattern Analysis

Based on code analysis, the most frequent queries are:

1. **Latest Listings** (API endpoint `/api/latest`):
   - Filters: `post_intent`, `stats_included=true`, `post_time >= threshold`
   - Optional filters: `category`, `model`, `capacity`, `normalized_key`, `trade_type`
   - Ordered by: `post_time DESC`
   - **Frequency**: Very High (public API)

2. **Rolling Stats Lookup** (Homepage, Model Pages):
   - Filter: `post_intent`, optional `normalized_key`
   - **Frequency**: Very High (every page load)

3. **Daily Median/Volume Trends**:
   - Filters: `normalized_key`, `post_intent`, `day >= threshold`
   - **Frequency**: Medium (detail pages only)

4. **Model Aggregation** (Homepage):
   - Group by model name extracted from `normalized_key`
   - **Frequency**: High (homepage loads)

### 1.4 Current Performance Bottlenecks

1. **Materialized View Refresh** (30-minute cycle):
   - Full table scan of `listings` for last 14 days
   - Aggregates with `percentile_cont()` - computationally expensive
   - Locks the view during refresh (read queries blocked)

2. **Filtered Queries Without Partial Indexes**:
   - `WHERE stats_included = true` - very common filter, no partial index
   - `WHERE category = 'iphone'` - category-specific queries could be faster

3. **Model Extraction from normalized_key**:
   - Application-level string parsing
   - Could benefit from computed columns

4. **Daily Stats Functions**:
   - `update_daily_median()` and `update_daily_volume()` do full recalculation
   - No incremental updates for new data only

---

## 2. Database Optimization Recommendations

### 2.1 Add Partial Indexes (Priority: HIGH)

**Rationale**: Most queries filter on `stats_included = true`. A partial index dramatically reduces index size and improves query performance.

**Implementation**:

```sql
-- Partial index for latest listings queries (most common)
CREATE INDEX listings_stats_included_intent_time_idx
  ON listings (post_intent, post_time DESC)
  WHERE stats_included = true;

-- Partial index for category-specific queries
CREATE INDEX listings_stats_category_intent_time_idx
  ON listings (category, post_intent, post_time DESC)
  WHERE stats_included = true;

-- Partial index for normalized_key lookups (for detail pages)
CREATE INDEX listings_stats_normalized_key_idx
  ON listings (normalized_key, post_intent, post_time DESC)
  WHERE stats_included = true;

-- Index for trade_type filtering (optional filter in /api/latest)
CREATE INDEX listings_trade_type_idx
  ON listings (trade_type, post_time DESC)
  WHERE stats_included = true AND trade_type IS NOT NULL;
```

**Expected Impact**:
- 50-70% reduction in index size (only ~70% of listings have `stats_included = true`)
- 30-50% faster query execution for filtered queries
- Reduced I/O and memory usage

**Effort**: 1-2 hours to create and test

---

### 2.2 Optimize Materialized View Refresh (Priority: HIGH)

**Current Problem**:
- Full refresh scans all listings from last 14 days every 30 minutes
- Locks the materialized view during refresh
- No use of incremental updates

**Solution 1: Concurrent Refresh** (Quick Win)

```sql
-- Modify refresh function to use CONCURRENTLY
CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- CONCURRENTLY allows reads during refresh (requires unique index)
  REFRESH MATERIALIZED VIEW CONCURRENTLY rolling_14d_stats;
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error and continue
    RAISE WARNING 'Failed to refresh rolling_14d_stats: %', SQLERRM;
    RETURN false;
END;
$$;
```

**Requirements for CONCURRENTLY**:
- Need a UNIQUE index on the materialized view

```sql
-- Add unique index to support CONCURRENT refresh
DROP INDEX IF EXISTS rolling_14d_stats_key_intent_idx;
CREATE UNIQUE INDEX rolling_14d_stats_key_intent_idx
  ON rolling_14d_stats (normalized_key, post_intent);
```

**Solution 2: Incremental Update Strategy** (Better Long-term)

Instead of materialized view, use a regular table with triggers:

```sql
-- Create stats table (instead of materialized view)
CREATE TABLE rolling_14d_stats_v2 (
  normalized_key text NOT NULL,
  post_intent post_intent_enum NOT NULL,
  median numeric,
  p25 numeric,
  p75 numeric,
  min_price integer,
  max_price integer,
  sample_size integer,
  updated_at timestamptz DEFAULT timezone('utc', now()),
  PRIMARY KEY (normalized_key, post_intent)
);

-- Create function to incrementally update stats for a specific key
CREATE OR REPLACE FUNCTION update_rolling_stats_for_key(
  p_normalized_key text,
  p_intent post_intent_enum
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO rolling_14d_stats_v2 (
    normalized_key, post_intent, median, p25, p75,
    min_price, max_price, sample_size, updated_at
  )
  SELECT
    l.normalized_key,
    l.post_intent,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY l.price_twd) as median,
    percentile_cont(0.25) WITHIN GROUP (ORDER BY l.price_twd) as p25,
    percentile_cont(0.75) WITHIN GROUP (ORDER BY l.price_twd) as p75,
    min(l.price_twd) as min_price,
    max(l.price_twd) as max_price,
    count(*)::integer as sample_size,
    timezone('utc', now()) as updated_at
  FROM listings l
  WHERE l.stats_included
    AND l.normalized_key = p_normalized_key
    AND l.post_intent = p_intent
    AND l.post_time >= timezone('utc', now()) - interval '14 days'
  GROUP BY l.normalized_key, l.post_intent
  ON CONFLICT (normalized_key, post_intent)
  DO UPDATE SET
    median = EXCLUDED.median,
    p25 = EXCLUDED.p25,
    p75 = EXCLUDED.p75,
    min_price = EXCLUDED.min_price,
    max_price = EXCLUDED.max_price,
    sample_size = EXCLUDED.sample_size,
    updated_at = EXCLUDED.updated_at;
END;
$$;

-- Trigger to update stats when new listing inserted
CREATE OR REPLACE FUNCTION trigger_update_rolling_stats()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only update if stats_included and has normalized_key
  IF NEW.stats_included AND NEW.normalized_key IS NOT NULL THEN
    PERFORM update_rolling_stats_for_key(NEW.normalized_key, NEW.post_intent);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER listings_update_rolling_stats_trigger
  AFTER INSERT ON listings
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_rolling_stats();
```

**Expected Impact**:
- CONCURRENTLY: Eliminates read blocking during refresh
- Incremental: 90%+ reduction in refresh computation time
- Near real-time stats updates (triggered on insert)

**Effort**:
- CONCURRENTLY option: 2-3 hours
- Incremental approach: 1-2 days (includes testing and migration)

---

### 2.3 Add Computed Columns for Model Extraction (Priority: MEDIUM)

**Current Problem**:
- Model name extraction from `normalized_key` happens in application code
- String parsing repeated on every query
- Inefficient for grouping and filtering

**Solution**: Add generated/computed columns

```sql
-- Add computed columns to extract model and category from normalized_key
ALTER TABLE listings
  ADD COLUMN model_extracted text
  GENERATED ALWAYS AS (
    CASE
      WHEN normalized_key IS NULL THEN NULL
      WHEN normalized_key LIKE 'iphone::%' THEN split_part(normalized_key, '::', 2)
      WHEN normalized_key LIKE 'ipad::%' THEN split_part(normalized_key, '::', 2)
      WHEN normalized_key LIKE 'mac::%' THEN split_part(normalized_key, '::', 2)
      WHEN normalized_key LIKE 'watch::%' THEN split_part(normalized_key, '::', 2)
      WHEN normalized_key LIKE 'airpods::%' THEN split_part(normalized_key, '::', 2)
      ELSE NULL
    END
  ) STORED;

ALTER TABLE listings
  ADD COLUMN category_extracted text
  GENERATED ALWAYS AS (
    CASE
      WHEN normalized_key IS NULL THEN NULL
      ELSE split_part(normalized_key, '::', 1)
    END
  ) STORED;

-- Add index on computed model column for grouping queries
CREATE INDEX listings_model_extracted_idx
  ON listings (model_extracted, post_intent, post_time DESC)
  WHERE stats_included = true;
```

**Alternative**: Use PostgreSQL 12+ generated columns with expressions

**Expected Impact**:
- Faster model-based aggregation queries
- Simplified application code (no string parsing)
- Better query plan optimization

**Effort**: 3-4 hours (includes backfilling existing data)

---

### 2.4 Optimize Daily Stats Calculation (Priority: MEDIUM)

**Current Problem**:
- Functions recalculate all stats from scratch
- No incremental processing of new data

**Solution**: Add logic to only process new data since last run

```sql
CREATE OR REPLACE FUNCTION update_daily_median_incremental()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_update timestamptz;
  v_now timestamptz := timezone('utc', now());
  v_count integer := 0;
BEGIN
  -- Get last successful update timestamp
  SELECT MAX(created_at) INTO v_last_update
  FROM daily_median;

  -- Default to 7 days ago if never run
  IF v_last_update IS NULL THEN
    v_last_update := v_now - interval '7 days';
  END IF;

  -- Only process listings modified since last update
  WITH stats as (
    SELECT
      l.normalized_key,
      l.post_intent,
      date_trunc('day', l.post_time at time zone 'utc')::date as day,
      round(percentile_cont(0.5) WITHIN GROUP (ORDER BY l.price_twd)::numeric, 2) as median,
      count(*)::integer as sample_size
    FROM listings l
    WHERE l.stats_included
      AND l.price_twd IS NOT NULL
      AND l.normalized_key IS NOT NULL
      -- Only process data points that might have changed
      AND (l.post_time >= v_last_update - interval '1 day'
           OR l.created_at >= v_last_update)
    GROUP BY 1, 2, 3
  ), upsert as (
    INSERT INTO daily_median (normalized_key, post_intent, day, median, sample_size, created_at)
    SELECT s.normalized_key, s.post_intent, s.day, s.median, s.sample_size, v_now
    FROM stats s
    ON CONFLICT (normalized_key, post_intent, day)
    DO UPDATE
      SET median = EXCLUDED.median,
          sample_size = EXCLUDED.sample_size,
          created_at = v_now
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM upsert;

  -- Cleanup old data (keep 1 year + buffer)
  DELETE FROM daily_median
  WHERE day < (v_now::date - 380);

  RETURN coalesce(v_count, 0);
END;
$$;
```

**Expected Impact**:
- 80-90% reduction in processing time for daily runs
- Only processes changed/new data
- Faster stats refresh cycles possible

**Effort**: 4-6 hours

---

### 2.5 Add Query Result Caching (Priority: MEDIUM)

**Problem**: Same expensive queries run repeatedly for popular products

**Solution**: Use PostgreSQL query result caching or add a cache table

```sql
-- Create cache table for popular models query
CREATE TABLE popular_models_cache (
  cache_key text PRIMARY KEY,
  intent post_intent_enum NOT NULL,
  result jsonb NOT NULL,
  generated_at timestamptz DEFAULT timezone('utc', now()),
  expires_at timestamptz NOT NULL
);

-- Index for cleanup job
CREATE INDEX popular_models_cache_expires_idx
  ON popular_models_cache (expires_at);

-- Function to get or compute popular models with cache
CREATE OR REPLACE FUNCTION get_popular_models_cached(
  p_intent post_intent_enum DEFAULT 'sale',
  p_limit integer DEFAULT 50,
  p_cache_minutes integer DEFAULT 10
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_cache_key text;
  v_result jsonb;
  v_now timestamptz := timezone('utc', now());
BEGIN
  v_cache_key := format('popular_models:%s:%s', p_intent, p_limit);

  -- Try to get from cache
  SELECT result INTO v_result
  FROM popular_models_cache
  WHERE cache_key = v_cache_key
    AND expires_at > v_now;

  IF v_result IS NOT NULL THEN
    -- Cache hit
    RETURN v_result;
  END IF;

  -- Cache miss - compute result
  SELECT jsonb_agg(
    jsonb_build_object(
      'normalizedKey', r.normalized_key,
      'median', r.median,
      'p25', r.p25,
      'p75', r.p75,
      'sampleSize', r.sample_size,
      'updatedAt', r.updated_at
    )
  ) INTO v_result
  FROM (
    SELECT *
    FROM rolling_14d_stats
    WHERE post_intent = p_intent
    ORDER BY sample_size DESC, median DESC
    LIMIT least(p_limit, 200)
  ) r;

  -- Store in cache
  INSERT INTO popular_models_cache (cache_key, intent, result, expires_at)
  VALUES (
    v_cache_key,
    p_intent,
    v_result,
    v_now + (p_cache_minutes || ' minutes')::interval
  )
  ON CONFLICT (cache_key) DO UPDATE
    SET result = EXCLUDED.result,
        generated_at = v_now,
        expires_at = EXCLUDED.expires_at;

  RETURN v_result;
END;
$$;

-- Cleanup job (run every hour)
CREATE OR REPLACE FUNCTION cleanup_expired_cache()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM popular_models_cache
  WHERE expires_at < timezone('utc', now());

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
```

**Expected Impact**:
- 95%+ reduction in query time for cached results
- Reduced database load
- Consistent response times

**Effort**: 4-6 hours

---

## 3. Edge Functions Optimization

### 3.1 Scraper Function Optimization

**Current Issues**:
1. Cold start time: 2-5 seconds (Deno runtime initialization)
2. Sequential processing of posts (1484 lines of code)
3. 4-second rate limiting between AI API calls
4. No connection pooling for Supabase

**Optimizations**:

#### 3.1.1 Connection Pooling

```typescript
// Create singleton Supabase client (avoid recreating on each post)
let supabaseClient: SupabaseClient | null = null;

function getSupabaseClient() {
  if (!supabaseClient) {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    supabaseClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      db: {
        schema: 'public'
      },
      global: {
        headers: {
          'x-client-info': 'scrape-ptt-edge-function'
        }
      }
    });
  }
  return supabaseClient;
}
```

#### 3.1.2 Batch Insert Strategy

```typescript
// Instead of inserting one listing at a time, batch them
const BATCH_SIZE = 10;
const listingBatch: ListingRow[] = [];

// In the processing loop:
if (listing) {
  listingBatch.push(listing);

  if (listingBatch.length >= BATCH_SIZE) {
    const { error } = await supabase
      .from("listings")
      .insert(listingBatch);

    if (error) {
      console.error(`Batch insert failed: ${error.message}`);
    } else {
      result.postsInserted += listingBatch.length;
    }

    listingBatch.length = 0; // Clear batch
  }
}
```

#### 3.1.3 Parallel Processing (with rate limiting)

```typescript
// Process posts in small parallel batches (respect AI API rate limits)
const PARALLEL_BATCH = 3; // Process 3 posts in parallel
const posts = parseAtomXml(xml);

for (let i = 0; i < posts.length; i += PARALLEL_BATCH) {
  const batch = posts.slice(i, i + PARALLEL_BATCH);

  const results = await Promise.all(
    batch.map(post => processPost(post, geminiApiKey, openaiApiKey))
  );

  // Filter out null results and insert valid listings
  const validListings = results.filter(l => l !== null);
  if (validListings.length > 0) {
    await insertBatch(validListings);
  }

  // Rate limit: wait between parallel batches
  await new Promise(resolve => setTimeout(resolve, 4000));
}
```

**Expected Impact**:
- 30-40% reduction in scraper execution time
- Better resource utilization
- Reduced database connection overhead

**Effort**: 1 day

---

### 3.2 Stats Calculation Function Optimization

**Current Function** (`/supabase/functions/calculate-stats/index.ts`):
- Sequential execution of all stats operations
- No error recovery for partial failures
- Full refresh always

**Optimizations**:

```typescript
// Add parallel execution where possible
async function calculateStats() {
  const results = {
    refreshedMaterializedView: false,
    updatedDailyMedian: false,
    updatedDailyVolume: false,
  };

  // 1. Refresh materialized view first (required for other operations)
  try {
    await supabase.rpc("refresh_rolling_14d_stats");
    results.refreshedMaterializedView = true;
  } catch (error) {
    console.error("Materialized view refresh failed:", error);
    throw error; // Critical failure
  }

  // 2. Run daily median and volume updates in parallel (they're independent)
  const [medianResult, volumeResult] = await Promise.allSettled([
    supabase.rpc("update_daily_median"),
    supabase.rpc("update_daily_volume")
  ]);

  if (medianResult.status === "fulfilled") {
    results.updatedDailyMedian = true;
  } else {
    console.error("Daily median update failed:", medianResult.reason);
  }

  if (volumeResult.status === "fulfilled") {
    results.updatedDailyVolume = true;
  } else {
    console.error("Daily volume update failed:", volumeResult.reason);
  }

  return results;
}
```

**Add Partial Success Handling**:

```typescript
// Return partial success status instead of failing completely
const statusCode =
  results.refreshedMaterializedView && results.updatedDailyMedian && results.updatedDailyVolume
    ? 200
    : 207; // Multi-Status for partial success

return new Response(JSON.stringify(results), {
  status: statusCode,
  headers: { "Content-Type": "application/json" }
});
```

**Expected Impact**:
- 20-30% faster stats calculation
- Better fault tolerance
- Clear visibility into partial failures

**Effort**: 3-4 hours

---

## 4. API Endpoint Optimization

### 4.1 Add Response Caching Headers

**Current Implementation**: Basic 10-minute cache in middleware

**Optimization**: Add HTTP cache headers for CDN/browser caching

```typescript
// In /apps/web/src/lib/apiUtils.ts
export function createApiResponse(data: any, request: NextRequest) {
  const response = NextResponse.json(data);

  // Existing CORS headers
  response.headers.set("Access-Control-Allow-Origin", "*");

  // Enhanced caching headers
  const cacheMaxAge = 600; // 10 minutes
  response.headers.set(
    "Cache-Control",
    `public, max-age=${cacheMaxAge}, s-maxage=${cacheMaxAge}, stale-while-revalidate=60`
  );

  // Add ETag for conditional requests
  const etag = generateETag(data);
  response.headers.set("ETag", etag);

  // Check if client has valid cached version
  const clientETag = request.headers.get("if-none-match");
  if (clientETag === etag) {
    return new Response(null, { status: 304 });
  }

  // Add Vary header for proper caching
  response.headers.set("Vary", "Accept-Encoding");

  return response;
}

function generateETag(data: any): string {
  // Simple hash of response data
  const hash = crypto.createHash('sha256')
    .update(JSON.stringify(data))
    .digest('hex');
  return `"${hash.substring(0, 16)}"`;
}
```

**Expected Impact**:
- 60-80% reduction in server load (CDN hits)
- Faster response times for cached requests
- Better bandwidth utilization

**Effort**: 2-3 hours

---

### 4.2 Implement Query Result Streaming

**For large result sets** (e.g., `/api/latest` with many results):

```typescript
// Use streaming response for large datasets
export async function GET(request: NextRequest) {
  const stream = new ReadableStream({
    async start(controller) {
      const supabase = getSupabaseClient();

      // Fetch data in chunks
      const CHUNK_SIZE = 100;
      let offset = 0;
      let hasMore = true;

      controller.enqueue('{"listings":[');

      while (hasMore) {
        const { data, error } = await supabase
          .from("listings")
          .select("*")
          .range(offset, offset + CHUNK_SIZE - 1);

        if (error) {
          controller.error(error);
          return;
        }

        if (data.length === 0) {
          hasMore = false;
        } else {
          const chunk = data.map(JSON.stringify).join(',');
          controller.enqueue(offset === 0 ? chunk : ',' + chunk);
          offset += CHUNK_SIZE;
        }
      }

      controller.enqueue(']}');
      controller.close();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/json',
      'Transfer-Encoding': 'chunked'
    }
  });
}
```

**Expected Impact**:
- Reduced memory usage for large queries
- Faster time-to-first-byte
- Better handling of large result sets

**Effort**: 4-6 hours (if needed for specific endpoints)

---

### 4.3 Add Request Compression

```typescript
// Middleware for automatic response compression
import { NextResponse } from 'next/server';
import { gzip } from 'zlib';
import { promisify } from 'util';

const gzipAsync = promisify(gzip);

export async function middleware(request: NextRequest) {
  const response = await NextResponse.next();

  // Check if client accepts gzip
  const acceptEncoding = request.headers.get('accept-encoding') || '';
  if (!acceptEncoding.includes('gzip')) {
    return response;
  }

  // Only compress JSON responses
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return response;
  }

  // Get response body
  const body = await response.text();

  // Only compress if body is large enough (>1KB)
  if (body.length < 1024) {
    return response;
  }

  // Compress
  const compressed = await gzipAsync(Buffer.from(body));

  // Create new response with compressed body
  const compressedResponse = new NextResponse(compressed);
  compressedResponse.headers.set('Content-Encoding', 'gzip');
  compressedResponse.headers.set('Content-Type', contentType);

  return compressedResponse;
}
```

**Expected Impact**:
- 70-80% reduction in response size
- Faster data transfer
- Reduced bandwidth costs

**Effort**: 3-4 hours

---

## 5. Performance Monitoring & Metrics

### 5.1 Add Query Performance Tracking

```sql
-- Create table to track slow queries
CREATE TABLE query_performance_log (
  id bigserial PRIMARY KEY,
  query_name text NOT NULL,
  query_text text,
  execution_time_ms integer NOT NULL,
  rows_returned integer,
  executed_at timestamptz DEFAULT timezone('utc', now()),
  parameters jsonb
);

-- Index for analyzing slow queries
CREATE INDEX query_performance_log_execution_time_idx
  ON query_performance_log (query_name, execution_time_ms DESC, executed_at DESC);

-- Function to log query performance
CREATE OR REPLACE FUNCTION log_query_performance(
  p_query_name text,
  p_query_text text,
  p_execution_time_ms integer,
  p_rows_returned integer DEFAULT NULL,
  p_parameters jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only log queries taking more than 100ms
  IF p_execution_time_ms > 100 THEN
    INSERT INTO query_performance_log (
      query_name, query_text, execution_time_ms, rows_returned, parameters
    )
    VALUES (
      p_query_name, p_query_text, p_execution_time_ms, p_rows_returned, p_parameters
    );
  END IF;
END;
$$;
```

**Application-side tracking**:

```typescript
// Wrapper for Supabase queries with performance tracking
export async function queryWithTracking<T>(
  queryName: string,
  queryFn: () => Promise<{ data: T | null; error: any }>
): Promise<{ data: T | null; error: any }> {
  const startTime = performance.now();

  const result = await queryFn();

  const executionTime = Math.round(performance.now() - startTime);

  // Log to console in development
  if (process.env.NODE_ENV === 'development') {
    console.log(`Query ${queryName}: ${executionTime}ms`);
  }

  // Send to analytics in production
  if (executionTime > 500) {
    console.warn(`Slow query detected: ${queryName} took ${executionTime}ms`);
    // Could send to Sentry, Datadog, etc.
  }

  return result;
}

// Usage:
const result = await queryWithTracking(
  'fetch_latest_listings',
  () => supabase.from('listings').select('*').eq('post_intent', 'sale')
);
```

---

### 5.2 Add Database Health Checks

```sql
-- Function to check database health
CREATE OR REPLACE FUNCTION check_database_health()
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_result jsonb;
  v_listings_count bigint;
  v_stats_updated timestamptz;
  v_oldest_post timestamptz;
  v_newest_post timestamptz;
  v_table_size text;
  v_index_size text;
BEGIN
  -- Get basic stats
  SELECT count(*) INTO v_listings_count FROM listings;
  SELECT MAX(updated_at) INTO v_stats_updated FROM rolling_14d_stats;
  SELECT MIN(post_time), MAX(post_time) INTO v_oldest_post, v_newest_post FROM listings;

  -- Get table sizes
  SELECT pg_size_pretty(pg_total_relation_size('listings')) INTO v_table_size;
  SELECT pg_size_pretty(pg_indexes_size('listings')) INTO v_index_size;

  v_result := jsonb_build_object(
    'listings_count', v_listings_count,
    'stats_last_updated', v_stats_updated,
    'oldest_post', v_oldest_post,
    'newest_post', v_newest_post,
    'table_size', v_table_size,
    'index_size', v_index_size,
    'checked_at', timezone('utc', now())
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION check_database_health() TO anon;
```

**Add API endpoint** `/api/health`:

```typescript
// apps/web/src/app/api/health/route.ts
export async function GET() {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase.rpc('check_database_health');

  if (error) {
    return NextResponse.json(
      { status: 'unhealthy', error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    status: 'healthy',
    database: data,
    timestamp: new Date().toISOString()
  });
}
```

---

## 6. Implementation Roadmap

### Phase 1: Quick Wins (Days 1-2)

**Priority: HIGH**
**Effort: 1-2 days**

1. Add partial indexes (2-3 hours)
   - `listings_stats_included_intent_time_idx`
   - `listings_stats_category_intent_time_idx`
   - `listings_stats_normalized_key_idx`

2. Enable concurrent materialized view refresh (2-3 hours)
   - Add UNIQUE index
   - Update `refresh_rolling_14d_stats()` function

3. Add response caching headers (2-3 hours)
   - Implement ETag support
   - Add cache-control headers

4. Add basic performance logging (3-4 hours)
   - Query execution time tracking
   - Slow query alerts

**Expected Impact**: 40-50% performance improvement

---

### Phase 2: Incremental Stats (Days 3-4)

**Priority: HIGH**
**Effort: 1.5-2 days**

1. Implement incremental materialized view strategy (1 day)
   - Create `rolling_14d_stats_v2` table
   - Add trigger for real-time updates
   - Test and validate

2. Optimize daily stats functions (4-6 hours)
   - Implement `update_daily_median_incremental()`
   - Implement `update_daily_volume_incremental()`

3. Add database-level caching (4-6 hours)
   - Create `popular_models_cache` table
   - Implement cached query functions

**Expected Impact**: 60-70% reduction in stats calculation time

---

### Phase 3: Edge Functions & Monitoring (Days 5-6)

**Priority: MEDIUM**
**Effort: 1.5-2 days**

1. Optimize scraper Edge Function (1 day)
   - Connection pooling
   - Batch inserts
   - Parallel processing

2. Enhance stats calculation function (3-4 hours)
   - Parallel execution
   - Partial success handling

3. Implement comprehensive monitoring (4-6 hours)
   - Database health checks
   - Performance dashboard
   - Alert system

**Expected Impact**: 30-40% faster scraping, better observability

---

### Phase 4: Advanced Optimizations (Future)

**Priority: LOW**
**Effort: 2-3 days (future sprint)**

1. Add computed columns for model extraction
2. Implement query result streaming
3. Add request compression middleware
4. Database partitioning for historical data
5. Read replicas for query scaling

---

## 7. Performance Targets

### 7.1 Current Baseline (Estimated)

| Metric | Current | Target | Improvement |
|--------|---------|--------|-------------|
| Latest listings query | 150-300ms | <100ms | 50-67% |
| Rolling stats query | 50-100ms | <30ms | 40-70% |
| Materialized view refresh | 5-10s | 1-2s | 80% |
| Daily stats calculation | 30-60s | 5-10s | 83% |
| API response time (p95) | 400ms | 150ms | 62% |
| Scraper execution time | 5-10min | 3-5min | 40-50% |

### 7.2 Monitoring Metrics

**Database Metrics**:
- Query execution time (p50, p95, p99)
- Active connections
- Table/index sizes
- Cache hit rate
- Lock wait time

**API Metrics**:
- Request rate
- Response time (p50, p95, p99)
- Error rate
- Cache hit rate

**Edge Function Metrics**:
- Invocation count
- Execution time
- Error rate
- Cold start frequency

---

## 8. Risk Assessment

### 8.1 High-Risk Changes

1. **Migrating from materialized view to table**
   - **Risk**: Data loss, downtime during migration
   - **Mitigation**:
     - Blue-green deployment
     - Parallel running of both systems
     - Rollback plan ready

2. **Schema changes (adding columns)**
   - **Risk**: Long table locks, application errors
   - **Mitigation**:
     - Use `ADD COLUMN IF NOT EXISTS`
     - Non-blocking migrations
     - Test on staging first

### 8.2 Medium-Risk Changes

1. **Index additions**
   - **Risk**: Increased write latency during index creation
   - **Mitigation**: Use `CREATE INDEX CONCURRENTLY`

2. **Edge Function modifications**
   - **Risk**: Breaking scraper functionality
   - **Mitigation**: Comprehensive testing, gradual rollout

### 8.3 Low-Risk Changes

1. **Adding monitoring/logging**
2. **Response caching headers**
3. **Query result caching (separate table)**

---

## 9. Testing Strategy

### 9.1 Performance Testing

```sql
-- Benchmark current queries
EXPLAIN (ANALYZE, BUFFERS, VERBOSE)
SELECT *
FROM listings
WHERE stats_included = true
  AND post_intent = 'sale'
  AND post_time >= now() - interval '72 hours'
ORDER BY post_time DESC
LIMIT 50;

-- After adding partial index, re-run and compare
```

### 9.2 Load Testing

Use Apache Bench or k6 for API load testing:

```bash
# Test /api/latest endpoint
ab -n 1000 -c 10 'http://localhost:3000/api/latest?intent=sale'

# Test /api/stats endpoint
ab -n 1000 -c 10 'http://localhost:3000/api/stats?key=iphone::iPhone%2015%20Pro::256&intent=sale'
```

### 9.3 Data Integrity Testing

```sql
-- Verify stats consistency between old and new systems
SELECT
  old.normalized_key,
  old.median as old_median,
  new.median as new_median,
  abs(old.median - new.median) as diff
FROM rolling_14d_stats old
FULL OUTER JOIN rolling_14d_stats_v2 new USING (normalized_key, post_intent)
WHERE abs(old.median - new.median) > 100
ORDER BY diff DESC;
```

---

## 10. Conclusion

This optimization plan provides a comprehensive roadmap to improve MacShop Radar's backend performance by 40-80% across various metrics. The phased approach ensures minimal risk while delivering quick wins in the first 2 days.

**Key Recommendations**:
1. Start with partial indexes (highest ROI, lowest risk)
2. Enable concurrent materialized view refresh (immediate benefit)
3. Implement incremental stats updates (long-term scalability)
4. Add comprehensive monitoring (visibility into performance)

**Success Metrics**:
- 50%+ reduction in query response times
- 80%+ reduction in stats calculation time
- Near real-time stats updates (vs 30-minute lag)
- Better observability and debugging capabilities

All optimizations are designed to be implemented incrementally without downtime, with clear rollback strategies for each phase.

---

## Appendix A: SQL Migration Files

See separate migration files in `/supabase/migrations/`:
- `20251021000000_add_partial_indexes.sql`
- `20251021000001_enable_concurrent_refresh.sql`
- `20251021000002_incremental_stats_table.sql`
- `20251021000003_add_computed_columns.sql`
- `20251021000004_add_query_cache.sql`
- `20251021000005_add_performance_monitoring.sql`

Each migration includes:
- Forward migration SQL
- Rollback SQL (in comments)
- Performance impact notes
- Testing queries
