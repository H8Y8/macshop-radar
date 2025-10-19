/**
 * Test query for iPhone 16 Pro 256GB listings
 * Simulates the query used on model detail page
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
dotenv.config({ path: resolve(__dirname, "../apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in environment");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testQuery() {
  const normalizedKey = "iphone::iPhone 16 Pro::256";
  const intent = "sale";
  const timeframeHours = 2160; // 90 days
  const limit = 10;

  console.log("=".repeat(80));
  console.log("TEST QUERY: iPhone 16 Pro 256GB");
  console.log("=".repeat(80));
  console.log(`normalized_key: ${normalizedKey}`);
  console.log(`post_intent: ${intent}`);
  console.log(`timeframe: ${timeframeHours} hours (${timeframeHours / 24} days)`);
  console.log(`limit: ${limit}`);
  console.log();

  const postTimeThreshold = new Date(Date.now() - timeframeHours * 60 * 60 * 1000).toISOString();
  console.log(`post_time >= ${postTimeThreshold}`);
  console.log();

  // Simulate the exact query from listingQueries.ts:67-81
  const { data, error } = await supabase
    .from("listings")
    .select("*")
    .eq("post_intent", intent)
    .gte("post_time", postTimeThreshold)
    .eq("normalized_key", normalizedKey)
    .order("post_time", { ascending: false })
    .range(0, limit - 1);

  if (error) {
    console.error("Error:", error);
    process.exit(1);
  }

  console.log(`Results: ${data?.length || 0} listings\n`);

  if (data && data.length > 0) {
    console.log("First 10 listings:");
    console.log("-".repeat(80));

    for (const [index, listing] of data.entries()) {
      console.log(`\n[${index + 1}] ${listing.post_url}`);
      console.log(`   Category: ${listing.category}`);
      console.log(`   Model: ${listing.model || "N/A"}`);
      console.log(`   Capacity: ${listing.capacity || "N/A"}`);
      console.log(`   normalized_key: ${listing.normalized_key}`);
      console.log(`   Price: ${listing.price_twd} TWD`);
      console.log(`   Post time: ${listing.post_time}`);

      // Check if this is the AirPods post
      if (listing.post_url === "https://www.ptt.cc/bbs/MacShop/M.1760488981.A.16F.html") {
        console.log(`\n   ⚠️  WARNING: THIS IS THE AIRPODS POST!`);
        console.log(`   ⚠️  This should NOT appear in iPhone 16 Pro 256GB results!`);
      }

      // Check if category doesn't match normalized_key
      if (listing.normalized_key && !listing.normalized_key.startsWith(`${listing.category}::`)) {
        console.log(`\n   ⚠️  WARNING: Category/normalized_key mismatch!`);
        console.log(`   ⚠️  Category: ${listing.category}, but normalized_key starts with: ${listing.normalized_key.split("::")[0]}`);
      }

      // Check if normalized_key doesn't match expected
      if (listing.normalized_key !== normalizedKey) {
        console.log(`\n   ⚠️  WARNING: normalized_key doesn't match filter!`);
        console.log(`   ⚠️  Expected: ${normalizedKey}`);
        console.log(`   ⚠️  Got: ${listing.normalized_key}`);
      }
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("ADDITIONAL CHECKS");
  console.log("=".repeat(80));

  // Check if the AirPods post exists with wrong normalized_key
  console.log("\nChecking if AirPods post has wrong normalized_key...");
  const { data: airpodsCheck } = await supabase
    .from("listings")
    .select("id, post_url, category, model, normalized_key")
    .eq("post_url", "https://www.ptt.cc/bbs/MacShop/M.1760488981.A.16F.html")
    .single();

  if (airpodsCheck) {
    console.log("AirPods post found:");
    console.log(JSON.stringify(airpodsCheck, null, 2));

    if (airpodsCheck.normalized_key === normalizedKey) {
      console.log("\n❌ FOUND THE PROBLEM!");
      console.log(`   The AirPods post has normalized_key: ${airpodsCheck.normalized_key}`);
      console.log(`   This is why it appears in iPhone 16 Pro 256GB results!`);
    } else {
      console.log("\n✅ AirPods post has correct normalized_key");
    }
  }

  // Check for any listings with wrong category but matching normalized_key
  console.log("\nChecking for category mismatches with normalized_key 'iphone::iPhone 16 Pro::256'...");
  const { data: categoryMismatches } = await supabase
    .from("listings")
    .select("id, post_url, category, model, normalized_key")
    .eq("normalized_key", normalizedKey)
    .neq("category", "iphone");

  if (categoryMismatches && categoryMismatches.length > 0) {
    console.log(`\n❌ FOUND ${categoryMismatches.length} MISMATCH(ES)!`);
    for (const listing of categoryMismatches) {
      console.log(JSON.stringify(listing, null, 2));
    }
  } else {
    console.log("\n✅ No category mismatches found");
  }

  console.log("\n" + "=".repeat(80));
  console.log("TEST COMPLETE");
  console.log("=".repeat(80));
}

testQuery().catch(console.error);
