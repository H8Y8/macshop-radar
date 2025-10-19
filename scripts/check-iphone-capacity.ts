/**
 * Check iPhone listings specifically - they NEED capacity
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

async function checkiPhoneCapacity() {
  console.log("=".repeat(80));
  console.log("CHECKING IPHONE LISTINGS WITH NULL CAPACITY");
  console.log("=".repeat(80));

  // Get iPhone listings with null capacity
  const { data: nullCapacity, error: nullError } = await supabase
    .from("listings")
    .select("id, post_url, raw_title, capacity, normalized_key")
    .eq("category", "iphone")
    .is("capacity", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (nullError) {
    console.error("Error:", nullError);
    process.exit(1);
  }

  console.log(`\n❌ iPhone listings with capacity = null: ${nullCapacity?.length || 0}`);
  for (const listing of nullCapacity || []) {
    console.log(`   ${listing.raw_title}`);
  }

  // Get iPhone listings with capacity
  const { data: withCapacity, error: withError } = await supabase
    .from("listings")
    .select("id, post_url, raw_title, capacity, normalized_key, stats_included")
    .eq("category", "iphone")
    .not("capacity", "is", null)
    .order("created_at", { ascending: false })
    .limit(10);

  if (withError) {
    console.error("Error:", withError);
    process.exit(1);
  }

  console.log(`\n✅ iPhone listings with capacity filled: ${withCapacity?.length || 0}`);
  console.log("\nRecent examples:");
  for (const listing of (withCapacity || []).slice(0, 5)) {
    console.log(`   ${listing.raw_title}`);
    console.log(`      capacity: ${listing.capacity}GB, normalized_key: ${listing.normalized_key}, stats_included: ${listing.stats_included}`);
  }

  // Get total iPhone count
  const { count: totalCount } = await supabase
    .from("listings")
    .select("*", { count: "exact", head: true })
    .eq("category", "iphone");

  console.log(`\n📊 Total iPhone listings: ${totalCount}`);
  console.log(`   With capacity: ${withCapacity?.length || 0} (sample)`);
  console.log(`   Without capacity: ${nullCapacity?.length || 0}`);

  // Check how many have normalized_key
  const { count: withKeyCount } = await supabase
    .from("listings")
    .select("*", { count: "exact", head: true })
    .eq("category", "iphone")
    .not("normalized_key", "is", null);

  console.log(`   With normalized_key: ${withKeyCount}`);

  const fixPercentage = totalCount ? ((withKeyCount || 0) / totalCount * 100).toFixed(1) : "0";
  console.log(`   Fix success rate: ${fixPercentage}%`);
}

checkiPhoneCapacity().catch(console.error);
