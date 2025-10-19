/**
 * Fix listings with null capacity by extracting from title/content
 * This script fixes existing data without re-calling AI APIs
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: resolve(__dirname, "../apps/web/.env.local") });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing Supabase credentials");
  process.exit(1);
}

// Use service role key to bypass RLS
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Extract capacity from text
 */
function extractCapacity(text: string): number | null {
  // Match patterns like: 256G, 256GB, 1TB, 512 GB, etc.
  const pattern = /(\d+(?:\.\d+)?)\s*(tb|t|gb|g)\b/gi;
  let match: RegExpExecArray | null;

  const candidates: number[] = [];

  while ((match = pattern.exec(text)) !== null) {
    let value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    // Convert TB to GB
    if (unit === 'tb' || unit === 't') {
      value *= 1024;
    }

    // Filter out unrealistic values (e.g., years like "2017")
    if (value >= 8 && value <= 4096) {
      candidates.push(Math.round(value));
    }
  }

  // Return first reasonable capacity found
  return candidates.length > 0 ? candidates[0] : null;
}

/**
 * Build normalized key
 */
function buildNormalizedKey(
  category: string,
  model: string | null,
  capacity: number | null,
  chip: string | null,
  ramGb: number | null,
  ssdGb: number | null,
  year: number | null
): string | null {
  if (!category) return null;

  if (category === "iphone" && model && capacity) {
    return `iphone::${model}::${capacity}`;
  }

  if ((category === "ipad" || category === "watch" || category === "airpods") && model) {
    return `${category}::${model}`;
  }

  if (category === "mac" && model && chip && ramGb && ssdGb && year) {
    return `mac::${model}::${chip}::${ramGb}::${ssdGb}::${year}`;
  }

  return null;
}

/**
 * Determine if should be included in stats
 */
function shouldIncludeInStats(
  category: string,
  confidence: number,
  normalizedKey: string | null
): boolean {
  if (!normalizedKey) return false;
  const threshold = category === "mac" ? 0.8 : 0.7;
  return confidence >= threshold;
}

async function fixNullCapacity() {
  console.log("=".repeat(80));
  console.log("FIXING LISTINGS WITH NULL CAPACITY");
  console.log("=".repeat(80));

  // Get all listings with null capacity
  const { data: listings, error } = await supabase
    .from("listings")
    .select("*")
    .is("capacity", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching listings:", error);
    process.exit(1);
  }

  console.log(`\nFound ${listings?.length || 0} listings with capacity = null\n`);

  let fixed = 0;
  let skipped = 0;
  let failed = 0;

  for (const listing of listings || []) {
    const text = `${listing.raw_title} ${listing.raw_content || ""}`;
    const extractedCapacity = extractCapacity(text);

    if (!extractedCapacity) {
      console.log(`⚠️  Skip ${listing.post_url} - No capacity found in text`);
      skipped++;
      continue;
    }

    // Build new normalized_key with extracted capacity
    const newNormalizedKey = buildNormalizedKey(
      listing.category,
      listing.model,
      extractedCapacity,
      listing.chip,
      listing.ram_gb,
      listing.ssd_gb,
      listing.year
    );

    // Determine stats_included
    const newStatsIncluded = shouldIncludeInStats(
      listing.category,
      listing.overall_confidence,
      newNormalizedKey
    );

    // Update the listing
    const { error: updateError } = await supabase
      .from("listings")
      .update({
        capacity: extractedCapacity,
        normalized_key: newNormalizedKey,
        stats_included: newStatsIncluded,
      })
      .eq("id", listing.id);

    if (updateError) {
      console.error(`❌ Failed to update ${listing.post_url}:`, updateError);
      failed++;
    } else {
      console.log(
        `✅ Fixed ${listing.post_url}: capacity=${extractedCapacity}GB, normalized_key=${newNormalizedKey}`
      );
      fixed++;
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("SUMMARY");
  console.log("=".repeat(80));
  console.log(`Total processed: ${listings?.length || 0}`);
  console.log(`✅ Fixed: ${fixed}`);
  console.log(`⚠️  Skipped: ${skipped}`);
  console.log(`❌ Failed: ${failed}`);
}

fixNullCapacity().catch(console.error);
