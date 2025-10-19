#!/usr/bin/env ts-node
/**
 * 批次重新處理資料庫中所有記錄的顏色
 * 使用兩階段顏色匹配策略：
 * 1. 第一階段：快速 catalog 直接匹配
 * 2. 第二階段：模糊匹配（僅在第一階段失敗時）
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
const BATCH_SIZE = 100; // 每批更新數量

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
  errors: number;
}

class ColorReprocessor {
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

  /**
   * 載入 Apple Catalog
   */
  async loadCatalogData(): Promise<void> {
    try {
      const rawData = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
      this.catalogEntries = loadCatalog(rawData);

      // 按類別分組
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

  /**
   * 查詢所有需要處理的記錄
   */
  async fetchRecords(limit: number = 0): Promise<ListingRecord[]> {
    const records: ListingRecord[] = [];
    const pageSize = 1000;
    let offset = 0;

    console.log('\n正在查詢資料庫記錄...');

    while (true) {
      const query = this.supabase
        .from('listings')
        .select('id, category, model, raw_title, raw_content, color_raw, color_series, color_family')
        .order('post_time', { ascending: false })
        .range(offset, offset + pageSize - 1);

      const { data, error } = await query;

      if (error) {
        throw new Error(`查詢失敗: ${error.message}`);
      }

      if (!data || data.length === 0) {
        break;
      }

      records.push(...(data as ListingRecord[]));

      if (limit > 0 && records.length >= limit) {
        return records.slice(0, limit);
      }

      if (data.length < pageSize) {
        break;
      }

      offset += pageSize;
      console.log(`  已查詢 ${records.length} 筆記錄...`);
    }

    return records;
  }

  /**
   * 找到產品對應的 catalog entry
   */
  findCatalogEntry(record: ListingRecord): CatalogEntry | null {
    const entries = this.catalogByCategory.get(record.category) || [];

    if (!record.model) {
      return null;
    }

    // 嘗試精確匹配 model
    for (const entry of entries) {
      if (entry.product === record.model) {
        return entry;
      }
    }

    // 嘗試模糊匹配
    for (const entry of entries) {
      if (record.model.includes(entry.product) || entry.product.includes(record.model)) {
        return entry;
      }
    }

    return null;
  }

  /**
   * 重新處理單筆記錄的顏色
   */
  reprocessColor(record: ListingRecord): {
    color_raw: string | null;
    color_series: string | null;
    color_family: string | null;
    matchMethod: 'catalog' | 'fuzzy' | 'none';
    confidence: number;
  } | null {
    const catalogEntry = this.findCatalogEntry(record);
    const text = `${record.raw_title} ${record.raw_content || ''}`;

    // 使用兩階段顏色匹配
    const matchResult = twoStageColorMatch(
      record.color_raw,
      text,
      catalogEntry
    );

    // 如果沒有匹配到，保持原值
    if (matchResult.matchMethod === 'none') {
      return null;
    }

    // 決定 color_family
    const family = determineColorFamily(matchResult.series);

    // 檢查是否有變化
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

  /**
   * 批次更新資料庫
   */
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

  /**
   * 處理所有記錄
   */
  async process(dryRun: boolean = true, limit: number = 0): Promise<void> {
    const stats: UpdateStats = {
      total: 0,
      catalogMatch: 0,
      fuzzyMatch: 0,
      noMatch: 0,
      updated: 0,
      errors: 0
    };

    console.log('\n' + '='.repeat(60));
    console.log(`開始處理顏色重新匹配 (dry_run=${dryRun})`);
    if (limit > 0) {
      console.log(`限制: ${limit} 筆記錄`);
    }
    console.log('='.repeat(60) + '\n');

    // 載入 catalog
    await this.loadCatalogData();

    // 查詢記錄
    const records = await this.fetchRecords(limit);
    stats.total = records.length;
    console.log(`\n找到 ${records.length} 筆記錄需要處理\n`);

    // 處理記錄
    const updates: Array<{
      id: string;
      color_series: string | null;
      color_family: string | null;
    }> = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];

      if ((i + 1) % 100 === 0) {
        console.log(`處理進度: ${i + 1}/${records.length}`);
      }

      const result = this.reprocessColor(record);

      if (!result) {
        stats.noMatch++;
        continue;
      }

      // 統計
      if (result.matchMethod === 'catalog') {
        stats.catalogMatch++;
      } else if (result.matchMethod === 'fuzzy') {
        stats.fuzzyMatch++;
      }

      // 收集更新
      updates.push({
        id: record.id,
        color_series: result.color_series,
        color_family: result.color_family
      });

      // 每批次更新
      if (!dryRun && updates.length >= BATCH_SIZE) {
        const updated = await this.batchUpdate(updates);
        stats.updated += updated;
        console.log(`  已更新 ${stats.updated} 筆記錄`);
        updates.length = 0; // 清空
      }
    }

    // 更新剩餘記錄
    if (!dryRun && updates.length > 0) {
      const updated = await this.batchUpdate(updates);
      stats.updated += updated;
    }

    // 顯示統計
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

// 主程式
async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes('--no-dry-run');
  const limitIndex = args.indexOf('--limit');
  const limit = limitIndex >= 0 ? parseInt(args[limitIndex + 1]) : 0;

  try {
    const processor = new ColorReprocessor();
    await processor.process(dryRun, limit);
  } catch (error) {
    console.error('錯誤:', error);
    process.exit(1);
  }
}

main();
