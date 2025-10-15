// Main exports
export { parsePost } from "./parser";

// Type exports
export type {
  ParsedPost,
  ParserInput,
  PostIntent,
  Category,
  PriceExtractionResult,
} from "./types";

// Utility exports for advanced usage
export {
  extractPrice,
  extractPriceCandidates,
  normalizePriceToken,
  selectPrice,
} from "./price";

export {
  extractCapacityGb,
  extractRamGb,
  extractSsdGb,
  normalizeToStandard,
  STANDARD_CAPACITIES,
} from "./capacity";

export {
  extractColor,
  extractColorRaw,
  extractAllColors,
  extractColorFromSection,
} from "./color";

export {
  detectCategory,
  detectIntent,
  detectTradeType,
  extractLocation,
  extractChip,
  extractYear,
} from "./category";

export {
  cleanContent,
  splitHeaderAndBody,
  isMultiItemListing,
  stripMetaLines,
  extractImageUrls,
} from "./content";
