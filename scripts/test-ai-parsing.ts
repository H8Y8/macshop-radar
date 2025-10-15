/**
 * Test AI parsing with various sample posts
 */

import { parseWithGemini } from './gemini-parser';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

dotenv.config({ path: path.join(process.cwd(), '.env.local') });

const testCases = [
  {
    name: 'iPhone 15 Pro Max - Complete Info',
    title: '[販售] 新竹 iPhone 15 Pro Max 256GB 原色鈦金屬',
    content: `
[型號] iPhone 15 Pro Max
[規格] 256GB 原色鈦金屬
[保固] 2024/10 到期
[盒裝配件] 完整盒裝，充電線、說明書都在
[售價] 38000
[交易方式] 面交/郵寄
[交易地點] 新竹市區
[聯絡方式] 站內信
`,
  },
  {
    name: 'iPhone 13 Pro - Simplified',
    title: '[販售] 台北 iPhone 13 Pro 白 256',
    content: `
iPhone 13 Pro 256GB 白色
電池健康度86%
已過保
售價11500
台北面交
`,
  },
  {
    name: 'MacBook Pro - With Specs',
    title: '[販售] 高雄 MacBook Pro 14 M2 Pro',
    content: `
[型號] MacBook Pro 14吋
[規格] M2 Pro 晶片 / 16GB RAM / 512GB SSD
[年份] 2023
[顏色] 太空灰
[保固] 2025/03 到期
[售價] 52000
[交易方式] 面交為主
[交易地點] 高雄
`,
  },
  {
    name: 'iPad Air - Basic Info',
    title: '[販售] 桃園 iPad Air 5 藍色 64G',
    content: `
iPad Air 第五代
64GB 藍色
保固內
售價16000
桃園面交或郵寄
`,
  },
  {
    name: 'Multi-item Listing (Should Skip)',
    title: '[販售] 台北 iPhone 多機出清',
    content: `
1. iPhone 14 Pro 128GB 黑色 - 28000
2. iPhone 13 256GB 白色 - 18000
3. iPhone 12 mini 128GB 藍色 - 12000

台北面交
`,
  },
];

async function runTests() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not found');
  }

  const catalogPath = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');

  console.log('=== Testing Gemini AI Parsing ===\n');
  console.log(`Running ${testCases.length} test cases...\n`);

  for (const testCase of testCases) {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`Test: ${testCase.name}`);
    console.log(`${'='.repeat(60)}`);
    console.log(`Title: ${testCase.title}`);
    console.log(`Content: ${testCase.content.trim()}`);
    console.log('\nParsing...');

    try {
      const result = await parseWithGemini(
        testCase.title,
        testCase.content,
        apiKey,
        catalogPath
      );

      console.log('\n✅ Result:');
      console.log(JSON.stringify(result, null, 2));
      console.log(`\nConfidence: ${result.confidence}`);
      console.log(`Reasoning: ${result.reasoning}`);

      // Validate expected behavior
      if (testCase.name.includes('Multi-item') && result.confidence >= 0.5) {
        console.log('\n⚠️  WARNING: Multi-item listing should have low confidence!');
      }
    } catch (error) {
      console.error('\n❌ Error:', error);
    }
  }

  console.log('\n\n=== Test Complete ===\n');
}

runTests().catch(console.error);
