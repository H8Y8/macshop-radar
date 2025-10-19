import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function verifyFix() {
  const supabase = getSupabaseClient();

  console.log('=== Verifying fix for iPhone 15 Pro Max 256GB ===\n');

  // Check rolling_14d_stats
  const { data: stats, error: statsError } = await supabase
    .from('rolling_14d_stats')
    .select('*')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .eq('post_intent', 'sale')
    .single();

  if (statsError) {
    console.error('Error fetching stats:', statsError);
  } else {
    console.log('📊 Statistics (rolling_14d_stats):');
    console.log(`   Sample Size: ${stats.sample_size}`);
    console.log(`   Median Price: $${stats.median}`);
    console.log(`   Min Price: $${stats.min_price}`);
    console.log(`   Max Price: $${stats.max_price}`);
    console.log(`   Q1: $${stats.q1}`);
    console.log(`   Q3: $${stats.q3}`);
  }

  // Check actual listings that are included in stats
  const { data: includedListings, error: listingsError } = await supabase
    .from('listings')
    .select('raw_title, price_twd, post_time, stats_included')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .eq('post_intent', 'sale')
    .eq('stats_included', true)
    .gte('post_time', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString())
    .order('post_time', { ascending: false });

  if (listingsError) {
    console.error('Error fetching listings:', listingsError);
  } else {
    console.log(`\n📝 Recent listings (past 14 days, stats_included=true): ${includedListings.length}`);
    includedListings.forEach((listing, idx) => {
      console.log(`   ${idx + 1}. ${listing.raw_title} - $${listing.price_twd}`);
    });
  }

  // Check excluded listings
  const { data: excludedListings, error: excludedError } = await supabase
    .from('listings')
    .select('raw_title, price_twd, stats_included')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .eq('post_intent', 'sale')
    .eq('stats_included', false)
    .gte('post_time', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString())
    .order('post_time', { ascending: false });

  if (excludedError) {
    console.error('Error fetching excluded listings:', excludedError);
  } else if (excludedListings.length > 0) {
    console.log(`\n🚫 Excluded listings (past 14 days, stats_included=false): ${excludedListings.length}`);
    excludedListings.forEach((listing, idx) => {
      console.log(`   ${idx + 1}. ${listing.raw_title} - $${listing.price_twd}`);
    });
  }

  console.log('\n✅ Verification complete!');
  console.log('If you still see wrong listings on the website, try:');
  console.log('1. Clear your browser cache');
  console.log('2. Wait 10 minutes for API cache to expire');
  console.log('3. Restart your dev server');
}

verifyFix().catch(console.error);
