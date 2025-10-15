import type { CatalogEntry, ColorFamily } from "./types";
import { buildColorVariants } from "./catalog";
import { canonicalize } from "./utils";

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
