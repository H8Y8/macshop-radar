# Gemini API Rate Limit 解決方案

## 問題分析

當前 API 調用過多的原因：
- **Cron 頻率**：每 5 分鐘執行一次 = 288 次/天
- **新文章數量**：PTT MacShop 一天約 50-100 篇新文章
- **實際 API 調用**：288 × 5 篇 ≈ 1440 次/天（超過 1000 RPD 限制）

## 解決方案（按優先級）

### 1. 降低 Cron 執行頻率（立即實施）

#### 推薦設置：每 15 分鐘
```sql
-- 停用現有的 5 分鐘 cron
SELECT cron.unschedule('scrape-ptt-job');

-- 改為每 15 分鐘執行
SELECT cron.schedule(
  'scrape-ptt-job',
  '*/15 * * * *',  -- 每 15 分鐘
  'SELECT cron_scrape_ptt();'
);
```

**效果**：
- 每天執行次數：96 次
- 假設每次處理 5-10 篇文章
- 預估 API 調用：480-960 次/天（在限制內）

#### 保守設置：每 30 分鐘
```sql
-- 更保守的選擇
SELECT cron.schedule(
  'scrape-ptt-job',
  '*/30 * * * *',  -- 每 30 分鐘
  'SELECT cron_scrape_ptt();'
);
```

**效果**：
- 每天執行次數：48 次
- 預估 API 調用：240-480 次/天（很安全）

### 2. 優化 Early Stopping（中期）

修改 `supabase/functions/scrape-ptt/index.ts` 的停止條件：

```typescript
// 現在：遇到 20 篇已存在的文章才停止
const MAX_OLD_POSTS = 20;

// 改為：遇到 5 篇就停止
const MAX_OLD_POSTS = 5;
```

**效果**：減少不必要的檢查，每次執行處理的文章數更少。

### 3. 添加 AI Parsing 緩存（長期）

在數據庫中記錄已嘗試過的文章，避免重複 AI parsing。

#### 3.1 創建緩存表（Migration）

```sql
-- supabase/migrations/20251016_ai_parsing_cache.sql
create table if not exists ai_parsing_cache (
  post_url text primary key,
  attempted_at timestamptz not null default now(),
  success boolean not null,
  -- 7 天後自動清除
  created_at timestamptz not null default now()
);

-- 自動清除 7 天前的記錄
create index on ai_parsing_cache (created_at);
```

#### 3.2 修改 Edge Function

在 `processPost` 函數中添加緩存檢查：

```typescript
// 在嘗試 AI parsing 前檢查緩存
const { data: cached } = await supabase
  .from('ai_parsing_cache')
  .select('success')
  .eq('post_url', post.url)
  .single();

if (cached) {
  console.log(`⚡ Using cached AI parsing result for: ${post.url}`);
  // 直接使用 rule-based parsing
  aiResult = null;
} else if (geminiApiKey) {
  // 嘗試 AI parsing
  try {
    aiResult = await parseWithGemini(...);
    // 成功後記錄到緩存
    await supabase.from('ai_parsing_cache').insert({
      post_url: post.url,
      success: true
    });
  } catch (error) {
    // 失敗也記錄，避免重試
    await supabase.from('ai_parsing_cache').insert({
      post_url: post.url,
      success: false
    });
  }
}
```

### 4. 實施每日配額管理（長期）

追蹤每日 API 調用次數：

```typescript
// 新增配額檢查函數
async function checkDailyQuota(supabase: any): Promise<boolean> {
  const { data } = await supabase
    .from('ai_parsing_cache')
    .select('post_url', { count: 'exact' })
    .gte('attempted_at', new Date(new Date().setHours(0,0,0,0)).toISOString());

  const todayCount = data?.length || 0;
  const DAILY_QUOTA = 900; // 保留 100 次作為緩衝

  if (todayCount >= DAILY_QUOTA) {
    console.warn(`⚠️  Daily quota reached (${todayCount}/${DAILY_QUOTA}), using rule-based only`);
    return false;
  }

  return true;
}

// 在 scrapePtt() 中使用
const canUseAI = await checkDailyQuota(supabase);
const geminiApiKey = canUseAI ? Deno.env.get("GEMINI_API_KEY") : null;
```

## 實施步驟

### 立即執行（今天）

1. **降低 Cron 頻率**
   ```bash
   # 連接到 Supabase SQL Editor
   # 執行：
   SELECT cron.unschedule('scrape-ptt-job');
   SELECT cron.schedule('scrape-ptt-job', '*/15 * * * *', 'SELECT cron_scrape_ptt();');
   ```

2. **調整 Early Stopping**
   - 修改 `MAX_OLD_POSTS` 從 20 改為 5

### 本週內實施

3. **添加 AI Parsing 緩存**
   - 創建 migration
   - 修改 Edge Function 邏輯

### 可選（如仍有問題）

4. **實施每日配額管理**

## 監控方式

```sql
-- 查看今天的 API 調用次數（透過 ai_parsing_cache）
SELECT
  DATE(attempted_at) as date,
  COUNT(*) as api_calls,
  SUM(CASE WHEN success THEN 1 ELSE 0 END) as successful
FROM ai_parsing_cache
WHERE attempted_at >= CURRENT_DATE
GROUP BY DATE(attempted_at);

-- 查看 scraper 執行頻率
SELECT
  DATE(started_at) as date,
  COUNT(*) as executions,
  AVG(posts_processed) as avg_posts_per_run
FROM scrape_execution_log
WHERE started_at >= CURRENT_DATE
GROUP BY DATE(started_at);
```

## 預期效果

| 方案 | 每日執行次數 | 預估 API 調用 | 狀態 |
|------|-------------|--------------|------|
| 現狀（每 5 分鐘） | 288 | 1440+ | ❌ 超限 |
| 改為每 15 分鐘 | 96 | 480-960 | ✅ 安全 |
| 改為每 30 分鐘 | 48 | 240-480 | ✅ 很安全 |
| + Early Stop (5 篇) | 48 | 150-300 | ✅ 非常安全 |
| + AI 緩存 | 48 | 100-200 | ✅ 極度安全 |

## 注意事項

- PTT MacShop 發文頻率：一天約 50-100 篇
- 即使改為每 30 分鐘，也能及時收集所有新文章
- **建議：先改為每 15 分鐘，觀察 1-2 天後再決定是否需要更頻繁**
