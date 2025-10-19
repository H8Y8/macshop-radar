import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function refreshStats() {
  const supabase = getSupabaseClient();

  console.log('=== Refreshing rolling_14d_stats materialized view ===\n');

  const { data, error } = await supabase.rpc('refresh_rolling_14d_stats');

  if (error) {
    console.error('❌ Error refreshing stats:', error);
    return;
  }

  console.log('✅ Successfully refreshed rolling_14d_stats');
  console.log('\nThe statistics have been updated to exclude misclassified listings.');
  console.log('Your product detail pages should now show correct data.');
}

refreshStats().catch(console.error);
