/**
 * Gemini AI Parser for PTT MacShop listings
 *
 * Uses Gemini 2.5 Flash-Lite to extract structured data from forum posts
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import * as fs from 'fs';
import * as path from 'path';

export interface GeminiParseResult {
  category: 'iphone' | 'ipad' | 'mac' | 'watch' | 'airpods' | null;
  product: string | null;
  model: string | null;
  capacity: number | null;
  color_raw: string | null;
  price_twd: number | null;
  trade_type: 'face_to_face' | 'shipping' | 'both' | null;
  location: string | null;
  chip: string | null;
  ram_gb: number | null;
  ssd_gb: number | null;
  year: number | null;
  confidence: number;
  reasoning: string;
}

/**
 * Initialize Gemini AI client
 */
function initGemini(apiKey: string) {
  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({
    model: 'gemini-2.5-flash-lite',
    generationConfig: {
      temperature: 0.1, // Low temperature for consistent extraction
      topP: 0.8,
      topK: 40,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
    },
  });
}

/**
 * Build prompt for Gemini with catalog context
 */
function buildPrompt(title: string, content: string, catalogJson: any): string {
  return `你是一個專業的 Apple 產品資訊提取助手。請從以下 PTT MacShop 論壇文章中提取結構化資訊。

## 可用的產品 Catalog（請從此列表中精確匹配產品名稱）：

${JSON.stringify(catalogJson, null, 2)}

## 文章標題：
${title}

## 文章內容：
${content}

## 提取規則：

1. **category**: 必須是以下之一: "iphone", "ipad", "mac", "watch", "airpods"
2. **product**: 從 catalog 中找到最匹配的完整產品名稱（例如: "iPhone 15 Pro Max", "iPad Pro 12.9\\" (6th generation)"）
3. **model**: 簡化的型號名稱（例如: "iPhone 15 Pro Max", "iPad Pro 12.9"）
4. **capacity**: 儲存容量，以 GB 為單位（例如: 256, 512, 1024）
5. **color_raw**: 原始顏色描述（保留文章中的用詞，如 "太空黑", "白色", "titanium"）
6. **price_twd**: 價格（新台幣），只提取單一明確的價格
7. **trade_type**: 交易方式
   - "face_to_face": 面交
   - "shipping": 郵寄/宅配
   - "both": 兩者皆可
8. **location**: 交易地點（例如: "台北", "新竹", "高雄"）
9. **chip**: Mac 專用 - 晶片型號（例如: "M1", "M2 Pro", "M3 Max"）
10. **ram_gb**: Mac 專用 - 記憶體容量 GB
11. **ssd_gb**: Mac 專用 - SSD 容量 GB
12. **year**: Mac 專用 - 年份（例如: 2023, 2024）
13. **confidence**: 0-1 之間的信心分數
14. **reasoning**: 簡短說明判斷依據

## 重要提示：
- 如果文章是**多物品銷售**（例如標題有 "1.", "2." 或內文列出多個產品），請將所有欄位設為 null，confidence 設為 0
- 如果價格不明確或有多個價格，price_twd 設為 null
- 產品名稱必須**完全符合** catalog 中的名稱，不要自行創造
- 顏色名稱保留原文，不要翻譯或修改
- 如果是 Mac，務必提取 chip, ram_gb, ssd_gb, year
- 如果資訊不確定，寧可設為 null

請以 JSON 格式回傳結果：

\`\`\`json
{
  "category": "iphone",
  "product": "iPhone 15 Pro Max",
  "model": "iPhone 15 Pro Max",
  "capacity": 256,
  "color_raw": "太空黑色鈦金屬",
  "price_twd": 35000,
  "trade_type": "both",
  "location": "台北",
  "chip": null,
  "ram_gb": null,
  "ssd_gb": null,
  "year": null,
  "confidence": 0.9,
  "reasoning": "標題和內文明確標示 iPhone 15 Pro Max 256GB 太空黑，價格為 35000 元，可面交或郵寄"
}
\`\`\``;
}

/**
 * Parse listing using Gemini AI
 */
export async function parseWithGemini(
  title: string,
  content: string,
  apiKey: string,
  catalogPath?: string
): Promise<GeminiParseResult> {
  try {
    // Load catalog
    const defaultCatalogPath = path.join(process.cwd(), 'apple_tw_2015-2025-10-03.json');
    const catalog = JSON.parse(
      fs.readFileSync(catalogPath || defaultCatalogPath, 'utf-8')
    );

    // Initialize Gemini
    const model = initGemini(apiKey);

    // Build prompt
    const prompt = buildPrompt(title, content, catalog);

    // Generate response
    const result = await model.generateContent(prompt);
    const response = result.response;
    const text = response.text();

    // Parse JSON response
    let parsed: GeminiParseResult;
    try {
      // Remove markdown code blocks if present
      const cleanText = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(cleanText);
    } catch (parseError) {
      console.error('Failed to parse Gemini response:', text);
      throw new Error(`JSON parsing failed: ${parseError}`);
    }

    // Validate and clean result
    return {
      category: parsed.category || null,
      product: parsed.product || null,
      model: parsed.model || null,
      capacity: typeof parsed.capacity === 'number' ? parsed.capacity : null,
      color_raw: parsed.color_raw || null,
      price_twd: typeof parsed.price_twd === 'number' ? parsed.price_twd : null,
      trade_type: parsed.trade_type || null,
      location: parsed.location || null,
      chip: parsed.chip || null,
      ram_gb: typeof parsed.ram_gb === 'number' ? parsed.ram_gb : null,
      ssd_gb: typeof parsed.ssd_gb === 'number' ? parsed.ssd_gb : null,
      year: typeof parsed.year === 'number' ? parsed.year : null,
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      reasoning: parsed.reasoning || 'No reasoning provided',
    };
  } catch (error) {
    console.error('Gemini parsing error:', error);
    throw error;
  }
}

/**
 * Test the parser with a sample post
 */
export async function testParser() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not found in environment');
  }

  const sampleTitle = '[販售] 新竹 iPhone 15 Pro Max 256GB 原色鈦金屬';
  const sampleContent = `
[型號] iPhone 15 Pro Max
[規格] 256GB 原色鈦金屬
[保固] 2024/10 到期
[盒裝配件] 完整盒裝，充電線、說明書都在
[售價] 38000
[交易方式] 面交/郵寄
[交易地點] 新竹市區
[聯絡方式] 站內信
`;

  console.log('Testing Gemini parser...\n');
  console.log('Title:', sampleTitle);
  console.log('Content:', sampleContent);
  console.log('\nParsing...\n');

  const result = await parseWithGemini(sampleTitle, sampleContent, apiKey);

  console.log('Result:');
  console.log(JSON.stringify(result, null, 2));
  console.log('\nConfidence:', result.confidence);
  console.log('Reasoning:', result.reasoning);
}

// Run test if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  import('dotenv').then(({ config }) => {
    config({ path: path.join(process.cwd(), '.env.local') });
    testParser().catch(console.error);
  });
}
