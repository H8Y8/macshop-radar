export function parseCapacityFromText(text: string): number | null {
  if (!text) {
    return null;
  }
  const normalized = text.replace(/[,，]/g, "").toLowerCase();
  const pattern = /(\d+(?:\.\d+)?)\s*(tb|t|gb|g)/g;
  for (const match of normalized.matchAll(pattern)) {
    const value = Number.parseFloat(match[1]);
    if (!Number.isFinite(value)) {
      continue;
    }
    const unit = match[2];
    let gb = value;
    if (unit === "tb" || unit === "t") {
      gb *= 1024;
    }
    if (gb < 8) {
      continue;
    }
    return Math.round(gb);
  }
  return null;
}
