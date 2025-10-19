import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkIPhone17ProColors() {
  console.log("Checking iPhone 17 Pro color issues...\n");

  // Fetch all iPhone 17 Pro listings
  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, model, capacity, color_raw, color_series, color_family, normalized_key, raw_title, stats_included, post_time")
    .ilike("model", "%iPhone 17 Pro%")
    .order("post_time", { ascending: false })
    .limit(30);

  if (error) {
    console.error("Error fetching listings:", error);
    return;
  }

  if (!listings || listings.length === 0) {
    console.log("No iPhone 17 Pro listings found!");
    return;
  }

  console.log(`Found ${listings.length} iPhone 17 Pro listings\n`);

  console.log("=".repeat(120));
  console.log("Color Raw".padEnd(20), "Series".padEnd(25), "Family".padEnd(15), "Model");
  console.log("=".repeat(120));

  for (const listing of listings) {
    const raw = (listing.color_raw || "NULL").padEnd(20);
    const series = (listing.color_series || "NULL").padEnd(25);
    const family = (listing.color_family || "NULL").padEnd(15);
    const model = listing.model || "NULL";

    console.log(raw, series, family, model);
  }

  console.log("=".repeat(120));

  // Group by issues
  const nullSeries = listings.filter(l => !l.color_series);
  const withSeries = listings.filter(l => l.color_series);

  console.log("\n📊 SUMMARY:");
  console.log(`Total: ${listings.length}`);
  console.log(`With color_series: ${withSeries.length}`);
  console.log(`NULL color_series: ${nullSeries.length}`);
  console.log(`Stats included: ${listings.filter(l => l.stats_included).length}`);

  if (nullSeries.length > 0) {
    console.log("\n⚠️  LISTINGS WITH NULL COLOR_SERIES:");
    console.log("─".repeat(120));
    for (const l of nullSeries) {
      console.log(`\nRaw: "${l.color_raw}" → Series: NULL`);
      console.log(`Model: ${l.model}`);
      console.log(`Key: ${l.normalized_key}`);
      console.log(`Title: ${l.raw_title.substring(0, 100)}`);
    }
  }

  // Color distribution
  console.log("\n🎨 COLOR DISTRIBUTION:");
  console.log("─".repeat(60));
  const colorCounts = new Map<string, number>();
  for (const l of listings) {
    const color = l.color_series || l.color_raw || "UNKNOWN";
    colorCounts.set(color, (colorCounts.get(color) || 0) + 1);
  }

  const sortedColors = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1]);

  for (const [color, count] of sortedColors) {
    console.log(`${color.padEnd(30)} ${count.toString().padStart(3)} listings`);
  }
}

checkIPhone17ProColors().catch(console.error);
