export type Category = "iphone" | "ipad" | "mac" | "watch" | "airpods" | "accessories";

export type ColorFamily =
  | "black"
  | "white"
  | "silver"
  | "gray"
  | "gold"
  | "blue"
  | "green"
  | "purple"
  | "red"
  | "pink"
  | "titanium"
  | "other"
  | null;

export interface ColorInfo {
  raw: string | null;
  series: string | null;
  family: ColorFamily;
}

export interface CatalogProduct {
  category: Category;
  product: string;
  modelNumber: string | null;
  capacities: string[];
  colors: string[];
}

export interface CatalogEntry extends CatalogProduct {
  capacityLookup: Map<number, string>;
  colorLookup: Map<string, string>;
  productNorm: string;
}

export interface NormalizationInput {
  title: string;
  body?: string | null;
  categoryHint?: Category | null;
  productHint?: string | null;
  modelNumberHint?: string | null;
  capacityHintGb?: number | null;
  colorHint?: string | null;
  chip?: string | null;
  ramGb?: number | null;
  ssdGb?: number | null;
  year?: number | null;
}

export interface NormalizationResult {
  matched: boolean;
  category: Category | null;
  productName: string | null;
  modelNumber: string | null;
  capacityGb: number | null;
  capacityLabel: string | null;
  color: ColorInfo;
  normalizedKey: string | null;
}
