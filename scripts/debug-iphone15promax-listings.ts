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

  // 查詢 iPhone 15 Pro Max 256GB 的 normalized_key 應該是什麼
  console.log('Expected normalized_key: iphone::iPhone 15 Pro Max::256\n');

  // 查詢最近的販售貼文
  const { data, error } = await supabase
    .from('listings')
    .select('id, normalized_key, model, capacity, raw_title, post_time, post_url')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .eq('post_intent', 'sale')
    .gte('post_time', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
    .order('post_time', { ascending: false })
    .limit(15);

  if (error) {
    console.error('Error:', error);
    return;
  }

  console.log(`Found ${data.length} listings for iPhone 15 Pro Max 256GB (past 90 days)\n`);

  data.forEach((listing, idx) => {
    console.log(`${idx + 1}. ${listing.raw_title}`);
    console.log(`   normalized_key: ${listing.normalized_key}`);
    console.log(`   model: ${listing.model}`);
    console.log(`   capacity: ${listing.capacity}`);
    console.log(`   post_time: ${listing.post_time}`);
    console.log(`   url: ${listing.post_url}`);
    console.log('');
  });

  // 也檢查是否有錯誤標記的資料
  console.log('\n=== Checking for potential data issues ===\n');

  const { data: allRecent, error: error2 } = await supabase
    .from('listings')
    .select('id, normalized_key, model, capacity, raw_title')
    .eq('post_intent', 'sale')
    .gte('post_time', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .order('post_time', { ascending: false })
    .limit(50);

  if (error2) {
    console.error('Error2:', error2);
    return;
  }

  // 查找包含 iPhone 16 或 iPhone 17 但 normalized_key 是 iPhone 15 Pro Max 的記錄
  const suspicious = allRecent.filter(l =>
    (l.raw_title?.includes('iPhone 16') || l.raw_title?.includes('iPhone 17')) &&
    l.normalized_key?.includes('iPhone 15 Pro Max')
  );

  if (suspicious.length > 0) {
    console.log(`⚠️  Found ${suspicious.length} suspicious listings:\n`);
    suspicious.forEach(listing => {
      console.log(`- Title: ${listing.raw_title}`);
      console.log(`  normalized_key: ${listing.normalized_key}`);
      console.log(`  model: ${listing.model}`);
      console.log('');
    });
  } else {
    console.log('✓ No suspicious data found');
  }
}

checkListings().catch(console.error);
