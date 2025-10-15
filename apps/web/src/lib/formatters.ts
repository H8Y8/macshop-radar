/**
 * Formats a normalized_key into a human-readable product name
 *
 * Examples:
 * - "iphone::iPhone 15 Pro::256" -> "iPhone 15 Pro 256GB"
 * - "ipad::iPad Pro 12.9-inch (6th generation)" -> "iPad Pro 12.9-inch (6th generation)"
 * - "mac::MacBook Pro 14-inch::M2 Pro::16::512::2023" -> "MacBook Pro 14-inch M2 Pro 16GB/512GB (2023)"
 */
export function formatNormalizedKey(key: string): string {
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
