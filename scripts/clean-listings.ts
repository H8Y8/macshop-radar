/**
 * Clean and re-normalize existing listings using the complete Apple catalog
 *
 * This script:
 * 1. Loads the Apple TW catalog (2015-2025)
 * 2. Fetches all listings from database
 * 3. Re-processes each listing with proper normalization
 * 4. Updates model, color, normalized_key, and stats_included fields
 */

import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load environment variables from .env.local
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

// ========== Types ==========
interface CatalogProduct {
  product: string;
  model_number: string;
  capacities: string[];
  colors: string[];
  release_date: string;
  discontinuation_date: string | null;
}

interface Catalog {
  meta: any;
  iPhone: CatalogProduct[];
  iPad: CatalogProduct[];
  MacBook: CatalogProduct[];
  iMac: CatalogProduct[];
  MacMini: CatalogProduct[];
  MacStudio: CatalogProduct[];
  MacPro: CatalogProduct[];
  AppleWatch: CatalogProduct[];
  AirPods: CatalogProduct[];
  HomePod: CatalogProduct[];
  [key: string]: any;
}

interface Listing {
  id: number;
  post_url: string;
  raw_title: string;
  raw_content: string;
  category: string;
  model: string | null;
  capacity: number | null;
  color_raw: string | null;
  color_series: string | null;
  color_family: string | null;
  normalized_key: string | null;
  stats_included: boolean;
  overall_confidence: number;
}

interface ColorMapping {
  raw: string;
  series: string;
  family: string;
}

// ========== Catalog Functions ==========

/**
 * Canonicalize text for matching
 */
function canonicalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^\w\d]/g, '');
}

/**
 * Parse capacity from catalog label (e.g., "256GB" -> 256)
 */
function parseCapacityGb(label: string): number | null {
  const match = label.match(/(\d+(?:\.\d+)?)\s*(tb|gb)/i);
  if (!match) return null;

  let value = parseFloat(match[1]);
  const unit = match[2].toLowerCase();

  if (unit === 'tb') {
    value *= 1024;
  }

  return Math.round(value);
}

/**
 * Extract capacity from text (prioritize numbers followed by GB/TB/G/T)
 */
function extractCapacity(text: string): number | null {
  const pattern = /(\d+(?:\.\d+)?)\s*(tb|t|gb|g)\b/gi;
  const matches: Array<{ value: number; position: number }> = [];

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    let value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    if (unit === 'tb' || unit === 't') {
      value *= 1024;
    }

    // Filter out unreasonable values
    if (value >= 8 && value <= 8192) {
      matches.push({ value: Math.round(value), position: match.index });
    }
  }

  // Return the first match (most likely to be storage capacity)
  return matches.length > 0 ? matches[0].value : null;
}

/**
 * Match product name against catalog using fuzzy matching
 */
function findProduct(
  text: string,
  category: string,
  catalog: Catalog
): CatalogProduct | null {
  const categoryKey = getCategoryKey(category);
  if (!categoryKey || !catalog[categoryKey]) {
    return null;
  }

  const products: CatalogProduct[] = catalog[categoryKey];
  const textNorm = canonicalize(text);

  // Try exact match first
  for (const product of products) {
    const productNorm = canonicalize(product.product);
    if (textNorm.includes(productNorm) || productNorm.includes(textNorm)) {
      return product;
    }
  }

  // Try alias matching for iPhone
  if (category === 'iphone') {
    for (const product of products) {
      // Match "iPhone 15 Pro Max"
      const modelMatch = product.product.match(/iPhone\s+(\d+|SE|XR|XS|X)\s*(Pro\s*Max|Pro|Plus|mini)?/i);
      if (modelMatch) {
        const pattern = new RegExp(
          `iphone\\s*${modelMatch[1]}\\s*${modelMatch[2] || ''}`.replace(/\s+/g, '\\s*'),
          'i'
        );
        if (pattern.test(text)) {
          return product;
        }
      }
    }
  }

  // Try alias matching for iPad
  if (category === 'ipad') {
    for (const product of products) {
      // Match "iPad Pro 12.9"
      const modelMatch = product.product.match(/iPad\s*(Pro|Air|mini)?\s*(\d+(?:\.\d+)?)?/i);
      if (modelMatch) {
        const baseName = modelMatch[1] || '';
        const size = modelMatch[2] || '';

        const pattern = new RegExp(
          `ipad\\s*${baseName}\\s*${size}`.replace(/\s+/g, '\\s*'),
          'i'
        );
        if (pattern.test(text)) {
          return product;
        }
      }
    }
  }

  return null;
}

/**
 * Get catalog key from category
 */
function getCategoryKey(category: string): string | null {
  const map: Record<string, string> = {
    iphone: 'iPhone',
    ipad: 'iPad',
    mac: 'MacBook',
    watch: 'AppleWatch',
    airpods: 'AirPods',
  };
  return map[category] || null;
}

/**
 * Normalize color name
 */
function normalizeColor(colorRaw: string | null, catalogColors: string[]): ColorMapping | null {
  if (!colorRaw) return null;

  // Try to find matching catalog color
  const colorLower = colorRaw.toLowerCase();

  for (const catalogColor of catalogColors) {
    const catalogLower = catalogColor.toLowerCase();

    if (
      colorLower.includes(catalogLower) ||
      catalogLower.includes(colorLower) ||
      canonicalize(colorLower) === canonicalize(catalogLower)
    ) {
      return {
        raw: colorRaw,
        series: catalogColor,
        family: determineColorFamily(catalogColor),
      };
    }
  }

  // Fallback to basic family
  return {
    raw: colorRaw,
    series: colorRaw,
    family: determineColorFamily(colorRaw),
  };
}

/**
 * Determine color family from color name
 */
