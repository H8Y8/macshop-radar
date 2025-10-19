/**
 * Formats a normalized_key into a human-readable product name
 *
 * Examples:
 * - "iphone::iPhone 15 Pro::256" -> "iPhone 15 Pro 256GB"
 * - "ipad::iPad Pro 12.9-inch (6th generation)" -> "iPad Pro 12.9-inch (6th generation)"
 * - "mac::MacBook Pro 14-inch::M2 Pro::16::512::2023" -> "MacBook Pro 14-inch M2 Pro 16GB/512GB (2023)"
 */
export function formatNormalizedKey(key: string | null | undefined): string {
  if (!key) {
    return "";
  }

  // Extract meaningful parts from normalized_key
  const parts = key.split("::");

  if (parts.length === 1) {
    return key;
  }

  const [category, model, ...rest] = parts;

  // iPhone format: iphone::model::capacity
  if (category === "iphone" && rest.length > 0) {
    return `${model} ${rest[0]}GB`;
  }

  // Mac format: mac::model::chip::ram::ssd::year
  if (category === "mac" && rest.length >= 3) {
    const [chip, ram, ssd, year] = rest;
    return `${model} ${chip} ${ram}GB/${ssd}GB (${year})`;
  }

  // iPad, Watch, AirPods format: category::model
  return model || key;
}

/**
 * Extracts the model name from a normalized_key
 *
 * Examples:
 * - "iphone::iPhone 15 Pro::256" -> "iPhone 15 Pro"
 * - "ipad::iPad Pro 12.9-inch (6th generation)" -> "iPad Pro 12.9-inch (6th generation)"
 * - "mac::MacBook Pro 14-inch::M2 Pro::16::512::2023" -> "MacBook Pro 14-inch"
 */
export function extractModelFromKey(key: string | null | undefined): string {
  if (!key) {
    return "";
  }

  const parts = key.split("::");

  if (parts.length === 1) {
    return key;
  }

  const [, model] = parts;
  return model || key;
}

/**
 * Extracts the category from a normalized_key
 *
 * Examples:
 * - "iphone::iPhone 15 Pro::256" -> "iphone"
 * - "mac::MacBook Pro 14-inch::M2 Pro::16::512::2023" -> "mac"
 */
export function extractCategoryFromKey(key: string | null | undefined): string {
  if (!key) {
    return "";
  }

  const parts = key.split("::");
  return parts[0] || "";
}

/**
 * Formats a model name for display (removes redundant category info)
 *
 * Examples:
 * - "iPhone 15 Pro" -> "iPhone 15 Pro"
 * - "MacBook Pro 14-inch" -> "MacBook Pro 14-inch"
 */
export function formatModelName(model: string, category?: string): string {
  // Already clean model names from normalized_key
  return model;
}
