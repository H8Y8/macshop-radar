import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../apps/web/src/lib/supabase';

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from apps/web/.env.local
config({ path: resolve(__dirname, '../apps/web/.env.local') });

async function checkListings() {
  const supabase = getSupabaseClient();

  const urls = [
    'https://www.ptt.cc/bbs/MacShop/M.1760514227.A.DF2.html',
    'https://www.ptt.cc/bbs/MacShop/M.1760434096.A.BA2.html'
  ];

  for (const url of urls) {
    const { data, error } = await supabase
      .from('listings')
      .select('id, raw_title, stats_included, normalized_key')
      .eq('post_url', url)
      .single();

    if (error) {
      console.error(`Error fetching ${url}:`, error);
    } else {
      console.log(`\n${data.raw_title}`);
      console.log(`  URL: ${url}`);
      console.log(`  ID: ${data.id}`);
      console.log(`  stats_included: ${data.stats_included}`);
      console.log(`  normalized_key: ${data.normalized_key}`);
    }
  }
}

checkListings().catch(console.error);
