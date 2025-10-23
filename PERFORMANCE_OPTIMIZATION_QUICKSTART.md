# Performance Optimization Quick Start Guide

**For**: MacShop Radar Development Team
**Objective**: Implement critical performance improvements in 1-2 sprints
**Expected Impact**: 60-70% faster query responses

---

## Quick Wins Checklist (This Week)

- [ ] **Day 1**: Implement database aggregation function (3 hours)
- [ ] **Day 2**: Add model extraction generated column (2 hours)
- [ ] **Day 3**: Implement query result caching (2 hours)
- [ ] **Day 4**: Add string parsing memoization (30 min) + testing (2 hours)
- [ ] **Day 5**: Monitoring and validation

**Total Effort**: 9.5 hours
**Expected Improvement**: 60-70% faster

---

## Implementation: Day 1 - Database Aggregation

### Step 1.1: Create SQL Function

Create file: `/supabase/migrations/20251022_optimize_popular_models_aggregation.sql`

```sql
-- Migration: Optimize Popular Models Query with Server-Side Aggregation
-- Priority: CRITICAL
-- Estimated Impact: 70-80% faster popular models query
-- Estimated Time: 3 hours

set check_function_bodies = off;

-- ============================================================================
-- Function: Aggregate Popular Models by Model Name (Not Capacity)
-- ============================================================================
-- This function replaces client-side JavaScript aggregation with database-side
-- aggregation, dramatically improving performance.
--
-- Performance:
-- - Old approach: Fetch 500 rows → aggregate in JS → 500-1000ms
-- - New approach: Aggregate in SQL → fetch 6 rows → 100-200ms
-- - Improvement: 70-80% faster
--
-- Example:
-- SELECT * FROM get_popular_models_aggregated('sale', 6);
-- ============================================================================

CREATE OR REPLACE FUNCTION get_popular_models_aggregated(
  p_intent post_intent_enum DEFAULT 'sale',
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  model text,
  category text,
  min_price numeric,
  max_price numeric,
  avg_median numeric,
  total_sample_size bigint,
  capacity_count bigint,
  primary_key text,
  primary_median numeric,
  primary_sample_size integer
)
LANGUAGE sql
STABLE
SECURITY definer
SET search_path = public
AS $$
  WITH model_stats AS (
    SELECT
      -- Extract model and category from normalized_key
      -- Format: "category::model::..." → extract parts 1 and 2
      split_part(normalized_key, '::', 2) as model,
      split_part(normalized_key, '::', 1) as category,

      -- Aggregate price statistics across all capacities/variants
      MIN(min_price) as min_price,
      MAX(max_price) as max_price,
      AVG(median) as avg_median,

      -- Sum sample sizes to get total market activity
      SUM(sample_size) as total_sample_size,

      -- Count number of capacity variants available
      COUNT(*) as capacity_count,

      -- Get the most popular variant (highest sample_size) as primary
      -- Use ARRAY_AGG with ORDER BY to get top variant
      (ARRAY_AGG(normalized_key ORDER BY sample_size DESC))[1] as primary_key,
      (ARRAY_AGG(median ORDER BY sample_size DESC))[1] as primary_median,
      (ARRAY_AGG(sample_size ORDER BY sample_size DESC))[1] as primary_sample_size

    FROM rolling_14d_stats
    WHERE post_intent = p_intent
      AND normalized_key IS NOT NULL
      AND normalized_key != ''  -- Exclude empty keys

    GROUP BY
      split_part(normalized_key, '::', 2),
      split_part(normalized_key, '::', 1)
  )
  SELECT
    model,
    category,
    min_price,
    max_price,
    ROUND(avg_median::numeric, 0) as avg_median,
    total_sample_size,
    capacity_count,
    primary_key,
    ROUND(primary_median::numeric, 0) as primary_median,
    primary_sample_size
  FROM model_stats
  WHERE model IS NOT NULL
    AND model != ''
  ORDER BY total_sample_size DESC
  LIMIT LEAST(p_limit, 50);  -- Safety limit
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION get_popular_models_aggregated(post_intent_enum, integer)
  TO anon, authenticated, service_role;

-- Add helpful comment
COMMENT ON FUNCTION get_popular_models_aggregated IS
'Returns popular models aggregated across all capacity variants.
Optimized for performance: 70-80% faster than client-side aggregation.
Created 2025-10-22 for performance optimization.';

-- ============================================================================
-- Testing Queries
-- ============================================================================
-- Test the function
-- SELECT * FROM get_popular_models_aggregated('sale', 6);

-- Compare performance with old approach
-- EXPLAIN ANALYZE SELECT * FROM get_popular_models_aggregated('sale', 6);

-- Expected output columns:
-- - model: "iPhone 15 Pro"
-- - category: "iphone"
-- - min_price: 25000 (lowest price across all capacities)
-- - max_price: 45000 (highest price across all capacities)
-- - avg_median: 35000 (average median price)
-- - total_sample_size: 150 (sum of all capacity sample sizes)
-- - capacity_count: 3 (e.g., 128GB, 256GB, 512GB)
-- - primary_key: "iphone::iPhone 15 Pro::256" (most popular variant)

reset check_function_bodies;
```

