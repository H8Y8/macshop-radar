#!/usr/bin/env ts-node
/**
 * 批次重新處理 iPhone 17 系列記錄的顏色
 */

import * as fs from 'fs';
import * as path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  loadCatalog,
  twoStageColorMatch,
  determineColorFamily,
  type CatalogEntry,
  type Category
} from '../packages/shared/normalization/dist/index.js';
import * as dotenv from 'dotenv';

// 載入 .env.local
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
  console.log('✓ 已載入 .env.local');
} else {
  dotenv.config();
  console.log('✓ 已載入 .env');
}

// 配置
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const CATALOG_PATH = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');
const BATCH_SIZE = 100;

// iPhone 17 系列型號
const IPHONE_17_MODELS = [
  'iPhone 17',
  'iPhone 17 Pro',
  'iPhone 17 Pro Max',
  'iPhone Air'
];

interface ListingRecord {
  id: string;
  category: Category;
  model: string | null;
  raw_title: string;
  raw_content: string | null;
  color_raw: string | null;
  color_series: string | null;
  color_family: string | null;
}

interface UpdateStats {
  total: number;
  catalogMatch: number;
  fuzzyMatch: number;
  noMatch: number;
  updated: number;
}

class iPhone17ColorReprocessor {
  private supabase: SupabaseClient;
  private catalogEntries: CatalogEntry[];
  private catalogByCategory: Map<Category, CatalogEntry[]>;

  constructor() {
    if (!SUPABASE_URL || !SUPABASE_KEY) {
      throw new Error('請設置 SUPABASE_URL 和 SUPABASE_KEY 環境變數');
    }

    this.supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
    this.catalogEntries = [];
    this.catalogByCategory = new Map();
  }

  async loadCatalogData(): Promise<void> {
    try {
      const rawData = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
      this.catalogEntries = loadCatalog(rawData);

      for (const entry of this.catalogEntries) {
        if (!this.catalogByCategory.has(entry.category)) {
          this.catalogByCategory.set(entry.category, []);
        }
        this.catalogByCategory.get(entry.category)!.push(entry);
      }

      console.log(`✓ 已載入 Apple Catalog: ${this.catalogEntries.length} 個產品`);
    } catch (error) {
      throw new Error(`載入 catalog 失敗: ${error}`);
    }
  }

  async fetchIPhone17Records(): Promise<ListingRecord[]> {
    const records: ListingRecord[] = [];

    console.log('\n正在查詢 iPhone 17 系列記錄...');

    for (const model of IPHONE_17_MODELS) {
      const { data, error } = await this.supabase
        .from('listings')
        .select('id, category, model, raw_title, raw_content, color_raw, color_series, color_family')
        .eq('category', 'iphone')
        .eq('model', model);

      if (error) {
        console.error(`查詢 ${model} 失敗:`, error.message);
        continue;
      }

      if (data && data.length > 0) {
        console.log(`  找到 ${data.length} 筆 ${model} 記錄`);
        records.push(...(data as ListingRecord[]));
      }
    }

    return records;
  }

  findCatalogEntry(record: ListingRecord): CatalogEntry | null {
    const entries = this.catalogByCategory.get(record.category) || [];

    if (!record.model) {
      return null;
    }

    for (const entry of entries) {
      if (entry.product === record.model) {
        return entry;
      }
    }

    for (const entry of entries) {
      if (record.model.includes(entry.product) || entry.product.includes(record.model)) {
        return entry;
      }
    }

    return null;
  }

  reprocessColor(record: ListingRecord): {
    color_raw: string | null;
    color_series: string | null;
    color_family: string | null;
    matchMethod: 'catalog' | 'fuzzy' | 'none';
    confidence: number;
  } | null {
    const catalogEntry = this.findCatalogEntry(record);
    const text = `${record.raw_title} ${record.raw_content || ''}`;

    const matchResult = twoStageColorMatch(
      record.color_raw,
      text,
      catalogEntry
    );

    if (matchResult.matchMethod === 'none') {
      return null;
    }

    const family = determineColorFamily(matchResult.series);

    const hasChanged =
      matchResult.series !== record.color_series ||
      family !== record.color_family;

    if (!hasChanged) {
      return null;
    }

    return {
      color_raw: record.color_raw,
      color_series: matchResult.series,
      color_family: family,
      matchMethod: matchResult.matchMethod,
      confidence: matchResult.confidence
    };
  }

