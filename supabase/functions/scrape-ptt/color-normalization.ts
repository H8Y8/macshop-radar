/**
 * Color Normalization for Edge Functions
 * Implements two-stage color matching strategy:
 * 1. Stage 1: Fast catalog direct matching
 * 2. Stage 2: Fuzzy matching (only when stage 1 fails)
 */

// Color family keywords mapping (order matters: more specific keywords should be checked first)
const COLOR_KEYWORDS: Array<[string, string[]]> = [
  ['titanium', ['鈦金屬', '鈦', 'titan']],  // Must check first to avoid being matched as "金"
  ['black', ['黑', 'midnight', 'obsidian', 'graphite', '太空黑']],
  ['white', ['白', '星光', 'starlight', '陶瓷', '銀白', '雲白']],
  ['silver', ['銀', 'silver', 'steel']],
  ['gray', ['灰', 'graphite', '石墨', 'gray', 'grey']],
  ['pink', ['玫瑰金', '玫瑰', '粉', 'pink', 'rose']],
  ['gold', ['金', 'gold', '香檳', 'champagne', '淺金']],
  ['blue', ['藍', 'blue', 'navy', '海', '天峰', '太平洋', '湛海', '藏藍', '霧藍', '天藍']],
  ['green', ['綠', 'green', 'sage', '松嶺青', 'alpine', '鼠尾草']],
  ['purple', ['紫', 'purple', 'lavender', '薰衣草', 'violet']],
  ['red', ['紅', 'red', 'product']],
  ['orange', ['橙', '橘', 'orange', '宇宙橙']],
];

// Color synonyms mapping
const COLOR_SYNONYMS: Record<string, string[]> = {
  // Black series
  '太空灰色': ['spacegray', 'spacegrey', '太空灰'],
  '太空灰': ['spacegray', 'spacegrey'],
  '太空黑色': ['spaceblack', '太空黑'],
  '太空黑': ['spaceblack'],
  '午夜色': ['midnight', '午夜', '午夜黑'],
  '午夜黑': ['midnight'],
  '黑色': ['black'],
  '曜石黑色': ['obsidian', '曜石黑'],

  // White series
  '星光色': ['starlight', '星光'],
  '陶瓷白色': ['ceramicwhite', '陶瓷白', '白色'],
  '白色': ['white'],
  '雲白色': ['cloudwhite', '雲白'],

  // Gray series
  '石墨色': ['graphite', '石墨'],

  // Gold series
  '玫瑰金色': ['rosegold', '玫瑰金', '玫瑰'],
  '金色': ['gold'],
  '香檳金': ['champagne', 'champagnegold'],
  '淺金色': ['lightgold', '淺金'],

  // Pink series
  '粉紅色': ['pink', '粉紅', '粉'],
  '粉色': ['pink'],

  // Blue series
  '天峰藍色': ['sierrablue', '天峰藍', '天峰'],
  '天藍色': ['skyblue', '天藍'],
  '太平洋藍色': ['pacificblue', '太平洋藍'],
  '藍色': ['blue'],
  '海軍藍': ['navy', 'navyblue'],
  '霧藍色': ['mistblue', '霧藍'],
  '湛海藍色': ['湛海藍', '湛海', '湛藍'],
  '藏藍色': ['deepnavy', '藏藍', 'navyblue', '藍色', '藍'],

  // Green series
  '綠色': ['green'],
  '鼠尾草綠色': ['sagegreen', '鼠尾草綠', '鼠尾草'],
  '松嶺青色': ['alpinegreen', '松嶺青'],
  '湖水綠色': ['湖水綠'],

  // Purple series
  '深紫色': ['deeppurple', '深紫'],
  '紫色': ['purple'],
  '薰衣草色': ['lavender', '薰衣草'],
  '薰衣草紫色': ['lavenderpurple', '薰衣草紫', '薰衣草'],

  // Red series
  '紅色': ['red', 'product'],

  // Yellow series
  '黃色': ['yellow'],

  // Orange series
  '橙色': ['orange', '橘'],
  '宇宙橙色': ['cosmicorange', '宇宙橙', '宇宙橘', '橘色', '橘'],

  // Silver series
  '銀色': ['silver'],

  // Titanium series
  '鈦金屬色': ['titanium', '鈦'],
  '原色鈦金屬': ['naturaltitanium', '原色鈦', '原鈦'],
  '白色鈦金屬': ['whitetitanium', '白鈦'],
  '黑色鈦金屬': ['blacktitanium', '黑鈦'],
  '藍色鈦金屬': ['bluetitanium', '藍鈦'],
  '沙漠色鈦金屬': ['deserttitanium', '沙漠鈦', '沙漠金', '沙漠色'],
};

/**
 * Normalize color string
 * - Convert to lowercase
 * - Remove whitespace and special characters
 * - Remove trailing "色"
 */
function normalizeColorString(text: string): string {
  if (!text) return '';

  // Convert to lowercase
  let normalized = text.toLowerCase();
  // Remove whitespace
  normalized = normalized.replace(/\s+/g, '');
  // Remove trailing "色"
  normalized = normalized.replace(/色$/g, '');
  // Keep only Chinese, English, and numbers
  normalized = normalized.replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');

  return normalized;
}

/**
 * Build color variants
 */
