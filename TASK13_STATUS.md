# Task 13 完成狀態檢查

## Task 13 需求

- [x] 1. 建立 `supabase/functions/calculate-stats` Edge Function
- [x] 2. 實作 rolling_14d_stats 物化檢視重新整理邏輯
- [x] 3. 實作 daily_median 表格更新（計算每日中位數）
- [x] 4. 實作 daily_volume 表格更新（計算每日貼文數量）
- [x] 5. 建立熱門型號排名計算邏輯
- [ ] 6. 設定每 30 分鐘執行的 cron 排程 (需手動完成)

## 已完成項目

### ✅ Edge Function 已部署
```
Function: calculate-stats
Status: ACTIVE
Version: 1
Deployed: 2025-10-09 23:51:54
Location: supabase/functions/calculate-stats/index.ts
```

### ✅ 資料庫物件已創建

**Migration 1**: `202510072308__create_listings_and_stats_tables.sql`
- rolling_14d_stats 物化檢視 (line 71-83)
- daily_median 表格 (line 89-100)
- daily_volume 表格 (line 102-112)

**Migration 2**: `202510100031__stats_calculation_functions.sql`
- `refresh_rolling_14d_stats()` 函數 (line 6-16)
- `update_daily_median()` 函數 (line 21-63)
- `update_daily_volume()` 函數 (line 68-106)
- `calculate_popular_models()` 函數 (line 110-141)

### ✅ Cron 基礎設施已建立

**Migration 3**: `20251010215705_setup_cron_jobs.sql`
- pg_cron 擴展已啟用
- pg_net 擴展已啟用

**Migration 4**: `20251010220108_fix_cron_jobs_use_vault.sql`
- `invoke_edge_function()` 輔助函數
- `cron_calculate_stats()` 包裝函數

## 待完成項目（需手動配置）

### ⚠️ Cron Job 尚未設定

需要在 Supabase Dashboard 完成以下步驟：

#### 步驟 1：存儲 Service Role Key 到 Vault

1. 前往 **Project Settings → Vault**
2. 點擊 **"Add new secret"**
3. 填寫：
   - Name: `service_role_key`
   - Value: 你的 Service Role Key（從 Settings → API 取得）
4. 點擊 **"Save"**

#### 步驟 2：創建 Cron Job

1. 前往 **Database → Integrations → Cron**
2. 點擊 **"Create a new cron job"**
3. 填寫：
   - Name: `calculate-stats-job`
   - Schedule: `*/30 * * * *` (每 30 分鐘)
   - SQL Command: `SELECT cron_calculate_stats();`
4. 點擊 **"Save"**

## 驗證方法

### 檢查資料庫函數是否存在

```sql
-- 檢查所有統計計算函數
SELECT
  routine_name,
  routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'refresh_rolling_14d_stats',
    'update_daily_median',
    'update_daily_volume',
    'calculate_popular_models',
    'cron_calculate_stats'
  )
ORDER BY routine_name;
```

應該會看到 5 個函數。

### 檢查物化檢視是否存在

```sql
SELECT
  schemaname,
  matviewname
FROM pg_matviews
WHERE matviewname = 'rolling_14d_stats';
```

### 檢查表格是否存在

```sql
SELECT
  table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('daily_median', 'daily_volume')
ORDER BY table_name;
```

### 手動測試執行統計計算

```sql
-- 直接調用包裝函數（如果 Vault 已設定）
SELECT cron_calculate_stats();
```

或透過 CLI 手動觸發 Edge Function：

```bash
curl -i --location --request POST 'https://qjznbrwecucymzjizxyd.supabase.co/functions/v1/calculate-stats' \
  --header 'Authorization: Bearer YOUR_ANON_KEY' \
  --header 'Content-Type: application/json'
```

### 驗證統計數據是否更新

```sql
-- 檢查物化檢視數據
SELECT
  normalized_key,
  post_intent,
  median,
  p25,
  p75,
  sample_size,
  updated_at
FROM rolling_14d_stats
ORDER BY sample_size DESC
LIMIT 10;

-- 檢查 daily_median 數據
SELECT
  normalized_key,
  post_intent,
  day,
  median,
  sample_size
FROM daily_median
ORDER BY day DESC, sample_size DESC
LIMIT 10;

-- 檢查 daily_volume 數據
SELECT
  normalized_key,
  post_intent,
  day,
  volume_count
FROM daily_volume
ORDER BY day DESC, volume_count DESC
LIMIT 10;
```

## 完成度評估

### 代碼層面：100% ✅
- Edge Function 已實作並部署
- 所有資料庫函數已創建
- 所有必要的表格和檢視已建立
- Cron 基礎設施已就緒

### 運維層面：50% ⚠️
- Vault secret 需要手動設定
- Cron job 需要在 Dashboard 手動創建

## 結論

**Task 13 的程式碼實作已 100% 完成**，所有必要的 Edge Function、資料庫函數、表格和檢視都已部署到生產環境。

但要讓統計計算服務**自動運作**，還需要完成兩個手動配置步驟（約 5 分鐘）：
1. 將 Service Role Key 存入 Vault
2. 在 Dashboard 創建 cron job

完成這兩步後，系統將每 30 分鐘自動執行統計計算。

## 快速啟動指南

參考文件：
- `CRON_SETUP.md` - Cron 設定詳細步驟
- `CHECK_SCRAPER_STATUS.md` - 監控和驗證方法
