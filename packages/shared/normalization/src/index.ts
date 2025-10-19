export type {
  CatalogEntry,
  CatalogProduct,
  Category,
  ColorFamily,
  ColorInfo,
  NormalizationInput,
  NormalizationResult
} from "./types";
export type { TwoStageColorMatchResult } from "./color";
export { NormalizationEngine } from "./normalizer";
export { parseCapacityFromText } from "./capacity";
export { buildNormalizedKey } from "./normalizedKey";
export { determineColorFamily, twoStageColorMatch, normaliseColor } from "./color";
export { loadCatalog } from "./catalog";
