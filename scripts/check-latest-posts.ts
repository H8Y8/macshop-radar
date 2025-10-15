/**
 * Check latest posts in database vs PTT feed
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function checkLatestPosts() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Missing Supabase credentials');
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Fetch latest 10 posts from PTT
  console.log('=== Fetching PTT Feed ===\n');
  const response = await fetch('https://www.ptt.cc/atom/MacShop.xml');
  const xml = await response.text();

  const entryPattern = /<entry>(.*?)<\/entry>/gs;
  const entries = xml.match(entryPattern) || [];

  console.log(`Found ${entries.length} posts in PTT feed\n`);
  console.log('Top 10 posts from PTT:');

  const pttUrls: string[] = [];
  for (let i = 0; i < Math.min(10, entries.length); i++) {
    const entry = entries[i];
    const linkMatch = entry.match(/<link[^>]*href="([^"]*)"[^>]*>/);
    const titleMatch = entry.match(/<title>(.*?)<\/title>/);
    const publishedMatch = entry.match(/<published>(.*?)<\/published>/);

    if (linkMatch && titleMatch && publishedMatch) {
      const url = linkMatch[1];
      const title = titleMatch[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      const published = publishedMatch[1];

      pttUrls.push(url);
      console.log(`${i + 1}. ${title}`);
      console.log(`   URL: ${url}`);
      console.log(`   Published: ${published}`);
      console.log();
    }
  }

  // Check which ones exist in database
  console.log('\n=== Checking Database ===\n');

  for (const url of pttUrls) {
    const { data, error } = await supabase
      .from('listings')
      .select('post_url, post_time, created_at, raw_title')
      .eq('post_url', url)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error(`Error checking ${url}:`, error);
      continue;
    }

    if (data) {
      console.log(`✓ EXISTS: ${url}`);
      console.log(`  Title: ${data.raw_title}`);
      console.log(`  Post time: ${data.post_time}`);
      console.log(`  Inserted at: ${data.created_at}`);
    } else {
      console.log(`✗ NOT FOUND: ${url}`);
    }
    console.log();
  }

  // Show latest 10 posts in database
  console.log('\n=== Latest 10 Posts in Database ===\n');

  const { data: latestPosts, error: latestError } = await supabase
    .from('listings')
    .select('post_url, raw_title, post_time, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  if (latestError) {
    console.error('Error fetching latest posts:', latestError);
    return;
  }

  if (latestPosts) {
    latestPosts.forEach((post, i) => {
      console.log(`${i + 1}. ${post.raw_title}`);
      console.log(`   URL: ${post.post_url}`);
      console.log(`   Post time: ${post.post_time}`);
      console.log(`   Inserted at: ${post.created_at}`);
      console.log();
    });
  }
}

checkLatestPosts().catch(console.error);
