#!/usr/bin/env ts-node
/**
 * Debug script to check iPhone 17 records
 */

import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  loadCatalog,
  type CatalogEntry,
} from '../packages/shared/normalization/dist/index.js';
import * as dotenv from 'dotenv';

const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const CATALOG_PATH = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Missing env vars');
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  // Get 5 sample iPhone 17 records
  const { data, error } = await supabase
    .from('listings')
    .select('id, model, raw_title, raw_content, color_raw, color_series, color_family')
    .eq('category', 'iphone')
    .eq('model', 'iPhone 17')
    .limit(5);

  if (error) {
    console.error('Query error:', error);
    return;
  }

  console.log('\n=== Sample iPhone 17 Records ===\n');
  for (const record of data || []) {
    console.log('ID:', record.id);
    console.log('Model:', record.model);
    console.log('Title:', record.raw_title);
    console.log('Color Raw:', record.color_raw);
    console.log('Color Series:', record.color_series);
    console.log('Color Family:', record.color_family);
    console.log('---');
  }

  // Check catalog
  const rawData = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
  const catalogEntries = loadCatalog(rawData);

  console.log('\n=== iPhone 17 Catalog Entries ===\n');
  const iphone17Entries = catalogEntries.filter(e =>
    e.product.includes('iPhone 17') || e.product.includes('iPhone Air')
  );

  for (const entry of iphone17Entries) {
    console.log('Product:', entry.product);
    console.log('Colors:', entry.colors);
    console.log('Color Lookup keys:', Array.from(entry.colorLookup.keys()).slice(0, 10));
    console.log('---');
  }
}

main();
