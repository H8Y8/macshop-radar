import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function directUpdate() {
  const supabase = getSupabaseClient();

  console.log('=== Direct SQL update ===\n');

  const ids = [
    '01a6ba40-5edb-4be1-86b2-35c4639a3b68',
    'db5dc0c8-35c5-46a5-bbf5-b2cdc59cb07a'
  ];

  for (const id of ids) {
    console.log(`Updating ID: ${id}`);

    const { data, error, count } = await supabase
      .from('listings')
      .update({ stats_included: false })
      .eq('id', id)
      .select();

    if (error) {
      console.error(`  ❌ Error: ${error.message}`);
      console.error(`  Details:`, error);
    } else {
      console.log(`  ✅ Updated successfully`);
      console.log(`  Returned data:`, data);
      console.log(`  Count:`, count);
    }
    console.log('');
  }

  // Verify immediately
  console.log('=== Immediate verification ===\n');

  for (const id of ids) {
    const { data, error } = await supabase
      .from('listings')
      .select('raw_title, stats_included')
      .eq('id', id)
      .single();

    if (error) {
      console.error(`Error fetching ${id}:`, error);
    } else {
      console.log(`${data.raw_title}`);
      console.log(`  stats_included: ${data.stats_included}`);
    }
  }
}

directUpdate().catch(console.error);
