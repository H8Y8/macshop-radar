/**
 * PTT MacShop Scraper Edge Function
 *
 * This function:
 * 1. Fetches PTT MacShop Atom feed
 * 2. Parses up to 5 pages of posts
 * 3. Stops early when encountering existing post_url
 * 4. Parses posts using rule-based parser
 * 5. Normalizes product data
 * 6. Inserts new listings into database
 *
 * Requirements: 4.1, 4.2, 4.3, 6.1, 6.2, 6.5
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import catalog from "./catalog.json" with { type: "json" };
import { parseWithGemini, type GeminiParseResult } from "./gemini-parser.ts";
import { parseWithOpenAI } from "./openai-parser.ts";
import { normalizeColor, getCatalogColors } from "./color-normalization.ts";

// Types for our data structures
interface RawPost {
  url: string;
  post_id: string;
  title: string;
  author: string | null;
  content: string;
  post_time: string | null;
}

interface ListingRow {
  post_url: string;
  post_intent: string;
  category: string | null;
  model: string | null;
  capacity: number | null;
  color_raw: string | null;
  color_series: string | null;
  color_family: string | null;
  price_twd: number | null;
  trade_type: string | null;
  post_time: string | null;
  seller_id: string | null;
  sold_or_acquired: boolean;
  chip: string | null;
  ram_gb: number | null;
  ssd_gb: number | null;
  year: number | null;
  normalized_key: string | null;
  stats_included: boolean;
  overall_confidence: number;
  raw_title: string;
  raw_content: string;
}

interface ScrapeResult {
  success: boolean;
  postsProcessed: number;
  postsInserted: number;
  postsFailed: number;
  stoppedEarly: boolean;
  errors: string[];
}

const HEADER_KEYS = new Set(["作者", "看板", "標題", "時間"]);
const SIGNATURE_MARKERS = new Set(["--", "Sent from"]);
const PUSH_PREFIXES = ["推", "→", "噓"];

const INTENT_MAP: Record<string, string> = {
  販售: "sale",
  售: "sale",
  徵求: "wanted",
  徵: "wanted",
};

const CATEGORY_HINTS: Record<string, string> = {
  iphone: "iphone",
  ipad: "ipad",
  macbook: "mac",
  "mac mini": "mac",
  imac: "mac",
  mac: "mac",
  watch: "watch",
  airpods: "airpods",
  airpod: "airpods",
  homepod: "airpods",
};

const PRICE_KEYWORDS = ["售價", "交易價格", "價格"];
const PRICE_PATTERN = new RegExp(
  `(?:${PRICE_KEYWORDS.join("|")})\\s*([\\d.,]+(?:\\.?[\\dkK]|[萬千百]))`,
  "i",
);
const ALT_PRICE_PATTERN = /([\d.,]+)(?:\s*)(k|K|萬|千|百)/i;
const SALE_KEYWORDS = [...PRICE_KEYWORDS, "NT", "元"];
const SALE_HEADERS = new Set(["[售價]", "售價", "售價:", "售價：", "[交易價格]", "交易價格", "交易價格:", "交易價格："]);
const GENERIC_NUMBER = /([0-9][0-9,]{3,})/g;

interface CleanListing {
  post_url: string;
  post_id: string;
  title: string;
  author: string | null;
  post_time_iso: string | null;
  raw_header: Record<string, string>;
  clean_body: string;
  image_urls: string[];
  post_intent_hint: string | null;
  category_hint: string | null;
  price_candidates: number[];
  price_twd: number | null;
}

/**
 * Fetch PTT Atom feed
 */
async function fetchAtomFeed(page: number = 0): Promise<string | null> {
  const baseUrl = "https://www.ptt.cc/atom/MacShop.xml";
  const url = page > 0 ? `${baseUrl}?page=${page}` : baseUrl;

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "macshop-radar/0.0 (+https://github.com/macshop-radar)",
        Accept: "application/atom+xml, application/xml;q=0.9, */*;q=0.8",
      },
    });

    if (!response.ok) {
      console.error(`Failed to fetch page ${page}: ${response.status}`);
      return null;
    }

    return await response.text();
  } catch (error) {
    console.error(`Error fetching page ${page}:`, error);
    return null;
  }
}

/**
 * Fetch full HTML content from PTT post URL
 * Used as fallback when Atom feed content is truncated
 */
async function fetchFullPostContent(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "macshop-radar/0.0 (+https://github.com/macshop-radar)",
        Cookie: "over18=1", // Required to access PTT content
      },
    });

    if (!response.ok) {
      console.error(`Failed to fetch full content from ${url}: ${response.status}`);
      return null;
    }

    const html = await response.text();

    // Extract content from <div id="main-content">
    // Try multiple patterns to handle different HTML structures
    let mainContentMatch = html.match(/<div id="main-content"[^>]*>(.*?)<div class="push">/s);
    if (!mainContentMatch) {
      // Try without push section (for posts without comments)
      mainContentMatch = html.match(/<div id="main-content"[^>]*>(.*?)<\/div>\s*<\/div>\s*<\/div>/s);
    }
    if (!mainContentMatch) {
      // Try simpler pattern
      mainContentMatch = html.match(/<div id="main-content"[^>]*>(.*?)(?=<div class="(?:push|article-polling)|$)/s);
    }

    if (!mainContentMatch) {
      console.error(`Could not find main-content div in ${url}`);
      return null;
    }

    let content = mainContentMatch[1];

    // Remove metalines (作者, 看板, 標題, 時間)
    content = content.replace(/<div class="article-metaline[^"]*">.*?<\/div>/gs, '');
    content = content.replace(/<div class="article-metaline-right[^"]*">.*?<\/div>/gs, '');

    // Convert <br> tags to newlines BEFORE removing tags
    content = content.replace(/<br\s*\/?>/gi, '\n');

    // Remove spans and other tags, keep text
    content = content.replace(/<span[^>]*>/g, '');
    content = content.replace(/<\/span>/g, '');
    content = content.replace(/<a[^>]*href="([^"]+)"[^>]*>.*?<\/a>/gi, '\n$1\n');
    content = content.replace(/<[^>]+>/g, '\n'); // Replace all other tags with newline

    // Decode HTML entities
    content = decodeHtmlEntities(content);

    // Clean up excessive whitespace and blank lines
    content = content.split('\n').map(line => line.trim()).join('\n');
    content = content.replace(/\n{3,}/g, '\n\n'); // Max 2 consecutive newlines
    content = content.trim();

    console.log(`Successfully fetched full content from ${url} (${content.length} chars)`);
    return content;
  } catch (error) {
    console.error(`Error fetching full content from ${url}:`, error);
    return null;
  }
}

