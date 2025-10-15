# Gemini API Rate Limit 分析

## 問題描述

在運行 scraper 時遇到 Gemini API 超過 rate limit 的問題（RPM 和 RPD）。

## Gemini 2.5 Flash-Lite 免費版限制

根據 Google AI Studio 的文檔，免費版有以下限制：

### 每分鐘限制 (RPM - Requests Per Minute)
- **15 RPM** (每 4 秒 1 個請求)

### 每日限制 (RPD - Requests Per Day)
- **1,500 RPD** (每天 1,500 個請求)

### Token 限制 (TPD - Tokens Per Day)
- **1,000,000 TPD** (每天 100 萬個 tokens)

## 當前實作分析

### 1. Rate Limiting 實作 (supabase/functions/scrape-ptt/index.ts:1166-1170)

```typescript
// Rate limiting: wait 4 seconds between posts to avoid hitting API quota
// Free tier: 15 requests/minute = 1 request every 4 seconds
if (geminiApiKey) {
  await new Promise(resolve => setTimeout(resolve, 4000));
}
```

**問題：只處理了 RPM，沒有處理 RPD 和 TPD**

### 2. Retry 邏輯 (lines 878-909)

```typescript
while (retryCount <= maxRetries) {
  try {
    aiResult = await parseWithGemini(...);
    break;
  } catch (parseError: any) {
    const errorMessage = parseError?.message || String(parseError);
    if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
      // Wait 5s, 10s, or 25s
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}
```

**問題：429 錯誤可能是 RPM、RPD 或 TPD，但程式無法區分**

### 3. Prompt Token 消耗估算

#### Edge Function 版本 (supabase/functions/scrape-ptt/gemini-parser.ts)

使用 **catalog subset**：
- iPhone: 前 30 個型號
- iPad: 前 20 個型號
- MacBook: 前 15 個型號
- AppleWatch: 前 15 個型號
- AirPods: 全部

**估算每個請求的 token 消耗：**
- Catalog JSON: ~3,000-4,000 tokens
- 標題 + 內容: ~500-2,000 tokens
- 系統提示詞: ~500 tokens
- **總計: ~4,000-6,500 tokens/request**

#### Python Script 版本 (scripts/gemini-parser.ts)

使用 **完整 catalog**（所有產品）

**估算每個請求的 token 消耗：**
- 完整 Catalog JSON: ~8,000-12,000 tokens
- 標題 + 內容: ~500-2,000 tokens
- 系統提示詞: ~500 tokens
- **總計: ~9,000-14,500 tokens/request**

## 問題根源分析

### 場景 1: RPM 超限 (15 requests/minute)

**當前實作：** 4 秒延遲 ✓ **應該不會超限**

每分鐘最多：60s ÷ 4s = 15 requests ✓

### 場景 2: RPD 超限 (1,500 requests/day)

**當前實作：** ✗ **沒有追蹤**

假設每 5 分鐘執行一次 cron：
- 每次處理 5 頁 × 約 20 posts/頁 = 100 posts
- 每天執行次數：24h × 60min ÷ 5min = 288 次
- **每天請求數：288 × 100 = 28,800 requests** ❌ **遠超 1,500 RPD**

### 場景 3: TPD 超限 (1,000,000 tokens/day)

#### Edge Function (catalog subset)

假設平均 5,000 tokens/request：
- **1,000,000 ÷ 5,000 = 200 requests/day** 即達上限

#### Python Script (完整 catalog)

假設平均 12,000 tokens/request：
- **1,000,000 ÷ 12,000 = 83 requests/day** 即達上限

## 實際運行情況預測

### Edge Function (每 5 分鐘執行一次)

| 指標 | 限制 | 預估使用量 | 結果 |
|------|------|------------|------|
| RPM | 15 | 15 (4秒延遲) | ✓ OK |
| RPD | 1,500 | 28,800 | ❌ **超限 19倍** |
| TPD | 1,000,000 | 144,000,000 (28,800 × 5,000) | ❌ **超限 144倍** |

**結論：TPD 會最先達到上限（處理約 200 posts 後）**

### Python Script (手動執行所有記錄)

假設資料庫有 5,000 筆記錄：

| 指標 | 限制 | 預估使用量 | 結果 |
|------|------|------------|------|
| RPM | 15 | 15 (4秒延遲) | ✓ OK |
| RPD | 1,500 | 5,000 | ❌ **超限 3.3倍** |
| TPD | 1,000,000 | 60,000,000 (5,000 × 12,000) | ❌ **超限 60倍** |

**結論：TPD 會最先達到上限（處理約 83 筆記錄後）**

## 解決方案

### 選項 1: 使用付費版 Gemini API ⭐ **推薦**

升級到 **Pay-as-you-go** 計費：

- **RPM**: 1,000 (提升 66倍)
- **RPD**: 無限制
- **TPD**: 4,000,000 (提升 4倍)
- **定價**: $0.075 per 1M input tokens, $0.30 per 1M output tokens

