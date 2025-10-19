import type { ListingPreview } from "@/types/listings";
import type { PopularModelSummary, PopularModelByModelSummary, TrendSeries } from "@/types/stats";

export interface LatestListingsResponse {
  intent: "sale" | "wanted";
  listings: ListingPreview[];
  nextCursor?: string;
  generatedAt: string;
}

export interface StatsResponse {
  normalizedKey: string;
  intent: "sale" | "wanted";
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  sampleSize: number;
  updatedAt: string;
  generatedAt: string;
}

export interface PopularModelsResponse {
  items: PopularModelSummary[];
  generatedAt: string;
}

export interface PopularModelsByModelResponse {
  items: PopularModelByModelSummary[];
  generatedAt: string;
}

export interface TrendResponse {
  series: TrendSeries;
  generatedAt: string;
}
