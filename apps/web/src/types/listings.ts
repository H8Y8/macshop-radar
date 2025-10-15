import type { Category, ColorFamily, PostIntent, TradeType } from "@/types/enums";

export interface ListingRow {
  id: string;
  post_url: string;
  post_intent: PostIntent;
  category: Category;
  model: string | null;
  capacity: number | null;
  color_raw: string | null;
  color_series: string | null;
  color_family: ColorFamily;
  price_twd: number;
  trade_type: TradeType;
  post_time: string;
  seller_id: string | null;
  sold_or_acquired: boolean;
  chip: string | null;
  ram_gb: number | null;
  ssd_gb: number | null;
  year: number | null;
  normalized_key: string | null;
  stats_included: boolean;
  overall_confidence: number;
  raw_title: string;
  raw_content: string | null;
  created_at: string;
}

export interface ListingPreview {
  id: string;
  normalizedKey: string | null;
  postUrl: string;
  intent: PostIntent;
  category: Category;
  title: string;
  model: string | null;
  capacity: number | null;
  color: {
    raw: string | null;
    series: string | null;
    family: ColorFamily;
  };
  priceTwd: number;
  referenceMedian?: number;
  deviation?: number;
  tradeType: TradeType;
  postTimeIso: string;
  sellerId: string | null;
}

export interface ParsedPost {
  postUrl: string;
  intent: PostIntent;
  category: Category;
  normalizedKey: string | null;
  model: string | null;
  capacity: number | null;
  priceTwd: number;
  tradeType: TradeType;
  postTimeIso: string;
  color: {
    raw: string | null;
    series: string | null;
    family: ColorFamily;
  };
  rawTitle: string;
  rawContent: string | null;
  sellerId: string | null;
  chip: string | null;
  ramGb: number | null;
  ssdGb: number | null;
  year: number | null;
  overallConfidence: number;
}