**成本估算（處理 5,000 筆記錄）：**
- Input tokens: 5,000 × 12,000 = 60M tokens
- Output tokens: 5,000 × 500 = 2.5M tokens (估算)
- **總成本**: (60 × $0.075) + (2.5 × $0.30) = $4.5 + $0.75 = **$5.25**

### 選項 2: 減少 Token 消耗

#### 2.1 優化 Catalog Size

**當前：** Edge Function 已使用 subset，但仍太大

**改進：** 根據 category_hint 動態選擇相關產品

```typescript
function getRelevantCatalog(category: string) {
  const categoryKey = getCategoryKey(category);
  if (!categoryKey || !catalog[categoryKey]) {
    return {};
  }

  // 只返回該類別的前 10 個產品
  return {
    [categoryKey]: catalog[categoryKey].slice(0, 10)
  };
}
```

**Token 節省：** 3,000 → 800 tokens/request (~73% reduction)

#### 2.2 簡化 Prompt

移除範例、縮短說明文字

**Token 節省：** 500 → 200 tokens/request

#### 2.3 總計節省效果

- 優化前: 5,000 tokens/request
- 優化後: 2,000 tokens/request (~60% reduction)
- **TPD 可處理請求數**: 1,000,000 ÷ 2,000 = 500 requests/day

**仍然不足以應對 cron 的 28,800 requests/day**

### 選項 3: 限制每日處理量 + Token 優化

實作每日請求配額系統：

```typescript
// 在 Supabase 新增 daily_quota 表
CREATE TABLE daily_quota (
  date DATE PRIMARY KEY,
  requests_used INTEGER DEFAULT 0,
  tokens_used BIGINT DEFAULT 0
);

// 在處理前檢查配額
const MAX_DAILY_REQUESTS = 400; // 留 100 個給其他用途
const MAX_DAILY_TOKENS = 800000; // 留 20% buffer

async function checkQuota() {
  const today = new Date().toISOString().split('T')[0];
  const { data } = await supabase
    .from('daily_quota')
    .select('*')
    .eq('date', today)
    .single();

  if (!data) {
    // 新的一天，創建記錄
    await supabase.from('daily_quota').insert({
      date: today,
      requests_used: 0,
      tokens_used: 0
    });
    return true;
  }

  if (data.requests_used >= MAX_DAILY_REQUESTS) {
    console.log('Daily request quota exhausted');
    return false;
  }

  if (data.tokens_used >= MAX_DAILY_TOKENS) {
    console.log('Daily token quota exhausted');
    return false;
  }

  return true;
}
```

### 選項 4: 混合策略 ⭐ **最具成本效益**

1. **Rule-based parser 優先**
   - 對於簡單、格式規範的文章使用 rule-based
   - 只在 rule-based confidence < 0.5 時才呼叫 AI

2. **AI parser 作為補充**
   - 每日限制 400 個 AI 請求
   - 優先處理最新的、rule-based 失敗的文章

3. **實作優先級隊列**

```typescript
// 優先處理以下類型的文章：
// 1. 最新的文章（24小時內）
// 2. Rule-based parser 信心低的文章
// 3. 有價格但缺少 model 的文章

async function shouldUseAI(post: RawPost, ruleBasedResult: any): Promise<boolean> {
  // 檢查配額
  const hasQuota = await checkQuota();
  if (!hasQuota) return false;

  // 如果 rule-based 結果很好，不用 AI
  if (ruleBasedResult.confidence > 0.7) {
    return false;
  }

  // 如果是新文章且 rule-based 失敗，使用 AI
  const postAge = Date.now() - new Date(post.post_time).getTime();
  const is24hOld = postAge < 24 * 60 * 60 * 1000;

  return is24hOld && ruleBasedResult.confidence < 0.5;
}
```

**效果：**
- 每天只使用 ~100-200 AI 請求（大部分用 rule-based）
- 總是在免費配額內
- 重要文章仍能得到 AI 處理

## 推薦方案

### 短期（立即實施）

**選項 4: 混合策略**
- ✅ 完全免費
- ✅ 立即可用
- ✅ 處理大部分文章
- ⚠️ 需要實作配額追蹤

### 長期（產品成熟後）

**選項 1: 付費版 API**
- ✅ 無配額煩惱
- ✅ 更高準確度（所有文章都用 AI）
- ✅ 成本低廉（每月約 $150-200）
- ⚠️ 需要預算

## 立即行動項目

1. **實作配額追蹤系統** (supabase/functions/scrape-ptt/index.ts)
2. **優化 Catalog size** - 只傳送相關類別的前 10 個產品
3. **改進混合策略** - rule-based 優先，AI 補充
4. **新增監控** - 追蹤每日 API 使用量

## 檔案位置

- Edge Function scraper: `supabase/functions/scrape-ptt/index.ts`
- Edge Function Gemini parser: `supabase/functions/scrape-ptt/gemini-parser.ts`
- Python Gemini parser: `scripts/gemini-parser.ts`
- Python completion script: `scripts/complete_incomplete_data.py`