/**
 * Decode HTML entities
 */
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#xA;/g, "\n")
    .replace(/&#x9;/g, "\t")
    // Decode numeric character references (decimal)
    .replace(/&#(\d+);/g, (_match, dec) => String.fromCharCode(parseInt(dec)))
    // Decode numeric character references (hexadecimal)
    .replace(/&#x([0-9A-Fa-f]+);/g, (_match, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function normalizeAtomContent(rawHtml: string): string {
  const decoded = decodeHtmlEntities(rawHtml);
  return decoded
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<p[^>]*>/gi, "")
    .replace(/<\/div>/gi, "\n")
    .replace(/<div[^>]*>/gi, "")
    .replace(/<a[^>]*href="([^"]+)"[^>]*>.*?<\/a>/gi, "$1")
    .replace(/<span[^>]*>/gi, "")
    .replace(/<\/span>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\r\n/g, "\n");
}

/**
 * Parse Atom XML (simplified version for Deno)
 */
function parseAtomXml(xml: string): RawPost[] {
  const posts: RawPost[] = [];

  // Simple XML parsing using regex (not ideal but works for basic Atom feeds)
  const entryPattern = /<entry>(.*?)<\/entry>/gs;
  const entries = xml.match(entryPattern) || [];

  for (const entry of entries) {
    const idMatch = entry.match(/<id>(.*?)<\/id>/);
    const titleMatch = entry.match(/<title>(.*?)<\/title>/);
    const linkMatch = entry.match(/<link[^>]*href="([^"]*)"[^>]*>/);
    const authorMatch = entry.match(/<author>.*?<name>(.*?)<\/name>.*?<\/author>/s);
    // PTT uses <content>, not <summary>
    const contentMatch = entry.match(/<content[^>]*>(.*?)<\/content>/s);
    const publishedMatch = entry.match(/<published>(.*?)<\/published>/);

    if (!idMatch || !titleMatch || !linkMatch) {
      continue;
    }

    const url = linkMatch[1];
    const postId = idMatch[1].split("/").pop() || idMatch[1];
    const title = decodeHtmlEntities(titleMatch[1]);
    const author = authorMatch ? authorMatch[1] : null;
    const content = contentMatch ? normalizeAtomContent(contentMatch[1]) : "";
    const postTime = publishedMatch ? publishedMatch[1] : null;

    posts.push({
      url,
      post_id: postId,
      title,
      author,
      content,
      post_time: postTime,
    });
  }

  return posts;
}

/**
 * Check if URL already exists in database
 */
async function checkExistingUrl(url: string, supabase: any): Promise<boolean> {
  const { data, error } = await supabase
    .from("listings")
    .select("post_url")
    .eq("post_url", url)
    .limit(1);

  if (error) {
    console.error(`Error checking existing URL: ${error.message}`);
    return false;
  }

  return data && data.length > 0;
}

function splitHeaderAndBody(content: string): {
  header: Record<string, string>;
  bodyLines: string[];
} {
  const lines = content.split(/\n/);
  const header: Record<string, string> = {};
  let idx = 0;

  while (idx < lines.length) {
    const key = lines[idx].trim();
    if (HEADER_KEYS.has(key) && idx + 1 < lines.length) {
      header[key] = lines[idx + 1].trim();
      idx += 2;
      continue;
    }
    break;
  }

  const bodyLines = lines.slice(idx).map((line) => line.replace(/\s+$/g, ""));
  return { header, bodyLines };
}

function isMultiItemListing(bodyLines: string[]): boolean {
  let numericItems = 0;
  for (const line of bodyLines) {
    const stripped = line.trim();
    if (!stripped) {
      continue;
    }
    if (/^\d+\s*[\.|．]/.test(stripped)) {
      numericItems += 1;
      if (numericItems >= 2) {
        return true;
      }
    }
    const lower = stripped.toLowerCase();
    if (/\b1\.\s/.test(lower) && /\b2\.\s/.test(lower)) {
      return true;
    }
  }
  return false;
}

function stripMetaLines(bodyLines: string[]): string[] {
  const cleaned: string[] = [];
  for (const line of bodyLines) {
    const stripped = line.trim();
    if (stripped === "") {
      cleaned.push("");
      continue;
    }
    if (SIGNATURE_MARKERS.has(stripped) || stripped.startsWith("Sent from")) {
      break;
    }
    if (stripped.startsWith("※ ")) {
      break;
    }
    if (PUSH_PREFIXES.some((prefix) => stripped.startsWith(prefix))) {
      continue;
    }
    cleaned.push(stripped);
  }
  return cleaned;
}

