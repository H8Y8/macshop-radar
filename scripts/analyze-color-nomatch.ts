#!/usr/bin/env tsx
/**
 * 分析顏色未匹配的記錄，找出原因
 */

import * as fs from 'fs';
import * as path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  loadCatalog,
  twoStageColorMatch,
  type CatalogEntry,
  type Category
} from '../packages/shared/normalization/dist/index.js';
import * as dotenv from 'dotenv';

// 載入 .env.local
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
  console.log('✓ 已載入 .env.local');
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const CATALOG_PATH = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');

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

interface AnalysisStats {
  total: number;
  noModel: number;
  noColorRaw: number;
  noCatalogEntry: number;
  alreadyCorrect: number;
  matchMethodNone: number;
  samples: {
    noModel: ListingRecord[];
    noColorRaw: ListingRecord[];
    noCatalogEntry: ListingRecord[];
    alreadyCorrect: ListingRecord[];
    matchMethodNone: ListingRecord[];
  };
}

class ColorNoMatchAnalyzer {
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
    const rawData = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
    this.catalogEntries = loadCatalog(rawData);

    for (const entry of this.catalogEntries) {
      if (!this.catalogByCategory.has(entry.category)) {
        this.catalogByCategory.set(entry.category, []);
      }
      this.catalogByCategory.get(entry.category)!.push(entry);
    }

