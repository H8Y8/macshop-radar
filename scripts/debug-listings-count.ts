#!/usr/bin/env tsx
/**
 * Debug script to check listings count discrepancy
 * Compares rolling_14d_stats sample size with actual listings count
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from apps/web/.env.local
dotenv.config({ path: path.resolve(__dirname, "../apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugListingsCount() {
  const normalizedKey = "iphone::iPhone 15::128";
  const intent = "sale";

  console.log(`\n=== Debugging listings count for ${normalizedKey} ===\n`);

  // 1. Check rolling_14d_stats
  console.log("1. Checking rolling_14d_stats (14 days window):");
  const { data: statsData, error: statsError } = await supabase
    .from("rolling_14d_stats")
    .select("*")
    .eq("normalized_key", normalizedKey)
    .eq("post_intent", intent)
    .single();

  if (statsError) {
    console.error("Error fetching stats:", statsError);
  } else {
    console.log("   Sample size:", statsData?.sample_size);
    console.log("   Median:", statsData?.median);
    console.log("   Updated at:", statsData?.updated_at);
  }

  // 2. Check actual listings in 14 days window
  console.log("\n2. Checking actual listings (14 days window):");
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

  const { data: listings14d, error: error14d } = await supabase
    .from("listings")
    .select("id, post_time, price_twd, stats_included, color_series")
    .eq("normalized_key", normalizedKey)
    .eq("post_intent", intent)
    .gte("post_time", fourteenDaysAgo.toISOString())
    .order("post_time", { ascending: false });

  if (error14d) {
    console.error("Error:", error14d);
  } else {
    console.log(`   Total listings: ${listings14d?.length || 0}`);
    console.log(
      `   With stats_included=true: ${listings14d?.filter((l) => l.stats_included).length || 0}`
    );
    console.log(
      `   With stats_included=false: ${listings14d?.filter((l) => !l.stats_included).length || 0}`
    );

    console.log("\n   Details:");
    listings14d?.forEach((listing, i) => {
      const daysAgo = Math.floor(
        (Date.now() - new Date(listing.post_time).getTime()) / (1000 * 60 * 60 * 24)
      );
      console.log(
        `   ${i + 1}. ${listing.color_series || "N/A"} - $${listing.price_twd} - stats_included: ${listing.stats_included} - ${daysAgo} days ago`
      );
    });
  }

  // 3. Check actual listings in 90 days window
  console.log("\n3. Checking actual listings (90 days window):");
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const { data: listings90d, error: error90d } = await supabase
    .from("listings")
    .select("id, post_time, price_twd, stats_included, color_series")
    .eq("normalized_key", normalizedKey)
    .eq("post_intent", intent)
    .gte("post_time", ninetyDaysAgo.toISOString())
    .order("post_time", { ascending: false });

  if (error90d) {
    console.error("Error:", error90d);
  } else {
    console.log(`   Total listings: ${listings90d?.length || 0}`);
    console.log(
      `   With stats_included=true: ${listings90d?.filter((l) => l.stats_included).length || 0}`
    );
    console.log(
      `   With stats_included=false: ${listings90d?.filter((l) => !l.stats_included).length || 0}`
    );
  }

  // 4. Check API response
  console.log("\n4. Simulating API call (90 days, stats_included=true only):");
  const { data: apiListings, error: apiError } = await supabase
    .from("listings")
    .select("*")
    .eq("post_intent", intent)
    .eq("stats_included", true)
    .eq("normalized_key", normalizedKey)
    .gte("post_time", ninetyDaysAgo.toISOString())
    .order("post_time", { ascending: false })
    .limit(10);

  if (apiError) {
    console.error("Error:", apiError);
  } else {
    console.log(`   Returned ${apiListings?.length || 0} listings`);
    apiListings?.forEach((listing, i) => {
      const daysAgo = Math.floor(
        (Date.now() - new Date(listing.post_time).getTime()) / (1000 * 60 * 60 * 24)
      );
      console.log(
        `   ${i + 1}. ${listing.color_series || "N/A"} - $${listing.price_twd} - ${daysAgo} days ago`
      );
    });
  }

  console.log("\n=== End of debug ===\n");
}

debugListingsCount().catch(console.error);
