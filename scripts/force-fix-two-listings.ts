import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function forceFix() {
  const supabase = getSupabaseClient();

  console.log('=== Force fixing the two problematic listings ===\n');

  // First, let's find them by title pattern
  const { data: listings, error: fetchError } = await supabase
    .from('listings')
    .select('id, post_url, raw_title, normalized_key, stats_included')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .gte('post_time', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString());

  if (fetchError) {
    console.error('Error fetching listings:', fetchError);
    return;
  }

  const toFix = listings.filter(l => {
    const title = (l.raw_title || '').toLowerCase();
    return (title.includes('iphone 17') || title.includes('iphone16e') || title.includes('iphone 16e')) && l.stats_included;
  });

  console.log(`Found ${toFix.length} listings to fix:\n`);

  for (const listing of toFix) {
    console.log(`- ${listing.raw_title}`);
    console.log(`  ID: ${listing.id}`);
    console.log(`  URL: ${listing.post_url}`);
    console.log(`  Current stats_included: ${listing.stats_included}`);

    // Update by ID (more reliable than URL)
    const { error: updateError } = await supabase
      .from('listings')
      .update({ stats_included: false })
      .eq('id', listing.id);

    if (updateError) {
      console.error(`  ❌ Failed: ${updateError.message}`);
    } else {
      console.log(`  ✅ Successfully set stats_included=false`);
    }
    console.log('');
  }

  console.log('=== Done ===');
  console.log('Now refreshing stats...\n');

  // Refresh stats
  const { error: refreshError } = await supabase.rpc('refresh_rolling_14d_stats');

  if (refreshError) {
    console.error('❌ Error refreshing stats:', refreshError);
  } else {
    console.log('✅ Stats refreshed successfully');
  }
}

forceFix().catch(console.error);
