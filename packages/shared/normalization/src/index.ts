export type {
  CatalogEntry,
  CatalogProduct,
  Category,
  ColorFamily,
  ColorInfo,
  NormalizationInput,
  NormalizationResult
} from "./types";
export { NormalizationEngine } from "./normalizer";
export { parseCapacityFromText } from "./capacity";
export { buildNormalizedKey } from "./normalizedKey";
export { determineColorFamily } from "./color";
