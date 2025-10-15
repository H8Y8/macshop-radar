/**
 * Content cleaning utilities
 * Strips signatures, push comments, and metadata from PTT posts
 */

const SIGNATURE_MARKERS = new Set(["--", "Sent from"]);
const PUSH_PREFIXES = ["推", "→", "噓"];

/**
 * Split content into header and body
 * PTT posts have structured headers
 */
export function splitHeaderAndBody(
  content: string
): { header: Record<string, string>; bodyLines: string[] } {
  const lines = content.split("\n");
  const header: Record<string, string> = {};
  const headerKeys = new Set(["作者", "看板", "標題", "時間"]);

  let idx = 0;
  while (idx < lines.length) {
    const key = lines[idx].trim();
    if (headerKeys.has(key) && idx + 1 < lines.length) {
      header[key] = lines[idx + 1].trim();
      idx += 2;
      continue;
    }
    // Stop at first non-header
    break;
  }

  const bodyLines = lines.slice(idx).map((line) => line.trimEnd());
  return { header, bodyLines };
}

/**
 * Check if post is a multi-item listing
 * Multi-item listings should be excluded
 */
export function isMultiItemListing(bodyLines: string[]): boolean {
  let numericItems = 0;

  for (const line of bodyLines) {
    const stripped = line.trim();
    if (!stripped) continue;

    // Check for numbered list items: "1. ", "2. ", etc.
    if (/^\d+\s*[.．]/.test(stripped)) {
      numericItems++;
      if (numericItems >= 2) {
        return true;
      }
    }

    // Check for "1." and "2." on same line
    const lower = stripped.toLowerCase();
    if (lower.includes("1.") && lower.includes("2.")) {
      return true;
    }
  }

  return false;
}

/**
 * Strip meta lines from body
 * Removes signatures, push comments, and PTT system messages
 */
export function stripMetaLines(bodyLines: string[]): string[] {
  const cleaned: string[] = [];

  for (const line of bodyLines) {
    const stripped = line.trim();

    // Keep empty lines
    if (stripped === "") {
      cleaned.push("");
      continue;
    }

    // Stop at signature
    if (SIGNATURE_MARKERS.has(stripped) || stripped.startsWith("Sent from")) {
      break;
    }

    // Stop at PTT system messages
    if (stripped.startsWith("※ ")) {
      break;
    }

    // Skip push comments
    if (PUSH_PREFIXES.some((prefix) => stripped.startsWith(prefix))) {
      continue;
    }

    cleaned.push(stripped);
  }

  return cleaned;
}

/**
 * Extract image URLs from lines
 */
export function extractImageUrls(lines: string[]): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const matches = line.matchAll(/https?:\/\/\S+/g);
    for (const match of matches) {
      const url = match[0];
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  }

  return urls;
}

/**
 * Clean post content
 * Returns cleaned body text and extracted metadata
 */
export function cleanContent(content: string): {
  cleanBody: string;
  bodyLines: string[];
  imageUrls: string[];
  isMultiItem: boolean;
} {
  const { bodyLines: rawBodyLines } = splitHeaderAndBody(content);

  const isMultiItem = isMultiItemListing(rawBodyLines);
  if (isMultiItem) {
    return {
      cleanBody: "",
      bodyLines: [],
      imageUrls: [],
      isMultiItem: true,
    };
  }

  const bodyLines = stripMetaLines(rawBodyLines);
  const imageUrls = extractImageUrls(bodyLines);
  const cleanBody = bodyLines.join("\n").trim();

  return {
    cleanBody,
    bodyLines,
    imageUrls,
    isMultiItem: false,
  };
}
