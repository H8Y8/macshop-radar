/**
 * Check iPhone 15 Pro Max listings for incorrect normalized_key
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

async function checkListings() {
  console.log('🔍 Checking iPhone 15 Pro Max listings...\n');

  // Check for listings with model = "iPhone 15 Pro Max" but wrong normalized_key
  const { data: wrongKeyListings, error: error1 } = await supabase
    .from('listings')
    .select('id, model, normalized_key, capacity, color_series, raw_title, post_time')
    .eq('model', 'iPhone 15 Pro Max')
    .not('normalized_key', 'like', 'iphone::iPhone 15 Pro Max::%')
    .order('post_time', { ascending: false })
    .limit(20);

  if (error1) {
    console.error('❌ Error fetching wrong key listings:', error1);
  } else {
    console.log(`Found ${wrongKeyListings?.length || 0} listings with model="iPhone 15 Pro Max" but wrong normalized_key:\n`);
    if (wrongKeyListings && wrongKeyListings.length > 0) {
      wrongKeyListings.forEach((listing) => {
        console.log(`  - ID: ${listing.id}`);
        console.log(`    Model: ${listing.model}`);
        console.log(`    Normalized Key: ${listing.normalized_key}`);
        console.log(`    Capacity: ${listing.capacity}`);
        console.log(`    Title: ${listing.raw_title}`);
        console.log('');
      });
    }
  }

  console.log('\n' + '='.repeat(80) + '\n');

  // Check for listings with normalized_key = "iphone::iPhone 15 Pro Max::*" but wrong model
  const { data: wrongModelListings, error: error2 } = await supabase
    .from('listings')
    .select('id, model, normalized_key, capacity, color_series, raw_title, post_time')
    .like('normalized_key', 'iphone::iPhone 15 Pro Max::%')
    .neq('model', 'iPhone 15 Pro Max')
    .order('post_time', { ascending: false })
    .limit(20);

  if (error2) {
    console.error('❌ Error fetching wrong model listings:', error2);
  } else {
    console.log(`Found ${wrongModelListings?.length || 0} listings with normalized_key="iphone::iPhone 15 Pro Max::*" but wrong model:\n`);
    if (wrongModelListings && wrongModelListings.length > 0) {
      wrongModelListings.forEach((listing) => {
        console.log(`  - ID: ${listing.id}`);
        console.log(`    Model: ${listing.model}`);
        console.log(`    Normalized Key: ${listing.normalized_key}`);
        console.log(`    Capacity: ${listing.capacity}`);
        console.log(`    Title: ${listing.raw_title}`);
        console.log('');
      });
    }
  }

  console.log('\n' + '='.repeat(80) + '\n');

  // Show recent iPhone 15 Pro Max 256GB listings
  const { data: recentListings, error: error3 } = await supabase
    .from('listings')
    .select('id, model, normalized_key, capacity, color_series, raw_title, post_time')
    .eq('normalized_key', 'iphone::iPhone 15 Pro Max::256')
    .eq('post_intent', 'sale')
    .order('post_time', { ascending: false })
    .limit(10);

  if (error3) {
    console.error('❌ Error fetching recent listings:', error3);
  } else {
    console.log(`Recent iPhone 15 Pro Max 256GB listings (${recentListings?.length || 0}):\n`);
    if (recentListings && recentListings.length > 0) {
      recentListings.forEach((listing) => {
        console.log(`  - ${listing.model} ${listing.capacity}GB · ${listing.color_series || '—'}`);
        console.log(`    Key: ${listing.normalized_key}`);
        console.log(`    Time: ${new Date(listing.post_time).toLocaleString('zh-TW')}`);
        console.log(`    Title: ${listing.raw_title.substring(0, 60)}...`);
        console.log('');
      });
    }
  }
}

checkListings().catch(console.error);