function extractImageUrls(lines: string[]): string[] {
  const urls: string[] = [];
  for (const line of lines) {
    const matches = line.match(/https?:\/\/\S+/g);
    if (matches) {
      urls.push(...matches);
    }
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const url of urls) {
    if (!seen.has(url)) {
      seen.add(url);
      unique.push(url);
    }
  }
  return unique;
}

function normalisePriceToken(token: string): number | null {
  let valueToken = token.replace(/,/g, "").trim().toLowerCase();

  // Remove common currency symbols and prefixes
  valueToken = valueToken.replace(/^[\$\$NT]+/i, "").trim();

  let multiplier = 1;
  if (valueToken.endsWith("k")) {
    multiplier = 1000;
    valueToken = valueToken.slice(0, -1);
  } else if (valueToken.endsWith("萬")) {
    multiplier = 10000;
    valueToken = valueToken.slice(0, -1);
  } else if (valueToken.endsWith("千")) {
    multiplier = 1000;
    valueToken = valueToken.slice(0, -1);
  } else if (valueToken.endsWith("百")) {
    multiplier = 100;
    valueToken = valueToken.slice(0, -1);
  }

  const parsed = Number(valueToken);
  if (Number.isNaN(parsed)) {
    return null;
  }
  const price = Math.round(parsed * multiplier);
  return price > 0 ? price : null;
}

function extractPriceCandidates(lines: string[]): number[] {
  const candidates: number[] = [];
  const seen = new Set<number>();

  const addCandidate = (value: number | null) => {
    if (value === null || value <= 50 || seen.has(value)) {
      return;
    }
    seen.add(value);
    candidates.push(value);
  };

  let inSaleBlock = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const stripped = line.trim();
    const lower = stripped.toLowerCase();

    if (!inSaleBlock) {
      if (PRICE_KEYWORDS.some((keyword) => lower.includes(keyword))) {
        inSaleBlock = true;
      } else {
        continue;
      }
    } else {
      if (lower.startsWith("[") && !lower.includes("售價")) {
        break;
      }
      if (lower.startsWith("交易") || lower.startsWith("[交易")) {
        break;
      }
      if (lower.startsWith("聯絡") || lower.startsWith("連絡") || lower.startsWith("[聯絡")) {
        break;
      }
      if (lower.startsWith("商品照") || lower.startsWith("[商品")) {
        break;
      }
    }

    const inlineHeaderMatch = stripped.match(/^\[?(售價|交易價格|價格)\]?\s*[:：]?\s*(.+)$/i);
    if (inlineHeaderMatch) {
      const valuePart = inlineHeaderMatch[2].trim();
      const normalizedValuePart = valuePart.replace(/^[^\d]*(\d.*)$/, "$1").trim();
      if (normalizedValuePart) {
        addCandidate(normalisePriceToken(normalizedValuePart));
      }
      const altMatchInline = normalizedValuePart.match(ALT_PRICE_PATTERN);
      if (altMatchInline) {
        addCandidate(normalisePriceToken(`${altMatchInline[1]}${altMatchInline[2]}`));
      }
      GENERIC_NUMBER.lastIndex = 0;
      let inlineGeneric: RegExpExecArray | null;
      while ((inlineGeneric = GENERIC_NUMBER.exec(normalizedValuePart)) !== null) {
        addCandidate(Number(inlineGeneric[1].replace(/,/g, "")));
      }
      continue;
    }

    PRICE_PATTERN.lastIndex = 0;
    const priceMatch = PRICE_PATTERN.exec(line);
    if (priceMatch) {
      addCandidate(normalisePriceToken(priceMatch[1]));
      continue;
    }

    if (SALE_KEYWORDS.some((keyword) => line.includes(keyword))) {
      const altMatch = line.match(ALT_PRICE_PATTERN);
      if (altMatch) {
        addCandidate(normalisePriceToken(`${altMatch[1]}${altMatch[2]}`));
      }
      GENERIC_NUMBER.lastIndex = 0;
      let genericMatch: RegExpExecArray | null;
      while ((genericMatch = GENERIC_NUMBER.exec(line)) !== null) {
        addCandidate(Number(genericMatch[1].replace(/,/g, "")));
      }
      continue;
    }

    if (SALE_HEADERS.has(stripped) && idx + 1 < lines.length) {
      const nextLine = lines[idx + 1].trim();
      const price = normalisePriceToken(nextLine);
      if (price) {
        addCandidate(price);
        continue;
      }
      const altMatch = nextLine.match(ALT_PRICE_PATTERN);
      if (altMatch) {
        addCandidate(normalisePriceToken(`${altMatch[1]}${altMatch[2]}`));
      }
    }

    if (inSaleBlock && /^\d+$/.test(stripped)) {
      addCandidate(Number(stripped));
    }

    if (inSaleBlock && /^[0-9][0-9,]*\s*(元|塊|$)/.test(stripped)) {
      const numberMatch = stripped.match(/^[0-9][0-9,]*/);
      if (numberMatch) {
        addCandidate(Number(numberMatch[0].replace(/,/g, "")));
      }
    }
  }

  return candidates;
}

function detectIntent(title: string): string | null {
  for (const keyword of Object.keys(INTENT_MAP)) {
    if (title.includes(keyword)) {
      return INTENT_MAP[keyword];
    }
  }
  return null;
}