  async batchUpdate(
    updates: Array<{
      id: string;
      color_series: string | null;
      color_family: string | null;
    }>
  ): Promise<number> {
    let successCount = 0;

    for (const update of updates) {
      try {
        const { error } = await this.supabase
          .from('listings')
          .update({
            color_series: update.color_series,
            color_family: update.color_family,
            last_analyzed_at: new Date().toISOString()
          })
          .eq('id', update.id);

        if (!error) {
          successCount++;
        }
      } catch (error) {
        console.error(`更新記錄 ${update.id} 失敗:`, error);
      }
    }

    return successCount;
  }

  async process(dryRun: boolean = true): Promise<void> {
    const stats: UpdateStats = {
      total: 0,
      catalogMatch: 0,
      fuzzyMatch: 0,
      noMatch: 0,
      updated: 0
    };

    console.log('\n' + '='.repeat(60));
    console.log(`開始處理 iPhone 17 系列顏色重新匹配 (dry_run=${dryRun})`);
    console.log('='.repeat(60) + '\n');

    await this.loadCatalogData();

    const records = await this.fetchIPhone17Records();
    stats.total = records.length;
    console.log(`\n找到 ${records.length} 筆 iPhone 17 系列記錄需要處理\n`);

    if (records.length === 0) {
      console.log('沒有 iPhone 17 系列記錄需要處理');
      return;
    }

    const updates: Array<{
      id: string;
      color_series: string | null;
      color_family: string | null;
    }> = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];

      if ((i + 1) % 10 === 0) {
        console.log(`處理進度: ${i + 1}/${records.length}`);
      }

      const result = this.reprocessColor(record);

      if (!result) {
        stats.noMatch++;
        continue;
      }

      if (result.matchMethod === 'catalog') {
        stats.catalogMatch++;
      } else if (result.matchMethod === 'fuzzy') {
        stats.fuzzyMatch++;
      }

      console.log(`  ${record.model}: ${record.color_raw} → ${result.color_series} (${result.color_family})`);

      updates.push({
        id: record.id,
        color_series: result.color_series,
        color_family: result.color_family
      });

      if (!dryRun && updates.length >= BATCH_SIZE) {
        const updated = await this.batchUpdate(updates);
        stats.updated += updated;
        console.log(`  已更新 ${stats.updated} 筆記錄`);
        updates.length = 0;
      }
    }

    if (!dryRun && updates.length > 0) {
      const updated = await this.batchUpdate(updates);
      stats.updated += updated;
    }

    console.log('\n' + '='.repeat(60));
    console.log('處理完成摘要:');
    console.log('='.repeat(60));
    console.log(`總記錄數: ${stats.total}`);
    console.log(`Catalog 直接匹配: ${stats.catalogMatch} (${((stats.catalogMatch / stats.total) * 100).toFixed(1)}%)`);
    console.log(`模糊匹配: ${stats.fuzzyMatch} (${((stats.fuzzyMatch / stats.total) * 100).toFixed(1)}%)`);
    console.log(`無匹配: ${stats.noMatch} (${((stats.noMatch / stats.total) * 100).toFixed(1)}%)`);

    if (!dryRun) {
      console.log(`已更新: ${stats.updated}`);
    } else {
      console.log('\n(Dry run 模式 - 未實際更新資料庫)');
    }
    console.log('='.repeat(60) + '\n');
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes('--no-dry-run');

  try {
    const processor = new iPhone17ColorReprocessor();
    await processor.process(dryRun);
  } catch (error) {
    console.error('錯誤:', error);
    process.exit(1);
  }
}

main();