function determineColorFamily(color: string): string {
  const lower = color.toLowerCase();

  if (lower.includes('黑') || lower.includes('black') || lower.includes('midnight') || lower.includes('graphite') || lower.includes('stone') || lower.includes('曜石')) return 'black';
  if (lower.includes('白') || lower.includes('white') || lower.includes('starlight') || lower.includes('ceramic')) return 'white';
  if (lower.includes('銀') || lower.includes('silver')) return 'silver';
  if (lower.includes('金') || lower.includes('gold')) return 'gold';
  if (lower.includes('藍') || lower.includes('blue') || lower.includes('pacific') || lower.includes('sierra')) return 'blue';
  if (lower.includes('綠') || lower.includes('green') || lower.includes('alpine') || lower.includes('sage')) return 'green';
  if (lower.includes('紫') || lower.includes('purple') || lower.includes('lavender')) return 'purple';
  if (lower.includes('紅') || lower.includes('red') || lower.includes('product')) return 'red';
  if (lower.includes('粉') || lower.includes('pink') || lower.includes('rose')) return 'pink';
  if (lower.includes('黃') || lower.includes('yellow')) return 'yellow';
  if (lower.includes('橘') || lower.includes('orange') || lower.includes('coral')) return 'orange';
  if (lower.includes('灰') || lower.includes('gray') || lower.includes('grey') || lower.includes('space')) return 'gray';
  if (lower.includes('鈦') || lower.includes('titanium')) return 'titanium';

  return 'other';
}

/**
 * Build normalized key
 */
function buildNormalizedKey(
  category: string,
  product: CatalogProduct | null,
  capacity: number | null
): string | null {
  if (!category) return null;

  if (category === 'iphone' && product && capacity) {
    return `iphone::${product.product}::${capacity}`;
  }

  if ((category === 'ipad' || category === 'watch' || category === 'airpods') && product) {
    return `${category}::${product.product}`;
  }

  // Fallback for incomplete data
  if (capacity) {
    return `${category}::${capacity}`;
  }

  return null;
}

/**
 * Determine if listing should be included in stats
 */
function shouldIncludeInStats(
  category: string,
  product: CatalogProduct | null,
  capacity: number | null,
  color: ColorMapping | null
): boolean {
  if (!product) return false;

  if (category === 'iphone') {
    // iPhone needs product, capacity, and optionally color
    return capacity !== null;
  }

  if (category === 'ipad' || category === 'watch' || category === 'airpods') {
    // Other categories just need product match
    return true;
  }

  return false;
}

// ========== Main Script ==========

async function main() {
  // Load environment variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase credentials');
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Load catalog
  console.log('Loading Apple catalog...');
  const catalogPath = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');
  const catalogData = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')) as Catalog;
  console.log(`✓ Loaded catalog with ${Object.keys(catalogData).length} categories`);

  // Fetch all listings
  console.log('\nFetching all listings from database...');
  const { data: listings, error } = await supabase
    .from('listings')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch listings: ${error.message}`);
  }

  console.log(`✓ Found ${listings.length} listings to process\n`);

  // Process each listing
  let updated = 0;
  let failed = 0;
  let unchanged = 0;

  for (let i = 0; i < listings.length; i++) {
    const listing = listings[i] as Listing;

    if ((i + 1) % 10 === 0) {
      process.stdout.write(`\rProcessing: ${i + 1}/${listings.length}`);
    }

    try {
      const combinedText = `${listing.raw_title} ${listing.raw_content}`;

      // Find product in catalog
      const product = findProduct(combinedText, listing.category, catalogData);

      // Extract capacity
      const capacity = extractCapacity(combinedText);

      // Normalize color
      const colorMapping = listing.color_raw && product
        ? normalizeColor(listing.color_raw, product.colors)
        : null;

      // Build normalized key
      const normalizedKey = buildNormalizedKey(listing.category, product, capacity);

      // Determine stats inclusion
      const statsIncluded = shouldIncludeInStats(
        listing.category,
        product,
        capacity,
        colorMapping
      );

      // Calculate confidence
      let confidence = listing.overall_confidence;
      if (product && capacity) {
        confidence = Math.max(confidence, 0.8);
      } else if (product || capacity) {
        confidence = Math.max(confidence, 0.7);
      }

      // Check if anything changed
      const hasChanges =
        listing.model !== (product?.product || null) ||
        listing.capacity !== capacity ||
        listing.color_series !== (colorMapping?.series || null) ||
        listing.color_family !== (colorMapping?.family || null) ||
        listing.normalized_key !== normalizedKey ||
        listing.stats_included !== statsIncluded ||
        listing.overall_confidence !== confidence;

      if (!hasChanges) {
        unchanged++;
        continue;
      }

      // Update listing
      const { error: updateError } = await supabase
        .from('listings')
        .update({
          model: product?.product || null,
          capacity,
          color_series: colorMapping?.series || listing.color_series,
          color_family: colorMapping?.family || listing.color_family,
          normalized_key: normalizedKey,
          stats_included: statsIncluded,
          overall_confidence: confidence,
        })
        .eq('id', listing.id);

      if (updateError) {
        console.error(`\n✗ Failed to update listing ${listing.id}: ${updateError.message}`);
        failed++;
      } else {
        updated++;
      }
    } catch (err) {
      console.error(`\n✗ Error processing listing ${listing.id}:`, err);
      failed++;
    }
  }

  console.log(`\n\n=== Cleaning Summary ===`);
  console.log(`Total listings: ${listings.length}`);
  console.log(`✓ Updated: ${updated}`);
  console.log(`→ Unchanged: ${unchanged}`);
  console.log(`✗ Failed: ${failed}`);
}

// Run script
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
