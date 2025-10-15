/**
 * Color extraction utilities
 * Extracts color mentions from text
 */

// Common color keywords in Chinese and English
const COLOR_KEYWORDS = [
  // Black family
  "太空黑", "黑色", "黑", "midnight", "午夜", "obsidian", "graphite", "石墨",
  // White family
  "白色", "白", "星光", "starlight", "陶瓷白", "銀白",
  // Silver/Gray
  "銀色", "銀", "silver", "灰色", "灰", "太空灰", "gray", "grey",
  // Gold
  "金色", "金", "gold", "香檳金", "champagne",
  // Rose/Pink
  "玫瑰金", "玫瑰", "粉紅", "粉", "pink", "rose",
  // Blue
  "藍色", "藍", "blue", "天峰藍", "太平洋藍", "pacific", "海軍藍", "navy", "湛藍",
  // Green
  "綠色", "綠", "green", "松嶺青", "alpine", "鼠尾草", "sage",
  // Purple
  "紫色", "紫", "purple", "深紫", "薰衣草", "lavender",
  // Red
  "紅色", "紅", "red", "product",
  // Titanium
  "鈦", "titan", "原色鈦", "黑鈦", "白鈦", "藍鈦",
  // Yellow/Orange
  "黃色", "黃", "yellow", "橘色", "橙", "orange",
];

/**
 * Extract color mention from text
 * Returns the first color keyword found
 */
export function extractColorRaw(text: string): string | null {
  const lower = text.toLowerCase();

  for (const keyword of COLOR_KEYWORDS) {
    const kwLower = keyword.toLowerCase();
    const index = lower.indexOf(kwLower);

    if (index !== -1) {
      // Extract the original case version
      return text.substring(index, index + keyword.length);
    }
  }

  return null;
}

/**
 * Extract all color mentions from text
 * Useful for finding multiple color options
 */
export function extractAllColors(text: string): string[] {
  const found: string[] = [];
  const lower = text.toLowerCase();

  for (const keyword of COLOR_KEYWORDS) {
    const kwLower = keyword.toLowerCase();
    if (lower.includes(kwLower)) {
      found.push(keyword);
    }
  }

  // Remove duplicates
  return Array.from(new Set(found));
}

/**
 * Extract color from a specific section
 * Looks for patterns like "顏色: 黑色", "[顏色] 太空灰"
 */
export function extractColorFromSection(lines: string[]): string | null {
  const colorMarkers = ["顏色", "color", "色系", "配色"];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lower = line.toLowerCase();

    // Check if line contains color marker
    const hasMarker = colorMarkers.some((marker) =>
      lower.includes(marker.toLowerCase())
    );

    if (hasMarker) {
      // Try to extract from same line first
      const color = extractColorRaw(line);
      if (color) {
        return color;
      }

      // Try next line
      if (i + 1 < lines.length) {
        const nextColor = extractColorRaw(lines[i + 1]);
        if (nextColor) {
          return nextColor;
        }
      }
    }
  }

  return null;
}

/**
 * Extract color from title or body
 * Prioritizes structured sections, then falls back to anywhere in text
 */
export function extractColor(title: string, bodyLines: string[]): string | null {
  // Try title first
  const titleColor = extractColorRaw(title);
  if (titleColor) {
    return titleColor;
  }

  // Try structured color section
  const sectionColor = extractColorFromSection(bodyLines);
  if (sectionColor) {
    return sectionColor;
  }

  // Fall back to first mention in body
  for (const line of bodyLines) {
    const color = extractColorRaw(line);
    if (color) {
      return color;
    }
  }

  return null;
}
