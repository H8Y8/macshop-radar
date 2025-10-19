import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkAllColors() {
  console.log("Checking all iPhone 16 related listings with color issues...\n");

  // Fetch listings where model contains "iPhone 16" OR title contains "iPhone 16"
  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, model, capacity, color_raw, color_series, color_family, normalized_key, raw_title, stats_included, post_time")
    .or('model.ilike.%iPhone 16%,raw_title.ilike.%iPhone 16%')
    .eq("category", "iphone")
    .gte("post_time", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()) // Last 7 days
    .order("post_time", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Error fetching listings:", error);
    return;
  }

  if (!listings || listings.length === 0) {
    console.log("No listings found!");
    return;
  }

  console.log(`Found ${listings.length} listings in last 7 days\n`);

  // Group by color issues
  const nullSeries = listings.filter(l => !l.color_series);
  const orangeColors = listings.filter(l =>
    l.color_raw &&
    (l.color_raw.includes("宇宙橙") || l.color_raw.includes("橘") || l.color_raw.includes("橙"))
  );
  const shortColors = listings.filter(l =>
    l.color_raw && l.color_raw.length <= 2 // "藍", "紅" etc
  );

  console.log("=".repeat(100));
  console.log("SUMMARY");
  console.log("=".repeat(100));
  console.log(`Total: ${listings.length}`);
  console.log(`NULL color_series: ${nullSeries.length}`);
  console.log(`Orange/宇宙橙 colors: ${orangeColors.length}`);
  console.log(`Short color names (<=2 chars): ${shortColors.length}`);
  console.log();

  if (nullSeries.length > 0) {
    console.log("\n" + "=".repeat(100));
    console.log("LISTINGS WITH NULL COLOR_SERIES");
    console.log("=".repeat(100));
    for (const l of nullSeries.slice(0, 10)) {
      console.log(`\nID: ${l.id}`);
      console.log(`Model: ${l.model || "NULL"}`);
      console.log(`Normalized Key: ${l.normalized_key || "NULL"}`);
      console.log(`Stats Included: ${l.stats_included}`);
      console.log(`Color Raw: ${l.color_raw || "NULL"}`);
      console.log(`Color Series: ${l.color_series || "NULL"}`);
      console.log(`Title: ${l.raw_title.substring(0, 80)}`);
    }
  }

  if (orangeColors.length > 0) {
    console.log("\n" + "=".repeat(100));
    console.log("LISTINGS WITH ORANGE COLORS (宇宙橙/橘/橙)");
    console.log("=".repeat(100));
    for (const l of orangeColors) {
      console.log(`\nID: ${l.id}`);
      console.log(`Model: ${l.model || "NULL"}`);
      console.log(`Normalized Key: ${l.normalized_key || "NULL"}`);
      console.log(`Stats Included: ${l.stats_included}`);
      console.log(`Color Raw: ${l.color_raw || "NULL"}`);
      console.log(`Color Series: ${l.color_series || "NULL"}`);
      console.log(`Color Family: ${l.color_family || "NULL"}`);
      console.log(`Title: ${l.raw_title.substring(0, 80)}`);
    }
  }

  if (shortColors.length > 0) {
    console.log("\n" + "=".repeat(100));
    console.log("LISTINGS WITH SHORT COLOR NAMES");
    console.log("=".repeat(100));
    for (const l of shortColors.slice(0, 10)) {
      console.log(`\nColor Raw: "${l.color_raw}" → Series: "${l.color_series || "NULL"}"`);
      console.log(`Model: ${l.model || "NULL"}`);
      console.log(`Title: ${l.raw_title.substring(0, 80)}`);
    }
  }
}

checkAllColors().catch(console.error);
