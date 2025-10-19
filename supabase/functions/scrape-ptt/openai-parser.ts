/**
 * OpenAI Parser for Deno/Edge Functions (Fallback for Gemini)
 * Using GPT-4o-mini for cost-effective parsing ($0.15/$0.60 per million tokens)
 */

import { GeminiParseResult } from "./gemini-parser.ts";

/**
 * Parse capacity value with fallback logic
 */
function parseCapacity(value: any): number | null {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    // Remove whitespace and convert to lowercase
    const cleaned = value.toLowerCase().trim();

    // Try to parse number with unit
    const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*(tb|t|gb|g)?$/);
    if (match) {
      let num = parseFloat(match[1]);
      const unit = match[2];

      // Convert TB to GB
      if (unit === 'tb' || unit === 't') {
        num *= 1024;
      }

      return Math.round(num);
    }

    // Try plain number
    const num = parseFloat(cleaned);
    if (!isNaN(num)) {
      return Math.round(num);
    }
  }

  return null;
}

/**
 * Build prompt for OpenAI
 */
function buildPrompt(title: string, content: string, catalog: any): string {
  // Use a subset of catalog to reduce token usage
  // IMPORTANT: Reverse to prioritize latest models (iPhone 17, 16, 15 Pro, etc.)
  const catalogSubset = {
    iPhone: catalog.iPhone?.slice().reverse().slice(0, 35) || [], // Latest 35 iPhones (reversed to include newest first)
    iPad: catalog.iPad?.slice().reverse().slice(0, 25) || [], // Latest 25 iPads
    MacBook: catalog.MacBook?.slice().reverse().slice(0, 20) || [], // Latest 20 Macs
    AppleWatch: catalog.AppleWatch?.slice().reverse().slice(0, 20) || [], // Latest 20 Watches
    AirPods: catalog.AirPods || [], // All AirPods (small list)
  };

  return `你是一個專業的 Apple 產品資訊提取助手。請從以下 PTT MacShop 論壇文章中提取結構化資訊。

## 可用的產品 Catalog（請從此列表中精確匹配產品名稱）：

${JSON.stringify(catalogSubset, null, 2)}

## 文章標題：
${title}

## 文章內容：
${content}

## 提取規則：

1. **category**: 必須是以下之一: "iphone", "ipad", "mac", "watch", "airpods"
2. **product**: 從 catalog 中找到最匹配的完整產品名稱
3. **model**: 簡化的型號名稱
4. **capacity**: 儲存容量（GB）
5. **color_raw**: 原始顏色描述（從貼文中提取的原始文字）
6. **color_normalized**: 從 catalog 該產品的 colors 列表中選擇最接近的顏色名稱。如果貼文中的顏色是"橘色"、"橘"、"宇宙橘"，應該匹配到"宇宙橙色"；如果是"藍色"、"藍"、"藏藍"，應該匹配到"藏藍色"。**務必從 catalog 顏色列表中選擇**
7. **price_twd**: 價格（新台幣），只提取單一明確的價格
8. **trade_type**: "face_to_face"(面交) | "shipping"(郵寄) | "both"(皆可)
9. **location**: 交易地點
10. **chip**: Mac 專用 - 晶片型號（M1, M2, M3等）
11. **ram_gb**: Mac 專用 - 記憶體 GB
12. **ssd_gb**: Mac 專用 - SSD GB
13. **year**: Mac 專用 - 年份
14. **confidence**: 0-1 之間的信心分數
15. **reasoning**: 簡短說明判斷依據

## 重要提示：
- 如果是**多物品銷售**，所有欄位設為 null，confidence 設為 0
- 價格不明確時設為 null
- 產品名稱必須符合 catalog
- **color_normalized 必須從該產品的 catalog colors 列表中選擇**，不要自創顏色名稱
- Mac 必須提取 chip, ram_gb, ssd_gb, year

請以 JSON 格式回傳。

**重要**：請嚴格從 catalog 中選擇 product 名稱和 color_normalized，不要自行創造或修改！

## 顏色匹配範例：
- 貼文寫"橘"、"橘色"、"宇宙橘" → color_normalized 選擇 "宇宙橙色"
- 貼文寫"藍"、"藍色"、"藏藍" → color_normalized 選擇 "藏藍色"
- 貼文寫"銀" → color_normalized 選擇 "銀色"`;
}

/**
 * Parse listing using OpenAI GPT-4o-mini
 */
export async function parseWithOpenAI(
  title: string,
  content: string,
  apiKey: string,
  catalog: any
): Promise<GeminiParseResult | null> {
  try {
    const prompt = buildPrompt(title, content, catalog);

    // Call OpenAI API using fetch
    const response = await fetch(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini', // Cost-effective model: $0.15/$0.60 per million tokens
          messages: [
            {
              role: 'system',
              content: '你是一個專業的 Apple 產品資訊提取助手，專門從 PTT MacShop 論壇文章中提取結構化資訊。'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.1,
          response_format: { type: 'json_object' }, // Force JSON output
          max_tokens: 2048,
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`OpenAI API error: ${response.status} ${response.statusText}`);
      console.error('Error details:', errorText);
      throw new Error(`OpenAI API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();

    // Extract text from OpenAI response
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      console.error('No content in OpenAI response:', JSON.stringify(data));
      return null;
    }

    // Parse JSON response
    let parsed: GeminiParseResult;
    try {
      parsed = JSON.parse(text);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response:', text);
      console.error('Parse error:', parseError);
      return null;
    }

    // Validate and return result
    return {
      category: parsed.category || null,
      product: parsed.product || null,
      model: parsed.model || null,
      capacity: parseCapacity(parsed.capacity),
      color_raw: parsed.color_raw || null,
      color_normalized: parsed.color_normalized || null,
      price_twd: typeof parsed.price_twd === 'number' ? parsed.price_twd : null,
      trade_type: parsed.trade_type || null,
      location: parsed.location || null,
      chip: parsed.chip || null,
      ram_gb: typeof parsed.ram_gb === 'number' ? parsed.ram_gb : null,
      ssd_gb: typeof parsed.ssd_gb === 'number' ? parsed.ssd_gb : null,
      year: typeof parsed.year === 'number' ? parsed.year : null,
      confidence: typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5,
      reasoning: parsed.reasoning || 'No reasoning provided',
    };
  } catch (error) {
    console.error('OpenAI parsing error:', error);
    throw error; // Re-throw to allow caller to handle
  }
}