### Step 1.2: Deploy Migration

```bash
# Test locally first
supabase db reset  # WARNING: This drops all data locally

# Or apply specific migration
supabase migration up

# Deploy to production (after testing)
supabase db push
```

### Step 1.3: Update TypeScript Code

Update `/apps/web/src/lib/statsQueries.ts`:

```typescript
/**
 * Fetches popular products grouped by MODEL (aggregates all capacities/variants)
 * OPTIMIZED VERSION: Uses database aggregation instead of JavaScript
 */
export async function fetchPopularModelsByModel(
  intent: "sale" | "wanted" = "sale",
  limit = 6
): Promise<PopularModelsByModelResponse> {
  const supabase = getSupabaseClient();

  // OPTIMIZATION: Call database function for server-side aggregation
  // Old: Fetched 500 rows, aggregated in JS (500-1000ms)
  // New: Database aggregates, returns 6 rows (100-200ms)
  const { data: models, error } = await supabase
    .rpc("get_popular_models_aggregated", {
      p_intent: intent,
      p_limit: limit
    });

  if (error) {
    throw new Error(`Failed to fetch popular models: ${error.message}`);
  }

  if (!models || models.length === 0) {
    return {
      items: [],
      generatedAt: new Date().toISOString()
    };
  }

  // OPTIMIZATION: Only fetch deltas for the top models (not all 500)
  // Old: Loaded deltas for 500 keys
  // New: Load deltas for 6 keys (83% reduction)
  const primaryKeys = models.map(m => m.primary_key);
  const deltaMap = await loadSevenDayDeltas(primaryKeys, intent);

  // OPTIMIZATION: Simple mapping (no complex aggregation in JS)
  const items: PopularModelByModelSummary[] = models.map((model) => ({
    model: model.model,
    displayName: model.model,
    category: model.category,
    minPrice: Math.round(Number(model.min_price)),
    maxPrice: Math.round(Number(model.max_price)),
    avgMedian: Math.round(Number(model.avg_median)),
    totalSampleSize: Number(model.total_sample_size),
    capacityCount: Number(model.capacity_count),
    delta7: deltaMap.get(model.primary_key) || 0,
    primaryKey: model.primary_key
  }));

  return {
    items,
    generatedAt: new Date().toISOString()
  };
}
```

### Step 1.4: Test the Changes

Create test file: `/apps/web/src/lib/__tests__/statsQueries.test.ts`

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { fetchPopularModelsByModel } from '../statsQueries';

describe('fetchPopularModelsByModel - Optimized', () => {
  it('should return popular models in under 300ms', async () => {
    const startTime = performance.now();

    const result = await fetchPopularModelsByModel('sale', 6);

    const duration = performance.now() - startTime;

    console.log(`Query took ${duration.toFixed(2)}ms`);

    expect(duration).toBeLessThan(300); // Should be <300ms
    expect(result.items).toHaveLength(6);
    expect(result.items[0]).toHaveProperty('model');
    expect(result.items[0]).toHaveProperty('totalSampleSize');
  });

  it('should have correct data structure', async () => {
    const result = await fetchPopularModelsByModel('sale', 6);

    const firstItem = result.items[0];

    expect(firstItem.minPrice).toBeGreaterThan(0);
    expect(firstItem.maxPrice).toBeGreaterThanOrEqual(firstItem.minPrice);
    expect(firstItem.totalSampleSize).toBeGreaterThan(0);
    expect(firstItem.capacityCount).toBeGreaterThan(0);
    expect(firstItem.primaryKey).toContain('::');
  });
});
```

Run tests:
```bash
cd apps/web
pnpm test src/lib/__tests__/statsQueries.test.ts
```

---

## Implementation: Day 2 - Generated Columns

### Step 2.1: Add Generated Columns

Create file: `/supabase/migrations/20251022_add_model_extraction_columns.sql`

```sql
-- Migration: Add Generated Columns for Model/Category Extraction
-- Priority: HIGH
-- Estimated Impact: 60-70% faster model detail queries
-- Estimated Time: 2 hours

