import type { Category } from "./types";

const CANONICAL_REMOVE = /[\s\-_/()（）·•、]+/g;
const SEGMENT_SPLIT_RE = /[／/、,，;；\n]+/g;

export function canonicalize(text: string): string {
  return text.normalize("NFKC").replace(CANONICAL_REMOVE, "").toLowerCase();
}

export function extractCandidateSegments(text: string): string[] {
  const segments = [text];
  const parts = text.split(SEGMENT_SPLIT_RE);
  for (const part of parts) {
    const value = part.trim();
    if (value) {
      segments.push(value);
    }
  }
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const segment of segments) {
    if (!segment || seen.has(segment)) {
      continue;
    }
    seen.add(segment);
    unique.push(segment);
  }
  return unique;
}

const CATEGORY_HINTS = new Map<string, Category>([
  ["iphone", "iphone"],
  ["ipad", "ipad"],
  ["macbook", "mac"],
  ["mac mini", "mac"],
  ["macmini", "mac"],
  ["imac", "mac"],
  ["mac studio", "mac"],
  ["macstudio", "mac"],
  ["mac pro", "mac"],
  ["macpro", "mac"],
  ["apple watch", "watch"],
  ["watch", "watch"],
  ["ultra", "watch"],
  ["airpods", "airpods"],
  ["airpod", "airpods"]
]);

export function inferCategory(text: string, existingHint?: Category | null): Category | null {
  if (existingHint) {
    return existingHint;
  }
  const lower = text.toLowerCase();
  for (const [keyword, category] of CATEGORY_HINTS.entries()) {
    if (lower.includes(keyword)) {
      return category;
    }
  }
  return null;
}
