import { createClient } from "@supabase/supabase-js";
import { normalizeProduct } from "@macshop-radar/normalization";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing required environment variables");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function fixColorSeries() {
  console.log("Fetching listings with missing or incorrect color_series...\n");

  // Fetch listings where color_series is null or empty
  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, raw_title, category, model, color_raw, color_series, color_family, normalized_key")
    .or("color_series.is.null,color_series.eq.")
    .eq("stats_included", true)
    .order("post_time", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Error fetching listings:", error);
    return;
  }

  if (!listings || listings.length === 0) {
    console.log("No listings need color normalization!");
    return;
  }

  console.log(`Found ${listings.length} listings to process\n`);

  let updatedCount = 0;
  let skippedCount = 0;

  for (const listing of listings) {
    try {
      // Use normalization package to get proper color
      const normalized = normalizeProduct({
        title: listing.raw_title,
        categoryHint: listing.category,
        colorHint: listing.color_raw || undefined
      });

      const newSeries = normalized.color?.series || null;
      const newFamily = normalized.color?.family || listing.color_family;

      // Only update if we found a series
      if (newSeries && newSeries !== listing.color_series) {
        const { error: updateError } = await supabase
          .from("listings")
          .update({
            color_series: newSeries,
            color_family: newFamily
          })
          .eq("id", listing.id);

        if (updateError) {
          console.error(`Error updating listing ${listing.id}:`, updateError);
          skippedCount++;
        } else {
          console.log(`✓ Updated ${listing.id}: "${listing.color_raw}" → "${newSeries}" (${listing.model || listing.normalized_key})`);
          updatedCount++;
        }
      } else {
        console.log(`○ Skipped ${listing.id}: No series match for "${listing.color_raw}" (${listing.model || listing.normalized_key})`);
        skippedCount++;
      }

      // Add small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (err) {
      console.error(`Error processing listing ${listing.id}:`, err);
      skippedCount++;
    }
  }

  console.log(`\n✅ Complete: ${updatedCount} updated, ${skippedCount} skipped`);
}

fixColorSeries().catch(console.error);