function detectCategory(title: string): string | null {
  const lower = title.toLowerCase();
  for (const [keyword, category] of Object.entries(CATEGORY_HINTS)) {
    if (lower.includes(keyword)) {
      return category;
    }
  }
  return null;
}

function normaliseTimestamp(rawHeader: Record<string, string>): string | null {
  const rawTime = rawHeader["時間"];
  if (!rawTime) {
    return null;
  }
  const normalised = rawTime.replace(/ {2,}/g, " ").trim();
  const parsed = new Date(`${normalised} GMT+0800`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

function cleanListing(entry: {
  url: string;
  post_id: string;
  title: string;
  author: string | null;
  content: string;
}): CleanListing {
  const { header, bodyLines } = splitHeaderAndBody(entry.content);
  const cleanedBodyLines = stripMetaLines(bodyLines);
  const author = entry.author ?? header["作者"] ?? null;

  if (isMultiItemListing(cleanedBodyLines)) {
    return {
      post_url: entry.url,
      post_id: entry.post_id,
      title: entry.title,
      author,
      post_time_iso: normaliseTimestamp(header),
      raw_header: header,
      clean_body: "",
      image_urls: [],
      post_intent_hint: detectIntent(entry.title),
      category_hint: detectCategory(entry.title),
      price_candidates: [],
      price_twd: null,
    };
  }

  const imageUrls = extractImageUrls(cleanedBodyLines);
  const bodyWithoutUrls = cleanedBodyLines.filter((line) => !line.includes("http"));
  const cleanBody = bodyWithoutUrls.filter((line) => line).join("\n");
  const priceCandidates = extractPriceCandidates(cleanedBodyLines);
  const primaryPrice = priceCandidates.length > 0 ? priceCandidates[0] : null;

  return {
    post_url: entry.url,
    post_id: entry.post_id,
    title: entry.title,
    author,
    post_time_iso: normaliseTimestamp(header),
    raw_header: header,
    clean_body: cleanBody,
    image_urls: imageUrls,
    post_intent_hint: detectIntent(entry.title),
    category_hint: detectCategory(entry.title),
    price_candidates: priceCandidates,
    price_twd: primaryPrice,
  };
}

function parseCapacityFromText(text: string): number | null {
  const pattern = /(\d+(?:\.\d+)?)\s*(tb|t|gb|g)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    let value = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (unit === "tb" || unit === "t") {
      value *= 1024;
    }
    if (value < 8) {
      continue;
    }
    return Math.round(value);
  }
  return null;
}

/**
 * Canonicalize text for matching
 */
function canonicalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^\w\d]/g, '');
}

function adjustConfidenceForNormalizedKey(
  base: number,
  category: string | null,
  normalizedKey: string | null,
  specs: { capacity: number | null; chip: string | null; ramGb: number | null; ssdGb: number | null; year: number | null }
): number {
  if (!normalizedKey || !category) {
    return base;
  }

  let boosted = base;

  if (category === "mac") {
    const hasFullSpecs = Boolean(specs.chip && specs.ramGb && specs.ssdGb && specs.year);
    if (hasFullSpecs) {
      boosted = Math.max(boosted, 0.82);
    }
  } else {
    // Non-Mac products only need a strong normalized key + capacity to qualify (Requirement 6.1)
    if (specs.capacity || category !== "iphone") {
      boosted = Math.max(boosted, 0.72);
    }
  }

  return Math.min(boosted, 0.95);
}

function shouldIncludeInStats(category: string | null, confidence: number, normalizedKey: string | null): boolean {
  if (!category || !normalizedKey) {
    return false;
  }

  const threshold = category === "mac" ? 0.8 : 0.7;
  return confidence >= threshold;
}

function normalizeModelName(model: string | null, category: string | null): string | null {
  if (!model) {
    return null;
  }

  const normalizedInput = canonicalize(model);
  if (!normalizedInput) {
    return model.trim();
  }

  const categoryKeys: Array<string> = [];
  if (category) {
    const mapped = getCategoryKey(category);
    if (mapped) {
      categoryKeys.push(mapped);
    }
  }

  if (!categoryKeys.length) {
    for (const key of Object.keys(catalog)) {
      categoryKeys.push(key);
    }
  }

  for (const key of categoryKeys) {
    const products = (catalog as Record<string, Array<{ product: string }>>)[key];
    if (!products) {
      continue;
    }
    for (const product of products) {
      if (canonicalize(product.product) === normalizedInput) {
        return product.product;
      }
    }
  }

  return model.trim();
}

/**
 * Extract iPhone/iPad model from title and content using catalog
 */
function extractModel(title: string, body: string, category: string): string | null {
  const text = `${title} ${body}`;
  const textNorm = canonicalize(text);

  const categoryKey = getCategoryKey(category);
  if (!categoryKey || !catalog[categoryKey]) {
    return null;
  }

  const products = catalog[categoryKey] as any[];

  // Try exact match first
  for (const product of products) {
    const productNorm = canonicalize(product.product);
    if (textNorm.includes(productNorm)) {
      return product.product;
    }
  }

  // Try fuzzy matching for iPhone
  if (category === "iphone") {
    for (const product of products) {
      const modelMatch = product.product.match(/iPhone\s+(\d+|SE|XR|XS|X)\s*(Pro\s*Max|Pro|Plus|mini)?/i);
      if (modelMatch) {
        const pattern = new RegExp(
          `iphone\\s*${modelMatch[1]}\\s*${modelMatch[2] || ''}`.replace(/\s+/g, '\\s*'),
          'i'
        );
        if (pattern.test(text)) {
          return product.product;
        }
      }
    }
  }

  // Try fuzzy matching for iPad
  if (category === "ipad") {
    for (const product of products) {
      const modelMatch = product.product.match(/iPad\s*(Pro|Air|mini)?\s*(\d+(?:\.\d+)?)?/i);
      if (modelMatch) {
        const baseName = modelMatch[1] || '';
        const size = modelMatch[2] || '';
        const pattern = new RegExp(
          `ipad\\s*${baseName}\\s*${size}`.replace(/\s+/g, '\\s*'),
          'i'
        );
        if (pattern.test(text)) {
          return product.product;
        }
      }
    }
  }

  return null;
}

