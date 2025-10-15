#!/usr/bin/env ts-node
/**
 * Import MacShop listings into Supabase
 *
 * Usage:
 *   pnpm tsx scripts/import-listings.ts --input data/macshop_listings.json
 *
 * This script:
 * 1. Reads PTT posts from a JSON file
 * 2. Parses them using @macshop-radar/parser
 * 3. Normalizes them using @macshop-radar/normalization
 * 4. Validates data quality
 * 5. Imports to Supabase with duplicate checking
 */

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { parsePost } from "../packages/shared/parser/dist/index.js";
import { NormalizationEngine } from "../packages/shared/normalization/dist/index.js";

// Types
interface RawPost {
  url: string;
  post_id: string;
  title: string;
  author?: string;
  content: string;
  post_time?: string;
}

interface ListingRow {
  post_url: string;
  post_intent: string;
  category: string | null;
  model: string | null;
  capacity: number | null;
  color_raw: string | null;
  color_series: string | null;
  color_family: string | null;
  price_twd: number | null;
  trade_type: string | null;
  post_time: string | null;
  seller_id: string | null;
  sold_or_acquired: boolean;
  chip: string | null;
  ram_gb: number | null;
  ssd_gb: number | null;
  year: number | null;
  normalized_key: string | null;
  stats_included: boolean;
  overall_confidence: number;
  raw_title: string;
  raw_content: string;
}

interface ImportStats {
  total: number;
  parsed: number;
  validated: number;
  skipped_existing: number;
  imported: number;
  failed: number;
  validation_failures: Record<string, number>;
}

// Constants
const ALLOWED_CATEGORIES = new Set(["iphone", "ipad", "mac", "watch", "airpods"]);
const BATCH_SIZE = 100;

// Load environment variables
function loadEnv(): { supabaseUrl: string; supabaseKey: string } {
  const envFiles = [".env.local", ".env"];

  for (const envFile of envFiles) {
    const envPath = path.join(process.cwd(), envFile);
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
          continue;
        }
        const [key, ...valueParts] = trimmed.split("=");
        const value = valueParts.join("=").replace(/^["']|["']$/g, "");
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    }
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing Supabase credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
    );
  }

  return { supabaseUrl, supabaseKey };
}

// Load catalog for normalization
function loadCatalog(): any {
  const catalogPath = path.join(process.cwd(), "data", "catalog.json");
  if (!fs.existsSync(catalogPath)) {
    console.warn("Warning: catalog.json not found, normalization may be limited");
    return { iPhone: [], iPad: [], MacBook: [], AppleWatch: [], AirPods: [] };
  }
  return JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
}

// Validate a listing
function validateListing(
  parsed: any,
  normalized: any
): { valid: boolean; reason: string } {
  // Must have price
  if (!parsed.priceTwd) {
    return { valid: false, reason: "missing_price" };
  }

  // Must have valid category
  if (!parsed.category || !ALLOWED_CATEGORIES.has(parsed.category)) {
    return { valid: false, reason: "invalid_category" };
  }

  // Must have post intent
  if (!["sale", "wanted"].includes(parsed.postIntent)) {
    return { valid: false, reason: "invalid_intent" };
  }

  // For stats inclusion, should have normalized key
  if (normalized?.matched && !normalized?.normalizedKey) {
    return { valid: false, reason: "missing_normalized_key" };
  }

  return { valid: true, reason: "valid" };
}

// Prepare a row for database insertion
function prepareListingRow(parsed: any, normalized: any): ListingRow {
  const statsIncluded =
    Boolean(normalized?.matched) && Boolean(normalized?.normalizedKey);
  const overallConfidence = statsIncluded ? 0.8 : 0.5;

  return {
    post_url: parsed.postUrl,
    post_intent: parsed.postIntent,
    category: parsed.category,
    model: normalized?.productName || null,
    capacity: parsed.capacityGb,
    color_raw: parsed.colorRaw,
    color_series: normalized?.color?.series || null,
    color_family: normalized?.color?.family || null,
    price_twd: parsed.priceTwd,
    trade_type: parsed.tradeType,
    post_time: parsed.postTime,
    seller_id: parsed.author,
    sold_or_acquired: false,
    chip: parsed.chip,
    ram_gb: parsed.ramGb,
    ssd_gb: parsed.ssdGb,
    year: parsed.year,
    normalized_key: normalized?.normalizedKey || null,
    stats_included: statsIncluded,
    overall_confidence: overallConfidence,
    raw_title: parsed.title,
    raw_content: parsed.cleanBody || "",
  };
}

// Check which URLs already exist
async function checkExistingUrls(
  urls: string[],
  supabase: any
): Promise<Set<string>> {
  const existing = new Set<string>();

  // Check in batches of 1000
  for (let i = 0; i < urls.length; i += 1000) {
    const batch = urls.slice(i, i + 1000);
    const { data, error } = await supabase
      .from("listings")
      .select("post_url")
      .in("post_url", batch);

    if (error) {
      console.error("Error checking existing URLs:", error);
      continue;
    }

    if (data) {
      for (const row of data) {
        existing.add(row.post_url);
      }
    }
  }

  return existing;
}

// Import a batch of listings
async function importBatch(
  batch: ListingRow[],
  supabase: any
): Promise<{ success: number; failed: number }> {
  const { error } = await supabase.from("listings").upsert(batch, {
    onConflict: "post_url",
    ignoreDuplicates: false,
  });

  if (error) {
    console.error("Batch import error:", error);
    return { success: 0, failed: batch.length };
  }

  return { success: batch.length, failed: 0 };
}

