/**
 * Debug capacity parsing issue
 * Check why capacity is null in recent listings
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: resolve(__dirname, "../apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugCapacity() {
  console.log("=".repeat(80));
  console.log("DEBUGGING CAPACITY PARSING ISSUE");
  console.log("=".repeat(80));

  // Get recent listings with null capacity
  const { data, error } = await supabase
    .from("listings")
    .select("*")
    .is("capacity", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    console.error("Error:", error);
    process.exit(1);
  }

  console.log(`\nFound ${data?.length || 0} recent listings with capacity = null\n`);

  for (const [idx, listing] of (data || []).entries()) {
    console.log(`\n[${ idx + 1}] ${listing.post_url}`);
    console.log(`   Title: ${listing.raw_title}`);
    console.log(`   Category: ${listing.category}`);
    console.log(`   Model: ${listing.model || "NULL"}`);
    console.log(`   Capacity: ${listing.capacity || "NULL"} ← THIS IS THE PROBLEM`);
    console.log(`   Normalized Key: ${listing.normalized_key || "NULL"}`);
    console.log(`   Confidence: ${listing.overall_confidence}`);
    console.log(`   Stats Included: ${listing.stats_included}`);

    // Try to extract capacity from title manually
    const capacityMatch = listing.raw_title.match(/(\d+)\s*(gb|g|tb|t)/i);
    if (capacityMatch) {
      let expectedCapacity = parseInt(capacityMatch[1]);
      const unit = capacityMatch[2].toLowerCase();
      if (unit === 'tb' || unit === 't') {
        expectedCapacity *= 1024;
      }
      console.log(`   ⚠️  EXPECTED CAPACITY from title: ${expectedCapacity}GB`);
      console.log(`   ⚠️  But AI returned: null`);
    }

    // Check content too
    const contentMatch = listing.raw_content?.match(/(\d+)\s*(gb|g|tb|t)/i);
    if (contentMatch && !capacityMatch) {
      let expectedCapacity = parseInt(contentMatch[1]);
      const unit = contentMatch[2].toLowerCase();
      if (unit === 'tb' || unit === 't') {
        expectedCapacity *= 1024;
      }
      console.log(`   ⚠️  EXPECTED CAPACITY from content: ${expectedCapacity}GB`);
      console.log(`   ⚠️  But AI returned: null`);
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("SUMMARY");
  console.log("=".repeat(80));
  console.log("\n問題分析：");
  console.log("1. 標題中明確有容量資訊（如 256G, 128GB）");
  console.log("2. 但 AI 解析器沒有提取出來，capacity 欄位是 null");
  console.log("3. 導致 normalized_key 無法生成（iPhone 需要 model + capacity）");
  console.log("\n可能原因：");
  console.log("- Gemini/OpenAI 返回的 capacity 是字符串而非數字");
  console.log("- 驗證邏輯 `typeof parsed.capacity === 'number'` 過於嚴格");
  console.log("- 需要將字符串轉換為數字");
}

debugCapacity().catch(console.error);