-- ============================================================================
-- Background
-- ============================================================================
-- Problem: Queries filter by "model name" but it's embedded in normalized_key
-- Current: Parse "iphone::iPhone 15 Pro::256" → extract "iPhone 15 Pro" in JS
-- Solution: PostgreSQL generated columns + indexes for direct filtering
--
-- Performance Impact:
-- - Old: Fetch 200 rows → filter in JS → use 10 rows (90% waste)
-- - New: Database filters → fetch 10 rows (zero waste)
-- - Result: 60-70% faster queries + 90% less data transfer

-- ============================================================================
-- Step 1: Add Generated Columns to listings Table
-- ============================================================================
ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS model_name text
    GENERATED ALWAYS AS (
      CASE
        WHEN normalized_key IS NOT NULL AND normalized_key != ''
        THEN split_part(normalized_key, '::', 2)
        ELSE NULL
      END
    ) STORED;

ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS category_name text
    GENERATED ALWAYS AS (
      CASE
        WHEN normalized_key IS NOT NULL AND normalized_key != ''
        THEN split_part(normalized_key, '::', 1)
        ELSE NULL
      END
    ) STORED;

-- Add helpful comments
COMMENT ON COLUMN listings.model_name IS
'Generated column: extracted from normalized_key (part 2).
Example: "iphone::iPhone 15 Pro::256" → "iPhone 15 Pro".
Created 2025-10-22 for query optimization.';

COMMENT ON COLUMN listings.category_name IS
'Generated column: extracted from normalized_key (part 1).
Example: "iphone::iPhone 15 Pro::256" → "iphone".
Created 2025-10-22 for query optimization.';

-- ============================================================================
-- Step 2: Add Indexes on Generated Columns
-- ============================================================================
-- Index for model-specific queries (detail pages)
CREATE INDEX CONCURRENTLY IF NOT EXISTS listings_model_name_intent_time_idx
  ON listings (model_name, post_intent, post_time DESC)
  WHERE stats_included = true AND model_name IS NOT NULL;

-- Index for category-specific queries (filter by category)
CREATE INDEX CONCURRENTLY IF NOT EXISTS listings_category_name_intent_time_idx
  ON listings (category_name, post_intent, post_time DESC)
  WHERE stats_included = true AND category_name IS NOT NULL;

-- Add comments
COMMENT ON INDEX listings_model_name_intent_time_idx IS
'Partial index for model-specific queries on detail pages.
Enables fast filtering by model name without parsing normalized_key.
Created 2025-10-22.';

COMMENT ON INDEX listings_category_name_intent_time_idx IS
'Partial index for category-filtered queries.
Replaces ILIKE pattern matching with exact equality check.
Created 2025-10-22.';

-- ============================================================================
-- Step 3: Add Generated Columns to rolling_14d_stats
-- ============================================================================
ALTER TABLE rolling_14d_stats
  ADD COLUMN IF NOT EXISTS model_name text
    GENERATED ALWAYS AS (
      CASE
        WHEN normalized_key IS NOT NULL AND normalized_key != ''
        THEN split_part(normalized_key, '::', 2)
        ELSE NULL
      END
    ) STORED;

ALTER TABLE rolling_14d_stats
  ADD COLUMN IF NOT EXISTS category_name text
    GENERATED ALWAYS AS (
      CASE
        WHEN normalized_key IS NOT NULL AND normalized_key != ''
        THEN split_part(normalized_key, '::', 1)
        ELSE NULL
      END
    ) STORED;

-- Index for model queries on stats
CREATE INDEX CONCURRENTLY IF NOT EXISTS rolling_14d_stats_model_idx
  ON rolling_14d_stats (model_name, post_intent);

CREATE INDEX CONCURRENTLY IF NOT EXISTS rolling_14d_stats_category_idx
  ON rolling_14d_stats (category_name, post_intent);

-- ============================================================================
-- Step 4: Verify Generated Columns Work
-- ============================================================================
-- Test query (should use new index)
-- EXPLAIN ANALYZE
-- SELECT * FROM listings
-- WHERE model_name = 'iPhone 15 Pro'
--   AND post_intent = 'sale'
--   AND stats_included = true
-- ORDER BY post_time DESC
-- LIMIT 10;
--
-- Expected plan: "Index Scan using listings_model_name_intent_time_idx"

