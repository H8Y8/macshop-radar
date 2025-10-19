#!/usr/bin/env ts-node
/**
 * 修復 iPhone 17 系列的 model 欄位規範化問題
 * 問題: 資料庫中標題為 "iPhone 17 Pro" 的記錄被錯誤地標記為 model="iPhone 17"
 */

import * as fs from 'fs';
import * as path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { buildNormalizedKey } from '../packages/shared/normalization/dist/index.js';
import * as dotenv from 'dotenv';

const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
  console.log('✓ 已載入 .env.local');
} else {
  dotenv.config();
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

interface ListingRecord {
  id: string;
  model: string | null;
  raw_title: string;
  capacity: number | null;
}

interface UpdateStats {
  total: number;
  proMax: number;
  pro: number;
  air: number;
  unchanged: number;
  updated: number;
}

class iPhone17ModelFixer {
  private supabase: SupabaseClient;

  constructor() {
    if (!SUPABASE_URL || !SUPABASE_KEY) {
      throw new Error('請設置 SUPABASE_URL 和 SUPABASE_KEY 環境變數');
    }
    this.supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  async fetchRecords(): Promise<ListingRecord[]> {
    console.log('\n正在查詢可能需要修復的 iPhone 17 記錄...');

    const { data, error } = await this.supabase
      .from('listings')
      .select('id, model, raw_title, capacity')
      .eq('category', 'iphone')
      .eq('model', 'iPhone 17');

    if (error) {
      throw new Error(`查詢失敗: ${error.message}`);
    }

    return (data || []) as ListingRecord[];
  }

  detectCorrectModel(record: ListingRecord): string | null {
    const titleLower = record.raw_title.toLowerCase();

    // 檢測順序很重要: Pro Max 必須在 Pro 之前
    if (titleLower.includes('pro max') || titleLower.includes('promax')) {
      return 'iPhone 17 Pro Max';
    }

    if (titleLower.includes('pro') && !titleLower.includes('air')) {
      return 'iPhone 17 Pro';
    }

    if (titleLower.includes('air')) {
      return 'iPhone Air';
    }

    // 如果沒有 Pro/Pro Max/Air,則確實是 iPhone 17
    return null; // 不需要更新
  }

  async updateRecord(
    id: string,
    newModel: string,
    capacity: number | null
  ): Promise<boolean> {
    try {
      // 重新計算 normalized_key
      const normalizedKey = buildNormalizedKey('iphone', {
        model: newModel,
        capacity: capacity || undefined
      });

      const { error } = await this.supabase
        .from('listings')
        .update({
          model: newModel,
          normalized_key: normalizedKey,
          last_analyzed_at: new Date().toISOString()
        })
        .eq('id', id);

      return !error;
    } catch (error) {
      console.error(`更新記錄 ${id} 失敗:`, error);
      return false;
    }
  }

  async process(dryRun: boolean = true): Promise<void> {
    const stats: UpdateStats = {
      total: 0,
      proMax: 0,
      pro: 0,
      air: 0,
      unchanged: 0,
      updated: 0
    };

    console.log('\n' + '='.repeat(60));
    console.log(`開始修復 iPhone 17 系列 model 欄位 (dry_run=${dryRun})`);
    console.log('='.repeat(60) + '\n');

    const records = await this.fetchRecords();
    stats.total = records.length;
    console.log(`找到 ${records.length} 筆 model='iPhone 17' 的記錄\n`);

    const updates: Array<{
      id: string;
      oldModel: string;
      newModel: string;
      title: string;
      capacity: number | null;
    }> = [];

    for (const record of records) {
      const correctModel = this.detectCorrectModel(record);

      if (!correctModel) {
        stats.unchanged++;
        continue;
      }

      // 統計
      if (correctModel === 'iPhone 17 Pro Max') {
        stats.proMax++;
      } else if (correctModel === 'iPhone 17 Pro') {
        stats.pro++;
      } else if (correctModel === 'iPhone Air') {
        stats.air++;
      }

      updates.push({
        id: record.id,
        oldModel: record.model || '',
        newModel: correctModel,
        title: record.raw_title,
        capacity: record.capacity
      });

      // 顯示前 10 筆範例
      if (updates.length <= 10) {
        console.log(`  ${record.model} → ${correctModel}`);
        console.log(`    Title: ${record.raw_title}`);
      }
    }

    if (updates.length > 10) {
      console.log(`  ... 還有 ${updates.length - 10} 筆需要更新\n`);
    }

    // 執行更新
    if (!dryRun && updates.length > 0) {
      console.log(`\n開始更新 ${updates.length} 筆記錄...`);

      for (let i = 0; i < updates.length; i++) {
        const update = updates[i];
        const success = await this.updateRecord(
          update.id,
          update.newModel,
          update.capacity
        );

        if (success) {
          stats.updated++;
        }

        if ((i + 1) % 50 === 0) {
          console.log(`  已更新 ${i + 1}/${updates.length} 筆記錄`);
        }
      }
    }

    // 顯示統計
    console.log('\n' + '='.repeat(60));
    console.log('處理完成摘要:');
    console.log('='.repeat(60));
    console.log(`總記錄數: ${stats.total}`);
    console.log(`需要更新為 iPhone 17 Pro Max: ${stats.proMax}`);
    console.log(`需要更新為 iPhone 17 Pro: ${stats.pro}`);
    console.log(`需要更新為 iPhone Air: ${stats.air}`);
    console.log(`不需更新 (已經是 iPhone 17): ${stats.unchanged}`);

    if (!dryRun) {
      console.log(`已成功更新: ${stats.updated}`);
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
    const fixer = new iPhone17ModelFixer();
    await fixer.process(dryRun);
  } catch (error) {
    console.error('錯誤:', error);
    process.exit(1);
  }
}

main();
