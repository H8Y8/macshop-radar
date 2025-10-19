import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Manual color mapping based on updated synonyms
const colorMapping: Record<string, { series: string; family: string }> = {
  '宇宙橘': { series: '宇宙橙色', family: 'orange' },
  '橘色': { series: '宇宙橙色', family: 'orange' },
  '橘': { series: '宇宙橙色', family: 'orange' },
  '藍': { series: '藏藍色', family: 'blue' },
  '藍色': { series: '藏藍色', family: 'blue' },
};

async function fixIPhone17ProColors() {
  console.log("🔧 Fixing iPhone 17 Pro color normalization...\n");

  // Fetch iPhone 17 Pro listings with NULL color_series
  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, model, color_raw, color_series, color_family, normalized_key, raw_title")
    .ilike("model", "%iPhone 17 Pro%")
    .is("color_series", null);

  if (error) {
    console.error("❌ Error fetching listings:", error);
    return;
  }

  if (!listings || listings.length === 0) {
    console.log("✅ No listings need fixing!");
    return;
  }

  console.log(`Found ${listings.length} listings to fix\n`);

  let fixedCount = 0;
  let skippedCount = 0;

  for (const listing of listings) {
    const colorRaw = listing.color_raw;

    if (!colorRaw) {
      console.log(`⚠️  Skipped ${listing.id}: No color_raw`);
      skippedCount++;
      continue;
    }

    const mapping = colorMapping[colorRaw];

    if (!mapping) {
      console.log(`⚠️  Skipped ${listing.id}: No mapping for "${colorRaw}"`);
      skippedCount++;
      continue;
    }

    // Update the record
    const { error: updateError } = await supabase
      .from("listings")
      .update({
        color_series: mapping.series,
        color_family: mapping.family
      })
      .eq("id", listing.id);

    if (updateError) {
      console.error(`❌ Error updating ${listing.id}:`, updateError);
      skippedCount++;
    } else {
      console.log(`✅ Fixed ${listing.id}: "${colorRaw}" → "${mapping.series}"`);
      console.log(`   Title: ${listing.raw_title.substring(0, 70)}`);
      fixedCount++;
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log(`✅ Complete: ${fixedCount} fixed, ${skippedCount} skipped`);
  console.log("=".repeat(80));
}

fixIPhone17ProColors().catch(console.error);
