# Cron Jobs 設定指南

此文件說明如何為 MacShop Radar 設定自動化的 cron jobs。

## 總覽

系統需要兩個 cron jobs：
1. **scrape-ptt** - 每 5 分鐘執行一次，收集新的 PTT 貼文
2. **calculate-stats** - 每 30 分鐘執行一次，計算統計數據

## 前置作業

Migrations 已經創建了必要的資料庫函數：
- `20251010215705_setup_cron_jobs.sql` - 初始設定
- `20251010220108_fix_cron_jobs_use_vault.sql` - 使用 Vault 存儲憑證

## 步驟 1：將 Service Role Key 存入 Vault

為了安全起見，Service Role Key 存儲在 Supabase Vault 中，而不是資料庫參數。

1. 前往 **Supabase Dashboard → Project Settings → Vault**
2. 點擊 **"Add new secret"**
3. 填寫以下資訊：
   - **Name**: `service_role_key`
   - **Value**: 你的 Service Role Key（從 Settings → API 取得）
4. 點擊 **"Save"**

![Vault 設定示意](https://supabase.com/docs/img/vault-secret.png)

> ⚠️ **重要**：Secret 名稱必須是 `service_role_key`，否則 cron jobs 無法正常運作。

## 步驟 2：設定 Cron Jobs

### 方法一：透過 Supabase Dashboard (推薦)

1. 前往 **Supabase Dashboard → Database → Integrations → Cron**
2. 點擊 **Create a new cron job**

#### Job 1: scrape-ptt (每 5 分鐘)

- **Name**: `scrape-ptt-job`
- **Schedule**: `*/5 * * * *`
- **SQL Command**:
  ```sql
  SELECT cron_scrape_ptt();
  ```

#### Job 2: calculate-stats (每 30 分鐘)

- **Name**: `calculate-stats-job`
- **Schedule**: `*/30 * * * *`
- **SQL Command**:
  ```sql
  SELECT cron_calculate_stats();
  ```

### 方法二：透過 SQL

在 SQL Editor 中執行：

```sql
-- 建立 scrape-ptt cron job (每 5 分鐘)
SELECT cron.schedule(
  'scrape-ptt-job',
  '*/5 * * * *',
  'SELECT cron_scrape_ptt();'
);

-- 建立 calculate-stats cron job (每 30 分鐘)
SELECT cron.schedule(
  'calculate-stats-job',
  '*/30 * * * *',
  'SELECT cron_calculate_stats();'
);
```

## 步驟 3：驗證設定

### 查看已排程的 Cron Jobs

```sql
SELECT * FROM cron.job;
```

應該會看到兩個 jobs：
- `scrape-ptt-job` - 每 5 分鐘執行
- `calculate-stats-job` - 每 30 分鐘執行

### 查看 Cron 執行歷史

```sql
SELECT
  jobid,
  jobname,
  status,
  return_message,
  start_time,
  end_time
FROM cron.job_run_details
ORDER BY start_time DESC
LIMIT 20;
```

### 手動測試執行

```sql
-- 測試 scrape-ptt
SELECT cron_scrape_ptt();

-- 測試 calculate-stats
SELECT cron_calculate_stats();
```

## 監控與維護

### 檢查執行狀態

查看最近的 scrape 執行記錄：

```sql
SELECT
  started_at,
  completed_at,
  status,
  posts_processed,
  posts_inserted,
  posts_failed
FROM scrape_execution_log
ORDER BY started_at DESC
LIMIT 10;
```

### 停用 Cron Jobs

如需暫時停用：

```sql
-- 停用 scrape-ptt
SELECT cron.unschedule('scrape-ptt-job');

-- 停用 calculate-stats
SELECT cron.unschedule('calculate-stats-job');
```

### 重新啟用

使用步驟 2 的 SQL 重新排程即可。

## Cron 排程格式

```
*/5 * * * *
│   │ │ │ │
│   │ │ │ └─ 星期幾 (0-7, 0和7都是星期日)
│   │ │ └─── 月份 (1-12)
│   │ └───── 日期 (1-31)
│   └─────── 小時 (0-23)
└─────────── 分鐘 (0-59)
```

### 常用排程範例

- `*/5 * * * *` - 每 5 分鐘
- `*/10 * * * *` - 每 10 分鐘
- `*/30 * * * *` - 每 30 分鐘
- `0 * * * *` - 每小時整點
- `0 */6 * * *` - 每 6 小時
- `0 3 * * *` - 每天凌晨 3:00

## 故障排除

### Cron Jobs 沒有執行

1. 確認 pg_cron 擴展已啟用：
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'pg_cron';
   ```

2. 確認 Service Role Key 已存入 Vault：
   ```sql
   SELECT name FROM vault.decrypted_secrets WHERE name = 'service_role_key';
   ```

   如果查詢無結果，請回到步驟 1 將 key 存入 Vault。

3. 檢查 cron job 是否存在：
   ```sql
   SELECT * FROM cron.job WHERE jobname IN ('scrape-ptt-job', 'calculate-stats-job');
   ```

### 執行失敗

查看錯誤訊息：

```sql
SELECT
  jobname,
  return_message,
  start_time
FROM cron.job_run_details
WHERE status = 'failed'
ORDER BY start_time DESC
LIMIT 10;
```

## 相關文件

- [Supabase Cron Documentation](https://supabase.com/docs/guides/cron)
- [Supabase Vault Documentation](https://supabase.com/docs/guides/database/vault)
- [pg_cron Documentation](https://github.com/citusdata/pg_cron)
- Migrations:
  - `supabase/migrations/20251010215705_setup_cron_jobs.sql` (初始設定)
  - `supabase/migrations/20251010220108_fix_cron_jobs_use_vault.sql` (Vault 整合)
- CRON.md: `supabase/functions/CRON.md`

## 安全性注意事項

- ⚠️ Service Role Key 具有完整資料庫權限，請妥善保管
- ✅ Service Role Key 安全存儲在 Supabase Vault 中，經過加密保護
- ✅ API URL 硬編碼在函數中（非敏感資訊，可安全暴露）
- ✅ Cron jobs 使用 `security definer` 函數，具有適當的權限控制
- ✅ 只有特定的資料庫角色才能存取 Vault secrets
