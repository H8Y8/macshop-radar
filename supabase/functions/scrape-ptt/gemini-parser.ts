/**
 * Gemini AI Parser for Deno/Edge Functions
 */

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
 * Build prompt for Gemini
 */
function buildPrompt(title: string, content: string, catalog: any): string {
  // Use a subset of catalog to reduce token usage
  const catalogSubset = {
    iPhone: catalog.iPhone?.slice(0, 30) || [], // Latest 30 iPhones
    iPad: catalog.iPad?.slice(0, 20) || [],
    MacBook: catalog.MacBook?.slice(0, 15) || [],
    AppleWatch: catalog.AppleWatch?.slice(0, 15) || [],
    AirPods: catalog.AirPods || [],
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
5. **color_raw**: 原始顏色描述
6. **price_twd**: 價格（新台幣），只提取單一明確的價格
7. **trade_type**: "face_to_face"(面交) | "shipping"(郵寄) | "both"(皆可)
8. **location**: 交易地點
9. **chip**: Mac 專用 - 晶片型號（M1, M2, M3等）
10. **ram_gb**: Mac 專用 - 記憶體 GB
11. **ssd_gb**: Mac 專用 - SSD GB
12. **year**: Mac 專用 - 年份
13. **confidence**: 0-1 之間的信心分數
14. **reasoning**: 簡短說明判斷依據

## 重要提示：
- 如果是**多物品銷售**，所有欄位設為 null，confidence 設為 0
- 價格不明確時設為 null
- 產品名稱必須符合 catalog
- Mac 必須提取 chip, ram_gb, ssd_gb, year

請以 JSON 格式回傳（不要包含 markdown 標記）：

{
  "category": "iphone",
  "product": "iPhone 15 Pro Max",
  "model": "iPhone 15 Pro Max",
  "capacity": 256,
  "color_raw": "原色鈦金屬",
  "price_twd": 38000,
  "trade_type": "both",
  "location": "新竹",
  "chip": null,
  "ram_gb": null,
  "ssd_gb": null,
  "year": null,
  "confidence": 0.9,
  "reasoning": "明確標示 iPhone 15 Pro Max 256GB"
}`;
}

/**
 * Parse listing using Gemini AI
 */
export async function parseWithGemini(
  title: string,
  content: string,
  apiKey: string,
  catalog: any
): Promise<GeminiParseResult | null> {
  try {
    const prompt = buildPrompt(title, content, catalog);

    // Call Gemini API directly using fetch
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            topP: 0.8,
            topK: 40,
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      console.error(`Gemini API error: ${response.status} ${response.statusText}`);
      const errorText = await response.text();
      console.error('Error details:', errorText);
      return null;
    }

    const data = await response.json();

    // Extract text from Gemini response
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      console.error('No text in Gemini response:', JSON.stringify(data));
      return null;
    }

    // Parse JSON response
    let parsed: GeminiParseResult;
    try {
      // Remove markdown code blocks if present
      const cleanText = text
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();
      parsed = JSON.parse(cleanText);
    } catch (parseError) {
      console.error('Failed to parse Gemini response:', text);
      console.error('Parse error:', parseError);
      return null;
    }

    // Validate and return result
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
      confidence: typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5,
      reasoning: parsed.reasoning || 'No reasoning provided',
    };
  } catch (error) {
    console.error('Gemini parsing error:', error);
    return null;
  }
}
