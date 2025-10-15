import type { Category } from "./types";

export interface NormalizedKeyContext {
  category: Category | null;
  productName: string | null;
  capacityGb?: number | null;
  chip?: string | null;
  ramGb?: number | null;
  ssdGb?: number | null;
  year?: number | null;
}

export function buildNormalizedKey({
  category,
  productName,
  capacityGb,
  chip,
  ramGb,
  ssdGb,
  year
}: NormalizedKeyContext): string | null {
  if (!category || !productName) {
    return null;
  }

  const product = productName.trim();
  if (!product) {
    return null;
  }

  switch (category) {
    case "iphone": {
      if (typeof capacityGb === "number" && capacityGb > 0) {
        return `iphone::${product}::${capacityGb}`;
      }
      return null;
    }
    case "ipad":
    case "watch":
    case "airpods":
    case "accessories":
      return `${category}::${product}`;
    case "mac": {
      if (
        chip &&
        typeof ramGb === "number" &&
        ramGb > 0 &&
        typeof ssdGb === "number" &&
        ssdGb > 0 &&
        typeof year === "number" &&
        year > 0
      ) {
        const normalizedChip = chip.trim();
        if (!normalizedChip) {
          return null;
        }
        return `mac::${product}::${normalizedChip}::${ramGb}::${ssdGb}::${year}`;
      }
      return null;
    }
    default:
      return null;
  }
}