    console.log(`✓ 已載入 Apple Catalog: ${this.catalogEntries.length} 個產品\n`);
  }

  async fetchRandomSample(limit: number = 500): Promise<ListingRecord[]> {
    const { data, error } = await this.supabase
      .from('listings')
      .select('id, category, model, raw_title, raw_content, color_raw, color_series, color_family')
      .order('post_time', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`查詢失敗: ${error.message}`);
    }

    return (data as ListingRecord[]) || [];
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

  analyzeRecord(record: ListingRecord): {
    reason: 'noModel' | 'noColorRaw' | 'noCatalogEntry' | 'alreadyCorrect' | 'matchMethodNone' | 'wouldUpdate';
    matchResult?: any;
  } {
    // 檢查1: 沒有 model
    if (!record.model) {
      return { reason: 'noModel' };
    }

    // 檢查2: 找不到 catalog entry
    const catalogEntry = this.findCatalogEntry(record);
    if (!catalogEntry) {
      return { reason: 'noCatalogEntry' };
    }

    // 檢查3: 沒有 color_raw
    if (!record.color_raw) {
      return { reason: 'noColorRaw' };
    }

    // 執行顏色匹配
    const text = `${record.raw_title} ${record.raw_content || ''}`;
    const matchResult = twoStageColorMatch(
      record.color_raw,
      text,
      catalogEntry
    );

    // 檢查4: 匹配失敗
    if (matchResult.matchMethod === 'none') {
      return { reason: 'matchMethodNone', matchResult };
    }

    // 檢查5: 已經正確（不需要更新）
    const wouldUpdateColorSeries = matchResult.series !== record.color_series;
    if (!wouldUpdateColorSeries) {
      return { reason: 'alreadyCorrect', matchResult };
    }

    return { reason: 'wouldUpdate', matchResult };
  }

  async analyze(sampleSize: number = 500): Promise<void> {
    console.log('='.repeat(60));
    console.log(`開始分析未匹配記錄 (樣本數: ${sampleSize})`);
    console.log('='.repeat(60) + '\n');

    await this.loadCatalogData();

    const records = await this.fetchRandomSample(sampleSize);
    console.log(`✓ 已查詢 ${records.length} 筆樣本記錄\n`);

    const stats: AnalysisStats = {
      total: records.length,
      noModel: 0,
      noColorRaw: 0,
      noCatalogEntry: 0,
      alreadyCorrect: 0,
      matchMethodNone: 0,
      samples: {
        noModel: [],
        noColorRaw: [],
        noCatalogEntry: [],
        alreadyCorrect: [],
        matchMethodNone: []
      }
    };

    for (const record of records) {
      const analysis = this.analyzeRecord(record);

      switch (analysis.reason) {
        case 'noModel':
          stats.noModel++;
          if (stats.samples.noModel.length < 5) {
            stats.samples.noModel.push(record);
          }
          break;
        case 'noColorRaw':
          stats.noColorRaw++;
          if (stats.samples.noColorRaw.length < 5) {
            stats.samples.noColorRaw.push(record);
          }
          break;
        case 'noCatalogEntry':
          stats.noCatalogEntry++;
          if (stats.samples.noCatalogEntry.length < 5) {
            stats.samples.noCatalogEntry.push(record);
          }
          break;
        case 'alreadyCorrect':
          stats.alreadyCorrect++;
          if (stats.samples.alreadyCorrect.length < 5) {
            stats.samples.alreadyCorrect.push(record);
          }
          break;
        case 'matchMethodNone':
          stats.matchMethodNone++;
          if (stats.samples.matchMethodNone.length < 5) {
            stats.samples.matchMethodNone.push(record);
          }
          break;
      }
    }

    // 顯示統計
    console.log('='.repeat(60));
    console.log('分析結果:');
    console.log('='.repeat(60));
    console.log(`總樣本數: ${stats.total}`);
    console.log(`1. 無 model 欄位: ${stats.noModel} (${((stats.noModel / stats.total) * 100).toFixed(1)}%)`);
    console.log(`2. 無 color_raw 欄位: ${stats.noColorRaw} (${((stats.noColorRaw / stats.total) * 100).toFixed(1)}%)`);
    console.log(`3. 找不到 catalog entry: ${stats.noCatalogEntry} (${((stats.noCatalogEntry / stats.total) * 100).toFixed(1)}%)`);
    console.log(`4. 已經正確（無需更新）: ${stats.alreadyCorrect} (${((stats.alreadyCorrect / stats.total) * 100).toFixed(1)}%)`);
    console.log(`5. 匹配失敗 (matchMethod=none): ${stats.matchMethodNone} (${((stats.matchMethodNone / stats.total) * 100).toFixed(1)}%)`);
    console.log('='.repeat(60) + '\n');

    // 顯示樣本
    this.printSamples('1. 無 model 欄位範例', stats.samples.noModel);
    this.printSamples('2. 無 color_raw 欄位範例', stats.samples.noColorRaw);
    this.printSamples('3. 找不到 catalog entry 範例', stats.samples.noCatalogEntry);
    this.printSamples('4. 已經正確（無需更新）範例', stats.samples.alreadyCorrect);
    this.printSamples('5. 匹配失敗範例', stats.samples.matchMethodNone);
  }

  printSamples(title: string, samples: ListingRecord[]): void {
    if (samples.length === 0) {
      return;
    }

    console.log(`\n${title}:`);
    console.log('-'.repeat(60));

    for (let i = 0; i < samples.length; i++) {
      const record = samples[i];
      console.log(`\n[${i + 1}]`);
      console.log(`  Category: ${record.category}`);
      console.log(`  Model: ${record.model || '(null)'}`);
      console.log(`  Color Raw: ${record.color_raw || '(null)'}`);
      console.log(`  Color Series: ${record.color_series || '(null)'}`);
      console.log(`  Color Family: ${record.color_family || '(null)'}`);
      console.log(`  Title: ${record.raw_title.substring(0, 80)}...`);
    }

    console.log('-'.repeat(60));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const limitIndex = args.indexOf('--sample');
  const sampleSize = limitIndex >= 0 ? parseInt(args[limitIndex + 1]) : 500;

  try {
    const analyzer = new ColorNoMatchAnalyzer();
    await analyzer.analyze(sampleSize);
  } catch (error) {
    console.error('錯誤:', error);
    process.exit(1);
  }
}

main();
