/**
 * Product category detection utilities
 */

import type { Category, PostIntent } from "./types";

const CATEGORY_PATTERNS: Record<Category, string[]> = {
  iphone: ["iphone", "i phone", "愛鳳"],
  ipad: ["ipad", "i pad"],
  mac: [
    "macbook",
    "mac book",
    "mac mini",
    "imac",
    "i mac",
    "mac studio",
    "mac pro",
    "mac",
  ],
  watch: ["apple watch", "watch", "手錶"],
  airpods: ["airpods", "air pods", "airpod", "homepod", "home pod"],
};

/**
 * Detect product category from text
 * Checks keywords in priority order
 */
export function detectCategory(text: string): Category | null {
  const lower = text.toLowerCase();

  // Check each category in priority order
  for (const [category, patterns] of Object.entries(CATEGORY_PATTERNS)) {
    for (const pattern of patterns) {
      if (lower.includes(pattern)) {
        return category as Category;
      }
    }
  }

  return null;
}

const INTENT_PATTERNS: Record<PostIntent, string[]> = {
  sale: ["販售", "售", "賣", "[售]", "[販售]"],
  wanted: ["徵求", "徵", "收", "[徵]", "[徵求]", "想買"],
  discussion: ["討論", "閒聊", "[討論]", "[閒聊]", "請益", "[請益]"],
  unknown: [],
};

/**
 * Detect post intent from title
 */
export function detectIntent(title: string): PostIntent {
  // Check each intent pattern
  for (const [intent, patterns] of Object.entries(INTENT_PATTERNS)) {
    if (intent === "unknown") continue;

    for (const pattern of patterns) {
      if (title.includes(pattern)) {
        return intent as PostIntent;
      }
    }
  }

  return "unknown";
}

/**
 * Detect trade type from text
 */
export function detectTradeType(
  text: string
): "face_to_face" | "shipping" | "both" | null {
  const lower = text.toLowerCase();

  const faceToFace = ["面交", "當面", "自取", "面"];
  const shipping = ["郵寄", "宅配", "寄送", "運送", "郵"];

  const hasFaceToFace = faceToFace.some((kw) => lower.includes(kw));
  const hasShipping = shipping.some((kw) => lower.includes(kw));

  if (hasFaceToFace && hasShipping) {
    return "both";
  }
  if (hasFaceToFace) {
    return "face_to_face";
  }
  if (hasShipping) {
    return "shipping";
  }

  return null;
}

/**
 * Extract location from text
 * Looks for Taiwan city/county names
 */
export function extractLocation(text: string): string | null {
  const locations = [
    "台北",
    "臺北",
    "新北",
    "桃園",
    "台中",
    "臺中",
    "台南",
    "臺南",
    "高雄",
    "基隆",
    "新竹",
    "嘉義",
    "宜蘭",
    "花蓮",
    "台東",
    "臺東",
    "屏東",
    "彰化",
    "雲林",
    "南投",
    "苗栗",
    "澎湖",
    "金門",
    "連江",
  ];

  for (const loc of locations) {
    if (text.includes(loc)) {
      return loc;
    }
  }

  return null;
}

/**
 * Extract Mac chip from text
 */
export function extractChip(text: string): string | null {
  const chipPatterns = [
    /M[1-4]\s*(?:Pro|Max|Ultra)?/gi,
    /Intel\s*(?:Core\s*)?i[3579]/gi,
    /Apple\s*(?:M[1-4])/gi,
  ];

  for (const pattern of chipPatterns) {
    const match = text.match(pattern);
    if (match) {
      return match[0].trim();
    }
  }

  return null;
}

/**
 * Extract Mac year from text
 */
export function extractYear(text: string): number | null {
  const yearPattern = /\b(20\d{2})\b/g;
  const matches = text.matchAll(yearPattern);

  for (const match of matches) {
    const year = parseInt(match[1], 10);
    // Filter reasonable years (2010-2030)
    if (year >= 2010 && year <= 2030) {
      return year;
    }
  }

  return null;
}