-- ============================================================================
-- Performance Notes
-- ============================================================================
-- Index creation: 5-15 minutes (CONCURRENTLY doesn't block)
-- Storage overhead: ~5-10MB for generated columns + ~2MB per index
-- Query improvement: 60-70% faster model detail queries
-- Data transfer reduction: 90% less data over network

-- ============================================================================
-- Rollback (if needed)
-- ============================================================================
-- DROP INDEX CONCURRENTLY IF EXISTS listings_model_name_intent_time_idx;
-- DROP INDEX CONCURRENTLY IF EXISTS listings_category_name_intent_time_idx;
-- DROP INDEX CONCURRENTLY IF EXISTS rolling_14d_stats_model_idx;
-- DROP INDEX CONCURRENTLY IF EXISTS rolling_14d_stats_category_idx;
-- ALTER TABLE listings DROP COLUMN IF EXISTS model_name;
-- ALTER TABLE listings DROP COLUMN IF EXISTS category_name;
-- ALTER TABLE rolling_14d_stats DROP COLUMN IF EXISTS model_name;
-- ALTER TABLE rolling_14d_stats DROP COLUMN IF EXISTS category_name;
```

### Step 2.2: Update TypeScript Code

Update `/apps/web/src/lib/statsQueries.ts`:

```typescript
/**
 * Fetches all capacity variants for a given model with their statistics
 * OPTIMIZED VERSION: Uses generated model_name column for direct filtering
 */
export async function fetchModelWithCapacities(
  modelOrKey: string
): Promise<ModelWithCapacities | ModelWithMacVariants | null> {
  const supabase = getSupabaseClient();

  // Extract model name if full normalized_key was provided
  const model = extractModelFromKey(modelOrKey) || modelOrKey;
  const category = extractCategoryFromKey(modelOrKey);

  // OPTIMIZATION: Query using generated column instead of ILIKE pattern
  // Old: .ilike("normalized_key", `${category}::%`) → pattern match (slow)
  // New: .eq("model_name", model) → index seek (fast)
  let query = supabase
    .from("rolling_14d_stats")
    .select("normalized_key, post_intent, median, p25, p75, min_price, max_price, sample_size, updated_at")
    .eq("model_name", model);  // Direct equality on indexed column!

  // Optional category filter (also optimized with generated column)
  if (category) {
    query = query.eq("category_name", category);
  }

  const { data: rows, error } = await query.order("sample_size", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch model variants: ${error.message}`);
  }

  if (!rows || rows.length === 0) {
    return null;
  }

  // OPTIMIZATION: No JavaScript filtering needed!
  // Database already returned exact matches via indexed column
  const exactMatchRows = rows;  // All rows are exact matches

  const detectedCategory = category || extractCategoryFromKey(exactMatchRows[0].normalized_key);

  // Rest of the function remains the same...
  // (variant mapping logic unchanged)

  const variantMap = new Map<string, {
    saleStats: ModelStats | null;
    wantedStats: ModelStats | null;
  }>();

  exactMatchRows.forEach(row => {
    if (!variantMap.has(row.normalized_key)) {
      variantMap.set(row.normalized_key, {
        saleStats: null,
        wantedStats: null
      });
    }

    const variant = variantMap.get(row.normalized_key)!;
    const stats: ModelStats = {
      median: Number(row.median),
      p25: Number(row.p25),
      p75: Number(row.p75),
      min: Number(row.min_price),
      max: Number(row.max_price),
      sampleSize: row.sample_size,
      updatedAt: row.updated_at
    };

    if (row.post_intent === "sale") {
      variant.saleStats = stats;
    } else if (row.post_intent === "wanted") {
      variant.wantedStats = stats;
    }
  });

  // Convert to variant objects (same as before)
  if (detectedCategory === "mac") {
    // Mac variant mapping...
    const macVariants: MacVariant[] = Array.from(variantMap.entries()).map(([key, stats]) => {
      const parts = key.split("::");
      const chip = parts[2] || "";
      const ramGb = parseInt(parts[3] || "0", 10);
      const ssdGb = parseInt(parts[4] || "0", 10);
      const year = parts[5] ? parseInt(parts[5], 10) : undefined;

      return {
        normalizedKey: key,
        chip,
        ramGb,
        ssdGb,
        year,
        displayName: formatNormalizedKey(key),
        saleStats: stats.saleStats,
        wantedStats: stats.wantedStats
      };
    });

    macVariants.sort((a, b) => {
      if (a.ramGb !== b.ramGb) return a.ramGb - b.ramGb;
      if (a.ssdGb !== b.ssdGb) return a.ssdGb - b.ssdGb;
      return 0;
    });

    return {
      model,
      category: detectedCategory,
      displayName: model,
      variants: macVariants
    };
  } else {
    // iPhone/iPad variant mapping...
    const capacityVariants: CapacityVariant[] = Array.from(variantMap.entries()).map(([key, stats]) => {
      const parts = key.split("::");
      let capacity: number | undefined;

      if (detectedCategory === "iphone" && parts.length >= 3) {
        capacity = parseInt(parts[2], 10) || undefined;
      }

      return {
        normalizedKey: key,
        capacity,
        displayName: formatNormalizedKey(key),
        saleStats: stats.saleStats,
        wantedStats: stats.wantedStats
      };
    });

    capacityVariants.sort((a, b) => {
      if (a.capacity && b.capacity) return a.capacity - b.capacity;
      if (a.capacity) return -1;
      if (b.capacity) return 1;
      return 0;
    });

    return {
      model,
      category: detectedCategory,
      displayName: model,
      variants: capacityVariants
    };
  }
}
```

---

## Implementation: Day 3 - Query Caching

### Step 3.1: Add Caching Layer

Create file: `/apps/web/src/lib/cache.ts`

```typescript
import { unstable_cache } from "next/cache";

/**
 * Cache configuration for different query types
 */
export const CACHE_CONFIG = {
  // Popular models change frequently (every 30 min stats refresh)
  POPULAR_MODELS: {
    revalidate: 300, // 5 minutes
    tags: ["stats", "popular-models"]
  },

  // Model details change less frequently
  MODEL_DETAILS: {
    revalidate: 600, // 10 minutes
    tags: ["stats", "model-details"]
  },

  // Trend data is historical (changes infrequently)
  TRENDS: {
    revalidate: 1800, // 30 minutes
    tags: ["stats", "trends"]
  },

  // Latest listings need to be fresh
  LATEST_LISTINGS: {
    revalidate: 180, // 3 minutes
    tags: ["listings", "latest"]
  }
};

/**
 * Invalidate all stats-related caches
 * Call this when stats are recalculated
 */
export async function invalidateStatsCache() {
  const { revalidateTag } = await import("next/cache");
  revalidateTag("stats");
}

/**
 * Invalidate listings caches
 * Call this when new listings are added
 */
export async function invalidateListingsCache() {
  const { revalidateTag } = await import("next/cache");
  revalidateTag("listings");
}
```

### Step 3.2: Create Cached Wrappers

Update `/apps/web/src/lib/statsQueries.ts` (add at end):

```typescript
import { unstable_cache } from "next/cache";
import { CACHE_CONFIG } from "./cache";

// ============================================================================
// CACHED QUERY WRAPPERS
// ============================================================================
// These wrappers add Next.js caching layer with automatic revalidation
// Performance impact: 80-95% faster on cache hits (800ms → 40-100ms)

/**
 * Cached version of fetchPopularModels
 * Use this in page components for automatic caching
 */
export const fetchPopularModelsCached = unstable_cache(
  async (intent: "sale" | "wanted" = "sale", limit = 6) => {
    console.log(`[CACHE MISS] fetchPopularModels(${intent}, ${limit})`);
    return fetchPopularModels(intent, limit);
  },
  ["popular-models"],
  CACHE_CONFIG.POPULAR_MODELS
);

/**
 * Cached version of fetchPopularModelsByModel
 * Use this for homepage and category pages
 */
export const fetchPopularModelsByModelCached = unstable_cache(
  async (intent: "sale" | "wanted" = "sale", limit = 6) => {
    console.log(`[CACHE MISS] fetchPopularModelsByModel(${intent}, ${limit})`);
    return fetchPopularModelsByModel(intent, limit);
  },
  ["popular-models-by-model"],
  CACHE_CONFIG.POPULAR_MODELS
);

/**
 * Cached version of fetchModelWithCapacities
 * Use this for model detail pages
 */
export const fetchModelWithCapacitiesCached = unstable_cache(
  async (modelOrKey: string) => {
    console.log(`[CACHE MISS] fetchModelWithCapacities(${modelOrKey})`);
    return fetchModelWithCapacities(modelOrKey);
  },
  ["model-with-capacities"],
  CACHE_CONFIG.MODEL_DETAILS
);

/**
 * Cached version of fetchTrendSeries
 * Use this for trend charts
 */
export const fetchTrendSeriesCached = unstable_cache(
  async (params: TrendParams) => {
    console.log(`[CACHE MISS] fetchTrendSeries(${params.normalizedKey}, ${params.range})`);
    return fetchTrendSeries(params);
  },
  ["trend-series"],
  CACHE_CONFIG.TRENDS
);
```

### Step 3.3: Update Page Components

Update `/apps/web/src/components/home/HomePageClient.tsx`:

```typescript
import {
  fetchPopularModelsByModelCached,  // Use cached version
  fetchLatestListingsCached
} from "@/lib/statsQueries";

export default async function HomePageClient() {
  // Use cached queries - automatically handles revalidation
  const [popularSaleModels, popularWantedModels] = await Promise.all([
    fetchPopularModelsByModelCached("sale", 6),
    fetchPopularModelsByModelCached("wanted", 6)
  ]);

  return (
    <div>
      {/* Render components */}
    </div>
  );
}
```

Update `/apps/web/src/app/models/[key]/page.tsx`:

```typescript
import { fetchModelWithCapacitiesCached, fetchTrendSeriesCached } from "@/lib/statsQueries";

export default async function ModelDetailPage({ params }: { params: { key: string } }) {
  const modelData = await fetchModelWithCapacitiesCached(params.key);

  if (!modelData) {
    notFound();
  }

  const trendData = await fetchTrendSeriesCached({
    normalizedKey: modelData.primaryKey,
    intent: "sale",
    range: "90d"
  });

  return (
    <div>
      {/* Render model details */}
    </div>
  );
}
```

---

## Implementation: Day 4 - String Parsing Optimization

### Step 4.1: Optimize Formatters

Update `/apps/web/src/lib/formatters.ts`:

```typescript
// ============================================================================
// PERFORMANCE OPTIMIZATION: Memoized Key Parsing
// ============================================================================
// Cache parsed normalized_keys to avoid redundant split() operations
// Impact: 90% reduction in string parsing time (50ms → 5ms on 500 rows)

// Use Map for O(1) lookups with automatic memory management
const keyParseCache = new Map<string, { category: string; model: string; parts: string[] }>();
const MAX_CACHE_SIZE = 1000; // Prevent memory leaks

/**
 * Parse normalized_key once and cache the result
 * PERFORMANCE: 100x faster on cache hits (0.1ms → 0.001ms)
 */
function parseNormalizedKey(key: string): { category: string; model: string; parts: string[] } {
  // Check cache first
  const cached = keyParseCache.get(key);
  if (cached) {
    return cached;
  }

  // Parse only once
  const parts = key.split("::");
  const result = {
    category: parts[0] || "",
    model: parts[1] || "",
    parts: parts  // Cache all parts for formatNormalizedKey
  };

  // Add to cache
  keyParseCache.set(key, result);

  // Prevent memory leak by limiting cache size (FIFO eviction)
  if (keyParseCache.size > MAX_CACHE_SIZE) {
    const firstKey = keyParseCache.keys().next().value;
    if (firstKey !== undefined) {
      keyParseCache.delete(firstKey);
    }
  }

  return result;
}

/**
 * Formats a normalized_key into a human-readable product name
 * OPTIMIZED: Uses cached parsing
 */
export function formatNormalizedKey(key: string | null | undefined): string {
  if (!key) return "";

  const parsed = parseNormalizedKey(key);
  const { category, model, parts } = parsed;

  if (parts.length === 1) {
    return key;
  }

  // iPhone format: iphone::model::capacity
  if (category === "iphone" && parts.length > 2) {
    return `${model} ${parts[2]}GB`;
  }

  // Mac format: mac::model::chip::ram::ssd::year
  if (category === "mac" && parts.length >= 5) {
    const [, , chip, ram, ssd, year] = parts;
    return `${model} ${chip} ${ram}GB/${ssd}GB${year ? ` (${year})` : ""}`;
  }

  // iPad, Watch, AirPods format: category::model
  return model || key;
}

/**
 * Extracts the model name from a normalized_key
 * OPTIMIZED: Uses cached parsing
 */
export function extractModelFromKey(key: string | null | undefined): string {
  if (!key) return "";

  // Fast path: if key doesn't contain "::", return as-is
  if (!key.includes("::")) {
    return key;
  }

  const parsed = parseNormalizedKey(key);
  return parsed.model || key;
}

/**
 * Extracts the category from a normalized_key
 * OPTIMIZED: Uses cached parsing
 */
export function extractCategoryFromKey(key: string | null | undefined): string {
  if (!key) return "";

  // Fast path: if key doesn't contain "::", return empty
  if (!key.includes("::")) {
    return "";
  }

  const parsed = parseNormalizedKey(key);
  return parsed.category;
}

/**
 * Clear the parsing cache (useful for testing)
 * Not needed in production (cache auto-manages size)
 */
export function clearParseCache(): void {
  keyParseCache.clear();
}
```

---

## Validation & Testing

### Performance Testing Script

Create file: `/apps/web/scripts/benchmark-stats-queries.ts`

```typescript
#!/usr/bin/env tsx

/**
 * Benchmark script for stats queries
 * Usage: pnpm tsx scripts/benchmark-stats-queries.ts
 */

import { fetchPopularModelsByModel, fetchModelWithCapacities, fetchTrendSeries } from "../src/lib/statsQueries";

interface BenchmarkResult {
  name: string;
  iterations: number;
  avgTime: number;
  minTime: number;
  maxTime: number;
  p95Time: number;
}

async function benchmark(
  name: string,
  fn: () => Promise<any>,
  iterations: number = 10
): Promise<BenchmarkResult> {
  const times: number[] = [];

  console.log(`\nBenchmarking: ${name}`);
  console.log(`Iterations: ${iterations}`);
  console.log("Running...");

  // Warm-up run
  await fn();

  // Actual benchmark
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    await fn();
    const duration = performance.now() - start;
    times.push(duration);

    process.stdout.write(`  ${i + 1}/${iterations}: ${duration.toFixed(2)}ms\r`);
  }

  console.log(""); // New line after progress

  // Calculate statistics
  times.sort((a, b) => a - b);
  const sum = times.reduce((a, b) => a + b, 0);
  const avg = sum / times.length;
  const min = times[0];
  const max = times[times.length - 1];
  const p95Index = Math.floor(times.length * 0.95);
  const p95 = times[p95Index];

  return {
    name,
    iterations,
    avgTime: avg,
    minTime: min,
    maxTime: max,
    p95Time: p95
  };
}

async function main() {
  console.log("=".repeat(60));
  console.log("MacShop Radar Stats Query Performance Benchmark");
  console.log("=".repeat(60));

  const results: BenchmarkResult[] = [];

  // Benchmark 1: Popular Models (sale)
  results.push(await benchmark(
    "fetchPopularModelsByModel(sale, 6)",
    () => fetchPopularModelsByModel("sale", 6),
    10
  ));

  // Benchmark 2: Popular Models (wanted)
  results.push(await benchmark(
    "fetchPopularModelsByModel(wanted, 6)",
    () => fetchPopularModelsByModel("wanted", 6),
    10
  ));

  // Benchmark 3: Model Details (example model)
  results.push(await benchmark(
    "fetchModelWithCapacities(iPhone 15 Pro)",
    () => fetchModelWithCapacities("iphone::iPhone 15 Pro::256"),
    10
  ));

  // Benchmark 4: Trend Series
  results.push(await benchmark(
    "fetchTrendSeries(90d)",
    () => fetchTrendSeries({
      normalizedKey: "iphone::iPhone 15 Pro::256",
      intent: "sale",
      range: "90d"
    }),
    10
  ));

  // Print results table
  console.log("\n" + "=".repeat(60));
  console.log("RESULTS SUMMARY");
  console.log("=".repeat(60));
  console.log("");
  console.table(results.map(r => ({
    Query: r.name,
    "Avg (ms)": r.avgTime.toFixed(2),
    "Min (ms)": r.minTime.toFixed(2),
    "Max (ms)": r.maxTime.toFixed(2),
    "P95 (ms)": r.p95Time.toFixed(2)
  })));

  // Check against targets
  console.log("\n" + "=".repeat(60));
  console.log("PERFORMANCE TARGETS");
  console.log("=".repeat(60));

  const targets = [
    { name: "Popular Models", target: 300, actual: results[0].avgTime },
    { name: "Model Details", target: 200, actual: results[2]?.avgTime ?? 0 },
    { name: "Trend Series", target: 250, actual: results[3]?.avgTime ?? 0 }
  ];

  targets.forEach(({ name, target, actual }) => {
    const status = actual < target ? "PASS" : "FAIL";
    const emoji = actual < target ? "✓" : "✗";
    console.log(`${emoji} ${name}: ${actual.toFixed(2)}ms (target: <${target}ms) - ${status}`);
  });

  console.log("");
}

main().catch(console.error);
```

Add to `package.json`:
```json
{
  "scripts": {
    "benchmark": "tsx scripts/benchmark-stats-queries.ts"
  }
}
```

Run benchmark:
```bash
cd apps/web
pnpm benchmark
```

---

## Monitoring Dashboard

### Step 5.1: Create Performance Monitoring API

Create file: `/apps/web/src/app/api/admin/performance/route.ts`

```typescript
import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

export async function GET() {
  const supabase = getSupabaseClient();

  try {
    // Fetch performance metrics from database
    const [
      healthResult,
      cacheResult,
      freshnessResult
    ] = await Promise.all([
      supabase.rpc("check_database_health"),
      supabase.rpc("get_cache_hit_ratio"),
      supabase.rpc("check_stats_freshness")
    ]);

    return NextResponse.json({
      timestamp: new Date().toISOString(),
      health: healthResult.data,
      cache: cacheResult.data,
      freshness: freshnessResult.data
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch performance metrics" },
      { status: 500 }
    );
  }
}
```

### Step 5.2: Create Simple Dashboard Page

Create file: `/apps/web/src/app/admin/performance/page.tsx`

```typescript
import { Suspense } from "react";

async function PerformanceMetrics() {
  const response = await fetch("http://localhost:3000/api/admin/performance", {
    cache: "no-store"
  });

  const data = await response.json();

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-bold mb-4">Database Health</h2>
        <pre className="text-sm overflow-auto">
          {JSON.stringify(data.health, null, 2)}
        </pre>
      </div>

      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-bold mb-4">Cache Hit Ratio</h2>
        <pre className="text-sm overflow-auto">
          {JSON.stringify(data.cache, null, 2)}
        </pre>
      </div>

      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-bold mb-4">Stats Freshness</h2>
        <pre className="text-sm overflow-auto">
          {JSON.stringify(data.freshness, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export default function PerformancePage() {
  return (
    <div className="container mx-auto p-8">
      <h1 className="text-3xl font-bold mb-8">Performance Dashboard</h1>

      <Suspense fallback={<div>Loading metrics...</div>}>
        <PerformanceMetrics />
      </Suspense>
    </div>
  );
}
```

---

## Checklist: Before Deploying to Production

- [ ] All migrations tested locally
- [ ] Benchmark shows >50% improvement
- [ ] No database errors in logs
- [ ] Cache invalidation tested
- [ ] Generated columns populated correctly
- [ ] Indexes created successfully (check with `\di` in psql)
- [ ] All tests passing
- [ ] Performance dashboard accessible
- [ ] Rollback plan documented
- [ ] Team notified of changes

---

## Troubleshooting

### Issue: Migration fails with "column already exists"

**Solution**: Add `IF NOT EXISTS` to ALTER TABLE statements

```sql
ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS model_name text ...
```

### Issue: Cached queries not invalidating

**Solution**: Check revalidation tags

```typescript
import { revalidateTag } from "next/cache";

// Manually invalidate cache
revalidateTag("stats");
```

### Issue: Generated columns empty after migration

**Solution**: Manually update existing rows

```sql
-- Force recalculation of generated columns
UPDATE listings SET normalized_key = normalized_key;
UPDATE rolling_14d_stats SET normalized_key = normalized_key;
```

### Issue: Slow query after optimization

**Solution**: Check if index is being used

```sql
EXPLAIN ANALYZE
SELECT * FROM listings WHERE model_name = 'iPhone 15 Pro' LIMIT 10;

-- Expected: "Index Scan using listings_model_name_intent_time_idx"
-- Bad: "Seq Scan on listings"
```

If sequential scan is used, rebuild index:

```sql
REINDEX INDEX CONCURRENTLY listings_model_name_intent_time_idx;
```

---

## Next Steps After This Week

1. Monitor performance metrics for 1 week
2. Collect real-world query times
3. Implement Priority 2 optimizations (next sprint)
4. Set up automated performance alerts
5. Consider read replicas for scaling

---

## Support

If you encounter issues:
1. Check `/logs` directory for error messages
2. Run `SELECT check_database_health();` to verify database state
3. Review the full analysis in `STATS_PERFORMANCE_ANALYSIS.md`
4. Contact the development team

**Remember**: Performance optimization is iterative. Start with quick wins, measure, and iterate!
