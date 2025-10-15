# Gemini API 配額檢查（僅新文章）

## 實際使用場景

- **Edge Function scraper**: 處理新文章，使用 Gemini API
- **Python script**: 重新分析舊文章，使用 Local AI (LM Studio)
- **每天新文章數**: < 100 篇

## 配額計算（每天 100 篇新文章）

### RPM (Requests Per Minute): 15

**假設最壞情況：100 篇文章在 1 分鐘內全部處理**
- 需要: 100 requests
- 限制: 15 RPM
- 結果: ❌ **會超限** (100 > 15)

**實際情況：有 4 秒延遲**
```typescript
// Line 1169: supabase/functions/scrape-ptt/index.ts
await new Promise(resolve => setTimeout(resolve, 4000));
```
- 每分鐘最多: 60s ÷ 4s = 15 requests
- 結果: ✅ **不會超限** (15 ≤ 15)

### RPD (Requests Per Day): 1,500

**每天新文章 < 100 篇**
- 需要: 100 requests/day
- 限制: 1,500 RPD
- 結果: ✅ **不會超限** (100 << 1,500)

**即使算上 retry (最多 3 次)**
- 需要: 100 × 3 = 300 requests/day (最壞情況)
- 限制: 1,500 RPD
- 結果: ✅ **不會超限** (300 << 1,500)

### TPD (Tokens Per Day): 1,000,000

**Edge Function 使用 catalog subset**
- iPhone: 30 個型號
- iPad: 20 個型號
- MacBook: 15 個型號
- AppleWatch: 15 個型號
- AirPods: 全部

**每個請求 token 消耗**
- Catalog JSON: ~3,500 tokens
- 標題 + 內容: ~1,000 tokens
- 系統提示詞: ~500 tokens
- **總計: ~5,000 tokens/request**

**每天 100 篇新文章**
- 需要: 100 × 5,000 = 500,000 tokens/day
- 限制: 1,000,000 TPD
- 結果: ✅ **不會超限** (500,000 < 1,000,000)

## 結論

✅ **配額完全足夠！**

所有三個限制都不會被超過：
- RPM: 15 ≤ 15 ✅
- RPD: 100-300 << 1,500 ✅
- TPD: 500,000 < 1,000,000 ✅

## 為什麼還會遇到 Rate Limit？

### 可能原因 1: 延遲邏輯位置問題

**當前實作** (line 1166-1170):
```typescript
// 在成功插入資料庫"後"才延遲
if (error) {
  // 插入失敗，沒有延遲
} else {
  result.postsInserted++;
}

// Rate limiting: wait 4 seconds between posts
if (geminiApiKey) {
  await new Promise(resolve => setTimeout(resolve, 4000));
}
```

**問題**: 延遲在 for loop 最後，對所有文章都執行（包括失敗的）

**實際上這個實作是對的！** 因為延遲在 for loop 內部，每篇文章處理後都會延遲。

### 可能原因 2: Retry 邏輯沒有足夠延遲

**當前實作** (lines 896-899):
```typescript
if (retryCount <= maxRetries) {
  const waitTime = Math.min(5000 * retryCount, 25000); // 5s, 10s, max 25s
  await new Promise(resolve => setTimeout(resolve, waitTime));
}
```

**潛在問題**:
- 第 1 次請求: 立即執行 (0s)
- 第 1 次失敗: 等 5s
- 第 2 次請求: 立即執行 (距離第 1 次只有 5s)
- 第 2 次失敗: 等 10s
- 第 3 次請求: 立即執行 (距離第 2 次只有 10s)

如果 3 個請求在 15 秒內完成，每個請求間隔 < 4 秒，可能會超過 RPM！

### 可能原因 3: 多個 Scraper 同時執行

如果 cron job 設定不當，可能會有多個 scraper 實例同時執行：
```
05:00 - Scraper #1 啟動
05:01 - Scraper #1 仍在運行，Scraper #2 啟動
05:02 - Scraper #1 仍在運行，Scraper #2 仍在運行，Scraper #3 啟動
```

這會導致實際 RPM 超限。

### 可能原因 4: Gemini API 配額是"帳號級別"

如果你的 Gemini API key 被多個專案共用：
- 專案 A: 使用 10 RPM
- MacShop Radar: 使用 10 RPM
- **總計**: 20 RPM ❌ 超過 15 RPM

## 建議的修正方案

### 修正 1: 在每次 API 呼叫"後"立即延遲

```typescript
// 在 parseWithGemini 函數返回後立即延遲
aiResult = await parseWithGemini(...);

// 無論成功或失敗，都延遲 4 秒
if (geminiApiKey) {
  await new Promise(resolve => setTimeout(resolve, 4000));
}
```

### 修正 2: Retry 時也遵守 4 秒間隔

```typescript
while (retryCount <= maxRetries) {
  try {
    aiResult = await parseWithGemini(...);

    // 成功後延遲
    await new Promise(resolve => setTimeout(resolve, 4000));
    break;
  } catch (parseError: any) {
    // 失敗後延遲（確保下次請求距離上次至少 4 秒）
    await new Promise(resolve => setTimeout(resolve, 4000));

    if (errorMessage.includes('429')) {
      retryCount++;
      if (retryCount <= maxRetries) {
        // 額外延遲（exponential backoff）
        const extraWait = Math.min(5000 * retryCount, 25000);
        await new Promise(resolve => setTimeout(resolve, extraWait));
      }
    }
  }
}
```

### 修正 3: 新增 Rate Limit 監控

在 Supabase 新增監控表：
```sql
CREATE TABLE api_rate_limit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ DEFAULT now(),
  api_name TEXT NOT NULL, -- 'gemini'
  requests_in_minute INTEGER,
  requests_in_day INTEGER,
  tokens_in_day BIGINT,
  error_message TEXT
);
```

### 修正 4: 避免多個 Scraper 同時執行

使用 PostgreSQL advisory lock:
```typescript
async function acquireLock(supabase: any): Promise<boolean> {
  const { data, error } = await supabase
    .rpc('pg_try_advisory_lock', { key: 12345 });

  return data === true;
}

async function releaseLock(supabase: any): Promise<void> {
  await supabase.rpc('pg_advisory_unlock', { key: 12345 });
}

// 在 scrapePtt 函數開頭
const lockAcquired = await acquireLock(supabase);
if (!lockAcquired) {
  console.log('Another scraper is already running');
  return { success: false, errors: ['Lock not acquired'] };
}

try {
  // 執行 scraping
} finally {
  await releaseLock(supabase);
}
```

## 檢查清單

- [ ] 檢查 cron 設定，確認沒有重複執行
- [ ] 檢查 Gemini API key 是否被其他專案使用
- [ ] 新增 rate limit 監控
- [ ] 實作 advisory lock 避免並行執行
- [ ] 優化 retry 邏輯的延遲
- [ ] 查看 Supabase logs 確認實際請求頻率
