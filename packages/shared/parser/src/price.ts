/**
 * Price extraction utilities for PTT MacShop listings
 * Supports various formats: 25000, 2.5k, 3萬, etc.
 */

const PRICE_KEYWORDS = ["售價", "交易價格", "價格", "賣", "預算"];
const SALE_KEYWORDS = [...PRICE_KEYWORDS, "NT", "元", "$"];
const SALE_HEADERS = new Set([
  "[售價]",
  "售價",
  "售價:",
  "售價：",
  "[交易價格]",
  "交易價格",
  "交易價格:",
  "交易價格：",
]);

// Match price with keywords: 售價 25000, 價格 2.5k, etc.
const PRICE_PATTERN = new RegExp(
  `(?:${PRICE_KEYWORDS.join("|")})\\s*([\\d.,]+(?:\\.?[\\dkK]|[萬千百]))`,
  "i"
);

// Match standalone numbers with multipliers: 2.5k, 3萬
const ALT_PRICE_PATTERN = /([0-9.,]+)\s*(k|K|萬|千|百)/;

// Match generic numbers (4+ digits): 25000, 30,000
const GENERIC_NUMBER = /([0-9][0-9,]{3,})/g;

/**
 * Normalize a price token string to an integer TWD amount
 * Examples:
 *   "25000" -> 25000
 *   "2.5k" -> 2500
 *   "3萬" -> 30000
 *   "50千" -> 50000
 */
export function normalizePriceToken(token: string): number | null {
  let normalized = token.replace(/,/g, "").trim().toLowerCase();

  let multiplier = 1;
  if (normalized.endsWith("k")) {
    multiplier = 1000;
    normalized = normalized.slice(0, -1);
  } else if (normalized.endsWith("萬")) {
    multiplier = 10000;
    normalized = normalized.slice(0, -1);
  } else if (normalized.endsWith("千")) {
    multiplier = 1000;
    normalized = normalized.slice(0, -1);
  } else if (normalized.endsWith("百")) {
    multiplier = 100;
    normalized = normalized.slice(0, -1);
  }

  const value = parseFloat(normalized);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  const price = Math.round(value * multiplier);
  return price > 0 ? price : null;
}

/**
 * Extract price candidates from post body lines
 * Returns all plausible prices found (in TWD)
 */
export function extractPriceCandidates(lines: string[]): number[] {
  const candidates: number[] = [];
  const seen = new Set<number>();

  const addCandidate = (value: number | null): void => {
    if (value === null || value <= 50 || seen.has(value)) {
      return;
    }
    // Filter out unreasonably high prices (e.g., phone numbers)
    if (value > 500000) {
      return;
    }
    seen.add(value);
    candidates.push(value);
  };

  let inSaleBlock = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const stripped = line.trim();
    const lower = stripped.toLowerCase();

    // Detect entering sale block
    if (!inSaleBlock) {
      if (PRICE_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase())) ||
          lower.includes("原價") || lower.includes("預算")) {
        inSaleBlock = true;
      } else {
        continue;
      }
    } else {
      // Exit sale block on certain markers
      if (stripped.startsWith("[") && !lower.includes("售價")) {
        break;
      }
      if (lower.startsWith("交易") || lower.startsWith("[交易")) {
        break;
      }
      if (
        lower.startsWith("聯絡") ||
        lower.startsWith("連絡") ||
        lower.startsWith("[聯絡")
      ) {
        break;
      }
      if (lower.startsWith("商品照") || lower.startsWith("[商品")) {
        break;
      }
    }

    // Try primary price pattern
    const priceMatch = line.match(PRICE_PATTERN);
    if (priceMatch) {
      addCandidate(normalizePriceToken(priceMatch[1]));
      continue;
    }

    // Try alternative patterns if sale keywords present
    if (SALE_KEYWORDS.some((kw) => line.includes(kw))) {
      const altMatch = line.match(ALT_PRICE_PATTERN);
      if (altMatch) {
        addCandidate(normalizePriceToken(altMatch[1] + altMatch[2]));
      }

      // Try generic numbers
      const genericMatches = line.matchAll(GENERIC_NUMBER);
      for (const match of genericMatches) {
        const raw = match[1].replace(/,/g, "");
        const num = parseInt(raw, 10);
        if (Number.isFinite(num)) {
          addCandidate(num);
        }
      }
      continue;
    }

    // Check for sale headers followed by price on next line
    if (SALE_HEADERS.has(stripped) && idx + 1 < lines.length) {
      const nextLine = lines[idx + 1].trim();
      const price = normalizePriceToken(nextLine);
      if (price) {
        addCandidate(price);
        continue;
      }

      const altMatch = nextLine.match(ALT_PRICE_PATTERN);
      if (altMatch) {
        addCandidate(normalizePriceToken(altMatch[1] + altMatch[2]));
      }
    }

    // In sale block, try plain digits
    if (inSaleBlock && /^\d+$/.test(stripped)) {
      addCandidate(parseInt(stripped, 10));
    }

    // Try numbers followed by currency markers
    if (inSaleBlock && /^[0-9][0-9,]*\s*(元|塊|$)/.test(stripped)) {
      const numMatch = stripped.match(/^[0-9][0-9,]*/);
      if (numMatch) {
        const num = parseInt(numMatch[0].replace(/,/g, ""), 10);
        if (Number.isFinite(num)) {
          addCandidate(num);
        }
      }
    }
  }

  return candidates;
}

/**
 * Select the most likely price from candidates
 * Prefers the first reasonable price found
 */
export function selectPrice(candidates: number[]): number | null {
  if (candidates.length === 0) {
    return null;
  }

  // Filter reasonable range for Apple products (1000 - 200000 TWD)
  const reasonable = candidates.filter((p) => p >= 1000 && p <= 200000);

  if (reasonable.length === 0) {
    // If no reasonable prices, maybe it's a cheaper accessory
    const affordable = candidates.filter((p) => p >= 500 && p < 1000);
    return affordable.length > 0 ? affordable[0] : null;
  }

  // Return first reasonable price
  return reasonable[0];
}

/**
 * Extract price from post body
 */
export function extractPrice(bodyLines: string[]): number | null {
  const candidates = extractPriceCandidates(bodyLines);
  return selectPrice(candidates);
}
