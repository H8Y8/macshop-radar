/**
 * Check data integrity - verify normalized_key matches category/model/capacity
 */

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in environment");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

interface ListingRow {
  id: string;
  post_url: string;
  category: string;
  model: string | null;
  capacity: number | null;
  normalized_key: string | null;
  chip: string | null;
  ram_gb: number | null;
  ssd_gb: number | null;
  year: number | null;
}

async function checkDataIntegrity() {
  console.log("Fetching all listings...\n");

  const { data: listings, error } = await supabase
    .from("listings")
    .select("id, post_url, category, model, capacity, normalized_key, chip, ram_gb, ssd_gb, year")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching listings:", error);
    process.exit(1);
  }

  if (!listings || listings.length === 0) {
    console.log("No listings found");
    return;
  }

  console.log(`Checking ${listings.length} listings...\n`);

  const issues: Array<{
    type: string;
    listing: ListingRow;
    expected: string | null;
    actual: string | null;
  }> = [];

  for (const listing of listings as ListingRow[]) {
    const { category, model, capacity, normalized_key, chip, ram_gb, ssd_gb, year } = listing;

    // Generate expected normalized_key
    let expectedKey: string | null = null;

    if (category === "iphone" && model && capacity) {
      expectedKey = `iphone::${model}::${capacity}`;
    } else if ((category === "ipad" || category === "watch" || category === "airpods") && model) {
      expectedKey = `${category}::${model}`;
    } else if (category === "mac" && model && chip && ram_gb && ssd_gb && year) {
      expectedKey = `mac::${model}::${chip}::${ram_gb}::${ssd_gb}::${year}`;
    }

    // Check if normalized_key matches expected
    if (normalized_key !== expectedKey) {
      issues.push({
        type: "normalized_key_mismatch",
        listing,
        expected: expectedKey,
        actual: normalized_key
      });
    }

    // Check if category matches normalized_key prefix
    if (normalized_key && !normalized_key.startsWith(`${category}::`)) {
      issues.push({
        type: "category_prefix_mismatch",
        listing,
        expected: `${category}::...`,
        actual: normalized_key
      });
    }
  }

  // Report issues
  console.log("=".repeat(80));
  console.log("DATA INTEGRITY CHECK RESULTS");
  console.log("=".repeat(80));
  console.log();

  if (issues.length === 0) {
    console.log("✅ No issues found! All normalized_keys are correct.");
  } else {
    console.log(`❌ Found ${issues.length} issue(s):\n`);

    // Group by type
    const byType = new Map<string, typeof issues>();
    for (const issue of issues) {
      if (!byType.has(issue.type)) {
        byType.set(issue.type, []);
      }
      byType.get(issue.type)!.push(issue);
    }

    // Report each type
    for (const [type, typeIssues] of byType) {
      console.log(`\n${type.toUpperCase().replace(/_/g, " ")} (${typeIssues.length}):`);
      console.log("-".repeat(80));

      for (const issue of typeIssues.slice(0, 10)) {
        console.log(`\nPost URL: ${issue.listing.post_url}`);
        console.log(`Category: ${issue.listing.category}`);
        console.log(`Model: ${issue.listing.model || "N/A"}`);
        console.log(`Capacity: ${issue.listing.capacity || "N/A"}`);
        if (issue.listing.category === "mac") {
          console.log(
            `Mac specs: ${issue.listing.chip}/${issue.listing.ram_gb}GB/${issue.listing.ssd_gb}GB/${issue.listing.year}`
          );
        }
        console.log(`Expected key: ${issue.expected || "N/A"}`);
        console.log(`Actual key:   ${issue.actual || "N/A"}`);
      }

      if (typeIssues.length > 10) {
        console.log(`\n... and ${typeIssues.length - 10} more`);
      }
    }

    // Check for the specific AirPods case
    console.log("\n" + "=".repeat(80));
    console.log("CHECKING FOR SPECIFIC AIRPODS CASE");
    console.log("=".repeat(80));

    const airpodsPost = listings.find(
      (l: ListingRow) => l.post_url === "https://www.ptt.cc/bbs/MacShop/M.1760488981.A.16F.html"
    );

    if (airpodsPost) {
      console.log("\nFound the AirPods post:");
      console.log(JSON.stringify(airpodsPost, null, 2));

      // Check if there are other listings with the same normalized_key
      const sameKey = listings.filter(
        (l: ListingRow) => l.normalized_key === airpodsPost.normalized_key && l.id !== airpodsPost.id
      );

      if (sameKey.length > 0) {
        console.log(`\nFound ${sameKey.length} other listing(s) with the same normalized_key:`);
        for (const l of sameKey.slice(0, 5)) {
          console.log(`- ${l.post_url} (${l.category}, ${l.model})`);
        }
      }
    } else {
      console.log("\n❌ Could not find the specific AirPods post in the database");
    }

    // Check for iPhone 16 Pro 256GB listings
    console.log("\n" + "=".repeat(80));
    console.log("CHECKING IPHONE 16 PRO 256GB LISTINGS");
    console.log("=".repeat(80));

    const iphone16Pro256 = listings.filter(
      (l: ListingRow) => l.normalized_key === "iphone::iPhone 16 Pro::256"
    );

    console.log(`\nFound ${iphone16Pro256.length} listing(s) with normalized_key "iphone::iPhone 16 Pro::256":`);
    for (const l of iphone16Pro256.slice(0, 10)) {
      console.log(`- ${l.post_url} (category: ${l.category}, model: ${l.model})`);
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("CHECK COMPLETE");
  console.log("=".repeat(80));
}

checkDataIntegrity().catch(console.error);
