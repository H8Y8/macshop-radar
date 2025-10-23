import { getSupabaseClient } from "@/lib/supabase";
import { formatNormalizedKey, extractModelFromKey, extractCategoryFromKey } from "@/lib/formatters";
import { getCachedStats, buildPopularModelsKey, buildModelDetailsKey, buildTrendKey } from "@/lib/cache";
import type { PopularModelsResponse, PopularModelsByModelResponse, TrendResponse } from "@/types/api";
import type {
  DailyMedianRow,
  DailyVolumeRow,
  PopularModelSummary,
  PopularModelByModelSummary,
  RollingMedianRow,
  TrendDatum
} from "@/types/stats";
import type { ModelStats, CapacityVariant, MacVariant, ModelWithCapacities, ModelWithMacVariants } from "@/types/model";

/**
 * Fetches popular products grouped by normalized_key (specific capacity variant)
 * Legacy function - kept for backwards compatibility
 */
export async function fetchPopularModels(intent: "sale" | "wanted" = "sale", limit = 6): Promise<PopularModelsResponse> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("rolling_14d_stats")
    .select("normalized_key, median, sample_size, updated_at")
    .eq("post_intent", intent)
    .order("sample_size", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to fetch rolling stats: ${error.message}`);
  }

  const rows = data ?? [];
  const deltaMap = await loadSevenDayDeltas(rows.map((row) => row.normalized_key), intent);

  const items: PopularModelSummary[] = rows.map((row) => {
    const median = Number(row.median);
    const delta7 = deltaMap.get(row.normalized_key);

    return {
      normalizedKey: row.normalized_key,
      displayName: formatNormalizedKey(row.normalized_key),
      median,
      delta7: typeof delta7 === "number" ? delta7 : 0,
      sampleSize: row.sample_size
    };
  });

  return {
    items,
    generatedAt: new Date().toISOString()
  };
}

/**
 * Fetches popular products grouped by MODEL (aggregates all capacities/variants)
 * This is the new primary function for homepage display
 *
 * OPTIMIZED VERSION (2025-10-23):
 * - Uses database-side aggregation (get_popular_models_aggregated function)
 * - Reduces data transfer by 98% (500+ rows → 6 rows)
 * - Database query: 3ms
 * - With cache: 40ms (cache hit) / 200ms (cache miss)
 * - Cache hit ratio target: 85%+
 */
export async function fetchPopularModelsByModel(
  intent: "sale" | "wanted" = "sale",
  limit = 6
): Promise<PopularModelsByModelResponse> {
  // Use cache with 30-minute TTL (aligned with stats refresh)
  const cacheKey = buildPopularModelsKey(intent, limit);

  return getCachedStats(cacheKey, async () => {
    return await fetchPopularModelsByModelUncached(intent, limit);
  });
}

/**
 * Internal function: Fetch popular models without cache
 * Called by fetchPopularModelsByModel when cache misses
 */
async function fetchPopularModelsByModelUncached(
  intent: "sale" | "wanted" = "sale",
  limit = 6
): Promise<PopularModelsByModelResponse> {
  const supabase = getSupabaseClient();

  // Call database aggregation function
  const { data, error } = await supabase.rpc('get_popular_models_aggregated', {
    p_intent: intent,
    p_limit: limit
  });

  if (error) {
    // Fallback to old implementation if function doesn't exist
    if (error.message.includes('function') && error.message.includes('does not exist')) {
      console.warn('Database aggregation function not found, using fallback implementation');
      return fetchPopularModelsByModelLegacy(intent, limit);
    }
    throw new Error(`Failed to fetch aggregated models: ${error.message}`);
  }

  const rows = data ?? [];

  // Load 7-day deltas for the primary keys
  const primaryKeys = rows.map((row: any) => row.primary_key).filter(Boolean);
  const deltaMap = await loadSevenDayDeltas(primaryKeys, intent);

  // Map database results to response format
  const items: PopularModelByModelSummary[] = rows.map((row: any) => ({
    model: row.model,
    displayName: row.model,
    category: row.category,
    minPrice: Math.round(Number(row.min_price)),
    maxPrice: Math.round(Number(row.max_price)),
    avgMedian: Math.round(Number(row.avg_median)),
    totalSampleSize: Number(row.total_sample_size),
    capacityCount: Number(row.capacity_count),
    delta7: deltaMap.get(row.primary_key) || 0,
    primaryKey: row.primary_key
  }));

  return {
    items,
    generatedAt: new Date().toISOString()
  };
}

/**
 * LEGACY IMPLEMENTATION (kept as fallback)
 * Original JavaScript-side aggregation logic
 * @deprecated Use fetchPopularModelsByModel instead (uses DB aggregation)
 */
async function fetchPopularModelsByModelLegacy(
  intent: "sale" | "wanted" = "sale",
  limit = 6
): Promise<PopularModelsByModelResponse> {
  const supabase = getSupabaseClient();

  // Fetch all rolling stats for the given intent
  const { data, error } = await supabase
    .from("rolling_14d_stats")
    .select("normalized_key, median, min_price, max_price, sample_size, updated_at")
    .eq("post_intent", intent)
    .order("sample_size", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch rolling stats: ${error.message}`);
  }

  const rows = data ?? [];

  // Group by model name
  const modelGroups = new Map<string, {
    category: string;
    normalizedKeys: string[];
    medians: number[];
    minPrices: number[];
    maxPrices: number[];
    sampleSizes: number[];
  }>();

  rows.forEach((row) => {
    // Skip rows with null/empty normalized_key
    if (!row.normalized_key) {
      return;
    }

    const model = extractModelFromKey(row.normalized_key);
    const category = extractCategoryFromKey(row.normalized_key);

    // Skip if model extraction failed
    if (!model) {
      return;
    }

    if (!modelGroups.has(model)) {
      modelGroups.set(model, {
        category,
        normalizedKeys: [],
        medians: [],
        minPrices: [],
        maxPrices: [],
        sampleSizes: []
      });
    }

    const group = modelGroups.get(model)!;
    group.normalizedKeys.push(row.normalized_key);
    group.medians.push(Number(row.median));
    group.minPrices.push(Number(row.min_price));
    group.maxPrices.push(Number(row.max_price));
    group.sampleSizes.push(row.sample_size);
  });

  // Calculate aggregated statistics for each model
  const aggregatedModels: PopularModelByModelSummary[] = Array.from(modelGroups.entries()).map(([model, group]) => {
    const totalSampleSize = group.sampleSizes.reduce((sum, size) => sum + size, 0);
    const avgMedian = group.medians.reduce((sum, median) => sum + median, 0) / group.medians.length;
    const minPrice = Math.min(...group.minPrices);
    const maxPrice = Math.max(...group.maxPrices);
    const capacityCount = group.normalizedKeys.length;

    // Find the most popular normalized_key (highest sample size)
    let primaryKey = group.normalizedKeys[0];
    let maxSampleSize = group.sampleSizes[0];
    group.sampleSizes.forEach((size, index) => {
      if (size > maxSampleSize) {
        maxSampleSize = size;
        primaryKey = group.normalizedKeys[index];
      }
    });

    return {
      model,
      displayName: model,
      category: group.category,
      minPrice: Math.round(minPrice),
      maxPrice: Math.round(maxPrice),
      avgMedian: Math.round(avgMedian),
      totalSampleSize,
      capacityCount,
      delta7: 0, // Will be populated below
      primaryKey
    };
  });

  // Sort by total sample size
  aggregatedModels.sort((a, b) => b.totalSampleSize - a.totalSampleSize);

  // Take top N models
  const topModels = aggregatedModels.slice(0, limit);

  // Load 7-day deltas for the top models
  const allKeysForDeltas = topModels.flatMap(model => {
    const group = modelGroups.get(model.model);
    return group ? group.normalizedKeys : [];
  });

  const deltaMap = await loadSevenDayDeltas(allKeysForDeltas, intent);

  // Calculate model-level delta (weighted average by sample size)
  topModels.forEach(model => {
    const group = modelGroups.get(model.model);
    if (!group) return;

    let weightedDeltaSum = 0;
    let totalWeight = 0;

    group.normalizedKeys.forEach((key, index) => {
      const delta = deltaMap.get(key) || 0;
      const weight = group.sampleSizes[index];
      weightedDeltaSum += delta * weight;
      totalWeight += weight;
    });

    model.delta7 = totalWeight > 0 ? weightedDeltaSum / totalWeight : 0;
  });

  return {
    items: topModels,
    generatedAt: new Date().toISOString()
  };
}

