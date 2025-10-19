/**
 * Test script for color normalization
 * Run with: deno run --allow-read test-color-normalization.ts
 */

import { normalizeColor, getCatalogColors } from "./color-normalization.ts";
import catalog from "./catalog.json" with { type: "json" };

console.log("=== Testing Color Normalization ===\n");

// Test cases
const testCases = [
  {
    title: "iPhone 15 Pro Max 256GB 藍色鈦金屬",
    category: "iphone",
    model: "iPhone 15 Pro Max",
    rawColor: "藍色鈦金屬",
  },
  {
    title: "iPhone 15 Pro 128GB 黑鈦",
    category: "iphone",
    model: "iPhone 15 Pro",
    rawColor: "黑鈦",
  },
  {
    title: "iPhone 16 Pro 256GB 沙漠色鈦金屬",
    category: "iphone",
    model: "iPhone 16 Pro",
    rawColor: "沙漠色鈦金屬",
  },
  {
    title: "iPhone 15 256GB 藍色",
    category: "iphone",
    model: "iPhone 15",
    rawColor: "藍色",
  },
  {
    title: "iPhone 14 Pro Max 512GB 深紫",
    category: "iphone",
    model: "iPhone 14 Pro Max",
    rawColor: "深紫",
  },
  {
    title: "iPad Pro 12.9-inch (6th generation) 太空灰色",
    category: "ipad",
    model: "iPad Pro 12.9-inch (6th generation)",
    rawColor: "太空灰色",
  },
];

for (const testCase of testCases) {
  console.log(`\n📱 Testing: ${testCase.title}`);
  console.log(`   Category: ${testCase.category}`);
  console.log(`   Model: ${testCase.model}`);
  console.log(`   Raw Color: ${testCase.rawColor}`);

  // Get catalog colors for this product
  const catalogColors = getCatalogColors(catalog, testCase.category, testCase.model);
  console.log(`   Catalog Colors: ${catalogColors ? catalogColors.join(', ') : 'Not found'}`);

  // Normalize color
  const result = normalizeColor(testCase.rawColor, testCase.title, catalogColors);

  console.log(`   ✅ Result:`);
  console.log(`      - Series: ${result.series}`);
  console.log(`      - Family: ${result.family}`);
  console.log(`      - Match Method: ${result.matchMethod}`);
  console.log(`      - Confidence: ${result.confidence}`);
}

console.log("\n\n=== Testing Edge Cases ===\n");

// Edge case: No catalog colors
const noModelResult = normalizeColor("藍色", "iPhone 999 藍色", null);
console.log("📱 No catalog colors:");
console.log(`   Series: ${noModelResult.series}`);
console.log(`   Family: ${noModelResult.family}`);
console.log(`   Match Method: ${noModelResult.matchMethod}`);

// Edge case: Color not in catalog
const unknownColorResult = normalizeColor(
  "神秘黑",
  "iPhone 15 Pro 神秘黑",
  ["黑色鈦金屬", "白色鈦金屬", "藍色鈦金屬", "原色鈦金屬"]
);
console.log("\n📱 Color not exactly in catalog (神秘黑):");
console.log(`   Series: ${unknownColorResult.series}`);
console.log(`   Family: ${unknownColorResult.family}`);
console.log(`   Match Method: ${unknownColorResult.matchMethod}`);

console.log("\n=== Test Complete ===");
