import { getSupabaseClient } from "@/lib/supabase";
import { formatNormalizedKey } from "@/lib/formatters";
import type { PopularModelsResponse, TrendResponse } from "@/types/api";
import type {
  DailyMedianRow,
  DailyVolumeRow,
  PopularModelSummary,
  RollingMedianRow,
  TrendDatum
} from "@/types/stats";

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

export interface TrendParams {
  normalizedKey: string;
  intent: "sale" | "wanted";
  range?: "30d" | "90d" | "180d" | "365d";
}

export async function fetchTrendSeries({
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
