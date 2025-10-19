#!/usr/bin/env tsx
/**
 * 分析哪些顏色無法匹配到 catalog
 */

import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  loadCatalog,
  twoStageColorMatch,
  type CatalogEntry,
  type Category
} from '../packages/shared/normalization/dist/index.js';
import * as dotenv from 'dotenv';

const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const CATALOG_PATH = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');

interface MissingColorInfo {
  color_raw: string;
  model: string;
  category: Category;
  count: number;
  samples: string[];
}

async function main() {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_KEY!);
  const rawData = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
  const catalogEntries = loadCatalog(rawData);

  const catalogByCategory = new Map<Category, CatalogEntry[]>();
  for (const entry of catalogEntries) {
    if (!catalogByCategory.has(entry.category)) {
      catalogByCategory.set(entry.category, []);
    }
    catalogByCategory.get(entry.category)!.push(entry);
  }

  console.log('✓ 已載入 catalog\n');
  console.log('正在查詢匹配失敗的記錄...\n');

  // 查詢有 model 和 color_raw 的記錄
  const { data, error } = await supabase
    .from('listings')
    .select('id, category, model, raw_title, raw_content, color_raw, color_series')
    .not('model', 'is', null)
    .not('color_raw', 'is', null)
    .order('post_time', { ascending: false })
    .limit(1000);

  if (error) {
    throw new Error(`查詢失敗: ${error.message}`);
  }

  console.log(`✓ 已查詢 ${data.length} 筆記錄\n`);

  const missingColors = new Map<string, MissingColorInfo>();

  for (const record of data) {
    const catalogEntry = catalogByCategory.get(record.category)?.find(
      e => e.product === record.model ||
           record.model?.includes(e.product) ||
           e.product.includes(record.model || '')
    );

    if (!catalogEntry) {
      continue; // 跳過沒有 catalog entry 的
    }

    const text = `${record.raw_title} ${record.raw_content || ''}`;
    const matchResult = twoStageColorMatch(record.color_raw, text, catalogEntry);

    if (matchResult.matchMethod === 'none') {
      const key = `${record.color_raw}::${record.model}`;

      if (!missingColors.has(key)) {
        missingColors.set(key, {
          color_raw: record.color_raw,
          model: record.model,
          category: record.category,
          count: 0,
          samples: []
        });
      }

      const info = missingColors.get(key)!;
      info.count++;
      if (info.samples.length < 3) {
        info.samples.push(record.raw_title);
      }
    }
  }

  // 按出現次數排序
  const sorted = Array.from(missingColors.values())
    .sort((a, b) => b.count - a.count);

  console.log('='.repeat(80));
  console.log('無法匹配的顏色 (按出現頻率排序)');
  console.log('='.repeat(80));
  console.log(`總共找到 ${sorted.length} 種無法匹配的顏色組合\n`);

  for (let i = 0; i < Math.min(30, sorted.length); i++) {
    const info = sorted[i];
    console.log(`\n[${i + 1}] ${info.color_raw} (${info.model})`);
    console.log(`    Category: ${info.category}`);
    console.log(`    出現次數: ${info.count}`);
    console.log(`    範例標題:`);
    info.samples.forEach((title, idx) => {
      console.log(`      ${idx + 1}. ${title.substring(0, 70)}...`);
    });

    // 顯示該產品在 catalog 中有哪些顏色
    const catalogEntry = catalogByCategory.get(info.category)?.find(
      e => e.product === info.model ||
           info.model.includes(e.product) ||
           e.product.includes(info.model)
    );

    if (catalogEntry) {
      console.log(`    Catalog 可用顏色: ${catalogEntry.colors.join(', ')}`);
    }
  }

  console.log('\n' + '='.repeat(80));
}

main().catch(console.error);
