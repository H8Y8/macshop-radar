import { createClient } from "@supabase/supabase-js";

// Load env from .env.local
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing required environment variables");
  console.error("NEXT_PUBLIC_SUPABASE_URL:", supabaseUrl ? "✓" : "✗");
  console.error("SUPABASE_SERVICE_ROLE_KEY:", supabaseServiceKey ? "✓" : "✗");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkColorIssues() {
  console.log("Checking color issues for iPhone 16 256GB...\n");

  // Fetch listings with normalized_key = "iphone::iPhone 16::256"
  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, model, capacity, color_raw, color_series, color_family, normalized_key, raw_title, post_url, post_time")
    .eq("normalized_key", "iphone::iPhone 16::256")
    .eq("stats_included", true)
    .order("post_time", { ascending: false })
    .limit(20);

  if (error) {
    console.error("Error fetching listings:", error);
    return;
  }

  if (!listings || listings.length === 0) {
    console.log("No listings found!");
    return;
  }

  console.log(`Found ${listings.length} listings\n`);
  console.log("Color Analysis:");
  console.log("─".repeat(100));
  console.log("Raw Color".padEnd(20), "Series".padEnd(20), "Family".padEnd(15), "Title");
  console.log("─".repeat(100));

  for (const listing of listings) {
    const raw = (listing.color_raw || "NULL").padEnd(20);
    const series = (listing.color_series || "NULL").padEnd(20);
    const family = (listing.color_family || "NULL").padEnd(15);
    const title = listing.raw_title.substring(0, 50);

    console.log(raw, series, family, title);
  }

  console.log("─".repeat(100));
  console.log("\nIssues found:");

  // Issues
  const noSeries = listings.filter(l => !l.color_series);
  const wrongColors = listings.filter(l =>
    l.color_raw &&
    (l.color_raw.includes("宇宙橙") || l.color_raw.includes("橘"))
  );

  console.log(`- ${noSeries.length} listings with NULL color_series`);
  console.log(`- ${wrongColors.length} listings with suspicious colors (宇宙橙/橘)`);

  if (wrongColors.length > 0) {
    console.log("\nSuspicious color examples:");
    for (const listing of wrongColors.slice(0, 5)) {
      console.log(`  - "${listing.color_raw}" in: ${listing.raw_title.substring(0, 60)}`);
      console.log(`    URL: ${listing.post_url}`);
    }
  }
}

checkColorIssues().catch(console.error);
