# 檢查爬蟲執行狀態

## 快速檢查

### 1. 查看最近的爬取執行記錄

```sql
SELECT
  id,
  started_at,
  completed_at,
  status,
  posts_processed,
  posts_inserted,
  posts_failed,
  stopped_early,
  error_message
FROM scrape_execution_log
ORDER BY started_at DESC
LIMIT 5;
```

**狀態說明：**
- `running` - 正在執行中
- `success` - 完全成功
- `partial` - 部分成功（有些文章失敗）
- `failed` - 完全失敗

### 2. 查看最新爬取的文章

```sql
SELECT
  post_url,
  post_time,
  category,
  model,
  price_twd,
  post_intent,
  created_at
FROM listings
ORDER BY created_at DESC
LIMIT 10;
```

### 3. 檢查今天新增了多少文章

```sql
SELECT
  COUNT(*) as total_listings_today,
  COUNT(*) FILTER (WHERE post_intent = 'sale') as sales_today,
  COUNT(*) FILTER (WHERE post_intent = 'wanted') as wanted_today
FROM listings
WHERE created_at >= CURRENT_DATE;
```

### 4. 查看最近一次執行的詳細狀態

```sql
SELECT
  id,
  started_at,
  completed_at,
  status,
  posts_processed || ' 篇處理' as processed,
  posts_inserted || ' 篇新增' as inserted,
  posts_failed || ' 篇失敗' as failed,
  CASE WHEN stopped_early THEN '是 (遇到已存在的文章)' ELSE '否' END as stopped_early_status,
  CASE
    WHEN status = 'success' THEN '✅ 執行成功'
    WHEN status = 'partial' THEN '⚠️ 部分成功'
    WHEN status = 'running' THEN '⏳ 執行中'
    ELSE '❌ 執行失敗: ' || COALESCE(error_message, 'Unknown error')
  END as result
FROM scrape_execution_log
ORDER BY started_at DESC
LIMIT 1;
```

### 5. 查看每個小時的爬取統計

```sql
SELECT
  date_trunc('hour', started_at) as hour,
  COUNT(*) as executions,
  SUM(posts_inserted) as total_inserted,
  COUNT(*) FILTER (WHERE status = 'success') as successful,
  COUNT(*) FILTER (WHERE status = 'failed') as failed
FROM scrape_execution_log
WHERE started_at >= NOW() - INTERVAL '24 hours'
GROUP BY date_trunc('hour', started_at)
ORDER BY hour DESC;
```

## 24 小時摘要

使用現成的統計視圖：

```sql
SELECT * FROM scrape_execution_summary;
```

這會顯示：
- 總執行次數
- 成功/失敗次數
- 總處理文章數
- 總新增文章數
- 失敗率
- 平均執行時間

## 查看錯誤詳情

如果有失敗的執行：

```sql
SELECT
  started_at,
  completed_at,
  posts_processed,
  error_message,
  error_details
FROM scrape_execution_log
WHERE status = 'failed'
ORDER BY started_at DESC
LIMIT 5;
```

## 透過 Supabase Dashboard 查看

### 方法 1：Table Editor
1. 前往 **Database → Table Editor**
2. 選擇 `scrape_execution_log` 表格
3. 查看最新的記錄

### 方法 2：Edge Function Logs
1. 前往 **Edge Functions → scrape-ptt**
2. 點擊 **Logs** 標籤
3. 查看即時執行日誌

### 方法 3：SQL Editor
1. 前往 **SQL Editor**
2. 執行上述任何查詢
3. 查看結果

## 常見狀況

### ✅ 正常運作
```
status: success
posts_processed: 25
posts_inserted: 5
posts_failed: 0
stopped_early: true
```
表示爬了 25 篇文章，新增了 5 篇，因為遇到已存在的文章而提前停止。

### ⚠️ 部分成功
```
status: partial
posts_processed: 25
posts_inserted: 20
posts_failed: 5
```
表示有些文章解析失敗（可能格式不符），但其他都成功了。

### 🔄 沒有新文章
```
status: success
posts_processed: 10
posts_inserted: 0
stopped_early: true
```
表示檢查了 10 篇文章，但都已經存在資料庫中，所以沒有新增。這是正常的。

### ❌ 執行失敗
```
status: failed
error_message: "Network error: Unable to fetch RSS feed"
```
表示無法連接到 PTT，可能是網路問題或 PTT 暫時無法訪問。

## 監控建議

### 設定定期檢查
建議每天檢查一次：

```sql
-- 今天的爬蟲健康度
SELECT
  COUNT(*) as total_runs,
  COUNT(*) FILTER (WHERE status = 'success') as successful,
  COUNT(*) FILTER (WHERE status = 'failed') as failed,
  SUM(posts_inserted) as total_new_posts,
  ROUND(AVG(EXTRACT(EPOCH FROM (completed_at - started_at))), 2) as avg_duration_seconds
FROM scrape_execution_log
WHERE started_at >= CURRENT_DATE;
```

### 警報條件
建議設定以下警報：
- ✅ 如果 15 分鐘內沒有成功執行 → 檢查 cron job 是否正常
- ✅ 如果失敗率 > 50% → 檢查 PTT 網站或網路連接
- ✅ 如果連續 1 小時沒有新文章 → 可能正常（活動低峰期）或需檢查
