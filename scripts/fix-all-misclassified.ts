import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function fixAllMisclassified() {
  const supabase = getSupabaseClient();

  console.log('=== Finding all misclassified listings ===\n');

  // 查找所有標題與 normalized_key 不匹配的記錄
  const { data: allListings, error } = await supabase
    .from('listings')
    .select('id, post_url, raw_title, normalized_key, model, capacity, stats_included')
    .order('post_time', { ascending: false })
    .limit(1000);

  if (error) {
    console.error('Error fetching listings:', error);
    return;
  }

  const toFix: string[] = [];

  allListings.forEach(listing => {
    const title = (listing.raw_title || '').toLowerCase();
    const normalizedKey = listing.normalized_key || '';

    // Check for iPhone 16 or iPhone 17 references (not in catalog yet)
    const titleHas16 = title.match(/iphone\s*16/);
    const titleHas17 = title.match(/iphone\s*17/);

    if (titleHas16 || titleHas17) {
      // These shouldn't be matched to anything yet, mark for exclusion
      if (listing.stats_included) {
        toFix.push(listing.post_url);
        console.log(`- ${listing.raw_title}`);
        console.log(`  Will exclude from stats (iPhone 16/17 not in catalog)`);
      }
      return;
    }

    // Check for other mismatches
    const keyHas15 = normalizedKey.includes('iPhone 15');
    const keyHas14 = normalizedKey.includes('iPhone 14');
    const keyHas7 = normalizedKey.includes('iPhone 7');

    const titleHas15 = title.match(/iphone\s*15/);
    const titleHas14 = title.match(/iphone\s*14/);
    const titleHas7 = title.match(/iphone\s*7(?!\d)/); // 7 but not 17

    // Detect clear mismatches
    if ((titleHas14 && !keyHas14) || (titleHas15 && !keyHas15) || (titleHas7 && !keyHas7)) {
      if (listing.stats_included && normalizedKey) {
        toFix.push(listing.post_url);
        console.log(`- ${listing.raw_title}`);
        console.log(`  Current key: ${normalizedKey}`);
        console.log(`  Will exclude from stats (mismatch detected)`);
      }
    }
  });

  console.log(`\n=== Total to fix: ${toFix.length} ===\n`);

  if (toFix.length === 0) {
    console.log('No listings to fix.');
    return;
  }

  // Batch update
  const { error: updateError } = await supabase
    .from('listings')
    .update({ stats_included: false })
    .in('post_url', toFix);

  if (updateError) {
    console.error('❌ Error updating listings:', updateError);
  } else {
    console.log(`✅ Successfully excluded ${toFix.length} listings from stats`);
  }

  console.log('\n=== Done ===');
  console.log('These listings are now excluded from statistics calculations.');
  console.log('When iPhone 16/17 are added to the catalog, you can re-process these listings.');
}

fixAllMisclassified().catch(console.error);