function buildColorVariants(color: string): Set<string> {
  const variants = new Set<string>();

  // Add original color
  const trimmed = color.trim();
  const normalized = normalizeColorString(trimmed);
  if (normalized) {
    variants.add(normalized);
  }

  // Remove trailing "色"
  if (trimmed.endsWith('色')) {
    variants.add(normalizeColorString(trimmed.slice(0, -1)));
  }

  // Add synonyms
  if (COLOR_SYNONYMS[trimmed]) {
    for (const synonym of COLOR_SYNONYMS[trimmed]) {
      variants.add(normalizeColorString(synonym));
    }
  }

  // Remove empty strings
  variants.delete('');

  return variants;
}

/**
 * Build color lookup table for catalog colors
 */
function buildColorLookup(colors: string[]): Map<string, string> {
  const lookup = new Map<string, string>();

  for (const color of colors) {
    const variants = buildColorVariants(color);
    for (const variant of variants) {
      lookup.set(variant, color);
    }
  }

  return lookup;
}

/**
 * Stage 1: Fast catalog direct matching
 */
function fastCatalogColorMatch(
  rawColor: string | null,
  text: string,
  colorLookup: Map<string, string>
): string | null {
  // Prioritize raw_color
  if (rawColor) {
    const normalized = normalizeColorString(rawColor);

    // Exact match
    if (colorLookup.has(normalized)) {
      return colorLookup.get(normalized)!;
    }

    // Contains match
    for (const [variant, label] of colorLookup) {
      if (variant && normalized.includes(variant)) {
        return label;
      }
    }
  }

  // Search in full text
  const textNormalized = normalizeColorString(text);

  // Exact match
  for (const [variant, label] of colorLookup) {
    if (variant === textNormalized) {
      return label;
    }
  }

  // Contains match
  for (const [variant, label] of colorLookup) {
    if (variant && textNormalized.includes(variant)) {
      return label;
    }
  }

  return null;
}

/**
 * Stage 2: Fuzzy matching
 */
function fuzzyColorMatch(
  rawColor: string | null,
  text: string,
  catalogColors: string[]
): { color: string; confidence: number } | null {
  const textLower = text.toLowerCase();
  let bestMatch: { color: string; confidence: number } | null = null;

  for (const color of catalogColors) {
    const variants = buildColorVariants(color);
    for (const variant of variants) {
      if (variant.toLowerCase() && textLower.includes(variant.toLowerCase())) {
        const confidence = 0.7; // Fuzzy match has lower confidence
        if (!bestMatch || confidence > bestMatch.confidence) {
          bestMatch = { color, confidence };
        }
      }
    }
  }

  return bestMatch;
}

/**
 * Two-stage color matching strategy
 */
function twoStageColorMatch(
  rawColor: string | null,
  text: string,
  catalogColors: string[] | null
): {
  series: string | null;
  matchMethod: 'catalog' | 'fuzzy' | 'none';
  confidence: number;
} {
  if (!catalogColors || catalogColors.length === 0) {
    return {
      series: null,
      matchMethod: 'none',
      confidence: 0,
    };
  }

  // Build color lookup table
  const colorLookup = buildColorLookup(catalogColors);

  // Stage 1: Fast catalog direct match
  const catalogMatch = fastCatalogColorMatch(rawColor, text, colorLookup);
  if (catalogMatch) {
    return {
      series: catalogMatch,
      matchMethod: 'catalog',
      confidence: 1.0,
    };
  }

  // Stage 2: Fuzzy match
  const fuzzyMatch = fuzzyColorMatch(rawColor, text, catalogColors);
  if (fuzzyMatch) {
    return {
      series: fuzzyMatch.color,
      matchMethod: 'fuzzy',
      confidence: fuzzyMatch.confidence,
    };
  }

  return {
    series: null,
    matchMethod: 'none',
    confidence: 0,
  };
}

/**
 * Determine color family from color name
 */
function determineColorFamily(source: string | null): string | null {
  if (!source) return null;

  const lower = source.toLowerCase();

  // Check in order (more specific keywords first)
  for (const [family, keywords] of COLOR_KEYWORDS) {
    for (const keyword of keywords) {
      if (lower.includes(keyword.toLowerCase())) {
        return family;
      }
    }
  }

  return 'other';
}

/**
 * Complete color normalization process
 */
export function normalizeColor(
  rawColor: string | null,
  text: string,
  catalogColors: string[] | null
): {
  raw: string | null;
  series: string | null;
  family: string | null;
  matchMethod: 'catalog' | 'fuzzy' | 'none';
  confidence: number;
} {
  // Two-stage color matching
  const matchResult = twoStageColorMatch(rawColor, text, catalogColors);

  // Determine color family
  let family = determineColorFamily(matchResult.series);

  // If no series matched, try to determine family from raw_color
  if (!family && rawColor) {
    family = determineColorFamily(rawColor);
  }

  return {
    raw: rawColor,
    series: matchResult.series,
    family,
    matchMethod: matchResult.matchMethod,
    confidence: matchResult.confidence,
  };
}

/**
 * Get catalog colors for a specific product model
 */
export function getCatalogColors(
  catalog: any,
  category: string | null,
  model: string | null
): string[] | null {
  if (!category || !model) return null;

  // Map category to catalog key
  const categoryMap: Record<string, string> = {
    'iphone': 'iPhone',
    'ipad': 'iPad',
    'mac': 'MacBook',
    'watch': 'AppleWatch',
    'airpods': 'AirPods',
  };

  const catalogKey = categoryMap[category];
  if (!catalogKey || !catalog[catalogKey]) {
    return null;
  }

  const products = catalog[catalogKey] as Array<{ product: string; colors?: string[] }>;

  // Find matching product
  for (const product of products) {
    if (product.product === model && product.colors) {
      return product.colors;
    }
  }

  return null;
}
