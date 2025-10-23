import { distance } from "fastest-levenshtein";

import type { CatalogEntry, CatalogProduct, Category } from "./types";
import { canonicalize } from "./utils";

const RAW_CATEGORY_MAP: Record<string, Category> = {
  iPhone: "iphone",
  iPad: "ipad",
  MacBook: "mac",
  iMac: "mac",
  MacMini: "mac",
  MacStudio: "mac",
  MacPro: "mac",
  AppleWatch: "watch",
  AirPods: "airpods",
  HomePod: "accessories",
  AppleTV: "accessories",
  Displays: "accessories"
};

const COLOR_SYNONYMS: Record<string, string[]> = {
  // 黑色系
  太空灰色: ["spacegray", "spacegrey", "太空灰"],
  太空灰: ["spacegray", "spacegrey"],
  太空黑色: ["spaceblack", "太空黑"],
  太空黑: ["spaceblack"],
  午夜色: ["midnight", "午夜", "午夜黑"],
  午夜黑: ["midnight"],
  黑色: ["black"],

  // 白色系
  星光色: ["starlight", "星光"],
  陶瓷白色: ["ceramicwhite", "陶瓷白", "白色"],
  白色: ["white"],
  雲白色: ["cloudwhite", "雲白"],

  // 灰色系
  石墨色: ["graphite", "石墨"],

  // 金色系
  玫瑰金色: ["rosegold", "玫瑰金", "玫瑰"],
  金色: ["gold"],
  香檳金: ["champagne", "champagnegold"],
  淺金色: ["lightgold", "淺金"],

  // 粉色系
  粉紅色: ["pink", "粉紅", "粉"],
  粉色: ["pink"],

  // 藍色系
  天峰藍色: ["sierrablue", "天峰藍", "天峰"],
  天藍色: ["skyblue", "天藍"],
  太平洋藍色: ["pacificblue", "太平洋藍"],
  藍色: ["blue"],
  海軍藍: ["navy", "navyblue"],
  霧藍色: ["mistblue", "霧藍"],
  湛海色: ["湛海"],
  藏藍色: ["deepnavy", "藏藍", "navyblue"],

  // 綠色系
  綠色: ["green"],
  鼠尾草綠色: ["sagegreen", "鼠尾草綠", "鼠尾草"],
  松嶺青色: ["alpinegreen", "松嶺青"],

  // 紫色系
  深紫色: ["deeppurple", "深紫"],
  紫色: ["purple"],
  薰衣草色: ["lavender", "薰衣草"],
  薰衣草紫色: ["lavenderpurple", "薰衣草紫", "薰衣草"],

  // 紅色系
  紅色: ["red", "product"],

  // 黃色系
  黃色: ["yellow"],

  // 橙色系
  橙色: ["orange"],
  宇宙橙色: ["cosmicorange", "宇宙橙"],

  // 銀色系
  銀色: ["silver"],

  // 鈦金屬色系
  鈦金屬色: ["titanium", "鈦"],
  原色鈦金屬: ["naturaltitanium", "原色鈦"],
  白色鈦金屬: ["whitetitanium", "白鈦"],
  黑色鈦金屬: ["blacktitanium", "黑鈦"],
  藍色鈦金屬: ["bluetitanium", "藍鈦"]
};

const CATALOG_FIELDS = ["product", "model_number"] as const;

type RawCatalog = Record<
  string,
  Array<{
    product: string;
    model_number?: string;
    capacities?: string[];
    colors?: string[];
  }>
>;

export interface AliasEntry {
  alias: string;
  entry: CatalogEntry;
  length: number;
}

export interface CatalogStructures {
  entries: CatalogEntry[];
  byCategory: Map<Category, AliasEntry[]>;
  all: AliasEntry[];
  aliasIndex: Map<string, CatalogEntry[]>;
}

export function isRawCatalog(value: unknown): value is RawCatalog {
  if (!value || typeof value !== "object") {
    return false;
  }
  for (const [key, list] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(list)) {
      continue;
    }
    for (const item of list) {
      if (!item || typeof item !== "object") {
        return false;
      }
      for (const field of CATALOG_FIELDS) {
        if (field === "product" && typeof (item as Record<string, unknown>)[field] !== "string") {
          return false;
        }
      }
    }
  }
  return true;
}

