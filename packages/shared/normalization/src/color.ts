import type { CatalogEntry, ColorFamily } from "./types";
import { buildColorVariants } from "./catalog";
import { canonicalize } from "./utils";

/**
 * 兩階段顏色匹配結果
 */
export interface TwoStageColorMatchResult {
  /** 匹配到的顏色 series */
  series: string | null;
  /** 匹配方式：'catalog' (直接匹配) 或 'fuzzy' (模糊匹配) */
  matchMethod: 'catalog' | 'fuzzy' | 'none';
  /** 匹配信心度 (0-1) */
  confidence: number;
}

type NonNullableFamily = Exclude<ColorFamily, null>;

const COLOR_KEYWORDS: Array<{ family: NonNullableFamily; keywords: string[] }> = [
  { family: "black", keywords: ["黑", "midnight", "obsidian", "graphite", "太空黑"] },
  { family: "white", keywords: ["白", "星光", "starlight", "陶瓷", "銀白"] },
  { family: "silver", keywords: ["銀", "silver", "steel"] },
  { family: "gray", keywords: ["灰", "graphite", "石墨", "gray", "grey"] },
  { family: "pink", keywords: ["玫瑰金", "玫瑰", "粉", "pink", "rose"] },
  { family: "gold", keywords: ["金", "gold", "香檳", "champagne"] },
  { family: "blue", keywords: ["藍", "blue", "navy", "海", "天峰", "太平洋", "湛海"] },
  { family: "green", keywords: ["綠", "green", "sage", "松嶺青", "alpine", "鼠尾草"] },
  { family: "purple", keywords: ["紫", "purple", "lavender", "violet"] },
  { family: "red", keywords: ["紅", "red", "product"] },
  { family: "titanium", keywords: ["鈦", "titan"] }
];

/**
 * 兩階段顏色匹配策略
 * 第一階段：快速 catalog 直接匹配
 * 第二階段：模糊匹配（僅在第一階段失敗時）
 */
export function twoStageColorMatch(
  rawColor: string | null,
  text: string,
  entry: CatalogEntry | null
): TwoStageColorMatchResult {
  if (!entry) {
    return { series: null, matchMethod: 'none', confidence: 0 };
  }

  // 第一階段：快速 catalog 直接匹配
  const catalogMatch = fastCatalogColorMatch(rawColor, text, entry);
  if (catalogMatch) {
    return {
      series: catalogMatch,
      matchMethod: 'catalog',
      confidence: 1.0  // catalog 直接匹配信心度最高
    };
  }

  // 第二階段：模糊匹配（僅在第一階段失敗時）
  const fuzzyMatch = fuzzyColorMatch(rawColor, text, entry);
  if (fuzzyMatch) {
    return {
      series: fuzzyMatch.color,
      matchMethod: 'fuzzy',
      confidence: fuzzyMatch.confidence
    };
  }

  return { series: null, matchMethod: 'none', confidence: 0 };
}

/**
 * 第一階段：快速 catalog 直接匹配
 * 使用正規化和大小寫不敏感的字串比對
 */
function fastCatalogColorMatch(
  rawColor: string | null,
  text: string,
  entry: CatalogEntry
): string | null {
  // 優先使用 rawColor (如果有提供)
  if (rawColor) {
    const normalized = normalizeColorString(rawColor);
    const match = findCatalogColorByNormalizedString(normalized, entry);
    if (match) {
      return match;
    }
  }

  // 從完整文字中尋找
  const textNormalized = normalizeColorString(text);
  return findCatalogColorByNormalizedString(textNormalized, entry);
}

/**
 * 正規化顏色字串
 * - 轉小寫
 * - 移除空白和特殊字元
 * - 移除 "色" 字
 */
function normalizeColorString(input: string): string {
  return input
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/色$/u, '')
    .replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');
}

/**
 * 在 catalog 的 colorLookup 中尋找匹配
 */
function findCatalogColorByNormalizedString(
  normalizedInput: string,
  entry: CatalogEntry
): string | null {
  // 嘗試完全匹配
  for (const [variant, label] of entry.colorLookup.entries()) {
    if (variant === normalizedInput) {
      return label;
    }
  }

  // 嘗試包含匹配
  for (const [variant, label] of entry.colorLookup.entries()) {
    if (variant && normalizedInput.includes(variant)) {
      return label;
    }
  }

  return null;
}

/**
 * 第二階段：模糊匹配
 * 當 catalog 直接匹配失敗時使用
 */
function fuzzyColorMatch(
  rawColor: string | null,
  text: string,
  entry: CatalogEntry
): { color: string; confidence: number } | null {
  // 這裡可以實作更複雜的模糊匹配邏輯
  // 例如：Levenshtein distance、部分字串匹配等

  // 目前保持簡單：嘗試從文字中找到 catalog colors
  const textLower = text.toLowerCase();
  let bestMatch: { color: string; confidence: number } | null = null;

  for (const color of entry.colors) {
    const colorVariants = buildColorVariants(color);
    for (const variant of colorVariants) {
      if (textLower.includes(variant.toLowerCase())) {
        const confidence = 0.7; // 模糊匹配信心度較低
        if (!bestMatch || confidence > bestMatch.confidence) {
          bestMatch = { color, confidence };
        }
      }
    }
  }

  return bestMatch;
}

export function detectCatalogColor(text: string, entry: CatalogEntry): string | null {
  if (!text) {
    return null;
  }
  const norm = canonicalize(text);
  for (const [variant, label] of entry.colorLookup.entries()) {
    if (variant && norm.includes(variant)) {
      return label;
    }
  }
  return null;
}

export function normaliseColor(
  entry: CatalogEntry | null,
  rawColor: string | null,
  text: string
): { raw: string | null; series: string | null; family: ColorFamily } {
  let series = null;
  if (entry) {
    const detected = detectCatalogColor(text, entry);
    if (detected) {
      series = detected;
    } else if (rawColor) {
      // attempt to match hint against catalog variants
      const hintNorm = canonicalize(rawColor);
      for (const color of entry.colors) {
        const variants = buildColorVariants(color);
        if (variants.has(hintNorm)) {
          series = color;
          break;
        }
      }
    }
  }

  const fallbackColorText = rawColor ?? findColorKeyword(text) ?? null;
  const family = determineColorFamily(series) ?? determineColorFamily(fallbackColorText);
  return {
    raw: rawColor ?? fallbackColorText,
    series,
    family
  };
}

export function determineColorFamily(source: string | null): ColorFamily {
  if (!source) {
    return null;
  }
  const lower = source.toLowerCase();
  for (const entry of COLOR_KEYWORDS) {
    for (const keyword of entry.keywords) {
      if (lower.includes(keyword.toLowerCase())) {
        return entry.family;
      }
    }
  }
  return "other";
}

function findColorKeyword(text: string): string | null {
  if (!text) {
    return null;
  }
  const lower = text.toLowerCase();
  for (const entry of COLOR_KEYWORDS) {
    for (const keyword of entry.keywords) {
      const lowerKeyword = keyword.toLowerCase();
      const index = lower.indexOf(lowerKeyword);
      if (index !== -1) {
        return text.slice(index, index + keyword.length);
      }
    }
  }
  return null;
}