// Main processing function
async function processAndImport(
  inputFile: string,
  skipExisting: boolean
): Promise<ImportStats> {
  const stats: ImportStats = {
    total: 0,
    parsed: 0,
    validated: 0,
    skipped_existing: 0,
    imported: 0,
    failed: 0,
    validation_failures: {},
  };

  // Load environment and initialize
  const { supabaseUrl, supabaseKey } = loadEnv();
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Load catalog and create normalizer
  const catalog = loadCatalog();
  const normalizer = NormalizationEngine.fromRawCatalog(catalog);

  // Load posts
  console.log(`Loading posts from ${inputFile}...`);
  const content = fs.readFileSync(inputFile, "utf-8");
  const posts: RawPost[] = JSON.parse(content);
  stats.total = posts.length;
  console.log(`Loaded ${posts.length} posts`);

  // Check existing if requested
  let existingUrls = new Set<string>();
  if (skipExisting) {
    console.log("Checking for existing posts...");
    const urls = posts.map((p) => p.url);
    existingUrls = await checkExistingUrls(urls, supabase);
    console.log(`Found ${existingUrls.size} existing posts`);
  }

  // Process posts
  console.log("Processing posts...");
  const rowsToImport: ListingRow[] = [];

  for (const post of posts) {
    // Skip if exists
    if (skipExisting && existingUrls.has(post.url)) {
      stats.skipped_existing++;
      continue;
    }

    // Parse
    let parsed;
    try {
      parsed = parsePost({
        postUrl: post.url,
        postId: post.post_id,
        title: post.title,
        author: post.author || null,
        content: post.content,
        postTime: post.post_time ? new Date(post.post_time) : null,
      });
      stats.parsed++;
    } catch (error) {
      console.error(`Error parsing post ${post.post_id}:`, error);
      continue;
    }

    // Normalize
    let normalized = null;
    try {
      normalized = normalizer.normalize({
        title: parsed.title,
        body: parsed.cleanBody,
        categoryHint: parsed.category,
        capacityHintGb: parsed.capacityGb,
        colorHint: parsed.colorRaw,
        chip: parsed.chip,
        ramGb: parsed.ramGb,
        ssdGb: parsed.ssdGb,
        year: parsed.year,
      });
    } catch (error) {
      console.error(`Error normalizing post ${post.post_id}:`, error);
    }

    // Validate
    const validation = validateListing(parsed, normalized);
    if (!validation.valid) {
      stats.validation_failures[validation.reason] =
        (stats.validation_failures[validation.reason] || 0) + 1;
      continue;
    }
    stats.validated++;

    // Prepare row
    const row = prepareListingRow(parsed, normalized);
    rowsToImport.push(row);
  }

  console.log(`\nValidated ${stats.validated} listings for import`);

  // Import in batches
  if (rowsToImport.length > 0) {
    console.log(`Importing ${rowsToImport.length} listings...`);

    for (let i = 0; i < rowsToImport.length; i += BATCH_SIZE) {
      const batch = rowsToImport.slice(i, i + BATCH_SIZE);
      const result = await importBatch(batch, supabase);
      stats.imported += result.success;
      stats.failed += result.failed;

      // Progress
      const progress = Math.min(i + BATCH_SIZE, rowsToImport.length);
      process.stdout.write(
        `\rProgress: ${progress}/${rowsToImport.length} (${Math.round((progress / rowsToImport.length) * 100)}%)`
      );
    }
    console.log(); // New line after progress
  }

  return stats;
}

// Main entry point
async function main() {
  const args = process.argv.slice(2);
  const inputIndex = args.indexOf("--input");
  const skipExisting = !args.includes("--no-skip-existing");

  let inputFile = "";
  if (inputIndex !== -1 && args[inputIndex + 1]) {
    inputFile = args[inputIndex + 1];
  } else {
    // Find latest file in data/
    const dataDir = path.join(process.cwd(), "data");
    const files = fs
      .readdirSync(dataDir)
      .filter((f) => f.startsWith("macshop_") && f.endsWith(".json"))
      .map((f) => ({
        name: f,
        path: path.join(dataDir, f),
        mtime: fs.statSync(path.join(dataDir, f)).mtime,
      }))
      .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

    if (files.length === 0) {
      console.error("No input files found in data/");
      process.exit(1);
    }

    inputFile = files[0].path;
    console.log(`Using latest input file: ${files[0].name}`);
  }

  if (!fs.existsSync(inputFile)) {
    console.error(`Input file not found: ${inputFile}`);
    process.exit(1);
  }

  try {
    const stats = await processAndImport(inputFile, skipExisting);

    // Print summary
    console.log("\n" + "=".repeat(60));
    console.log("IMPORT SUMMARY");
    console.log("=".repeat(60));
    console.log(`Total posts: ${stats.total}`);
    console.log(`Successfully parsed: ${stats.parsed}`);
    console.log(`Validated: ${stats.validated}`);
    console.log(`Skipped (existing): ${stats.skipped_existing}`);
    console.log(`Imported: ${stats.imported}`);
    console.log(`Failed: ${stats.failed}`);

    if (Object.keys(stats.validation_failures).length > 0) {
      console.log("\nValidation failures:");
      for (const [reason, count] of Object.entries(stats.validation_failures)) {
        console.log(`  ${reason}: ${count}`);
      }
    }
    console.log("=".repeat(60));
  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

main();