export function buildColorVariants(color: string): Set<string> {
  const variants = new Set<string>();
  const trimmed = color.trim();
  const canonical = canonicalize(trimmed);
  if (canonical) {
    variants.add(canonical);
  }
  if (trimmed.endsWith("色")) {
    variants.add(canonicalize(trimmed.slice(0, -1)));
  }
  const firstColorIndex = trimmed.indexOf("色");
  if (firstColorIndex > 0) {
    const withColor = trimmed.slice(0, firstColorIndex + 1);
    variants.add(canonicalize(withColor));
    variants.add(canonicalize(trimmed.slice(0, firstColorIndex)));
  }
  variants.add(canonicalize(trimmed.replace(/鋁金屬|不鏽鋼|鈦金屬|陶瓷|矽膠/gu, "")));
  variants.add(
    trimmed
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/色$/u, "")
  );
  const extras = COLOR_SYNONYMS[trimmed];
  if (extras) {
    for (const synonym of extras) {
      variants.add(canonicalize(synonym));
    }
  }
  return new Set(Array.from(variants).filter(Boolean));
}

export function loadCatalog(raw: unknown): CatalogEntry[] {
  if (!isRawCatalog(raw)) {
    throw new Error("Invalid catalog payload");
  }
  const entries: CatalogEntry[] = [];
  for (const [rawCategory, items] of Object.entries(raw)) {
    const category = RAW_CATEGORY_MAP[rawCategory];
    if (!category) {
      continue;
    }
    for (const item of items) {
      const capacities = Array.isArray(item.capacities) ? item.capacities : [];
      const colors = Array.isArray(item.colors) ? item.colors : [];
      const capacityLookup = new Map<number, string>();
      for (const label of capacities) {
        const gb = parseCatalogCapacity(label);
        if (gb) {
          capacityLookup.set(gb, label);
        }
      }
      const colorLookup = new Map<string, string>();
      for (const color of colors) {
        for (const variant of buildColorVariants(color)) {
          colorLookup.set(variant, color);
        }
      }
      entries.push({
        category,
        product: item.product,
        modelNumber: item.model_number ?? null,
        capacities,
        colors,
        capacityLookup,
        colorLookup,
        productNorm: canonicalize(item.product)
      });
    }
  }
  return entries;
}

