/**
 * Test parseCapacity function
 */

function parseCapacity(value: any): number | null {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const cleaned = value.toLowerCase().trim();
    const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*(tb|t|gb|g)?$/);
    if (match) {
      let num = parseFloat(match[1]);
      const unit = match[2];
      if (unit === 'tb' || unit === 't') {
        num *= 1024;
      }
      return Math.round(num);
    }
    const num = parseFloat(cleaned);
    if (!isNaN(num)) {
      return Math.round(num);
    }
  }
  return null;
}

// Test cases
const testCases = [
  // Number inputs
  { input: 256, expected: 256 },
  { input: 512, expected: 512 },
  { input: 128, expected: 128 },

  // String number inputs
  { input: "256", expected: 256 },
  { input: "512", expected: 512 },
  { input: "128", expected: 128 },

  // String with GB/G
  { input: "256GB", expected: 256 },
  { input: "256gb", expected: 256 },
  { input: "256G", expected: 256 },
  { input: "256g", expected: 256 },
  { input: "512 GB", expected: 512 },
  { input: "128 gb", expected: 128 },

  // String with TB/T
  { input: "1TB", expected: 1024 },
  { input: "1tb", expected: 1024 },
  { input: "1T", expected: 1024 },
  { input: "1t", expected: 1024 },
  { input: "2 TB", expected: 2048 },
  { input: "0.5TB", expected: 512 },

  // Invalid inputs
  { input: null, expected: null },
  { input: undefined, expected: null },
  { input: "", expected: null },
  { input: "N/A", expected: null },
  { input: "unknown", expected: null },
  { input: {}, expected: null },
  { input: [], expected: null },
];

console.log("Testing parseCapacity function:");
console.log("=".repeat(80));

let passed = 0;
let failed = 0;

for (const { input, expected } of testCases) {
  const result = parseCapacity(input);
  const status = result === expected ? "✅ PASS" : "❌ FAIL";

  if (result === expected) {
    passed++;
  } else {
    failed++;
    console.log(`${status}: parseCapacity(${JSON.stringify(input)}) = ${result}, expected ${expected}`);
  }
}

console.log("=".repeat(80));
console.log(`Total: ${testCases.length} tests`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed === 0) {
  console.log("\n✅ All tests passed!");
} else {
  console.log(`\n❌ ${failed} test(s) failed!`);
  Deno.exit(1);
}
