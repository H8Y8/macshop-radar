/**
 * Storage capacity extraction utilities
 * Handles various formats: 256GB, 512G, 1TB, 1T, etc.
 */

// Pattern to match capacity with units
const CAPACITY_PATTERN = /(\d+(?:\.\d+)?)\s*(TB|T|GB|G|tb|gb|g|t)\b/gi;

/**
 * Extract capacity in GB from text
 * Examples:
 *   "256GB" -> 256
 *   "512G" -> 512
 *   "1TB" -> 1024
 *   "1.5T" -> 1536
 *   "2 TB" -> 2048
 */
export function extractCapacityGb(text: string): number | null {
  const matches = text.matchAll(CAPACITY_PATTERN);
  const capacities: number[] = [];

  for (const match of matches) {
    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    if (!Number.isFinite(value) || value <= 0) {
      continue;
    }

    let gb: number;
    if (unit === "tb" || unit === "t") {
      gb = value * 1024;
    } else {
      gb = value;
    }

    // Filter plausible capacities (64GB - 8TB)
    // Exclude small values like "200g" weight
    if (gb >= 64 && gb <= 8192) {
      capacities.push(Math.round(gb));
    }
  }

  if (capacities.length === 0) {
    return null;
  }

  // Return the first plausible capacity
  return capacities[0];
}

/**
 * Extract RAM capacity from text (for Mac)
 * Similar to storage but typically smaller values
 * Examples: "16GB RAM", "32G 記憶體", "8GB 統一記憶體"
 */
export function extractRamGb(text: string): number | null {
  // Look for RAM-specific patterns
  const ramPatterns = [
    /(\d+)\s*(GB|G)\s*(?:RAM|記憶體|統一記憶體)/gi,
    /(?:RAM|記憶體|統一記憶體)\s*[：:]\s*(\d+)\s*(GB|G)/gi,
  ];

  for (const pattern of ramPatterns) {
    const match = text.match(pattern);
    if (match) {
      // Extract number from the match
      const numMatch = match[0].match(/(\d+)/);
      if (numMatch) {
        const value = parseInt(numMatch[1], 10);
        // Filter plausible RAM sizes (4GB - 192GB)
        if (value >= 4 && value <= 192) {
          return value;
        }
      }
    }
  }

  return null;
}

/**
 * Extract SSD capacity from text (for Mac)
 * Examples: "512GB SSD", "1TB 硬碟", "2T PCIe"
 */
export function extractSsdGb(text: string): number | null {
  // Look for SSD-specific patterns
  const ssdPatterns = [
    /(\d+(?:\.\d+)?)\s*(TB|T|GB|G)\s*(?:SSD|硬碟|儲存|PCIe|NVMe)/gi,
    /(?:SSD|硬碟|儲存|PCIe|NVMe)\s*[：:]\s*(\d+(?:\.\d+)?)\s*(TB|T|GB|G)/gi,
  ];

  for (const pattern of ssdPatterns) {
    const matches = text.matchAll(pattern);
    for (const match of matches) {
      const value = parseFloat(match[1]);
      const unit = match[2].toLowerCase();

      if (!Number.isFinite(value) || value <= 0) {
        continue;
      }

      let gb: number;
      if (unit === "tb" || unit === "t") {
        gb = value * 1024;
      } else {
        gb = value;
      }

      // Filter plausible SSD sizes (128GB - 8TB)
      if (gb >= 128 && gb <= 8192) {
        return Math.round(gb);
      }
    }
  }

  // Fallback to generic capacity extraction
  return extractCapacityGb(text);
}

/**
 * Standard Apple device capacities (for validation)
 */
export const STANDARD_CAPACITIES = [
  16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192,
];

/**
 * Normalize to nearest standard capacity
 */
export function normalizeToStandard(gb: number): number {
  let closest = STANDARD_CAPACITIES[0];
  let minDiff = Math.abs(gb - closest);

  for (const std of STANDARD_CAPACITIES) {
    const diff = Math.abs(gb - std);
    if (diff < minDiff) {
      minDiff = diff;
      closest = std;
    }
  }

  // Only normalize if within 10% of standard
  if (minDiff / gb < 0.1) {
    return closest;
  }

  return gb;
}