/**
 * Get catalog key from category
 */
function getCategoryKey(category: string): string | null {
  const map: Record<string, string> = {
    iphone: 'iPhone',
    ipad: 'iPad',
    mac: 'MacBook',
    watch: 'AppleWatch',
    airpods: 'AirPods',
  };
  return map[category] || null;
}

/**
 * Extract color from title and content
 */
function extractColor(title: string, body: string): string | null {
  const text = `${title} ${body}`;

  // Chinese color names
  const chineseColors: Record<string, string> = {
    '黑色': 'black',
    '黑': 'black',
    '太空黑': 'space black',
    '午夜': 'midnight',
    '白色': 'white',
    '白': 'white',
    '星光': 'starlight',
    '銀色': 'silver',
    '銀': 'silver',
    '金色': 'gold',
    '金': 'gold',
    '玫瑰金': 'rose gold',
    '藍色': 'blue',
    '藍': 'blue',
    '天藍': 'sky blue',
    '天峰藍': 'sierra blue',
    '太平洋藍': 'pacific blue',
    '綠色': 'green',
    '綠': 'green',
    '松嶺青': 'alpine green',
    '紫色': 'purple',
    '紫': 'purple',
    '深紫': 'deep purple',
    '紅色': 'red',
    '紅': 'red',
    '粉紅': 'pink',
    '粉': 'pink',
    '黃色': 'yellow',
    '黃': 'yellow',
    '橘色': 'orange',
    '橘': 'orange',
    '灰色': 'gray',
    '灰': 'gray',
    '太空灰': 'space gray',
    '鈦': 'titanium',
    '鈦金屬': 'titanium',
    '原色鈦金屬': 'natural titanium',
    '藍色鈦金屬': 'blue titanium',
    '白色鈦金屬': 'white titanium',
    '黑色鈦金屬': 'black titanium'
  };

  // Try Chinese colors first
  for (const [chinese, english] of Object.entries(chineseColors)) {
    if (text.includes(chinese)) {
      return chinese;
    }
  }

  // Try English colors
  const englishPattern = /(black|white|silver|gold|blue|green|purple|red|pink|yellow|orange|gray|grey|titanium|midnight|starlight)/i;
  const match = text.match(englishPattern);
  if (match) {
    return match[1].toLowerCase();
  }

  return null;
}

/**
 * Determine color family from raw color
 */
function determineColorFamily(colorRaw: string | null): string | null {
  if (!colorRaw) return null;

  const lower = colorRaw.toLowerCase();

  if (lower.includes('黑') || lower.includes('black') || lower.includes('midnight')) return 'black';
  if (lower.includes('白') || lower.includes('white') || lower.includes('starlight')) return 'white';
  if (lower.includes('銀') || lower.includes('silver')) return 'silver';
  if (lower.includes('金') || lower.includes('gold')) return 'gold';
  if (lower.includes('藍') || lower.includes('blue')) return 'blue';
  if (lower.includes('綠') || lower.includes('green')) return 'green';
  if (lower.includes('紫') || lower.includes('purple')) return 'purple';
  if (lower.includes('紅') || lower.includes('red')) return 'red';
  if (lower.includes('粉') || lower.includes('pink')) return 'pink';
  if (lower.includes('黃') || lower.includes('yellow')) return 'yellow';
  if (lower.includes('橘') || lower.includes('orange')) return 'orange';
  if (lower.includes('灰') || lower.includes('gray') || lower.includes('grey')) return 'gray';
  if (lower.includes('鈦') || lower.includes('titanium')) return 'titanium';

  return 'other';
}

/**
 * Extract trade type from title and content
 */
function extractTradeType(title: string, body: string): string | null {
  const text = `${title} ${body}`.toLowerCase();

  // Keywords for face-to-face
  const faceToFaceKeywords = ['面交', '面交地點', '當面'];

  // Keywords for shipping
  const shippingKeywords = ['郵寄', '宅配', '寄送', '運費', '超商取貨', '7-11', '全家', '萊爾富', '店到店'];

  const hasFaceToFace = faceToFaceKeywords.some(keyword => text.includes(keyword));
  const hasShipping = shippingKeywords.some(keyword => text.includes(keyword));

  if (hasFaceToFace && hasShipping) {
    return 'both';
  } else if (hasFaceToFace) {
    return 'face_to_face';
  } else if (hasShipping) {
    return 'shipping';
  }

  // Check for explicit trade method headers
  if (text.includes('[交易方式]') || text.includes('交易方式')) {
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('交易方式') || line.includes('[交易方式]')) {
        // Check next few lines for keywords
        const contextLines = lines.slice(i, i + 3).join(' ');
        const contextHasFace = faceToFaceKeywords.some(k => contextLines.includes(k));
        const contextHasShip = shippingKeywords.some(k => contextLines.includes(k));

        if (contextHasFace && contextHasShip) return 'both';
        if (contextHasFace) return 'face_to_face';
        if (contextHasShip) return 'shipping';
      }
    }
  }

  return null;
}

