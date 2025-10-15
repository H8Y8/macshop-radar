# Gemini API Rate Limit 修正

## 問題分析

你的 scraper 遇到 Gemini API rate limit 錯誤，經過分析後發現原因和解決方案：

## 原始配額

Gemini 2.5 Flash-Lite 免費版限制：
- **RPM (Requests Per Minute)**: 15 requests/min
- **RPD (Requests Per Day)**: 1,500 requests/day
- **TPD (Tokens Per Day)**: 1,000,000 tokens/day

## 實際使用情況

每天 MacShop 新文章 < 100 篇：
- RPM: 15 (需遵守 4 秒延遲)
- RPD: ~100 (遠低於 1,500 限制)
- TPD: ~500,000 tokens (低於 1M 限制)

**結論：配額完全足夠！**

## 問題根源

經檢查發現可能的問題：

### 1. Retry 邏輯時間間隔不足

原始程式碼：
- 第 1 次請求: 立即 (0s)
- 失敗後等 5s
- 第 2 次請求: 距離第 1 次只有 5s ⚠️ (需要 4s)
- 失敗後等 10s
- 第 3 次請求: 距離第 2 次只有 10s ⚠️

如果 3 個請求在 15 秒內完成，可能會超過 15 RPM 限制。

### 2. 可能的多個 Scraper 並行執行

如果 cron job 配置不當，多個實例可能同時運行，導致累加超過 15 RPM。

### 3. API Key 被多個專案共用

Gemini 的限制是帳號級別，如果同一個 API key 被多個專案使用，會累加計算。

## 修正內容

### 1. 修正 Retry 邏輯 ✅

#### 修改前
```typescript
while (retryCount <= maxRetries) {
  try {
    aiResult = await parseWithGemini(...);
    break; // Success, exit retry loop
  } catch (parseError: any) {
    if (errorMessage.includes('429')) {
      retryCount++;
      if (retryCount <= maxRetries) {
        const waitTime = Math.min(5000 * retryCount, 25000);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }
}
```

#### 修改後
```typescript
const BASE_DELAY = 4000; // 4 seconds to respect 15 RPM limit

while (retryCount <= maxRetries) {
  try {
    aiResult = await parseWithGemini(...);

    // ✅ 成功後也延遲 4 秒
    console.log(`⏱️  Rate limiting: waiting ${BASE_DELAY/1000}s before next request`);
    await new Promise(resolve => setTimeout(resolve, BASE_DELAY));

    break;
  } catch (parseError: any) {
    // ✅ 失敗後也延遲 4 秒（基礎延遲）
    await new Promise(resolve => setTimeout(resolve, BASE_DELAY));

    if (errorMessage.includes('429')) {
      retryCount++;
      if (retryCount <= maxRetries) {
        // ✅ Rate limit 錯誤時額外延遲（exponential backoff）
        const extraWait = Math.min(5000 * retryCount, 25000);
        console.log(`⏳ Rate limit hit, waiting extra ${extraWait/1000}s`);
        await new Promise(resolve => setTimeout(resolve, extraWait));
      }
    }
  }
}
```

**改進點：**
- ✅ 每次 API 呼叫後都延遲 4 秒（無論成功或失敗）
- ✅ Rate limit 錯誤時額外增加 exponential backoff
- ✅ 移除了主 loop 中重複的延遲邏輯

### 2. 新增 Advisory Lock 機制 ✅

防止多個 scraper 實例同時執行。

#### 新增函數

```typescript
/**
 * Acquire PostgreSQL advisory lock
 */
async function acquireScraperLock(supabase: any): Promise<boolean> {
  const SCRAPER_LOCK_ID = 123456789;

  const { data, error } = await supabase.rpc('pg_try_advisory_lock', {
    key: SCRAPER_LOCK_ID
  });

  return data === true;
}

/**
 * Release PostgreSQL advisory lock
 */
async function releaseScraperLock(supabase: any): Promise<void> {
  const SCRAPER_LOCK_ID = 123456789;

  await supabase.rpc('pg_advisory_unlock', {
    key: SCRAPER_LOCK_ID
  });

  console.log('✓ Released scraper lock');
}
```

#### 在 scrapePtt 函數中使用

```typescript
async function scrapePtt(): Promise<ScrapeResult> {
  // ... 初始化 supabase client

  // ✅ 嘗試獲取鎖
  const lockAcquired = await acquireScraperLock(supabase);
  if (!lockAcquired) {
    console.log('⚠️  Another scraper is already running, skipping this execution');
    result.errors.push('Another scraper instance is already running');
    return result;
  }

  console.log('✓ Acquired scraper lock');

  try {
    // ... scraping 邏輯
    return result;
  } finally {
    // ✅ 無論成功或失敗，都釋放鎖
    await releaseScraperLock(supabase);
  }
}
```

**改進點：**
- ✅ 確保同一時間只有一個 scraper 實例運行
- ✅ 使用 PostgreSQL advisory lock（輕量級，不需要額外表）
- ✅ Finally 塊確保鎖一定會被釋放

## 修改檔案

- `supabase/functions/scrape-ptt/index.ts` (lines 872-919, 1065-1103, 1141-1244)

## 測試建議

1. **本地測試**
   ```bash
   # 啟動 local Supabase
   supabase start

   # 執行 scraper
   curl -X POST 'http://127.0.0.1:54321/functions/v1/scrape-ptt' \
     --header 'Authorization: Bearer <YOUR_ANON_KEY>'
   ```

2. **觀察 logs**
   - 檢查是否出現 `⏱️  Rate limiting: waiting 4s before next request`
   - 檢查是否出現 `✓ Acquired scraper lock` 和 `✓ Released scraper lock`
   - 確認沒有 rate limit 錯誤

3. **測試並行執行**
   - 同時執行兩個 scraper
   - 應該看到第二個顯示 `⚠️  Another scraper is already running`

4. **監控 API 使用量**
   - 前往 Google AI Studio 查看 API 使用量
   - 確認 RPM 保持在 15 以下

## 預期效果

修正後的行為：

1. **每個 API 請求間隔至少 4 秒**
   - 第 1 次請求: t=0s
   - 延遲 4s
   - 第 2 次請求: t=4s (或更晚)
   - 延遲 4s
   - 第 3 次請求: t=8s (或更晚)
   - **結果: 不會超過 15 RPM** ✅

2. **Rate limit 錯誤時額外延遲**
   - 基礎延遲: 4s
   - Rate limit 額外延遲: 5s → 10s → 25s
   - 總延遲時間更長，降低再次超限的風險

3. **避免並行執行**
   - 只有一個 scraper 可以同時運行
   - 其他實例會自動跳過

## 後續建議

如果仍然遇到 rate limit：

1. **檢查 API Key 是否被其他專案使用**
   - 為 MacShop Radar 創建專用的 API key

2. **監控實際使用量**
   - 新增日誌記錄每次 API 呼叫時間
   - 分析是否有意外的請求來源

3. **考慮升級到付費版**
   - 如果需要更高的 RPM (1,000 RPM)
   - 成本: 處理 100 篇文章約 $0.05 /天
   - 每月約 $1.50

## 相關文檔

- `GEMINI_RATE_LIMIT_ANALYSIS.md` - 完整的配額分析
- `GEMINI_QUOTA_CHECK.md` - 針對每天 < 100 篇新文章的配額檢查
