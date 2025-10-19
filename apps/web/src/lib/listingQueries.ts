import { getSupabaseClient } from "@/lib/supabase";
import type { LatestListingsResponse } from "@/types/api";
import type { ListingPreview, ListingRow } from "@/types/listings";
import type { RollingMedianRow } from "@/types/stats";
import type { PostIntent, Category, TradeType } from "@/types/enums";

const PAGE_SIZE = 50;

const toPreview = (row: ListingRow, referenceMedian?: number): ListingPreview => {
  const deviation =
    typeof referenceMedian === "number" && referenceMedian > 0
      ? (row.price_twd - referenceMedian) / referenceMedian
      : undefined;

  return {
    id: row.id,
    normalizedKey: row.normalized_key,
    postUrl: row.post_url,
    intent: row.post_intent,
    category: row.category,
    title: row.raw_title,
    model: row.model,
    capacity: row.capacity,
    color: {
      raw: row.color_raw,
      series: row.color_series,
      family: row.color_family
    },
    priceTwd: row.price_twd,
    referenceMedian,
    deviation,
    tradeType: row.trade_type,
    postTimeIso: row.post_time,
    sellerId: row.seller_id
  };
};

export interface LatestListingsParams {
  intent: PostIntent;
  limit?: number;
  cursor?: string;
  timeframeHours?: number;
  category?: Category;
  model?: string;
  capacity?: number;
  tradeType?: TradeType;
  normalizedKey?: string;
}

export async function fetchLatestListings({
  intent,
  limit = PAGE_SIZE,
  cursor,
  timeframeHours = 72,
  category,
  model,
  capacity,
  tradeType,
  normalizedKey
}: LatestListingsParams): Promise<LatestListingsResponse> {
  const supabase = getSupabaseClient();
  const rangeStart = 0;
  const rangeEnd = limit - 1;

  const postTimeThreshold = new Date(Date.now() - timeframeHours * 60 * 60 * 1000).toISOString();

  let query = supabase
    .from("listings")
    .select("*")
    .eq("post_intent", intent)
    .eq("stats_included", true)
    .gte("post_time", postTimeThreshold)
    .order("post_time", { ascending: false })
    .range(rangeStart, rangeEnd);

  if (cursor) {
    query = query.lt("post_time", cursor);
  }

  // Apply filters
  if (normalizedKey) {
    query = query.eq("normalized_key", normalizedKey);
  }

  if (category) {
    query = query.eq("category", category);
  }

  if (model) {
    query = query.ilike("model", `%${model}%`);
  }

  if (capacity) {
    query = query.eq("capacity", capacity);
  }

  if (tradeType) {
    query = query.eq("trade_type", tradeType);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch latest listings: ${error.message}`);
  }

  const rows = data ?? [];
  const statsMap = await loadReferenceMedians(rows, intent);

  const listings: ListingPreview[] = rows.map((row) =>
    toPreview(row, statsMap.get(row.normalized_key))
  );
  const nextCursor = listings.length === limit ? listings[listings.length - 1]?.postTimeIso : undefined;

  return {
    intent,
    listings,
    nextCursor,
    generatedAt: new Date().toISOString()
  };
}

function normalizeKeys(rows: ListingRow[]): string[] {
  return Array.from(
    new Set(
      rows
        .map((row) => row.normalized_key)
        .filter((key): key is string => Boolean(key))
    )
  );
}

async function loadReferenceMedians(rows: ListingRow[], intent: PostIntent): Promise<Map<string, number>> {
  const supabase = getSupabaseClient();
  const keys = normalizeKeys(rows);

  if (keys.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from("rolling_14d_stats")
    .select("normalized_key, median")
    .eq("post_intent", intent)
    .in("normalized_key", keys);

  if (error) {
    console.warn("Failed to load rolling stats for listings", error);
    return new Map();
  }

  return new Map(
    (data ?? []).map((row) => [row.normalized_key, Number(row.median)])
  );
}
