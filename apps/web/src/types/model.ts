/**
 * Type definitions for model-level views with capacity variants
 */

export interface ModelStats {
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  sampleSize: number;
  updatedAt: string;
}

export interface CapacityVariant {
  normalizedKey: string;
  capacity?: number; // GB for iPhone/iPad, or other variant identifier
  displayName: string;
  saleStats: ModelStats | null;
  wantedStats: ModelStats | null;
}

export interface MacVariant {
  normalizedKey: string;
  chip: string;
  ramGb: number;
  ssdGb: number;
  year?: number;
  displayName: string;
  saleStats: ModelStats | null;
  wantedStats: ModelStats | null;
}

export interface ModelWithCapacities {
  model: string;
  category: string;
  displayName: string;
  variants: CapacityVariant[];
}

export interface ModelWithMacVariants {
  model: string;
  category: string;
  displayName: string;
  variants: MacVariant[];
}
