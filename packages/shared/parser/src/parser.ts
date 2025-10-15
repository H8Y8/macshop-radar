/**
 * Main parser for PTT MacShop posts
 * Combines all extraction utilities into a unified parser
 */

import type { ParserInput, ParsedPost } from "./types";
import { cleanContent } from "./content";
import { extractPrice } from "./price";
import { extractCapacityGb, extractRamGb, extractSsdGb } from "./capacity";
import { extractColor } from "./color";
import {
  detectCategory,
  detectIntent,
  detectTradeType,
  extractLocation,
  extractChip,
  extractYear,
} from "./category";

/**
 * Parse a PTT MacShop post
 * Extracts all relevant fields using rule-based logic
 */
export function parsePost(input: ParserInput): ParsedPost {
  const { postUrl, postId, title, author, content, postTime = null } = input;

  // Clean content
  const { cleanBody, bodyLines, isMultiItem } = cleanContent(content);

  // Skip multi-item listings
  if (isMultiItem) {
    return {
      postUrl,
      postId,
      title,
      author,
      postTime,
      postIntent: "unknown",
      category: null,
      priceTwd: null,
      capacityGb: null,
      colorRaw: null,
      chip: null,
      ramGb: null,
      ssdGb: null,
      year: null,
      tradeType: null,
      location: null,
      cleanBody: "",
      rawContent: content,
    };
  }

  // Detect intent and category
  const postIntent = detectIntent(title);
  const category = detectCategory(title) || detectCategory(cleanBody);

  // Extract price
  const priceTwd = extractPrice(bodyLines);

  // Extract capacity
  const fullText = `${title} ${cleanBody}`;
  const capacityGb = extractCapacityGb(fullText);

  // Extract color
  const colorRaw = extractColor(title, bodyLines);

  // Extract Mac-specific fields
  let chip: string | null = null;
  let ramGb: number | null = null;
  let ssdGb: number | null = null;
  let year: number | null = null;

  if (category === "mac") {
    chip = extractChip(fullText);
    ramGb = extractRamGb(fullText);
    ssdGb = extractSsdGb(fullText);
    year = extractYear(fullText);
  }

  // Extract trade info
  const tradeType = detectTradeType(fullText);
  const location = extractLocation(fullText);

  return {
    postUrl,
    postId,
    title,
    author,
    postTime,
    postIntent,
    category,
    priceTwd,
    capacityGb,
    colorRaw,
    chip,
    ramGb,
    ssdGb,
    year,
    tradeType,
    location,
    cleanBody,
    rawContent: content,
  };
}