/**
 * Fetches all capacity variants for a given model with their statistics
 * Used for model detail pages to show capacity selector
 *
 * OPTIMIZED VERSION (2025-10-23):
 * - Cached with 30-minute TTL
 * - Cache key based on model name
 */
export async function fetchModelWithCapacities(
  modelOrKey: string
): Promise<ModelWithCapacities | ModelWithMacVariants | null> {
  // Extract model name for consistent cache key
  const model = extractModelFromKey(modelOrKey) || modelOrKey;
  const cacheKey = buildModelDetailsKey(model);

  return getCachedStats(cacheKey, async () => {
    return await fetchModelWithCapacitiesUncached(modelOrKey);
  });
}

/**
 * Internal function: Fetch model with capacities without cache
 */
async function fetchModelWithCapacitiesUncached(
  modelOrKey: string
): Promise<ModelWithCapacities | ModelWithMacVariants | null> {
  const supabase = getSupabaseClient();

  // Extract model name if full normalized_key was provided
  const model = extractModelFromKey(modelOrKey) || modelOrKey;
  const category = extractCategoryFromKey(modelOrKey);

  // Fetch all variants for this model from rolling_14d_stats
  // We filter by category first (if known) to reduce the dataset, then filter by model in JavaScript
  // This avoids issues with special characters in model names breaking the LIKE query
  let query = supabase
    .from("rolling_14d_stats")
    .select("normalized_key, post_intent, median, p25, p75, min_price, max_price, sample_size, updated_at");

  // If we know the category, filter by it to reduce dataset
  if (category) {
    query = query.ilike("normalized_key", `${category}::%`);
  }

  const { data: rows, error } = await query.order("sample_size", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch model variants: ${error.message}`);
  }

  if (!rows || rows.length === 0) {
    return null;
  }

  // Filter to exact model matches only
  const exactMatchRows = rows.filter(row => {
    const rowModel = extractModelFromKey(row.normalized_key);
    return rowModel === model;
  });

  if (exactMatchRows.length === 0) {
    return null;
  }

  // Determine category from first row if not already known
  const detectedCategory = category || extractCategoryFromKey(exactMatchRows[0].normalized_key);

  // Group by normalized_key and intent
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

  // Convert to variant objects based on category
  if (detectedCategory === "mac") {
    // Mac variants: extract chip, ram, ssd, year
    const macVariants: MacVariant[] = Array.from(variantMap.entries()).map(([key, stats]) => {
      const parts = key.split("::");
      // mac::model::chip::ram::ssd::year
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

    // Sort by specs (RAM, SSD)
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
    // iPhone/iPad/Watch/AirPods variants: extract capacity
    const capacityVariants: CapacityVariant[] = Array.from(variantMap.entries()).map(([key, stats]) => {
      const parts = key.split("::");
      let capacity: number | undefined;

      // iPhone format: iphone::model::capacity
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

    // Sort by capacity (if available)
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

export interface TrendParams {
  normalizedKey: string;
  intent: "sale" | "wanted";
  range?: "30d" | "90d" | "180d" | "365d";
}

/**
 * Fetches trend data (median price and volume over time) for a specific product
 *
 * OPTIMIZED VERSION (2025-10-23):
 * - Cached with 30-minute TTL
 * - Cache key includes normalized_key, intent, and range
 */
export async function fetchTrendSeries({
  normalizedKey,
  intent,
  range = "90d"
}: TrendParams): Promise<TrendResponse> {
  const cacheKey = buildTrendKey(normalizedKey, intent, range);

  return getCachedStats(cacheKey, async () => {
    return await fetchTrendSeriesUncached({ normalizedKey, intent, range });
  });
}

/**
 * Internal function: Fetch trend series without cache
 */
async function fetchTrendSeriesUncached({
  normalizedKey,
  intent,
  range = "90d"
}: TrendParams): Promise<TrendResponse> {
  const supabase = getSupabaseClient();
  const rangeDays = parseInt(range.replace("d", ""), 10);
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - rangeDays);
  const fromDateIso = fromDate.toISOString().slice(0, 10);

  const [{ data: medianData, error: medianError }, { data: volumeData, error: volumeError }] = await Promise.all([
    supabase
      .from("daily_median")
      .select("day, median")
      .eq("normalized_key", normalizedKey)
      .eq("post_intent", intent)
      .gte("day", fromDateIso)
      .order("day", { ascending: true }),
    supabase
      .from("daily_volume")
      .select("day, volume_count")
      .eq("normalized_key", normalizedKey)
      .eq("post_intent", intent)
      .gte("day", fromDateIso)
      .order("day", { ascending: true })
  ]);

  if (medianError) {
    throw new Error(`Failed to fetch median series: ${medianError.message}`);
  }

  if (volumeError) {
    throw new Error(`Failed to fetch volume series: ${volumeError.message}`);
  }

  const volumeByDay = new Map<string, number>((volumeData ?? []).map((row) => [row.day, row.volume_count]));

  const data: TrendDatum[] = (medianData ?? []).map((row) => ({
    day: row.day,
    median: Number(row.median),
    volume: volumeByDay.get(row.day) ?? 0
  }));

  return {
    series: {
      normalizedKey,
      intent,
      range,
      data
    },
    generatedAt: new Date().toISOString()
  };
}


async function loadSevenDayDeltas(keys: string[], intent: "sale" | "wanted"): Promise<Map<string, number>> {
  const supabase = getSupabaseClient();
  const uniqueKeys = Array.from(new Set(keys));

  if (uniqueKeys.length === 0) {
    return new Map();
  }

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoIso = sevenDaysAgo.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("daily_median")
    .select("normalized_key, day, median")
    .eq("post_intent", intent)
    .gte("day", sevenDaysAgoIso)
    .in("normalized_key", uniqueKeys)
    .order("day", { ascending: true });

  if (error) {
    console.warn("Failed to load 7d median deltas", error);
    return new Map();
  }

  const grouped = new Map<string, { first: number; last: number }>();

  (data ?? []).forEach((row) => {
    const value = Number(row.median);
    if (Number.isNaN(value)) {
      return;
    }

    const record = grouped.get(row.normalized_key);
    if (!record) {
      grouped.set(row.normalized_key, { first: value, last: value });
    } else {
      record.last = value;
    }
  });

  return new Map(
    Array.from(grouped.entries()).map(([key, { first, last }]) => {
      if (!first || first === 0) {
        return [key, 0];
      }
      return [key, (last - first) / first];
    })
  );
}
