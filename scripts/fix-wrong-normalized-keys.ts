import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function fixWrongNormalizedKeys() {
  const supabase = getSupabaseClient();

  console.log('=== Finding misclassified listings ===\n');

  // 查找所有標題與 normalized_key 不匹配的記錄
  const { data: allListings, error } = await supabase
    .from('listings')
    .select('id, post_url, raw_title, normalized_key, model, capacity')
    .order('post_time', { ascending: false })
    .limit(500);

  if (error) {
    console.error('Error fetching listings:', error);
    return;
  }

  const mismatches: any[] = [];

  allListings.forEach(listing => {
    const title = (listing.raw_title || '').toLowerCase();
    const normalizedKey = listing.normalized_key || '';

    // Check for obvious mismatches
    const titleHas16 = title.includes('iphone 16') || title.includes('iphone16');
    const titleHas17 = title.includes('iphone 17') || title.includes('iphone17');
    const titleHas15 = title.includes('iphone 15') || title.includes('iphone15');
    const titleHas14 = title.includes('iphone 14') || title.includes('iphone14');

    const keyHas15 = normalizedKey.includes('iPhone 15');
    const keyHas14 = normalizedKey.includes('iPhone 14');
    const keyHas16 = normalizedKey.includes('iPhone 16');
    const keyHas17 = normalizedKey.includes('iPhone 17');

    // Detect mismatches
    if ((titleHas16 && !keyHas16) || (titleHas17 && !keyHas17) ||
        (titleHas14 && !keyHas14) || (titleHas15 && !keyHas15)) {
      mismatches.push({
        id: listing.id,
        url: listing.post_url,
        title: listing.raw_title,
        current_normalized_key: normalizedKey,
        current_model: listing.model
      });
    }
  });

  console.log(`Found ${mismatches.length} misclassified listings:\n`);

  mismatches.forEach((item, idx) => {
    console.log(`${idx + 1}. ${item.title}`);
    console.log(`   Current normalized_key: ${item.current_normalized_key}`);
    console.log(`   Current model: ${item.current_model}`);
    console.log(`   URL: ${item.url}`);
    console.log('');
  });

  // Specifically fix the known bad ones
  console.log('\n=== Fixing known misclassified listings ===\n');

  const fixList = [
    {
      url: 'https://www.ptt.cc/bbs/MacShop/M.1760514227.A.DF2.html',
      expectedTitle: 'iphone 17 pro max',
      action: 'Mark as stats_included=false (iPhone 17 not in catalog yet)'
    },
    {
      url: 'https://www.ptt.cc/bbs/MacShop/M.1760434096.A.BA2.html',
      expectedTitle: 'iphone 16e',
      action: 'Mark as stats_included=false (iPhone 16e not in catalog)'
    }
  ];

  for (const item of fixList) {
    console.log(`Fixing: ${item.url}`);
    console.log(`Reason: ${item.action}\n`);

    const { error: updateError } = await supabase
      .from('listings')
      .update({ stats_included: false })
      .eq('post_url', item.url);

    if (updateError) {
      console.error(`  ❌ Failed to update: ${updateError.message}`);
    } else {
      console.log(`  ✅ Successfully marked stats_included=false`);
    }
  }

  console.log('\n=== Summary ===');
  console.log(`Total misclassified listings found: ${mismatches.length}`);
  console.log(`Manually fixed: ${fixList.length}`);
  console.log('\nRecommendation: Re-run the normalization process for all mismatched listings.');
}

fixWrongNormalizedKeys().catch(console.error);
