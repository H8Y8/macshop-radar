import type { PostIntent } from "@/types/enums";

export interface RollingMedianRow {
  normalized_key: string;
  post_intent: PostIntent;
  median: number;
  p25: number;
  p75: number;
  min_price: number;
  max_price: number;
  sample_size: number;
  updated_at: string;
}

export interface DailyMedianRow {
  normalized_key: string;
  post_intent: PostIntent;
  day: string;
  median: number;
  sample_size: number;
}

export interface DailyVolumeRow {
  normalized_key: string;
  post_intent: PostIntent;
  day: string;
  volume_count: number;
}

export interface TrendDatum {
  day: string;
  median: number;
  volume: number;
}

export interface TrendSeries {
  normalizedKey: string;
  intent: PostIntent;
  range: "7d" | "30d" | "90d" | "180d" | "365d";
  data: TrendDatum[];
}

export interface PopularModelSummary {
  normalizedKey: string;
  displayName: string;
  median: number;
  delta7: number;
  sampleSize: number;
}

/**
 * Model-level aggregated statistics
 * Groups all capacities/variants of a model together
 */
export interface PopularModelByModelSummary {
  model: string;
  displayName: string;
  category: string;
  minPrice: number;
  maxPrice: number;
  avgMedian: number;
  totalSampleSize: number;
  capacityCount: number;
  delta7: number;
  primaryKey: string; // The most popular normalized_key for linking
}
