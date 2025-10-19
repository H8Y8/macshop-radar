/**
 * Fix misclassified iPhone models in the database
 *
 * Finds listings where raw_title contains "iPhone 16" or "iPhone 17"
 * but model field is set to a different iPhone model.
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

// Load environment variables
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

interface MisclassifiedListing {
  id: string;
  model: string;
  normalized_key: string | null;
  capacity: number | null;
  raw_title: string;
  correct_model: string;
  correct_normalized_key: string;
}

/**
 * Detect the correct iPhone model from title
 */
function detectCorrectModel(title: string): string | null {
  const lower = title.toLowerCase().replace(/\s+/g, ' ').trim();

  // Helper function to check if string matches iPhone model pattern
  const hasModel = (num: string, variant?: string) => {
    const patterns = [
      `iphone${num}${variant ? ` ${variant}` : ''}`,
      `iphone ${num}${variant ? ` ${variant}` : ''}`,
      `iphone${num}${variant ? variant : ''}`, // Without space
    ];
    return patterns.some(p => lower.includes(p));
  };

  // Check for iPhone 17 variants (most specific first)
  if (hasModel('17', 'pro max') || hasModel('17', 'promax')) {
    return 'iPhone 17 Pro Max';
  }
  if (hasModel('17', 'pro') && !hasModel('17', 'pro max') && !hasModel('17', 'promax')) {
    return 'iPhone 17 Pro';
  }
  if (hasModel('17', 'air')) {
    return 'iPhone 17'; // iPhone 17 Air → iPhone 17
  }
  if (hasModel('17')) {
    return 'iPhone 17';
  }

  // Check for iPhone 16 variants (most specific first)
  if (hasModel('16', 'pro max') || hasModel('16', 'promax')) {
    return 'iPhone 16 Pro Max';
  }
  if (hasModel('16', 'pro') && !hasModel('16', 'pro max') && !hasModel('16', 'promax')) {
    return 'iPhone 16 Pro';
  }
  if (hasModel('16', 'plus')) {
    return 'iPhone 16 Plus';
  }
  if (lower.includes('iphone16e') || lower.includes('iphone 16e')) {
    return 'iPhone 16e';
  }
  if (hasModel('16')) {
    return 'iPhone 16';
  }

  return null;
}

/**
 * Generate correct normalized_key for iPhone
 */
function generateNormalizedKey(model: string, capacity: number | null): string {
  if (!capacity) {
    // If no capacity, use model-only key format
    return `iphone::${model}`;
  }
  return `iphone::${model}::${capacity}`;
}

/**
 * Find misclassified iPhone listings
 */
async function findMisclassifiedListings(): Promise<MisclassifiedListing[]> {
  console.log('🔍 Searching for misclassified iPhone listings...\n');

  const misclassified: MisclassifiedListing[] = [];

  // Check for titles mentioning iPhone 16 or 17
  const patterns = [
    'iphone 16 pro max', 'iphone16 pro max',
    'iphone 16 pro', 'iphone16 pro',
    'iphone 16 plus', 'iphone16 plus',
    'iphone 16e',
    'iphone 16', 'iphone16',
    'iphone 17 pro max', 'iphone17 pro max',
    'iphone 17 pro', 'iphone17 pro',
    'iphone 17', 'iphone17',
  ];

  for (const pattern of patterns) {
    const { data, error } = await supabase
      .from('listings')
      .select('id, model, normalized_key, capacity, raw_title')
      .ilike('raw_title', `%${pattern}%`)
      .eq('category', 'iphone');

    if (error) {
      console.error(`❌ Error searching for "${pattern}":`, error);
      continue;
    }

    if (data && data.length > 0) {
      for (const listing of data) {
        const correctModel = detectCorrectModel(listing.raw_title);

        // Only flag if detected model is different from current model
        if (correctModel && correctModel !== listing.model) {
          const correctKey = generateNormalizedKey(correctModel, listing.capacity);

          misclassified.push({
            id: listing.id,
            model: listing.model,
            normalized_key: listing.normalized_key,
            capacity: listing.capacity,
            raw_title: listing.raw_title,
            correct_model: correctModel,
            correct_normalized_key: correctKey,
          });
        }
      }
    }
  }

  // Remove duplicates by ID
  const uniqueMap = new Map<string, MisclassifiedListing>();
  for (const item of misclassified) {
    uniqueMap.set(item.id, item);
  }

  return Array.from(uniqueMap.values());
}

/**
 * Fix misclassified listings
 */
async function fixMisclassifiedListings(listings: MisclassifiedListing[], dryRun: boolean = true) {
  console.log(`\n${'='.repeat(80)}\n`);
  console.log(`${dryRun ? '🧪 DRY RUN MODE' : '✅ FIXING MODE'}\n`);
  console.log(`Found ${listings.length} misclassified listings\n`);

  let fixed = 0;
  let failed = 0;

  for (const listing of listings) {
    console.log(`\n📝 Listing: ${listing.id}`);
    console.log(`   Title: ${listing.raw_title.substring(0, 80)}...`);
    console.log(`   ❌ Current: ${listing.model} → ${listing.normalized_key}`);
    console.log(`   ✅ Correct: ${listing.correct_model} → ${listing.correct_normalized_key}`);

    if (!dryRun) {
      const { error } = await supabase
        .from('listings')
        .update({
          model: listing.correct_model,
          normalized_key: listing.correct_normalized_key,
        })
        .eq('id', listing.id);

      if (error) {
        console.log(`   ❌ Failed to update: ${error.message}`);
        failed++;
      } else {
        console.log(`   ✅ Updated successfully`);
        fixed++;
      }
    }
  }

  console.log(`\n${'='.repeat(80)}\n`);
  console.log('Summary:');
  console.log(`  Total found: ${listings.length}`);

  if (!dryRun) {
    console.log(`  Fixed: ${fixed}`);
    console.log(`  Failed: ${failed}`);
  } else {
    console.log(`  (Dry run - no changes made)`);
    console.log(`\nTo apply fixes, run:`);
    console.log(`  npx tsx scripts/fix-misclassified-iphone-models.ts --no-dry-run`);
  }
}

async function main() {
  const dryRun = !process.argv.includes('--no-dry-run');

  const misclassified = await findMisclassifiedListings();
  await fixMisclassifiedListings(misclassified, dryRun);
}

main().catch(console.error);