export function buildAliasStructures(entries: CatalogEntry[]): CatalogStructures {
  const byCategory = new Map<Category, AliasEntry[]>();
  const all: AliasEntry[] = [];
  const seen = new Set<string>();
  const aliasIndex = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    for (const alias of generateAliases(entry)) {
      const aliasNorm = canonicalize(alias);
      if (!aliasNorm) {
        continue;
      }
      const key = `${aliasNorm}::${entry.product}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const aliasEntry: AliasEntry = { alias: aliasNorm, entry, length: aliasNorm.length };
      if (!byCategory.has(entry.category)) {
        byCategory.set(entry.category, []);
      }
      byCategory.get(entry.category)!.push(aliasEntry);
      all.push(aliasEntry);
      const list = aliasIndex.get(aliasNorm);
      if (list) {
        list.push(entry);
      } else {
        aliasIndex.set(aliasNorm, [entry]);
      }
    }
  }
  return { entries, byCategory, all, aliasIndex };
}

function generateAliases(entry: CatalogProduct): Set<string> {
  const aliases = new Set<string>();
  const product = entry.product;
  aliases.add(product);
  const normalizedParen = product.replace(/（/g, "(").replace(/）/g, ")");
  aliases.add(normalizedParen);
  aliases.add(normalizedParen.replace(/\s*\(.*?\)/g, "").trim());
  aliases.add(product.toLowerCase());

  const productLower = product.toLowerCase();

  if (entry.category === "iphone") {
    // Generate iPhone-specific aliases
    // Handle Pro/Pro Max/Plus variants to ensure correct matching
    const iphoneMatch = productLower.match(/iphone\s*(\d+(?:\s*(?:pro\s*max|pro|plus|mini))?)/i);
    if (iphoneMatch) {
      const fullModel = iphoneMatch[1].trim();
      const baseNumber = fullModel.match(/\d+/)?.[0];

      if (baseNumber) {
        // Add base aliases
        aliases.add(`iphone ${fullModel}`);
        aliases.add(`iphone${fullModel}`);
        aliases.add(`iphone ${baseNumber}`);
        aliases.add(`iphone${baseNumber}`);
        aliases.add(`i${fullModel}`);

        // Add specific variant aliases
        if (fullModel.includes("pro max")) {
          aliases.add(`iphone ${baseNumber} pro max`);
          aliases.add(`iphone${baseNumber}promax`);
          aliases.add(`iphone ${baseNumber}promax`);
          aliases.add(`i${baseNumber}promax`);
          aliases.add(`i${baseNumber} promax`);
          aliases.add(`i${baseNumber} pro max`);
        } else if (fullModel.includes("pro")) {
          aliases.add(`iphone ${baseNumber} pro`);
          aliases.add(`iphone${baseNumber}pro`);
          aliases.add(`i${baseNumber}pro`);
          aliases.add(`i${baseNumber} pro`);
        } else if (fullModel.includes("plus")) {
          aliases.add(`iphone ${baseNumber} plus`);
          aliases.add(`iphone${baseNumber}plus`);
          aliases.add(`i${baseNumber}plus`);
          aliases.add(`i${baseNumber} plus`);
        } else if (fullModel.includes("mini")) {
          aliases.add(`iphone ${baseNumber} mini`);
          aliases.add(`iphone${baseNumber}mini`);
          aliases.add(`i${baseNumber}mini`);
          aliases.add(`i${baseNumber} mini`);
        }
      }
    }

    // Handle SE generations
    if (productLower.includes("se")) {
      const genMatch = productLower.match(/\((\d+)(?:st|nd|rd|th)/);
      if (genMatch) {
        const gen = genMatch[1];
        aliases.add(`iphone se ${gen}`);
        aliases.add(`iphone se${gen}`);
        aliases.add(`iphonese${gen}`);
        const chinese = toChineseNumeral(Number.parseInt(gen, 10));
        if (chinese) {
          aliases.add(`iphone se 第${chinese}代`);
        }
      }
      aliases.add("iphone se");
      aliases.add("iphonese");
    }

    // Handle Air variant
    if (productLower.includes("air")) {
      aliases.add("iphone air");
      aliases.add("iphoneair");
      aliases.add("iair");
      aliases.add("i air");
    }
  } else if (entry.category === "airpods") {
    const genMatch = productLower.match(/\((\d+)(?:st|nd|rd|th)\s+generation/);
    if (genMatch) {
      const number = Number.parseInt(genMatch[1], 10);
      const base = ["airpods", "airpod"];
      for (const prefix of base) {
        aliases.add(`${prefix} ${number}`);
        aliases.add(`${prefix}${number}`);
        aliases.add(`${prefix} 第${number}代`);
        const chinese = toChineseNumeral(number);
        if (chinese) {
          aliases.add(`${prefix} 第${chinese}代`);
        }
      }
    }
    if (productLower.includes("pro")) {
      aliases.add("airpods pro");
      if (productLower.includes("usb-c")) {
        aliases.add("airpods pro usb-c");
      }
      if (productLower.includes("lightning")) {
        aliases.add("airpods pro lightning");
      }
    }
    if (productLower.includes("max")) {
      aliases.add("airpods max");
    }
    aliases.add("airpods");
  } else if (entry.category === "watch") {
    const seriesMatch = productLower.match(/series\s+(\d+)/);
    if (seriesMatch) {
      const number = Number.parseInt(seriesMatch[1], 10);
      aliases.add(`apple watch series ${number}`);
      aliases.add(`apple watch s${number}`);
      aliases.add(`watch s${number}`);
      const chinese = toChineseNumeral(number);
      if (chinese) {
        aliases.add(`apple watch 第${chinese}代`);
      }
    }
    if (productLower.includes("ultra")) {
      aliases.add("apple watch ultra");
      const ultraMatch = productLower.match(/ultra\s*(\d+)/);
      if (ultraMatch) {
        aliases.add(`ultra ${ultraMatch[1]}`);
        aliases.add(`apple watch ultra ${ultraMatch[1]}`);
      }
    }
  } else if (entry.category === "ipad" || entry.category === "mac") {
    const inchMatch = product.match(/(\d+(?:\.\d+)?)\s*-inch/i) ?? product.match(/(\d+(?:\.\d+)?)"/);
    if (inchMatch) {
      const size = inchMatch[1];
      aliases.add(product.replace(inchMatch[0], `${size}吋`));
      const baseName = product.replace(/\s*\(.*?\)/g, "").trim().replace(/"/g, "");
      aliases.add(`${baseName} ${size}吋`);
      aliases.add(`${baseName} ${size}`);
      aliases.add(`${baseName}${size}`);
    }
    const yearMatch = product.match(/(20\d{2})/);
    if (yearMatch) {
      const year = yearMatch[1];
      const base = product.replace(/\s*\(.*?\)/g, "").trim();
      aliases.add(`${base} ${year}`);
    }
    aliases.add(product.replace(/-inch/g, "吋"));
    aliases.add(productLower.replace(/inch/g, "吋"));
  } else if (entry.category === "accessories") {
    // Handle HomePod variants
    if (productLower.includes("homepod")) {
      aliases.add("homepod");
      if (productLower.includes("mini")) {
        aliases.add("homepod mini");
      }
      // Handle generation numbers
      const genMatch = productLower.match(/\((\d+)(?:st|nd|rd|th)/);
      if (genMatch) {
        const gen = genMatch[1];
        aliases.add(`homepod ${gen}`);
        aliases.add(`homepod 第${gen}代`);
      }
    }

    // Handle Apple TV variants
    if (productLower.includes("apple tv")) {
      aliases.add("apple tv");
      aliases.add("appletv");
      if (productLower.includes("4k")) {
        aliases.add("apple tv 4k");
        aliases.add("appletv 4k");
      }
      if (productLower.includes("hd")) {
        aliases.add("apple tv hd");
      }
      // Handle generation numbers
      const genMatch = productLower.match(/\((\d+)(?:st|nd|rd|th)/);
      if (genMatch) {
        const gen = genMatch[1];
        aliases.add(`apple tv ${gen}`);
        aliases.add(`apple tv 第${gen}代`);
      }
    }

    // Handle Displays (Studio Display, Pro Display XDR)
    if (productLower.includes("display")) {
      if (productLower.includes("studio")) {
        aliases.add("studio display");
      }
      if (productLower.includes("pro display")) {
        aliases.add("pro display xdr");
        aliases.add("pro display");
      }
      // Handle inch sizes for displays
      const inchMatch = product.match(/(\d+(?:\.\d+)?)\s*-inch/i) ?? product.match(/(\d+(?:\.\d+)?)"/);
      if (inchMatch) {
        const size = inchMatch[1];
        aliases.add(product.replace(inchMatch[0], `${size}吋`));
        const baseName = product.replace(/\s*\(.*?\)/g, "").trim().replace(/"/g, "");
        aliases.add(`${baseName} ${size}吋`);
      }
    }
  }

  return new Set(Array.from(aliases).map((alias) => alias.trim()).filter(Boolean));
}

const CHINESE_NUMERAL_MAP = new Map<number, string>([
  [1, "一"],
  [2, "二"],
  [3, "三"],
  [4, "四"],
  [5, "五"],
  [6, "六"],
  [7, "七"],
  [8, "八"],
  [9, "九"],
  [10, "十"]
]);

function toChineseNumeral(value: number): string | null {
  return CHINESE_NUMERAL_MAP.get(value) ?? null;
}

export function parseCatalogCapacity(label: string): number | null {
  const match = label.match(/(\d+(?:\.\d+)?)\s*(tb|gb)/i);
  if (!match) {
    return null;
  }
  const value = Number.parseFloat(match[1]);
  let gb = Number.isFinite(value) ? value : NaN;
  const unit = match[2].toLowerCase();
  if (unit === "tb") {
    gb *= 1024;
  }
  if (!Number.isFinite(gb)) {
    return null;
  }
  return Math.round(gb);
}

export function ratio(a: string, b: string): number {
  if (!a.length || !b.length) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  const dist = distance(a, b);
  const maxLen = Math.max(a.length, b.length);
  return 1 - dist / maxLen;
}
