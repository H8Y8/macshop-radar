import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function fixWithServiceRole() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing SUPABASE_URL or SERVICE_ROLE_KEY');
    return;
  }

  // Create client with service role key (bypasses RLS)
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  console.log('=== Using service role key to update listings ===\n');

  const ids = [
    '01a6ba40-5edb-4be1-86b2-35c4639a3b68', // iPhone 17 Pro Max
    'db5dc0c8-35c5-46a5-bbf5-b2cdc59cb07a'  // iPhone 16e
  ];

  for (const id of ids) {
    // First check current value
    const { data: before } = await supabase
      .from('listings')
      .select('raw_title, stats_included')
      .eq('id', id)
      .single();

    console.log(`Before: ${before?.raw_title}`);
    console.log(`  stats_included: ${before?.stats_included}`);

    // Update
    const { data, error } = await supabase
      .from('listings')
      .update({ stats_included: false })
      .eq('id', id)
      .select();

    if (error) {
      console.error(`  ❌ Error: ${error.message}`);
    } else {
      console.log(`  ✅ Update command sent`);
    }

    // Verify
    const { data: after } = await supabase
      .from('listings')
      .select('stats_included')
      .eq('id', id)
      .single();

    console.log(`After:  stats_included: ${after?.stats_included}`);
    console.log('');
  }

  console.log('=== Refreshing stats ===\n');

  const { error: refreshError } = await supabase.rpc('refresh_rolling_14d_stats');

  if (refreshError) {
    console.error('❌ Error refreshing stats:', refreshError);
  } else {
    console.log('✅ Stats refreshed');
  }

  console.log('\n=== Done ===');
}

fixWithServiceRole().catch(console.error);