/**
 * Build normalized key for grouping
 */
function buildNormalizedKey(
  category: string | null,
  model: string | null,
  capacity: number | null,
  chip: string | null,
  ramGb: number | null,
  ssdGb: number | null,
  year: number | null
): string | null {
  if (!category) return null;

  if (category === "iphone" && model && capacity) {
    return `iphone::${model}::${capacity}`;
  }

  if ((category === "ipad" || category === "watch" || category === "airpods") && model) {
    return `${category}::${model}`;
  }

  if (category === "mac" && model && chip && ramGb && ssdGb && year) {
    return `mac::${model}::${chip}::${ramGb}::${ssdGb}::${year}`;
  }

  // Fallback for incomplete data
  if (capacity) {
    return `${category}::${capacity}`;
  }

  return null;
}

async function processPost(post: RawPost, geminiApiKey: string | null, openaiApiKey: string | null): Promise<ListingRow | null> {
  // First, do quick checks with Atom feed content
  let cleaned = cleanListing({
    url: post.url,
    post_id: post.post_id,
    title: post.title,
    author: post.author,
    content: post.content,
  });

  const intent = cleaned.post_intent_hint;
  if (!intent) {
    return null;
  }

  const category = cleaned.category_hint;
  if (!category) {
    return null;
  }

  // Always fetch full HTML content for better parsing
  console.log(`Fetching full HTML content for: ${post.url}`);
  const fullContent = await fetchFullPostContent(post.url);

  if (fullContent) {
    // Re-parse with full content
    cleaned = cleanListing({
      url: post.url,
      post_id: post.post_id,
      title: post.title,
      author: post.author,
      content: fullContent,
    });
    console.log(`✓ Full HTML content fetched (${fullContent.length} chars)`);
  } else {
    console.log(`⚠ Failed to fetch full HTML, using Atom feed content`);
  }

  const combinedText = `${cleaned.title} ${cleaned.clean_body}`;

  // AI-FIRST APPROACH: Try AI parsing if Gemini API key is available
  let aiResult: GeminiParseResult | null = null;
  const BASE_DELAY = 4000; // Rate limit delay between API calls

  if (geminiApiKey) {
    try {
      console.log(`→ Attempting AI parsing for: ${post.url}`);

      // Try Gemini - let outer catch handle failures directly for OpenAI fallback
      aiResult = await parseWithGemini(
        cleaned.title,
        cleaned.clean_body,
        geminiApiKey,
        catalog
      );

      // Always delay 4 seconds after successful API call
      console.log(`⏱️  Rate limiting: waiting ${BASE_DELAY/1000}s before next request`);
      await new Promise(resolve => setTimeout(resolve, BASE_DELAY));

      // If Gemini has low confidence, try OpenAI fallback
      if (aiResult && aiResult.confidence < 0.5) {
        console.log(`⚠️ Gemini low confidence (${aiResult.confidence}), trying OpenAI fallback...`);

        if (openaiApiKey) {
          try {
            aiResult = await parseWithOpenAI(
              cleaned.title,
              cleaned.clean_body,
              openaiApiKey,
              catalog
            );

            // Rate limit OpenAI calls too
            console.log(`⏱️  Rate limiting: waiting ${BASE_DELAY/1000}s before next request`);
            await new Promise(resolve => setTimeout(resolve, BASE_DELAY));

            // Check OpenAI result
            if (aiResult && aiResult.confidence < 0.5) {
              console.log(`✗ OpenAI also low confidence (${aiResult.confidence}), skipping: ${post.url}`);
              return null;
            }

            if (aiResult && aiResult.confidence >= 0.6) {
              console.log(`✓ OpenAI fallback successful (confidence: ${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
            } else if (aiResult) {
              console.log(`⚠️ OpenAI confidence borderline (${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
            }
          } catch (openaiError) {
            console.error(`✗ OpenAI fallback also failed for ${post.url}:`, openaiError);
            console.log(`→ Skipping post (both AI models failed)`);
            return null;
          }
        } else {
          console.log(`→ No OpenAI key available, skipping post (Gemini confidence too low)`);
          return null;
        }
      } else if (aiResult && aiResult.confidence >= 0.6) {
        console.log(`✓ Gemini parsing successful (confidence: ${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
      } else if (aiResult) {
        console.log(`⚠️ Gemini confidence borderline (${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
      }
    } catch (error) {
      console.error(`✗ Gemini parsing failed for ${post.url}:`, error);

      // Try OpenAI fallback if available (for ANY Gemini error)
      if (openaiApiKey) {
        try {
          console.log(`→ Gemini failed, trying OpenAI fallback...`);
          aiResult = await parseWithOpenAI(
            cleaned.title,
            cleaned.clean_body,
            openaiApiKey,
            catalog
          );

          // Rate limit OpenAI calls too
          console.log(`⏱️  Rate limiting: waiting ${BASE_DELAY/1000}s before next request`);
          await new Promise(resolve => setTimeout(resolve, BASE_DELAY));

          // Log OpenAI success with details
          if (aiResult && aiResult.confidence < 0.5) {
            console.log(`✗ OpenAI low confidence (${aiResult.confidence}), skipping: ${post.url}`);
            return null;
          }

          if (aiResult && aiResult.confidence >= 0.6) {
            console.log(`✓ OpenAI fallback successful (confidence: ${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
          } else if (aiResult) {
            console.log(`⚠️ OpenAI confidence borderline (${aiResult.confidence}, price: ${aiResult.price_twd}, model: ${aiResult.model})`);
          }
        } catch (openaiError) {
          console.error(`✗ OpenAI fallback also failed for ${post.url}:`, openaiError);
          console.log(`→ Skipping post (no AI parsing available)`);
          return null;
        }
      } else {
        console.log(`→ No OpenAI key available, skipping post`);
        return null;
      }
    }
  } else {
    console.log(`⚠ No Gemini/OpenAI API key - skipping post ${post.url}`);
    return null;
  }

  // AI-ONLY: Only use AI results, skip posts if AI confidence too low
  if (!aiResult || aiResult.confidence < 0.6) {
    console.log(`✗ AI confidence too low (${aiResult?.confidence || 0}) or no result - skipping: ${post.url}`);
    return null;
  }

  // Use AI results
  let model = aiResult.model;
  const capacity = aiResult.capacity;
  const colorRaw = aiResult.color_raw;
  const chip = aiResult.chip;
  const ramGb = aiResult.ram_gb;
  const ssdGb = aiResult.ssd_gb;
  const year = aiResult.year;
  const tradeType = aiResult.trade_type;
  const finalPrice = aiResult.price_twd;
  let confidence = aiResult.confidence;

  console.log(`✅ Using AI results - Price: ${finalPrice}, Model: ${model}, Capacity: ${capacity}GB, Confidence: ${confidence}`);

  // Final check: if no price, skip this post
  if (finalPrice === null) {
    console.log(`✗ No price found by AI - skipping: ${post.url}`);
    return null;
  }

  // Normalize model name using catalog
  model = normalizeModelName(model, category);

  // Use AI's normalized color directly (no manual synonym matching)
  const colorSeries = aiResult.color_normalized;
  const colorFamily = determineColorFamily(colorSeries) ?? determineColorFamily(colorRaw);

  console.log(`🎨 Color normalization: raw="${colorRaw}" → series="${colorSeries}" (AI-based)`);

  // Build normalized key
  const normalizedKey = buildNormalizedKey(
    category,
    model,
    capacity,
    chip,
    ramGb,
    ssdGb,
    year
  );

  confidence = adjustConfidenceForNormalizedKey(confidence, category, normalizedKey, {
    capacity,
    chip,
    ramGb,
    ssdGb,
    year
  });

  // Determine if should be included in stats
  const statsIncluded = shouldIncludeInStats(category, confidence, normalizedKey);

  return {
    post_url: cleaned.post_url,
    post_intent: intent,
    category,
    model,
    capacity,
    color_raw: colorRaw,
    color_series: colorSeries,  // ✅ AI-selected from catalog
    color_family: colorFamily,  // ✅ Determined from AI's normalized color
    price_twd: finalPrice, // Use finalPrice instead of cleaned.price_twd
    trade_type: tradeType,
    post_time: cleaned.post_time_iso ?? post.post_time,
    seller_id: cleaned.author,
    sold_or_acquired: false,
    chip,
    ram_gb: ramGb,
    ssd_gb: ssdGb,
    year,
    normalized_key: normalizedKey,
    stats_included: statsIncluded,
    overall_confidence: confidence,
    raw_title: cleaned.title,
    raw_content: cleaned.clean_body || post.content,
  };
}

/**
 * Log execution to database
 */
async function logExecution(
  supabase: any,
  executionId: string,
  status: string,
  result: ScrapeResult,
  startedAt: Date,
  error?: Error
): Promise<void> {
  const logEntry = {
    id: executionId,
    function_name: "scrape-ptt",
    status: status,
    started_at: startedAt.toISOString(),
    completed_at: new Date().toISOString(),
    posts_processed: result.postsProcessed,
    posts_inserted: result.postsInserted,
    posts_failed: result.postsFailed,
    stopped_early: result.stoppedEarly,
    error_message: error ? error.message : (result.errors.length > 0 ? result.errors[0] : null),
    error_details: result.errors.length > 0 ? result.errors : null,
  };

  const { error: logError } = await supabase
    .from("scrape_execution_log")
    .upsert(logEntry);

  if (logError) {
    console.error("Failed to log execution:", logError);
  }
}

/**
 * Acquire PostgreSQL advisory lock
 * Returns true if lock acquired, false otherwise
 */
async function acquireScraperLock(supabase: any): Promise<boolean> {
  const SCRAPER_LOCK_ID = 123456789; // Unique ID for scraper lock

  try {
    const { data, error } = await supabase.rpc("acquire_scraper_lock", {
      lock_key: SCRAPER_LOCK_ID,
    });

    if (error) {
      console.error('Error acquiring lock:', error);
      return false;
    }

    return data === true;
  } catch (error) {
    console.error('Exception acquiring lock:', error);
    return false;
  }
}

/**
 * Release PostgreSQL advisory lock
 */
async function releaseScraperLock(supabase: any): Promise<void> {
  const SCRAPER_LOCK_ID = 123456789;

  try {
    await supabase.rpc("release_scraper_lock", {
      lock_key: SCRAPER_LOCK_ID,
    });
    console.log("✓ Released scraper lock");
  } catch (error) {
    console.error('Error releasing lock:', error);
  }
}

/**
 * Main scraper function
 */
async function scrapePtt(): Promise<ScrapeResult> {
  const result: ScrapeResult = {
    success: false,
    postsProcessed: 0,
    postsInserted: 0,
    postsFailed: 0,
    stoppedEarly: false,
    errors: [],
  };

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const geminiApiKey = Deno.env.get("GEMINI_API_KEY") || null;
  const openaiApiKey = Deno.env.get("OPENAI_API_KEY") || null;

  if (!supabaseUrl || !supabaseKey) {
    result.errors.push("Missing Supabase credentials");
    return result;
  }

  if (!geminiApiKey) {
    console.warn("⚠️  GEMINI_API_KEY not set - will use rule-based parsing only");
  }

  if (!openaiApiKey) {
    console.warn("⚠️  OPENAI_API_KEY not set - OpenAI fallback unavailable");
  } else {
    console.log("✓ OpenAI fallback available (GPT-4o-mini)");
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Try to acquire lock - prevent concurrent scraper executions
  const lockAcquired = await acquireScraperLock(supabase);
  if (!lockAcquired) {
    console.log('⚠️  Another scraper is already running, skipping this execution');
    result.errors.push('Another scraper instance is already running');
    return result;
  }

  console.log('✓ Acquired scraper lock');

  const executionId = crypto.randomUUID();
  const startedAt = new Date();

  try {
    // Log start of execution
    await supabase.from("scrape_execution_log").insert({
      id: executionId,
      function_name: "scrape-ptt",
      status: "running",
      started_at: startedAt.toISOString(),
    });

    // Fetch up to 5 pages
    // Stop early if we encounter posts that are too old (already in DB for sure)
    const STOP_AFTER_HOURS = 24; // Stop if we see posts older than 24 hours
    let oldPostCount = 0;
    const MAX_OLD_POSTS = 5; // Stop after seeing 5 old posts (reduced to save API quota)
    const now = new Date();

  for (let page = 0; page < 5; page++) {
    console.log(`Fetching page ${page}...`);

    const xml = await fetchAtomFeed(page);
    if (!xml) {
      result.errors.push(`Failed to fetch page ${page}`);
      continue;
    }

    const posts = parseAtomXml(xml);
    console.log(`Found ${posts.length} posts on page ${page}`);

    for (const post of posts) {
      result.postsProcessed++;

      // Check post age
      const postTime = post.post_time ? new Date(post.post_time) : null;
      const hoursSincePost = postTime ? (now.getTime() - postTime.getTime()) / (1000 * 60 * 60) : 0;

      // Check if already exists
      const exists = await checkExistingUrl(post.url, supabase);
      if (exists) {
        console.log(`Post already exists: ${post.url} (${hoursSincePost.toFixed(1)}h ago)`);
        oldPostCount++;

        // Stop if we've seen many old posts
        if (oldPostCount >= MAX_OLD_POSTS) {
          console.log(`Reached ${MAX_OLD_POSTS} existing posts, stopping early`);
          result.stoppedEarly = true;
          result.success = true;

          // Log successful completion
          await logExecution(supabase, executionId, "success", result, startedAt);

          return result;
        }
        continue; // Skip this post but continue processing others
      }

      // Reset counter when we find a new post (even if it fails to process)
      // This ensures we keep looking for new posts even if some are invalid
      oldPostCount = 0;
      console.log(`New post found: ${post.url}`);

      // Process post (now async with Gemini/OpenAI)
      const listing = await processPost(post, geminiApiKey, openaiApiKey);
      if (!listing) {
        console.log(`Post filtered out (no price/intent/category): ${post.url}`);
        result.postsFailed++;
        continue;
      }

      // Insert to database
      const { error } = await supabase
        .from("listings")
        .insert(listing);

      if (error) {
        console.error(`Failed to insert listing: ${error.message}`);
        result.postsFailed++;
        result.errors.push(`Insert failed for ${post.url}: ${error.message}`);
      } else {
        console.log(`✓ Successfully inserted: ${post.url}`);
        result.postsInserted++;
      }

      // Note: Rate limiting is now handled inside processPost() after each Gemini API call
    }
  }

    result.success = true;

    // Determine final status
    const finalStatus = result.postsFailed > 0 ? "partial" : "success";

    // Log completion
    await logExecution(supabase, executionId, finalStatus, result, startedAt);

    return result;
  } finally {
    // Always release lock, even if scraper throws an error
    await releaseScraperLock(supabase);
  }
}

/**
 * HTTP handler
 */
Deno.serve(async (req) => {
  // Only allow POST or GET
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  }

  console.log("Starting PTT scrape...");

  try {
    const result = await scrapePtt();

    return new Response(
      JSON.stringify(result),
      {
        status: 200,
        headers: { "Content-Type": "application/json" }
      }
    );
  } catch (error) {
    console.error("Scrape failed:", error);

    // Try to log the failure
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && supabaseKey) {
        const supabase = createClient(supabaseUrl, supabaseKey);
        const executionId = crypto.randomUUID();
        const startedAt = new Date();

        await logExecution(
          supabase,
          executionId,
          "failed",
          {
            success: false,
            postsProcessed: 0,
            postsInserted: 0,
            postsFailed: 0,
            stoppedEarly: false,
            errors: [error instanceof Error ? error.message : "Unknown error"],
          },
          startedAt,
          error instanceof Error ? error : new Error("Unknown error")
        );
      }
    } catch (logError) {
      console.error("Failed to log error:", logError);
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
});

/* To invoke locally:

  1. Run `supabase start`
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/scrape-ptt' \
    --header 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0' \
    --header 'Content-Type: application/json'

*/
