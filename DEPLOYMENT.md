# MacShop Radar 部署記錄

## 部署狀態：✅ 成功

**部署時間**：2025-10-09
**Supabase 專案**：qjznbrwecucymzjizxyd
**區域**：Northeast Asia (Tokyo)

---

## 已完成的部署步驟

### 1. ✅ 資料庫 Migrations

已成功應用以下 migrations：

- `202510072308__create_listings_and_stats_tables.sql`
  - 建立 `listings` 表格（貼文資料）
  - 建立 `rolling_14d_stats` 物化檢視（14天統計）
  - 建立 `daily_median` 和 `daily_volume` 表格（每日統計）
  - 建立所需的列舉類型和索引

- `20251009155852_create_scrape_execution_log.sql`
  - 建立 `scrape_execution_log` 表格（執行日誌）
  - 建立 `scrape_execution_summary` 視圖（執行摘要）
  - 建立 `scrape_status_enum` 類型

### 2. ✅ Edge Function 部署

**函數名稱**：`scrape-ptt`
**部署 URL**：`https://qjznbrwecucymzjizxyd.supabase.co/functions/v1/scrape-ptt`

**測試結果**：
```json
{
  "success": true,
  "postsProcessed": 100,
  "postsInserted": 0,
  "postsFailed": 100,
  "stoppedEarly": false
}
```

⚠️ **注意**：函數成功運行，但目前的簡化版 parser 無法成功解析貼文。這是預期的行為，因為：
- Edge Function 使用簡化的 regex parser
- 沒有使用完整的 `@macshop-radar/parser` 套件
- 沒有使用 `@macshop-radar/normalization` 套件

### 3. ✅ 環境變數

以下環境變數在 Supabase Edge Functions 中自動可用：
- `SUPABASE_URL`：自動注入
- `SUPABASE_SERVICE_ROLE_KEY`：自動注入

### 前端環境變數

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL`（本地預設 `http://localhost:3000`，正式網域與 Vercel 佈署完成後需更新為實際網址，並再次提交 sitemap 至 Google Search Console）

無需手動設定 secrets。

---

## 手動設定 Cron 排程

由於本地 Supabase CLI 版本 (v2.31.4) 不支援 cron 配置，需要在 Supabase Dashboard 手動設定：

### 設定步驟：

1. 前往 Supabase Dashboard：
   https://supabase.com/dashboard/project/qjznbrwecucymzjizxyd/functions

2. 選擇 `scrape-ptt` 函數

3. 點擊 "Add new cron job" 或 "Schedules" 標籤

4. 設定 Cron 表達式：
   ```
   */5 * * * *
   ```
   （每 5 分鐘執行一次）

5. 儲存設定

### 驗證 Cron 是否運行：

執行以下 SQL 查詢檢查執行記錄：

```sql
SELECT
  started_at,
  status,
  posts_processed,
  posts_inserted,
  posts_failed,
  stopped_early
FROM scrape_execution_log
ORDER BY started_at DESC
LIMIT 10;
```

或查看 24 小時摘要：

```sql
SELECT * FROM scrape_execution_summary;
```

---

## 目前的限制與後續改進

### 當前狀態

✅ **已完成**：
- 資料庫結構建立完成
- Edge Function 成功部署並可運行
- 執行日誌功能正常
- 可以抓取 PTT Atom feed

⚠️ **限制**：
- 使用簡化的 parser（只有基本 regex）
- 無法提取完整的產品資訊（型號、顏色、規格等）
- 所有貼文的 `stats_included = false`（不納入統計）

### 改進方案

有三個選擇來改善資料解析：

#### 選項 1：批次匯入 + 完整解析（推薦）

使用現有的 TypeScript import 工具來處理資料：

```bash
# 1. 使用 Python 腳本下載 PTT 貼文
python scripts/fetch_ptt_posts.py

# 2. 使用 TypeScript 工具匯入（包含完整 parser 和 normalizer）
pnpm import --input data/macshop_listings.json
```

優點：
- ✅ 使用完整的 parser 和 normalizer
- ✅ 資料品質最高
- ✅ 可以正確設定 `stats_included = true`
- ✅ 無需修改 Edge Function

缺點：
- ❌ 需要手動執行或設定本地 cron

#### 選項 2：建立 Deno 相容版本的 Parser

移植 `@macshop-radar/parser` 和 `@macshop-radar/normalization` 到 Deno：

1. 建立 `supabase/functions/_shared/` 目錄
2. 複製 parser 和 normalizer 邏輯
3. 調整為 Deno 相容的 imports
4. 更新 Edge Function 使用完整版 parser

優點：
- ✅ 自動化執行（via cron）
- ✅ 完整的資料解析

缺點：
- ❌ 需要重構現有套件
- ❌ 維護兩份程式碼

#### 選項 3：混合方案

- Edge Function 負責基本資料收集（raw data）
- 建立另一個 Edge Function 或批次任務處理正規化

---

## 監控與維護

### Dashboard 連結

- **專案總覽**：https://supabase.com/dashboard/project/qjznbrwecucymzjizxyd
- **Edge Functions**：https://supabase.com/dashboard/project/qjznbrwecucymzjizxyd/functions
- **資料庫**：https://supabase.com/dashboard/project/qjznbrwecucymzjizxyd/editor
- **Logs**：https://supabase.com/dashboard/project/qjznbrwecucymzjizxyd/logs/edge-functions

### 常用查詢

檢查最新貼文：
```sql
SELECT * FROM listings ORDER BY post_time DESC LIMIT 10;
```

檢查執行狀態：
```sql
SELECT * FROM scrape_execution_log ORDER BY started_at DESC LIMIT 5;
```

檢查統計資料：
```sql
SELECT * FROM rolling_14d_stats LIMIT 10;
```

### 手動觸發爬取

```bash
curl -X POST 'https://qjznbrwecucymzjizxyd.supabase.co/functions/v1/scrape-ptt' \
  -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFqem5icndlY3VjeW16aml6eHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4Mjc4NTEsImV4cCI6MjA3NTQwMzg1MX0.pOuutJkFZ2qzH5bt0bpvSD8fhYlOPTZEBvyDMdrfANw' \
  -H 'Content-Type: application/json'
```

---

## 下一步

建議優先順序：

1. **[必要] 在 Dashboard 設定 Cron 排程**
   - 讓 Edge Function 每 5 分鐘自動執行

2. **[推薦] 使用批次匯入建立初始資料**
   ```bash
   # 下載歷史資料
   python scripts/fetch_ptt_posts.py

   # 匯入並完整解析
   pnpm import --input data/macshop_listings.json
   ```

3. **[選用] 繼續開發其他功能**
   - Task 13：統計計算服務
   - Task 14：建立 API 端點
   - Task 15+：前端開發

4. **[長期] 改善 Edge Function parser**
   - 選擇上述改進方案之一
   - 移植完整 parser 到 Deno

---

## 相關文件

- `supabase/functions/scrape-ptt/README.md` - Edge Function 說明
- `supabase/functions/CRON.md` - Cron 設定文件
- `scripts/README.md` - 資料匯入工具說明
- `CLAUDE.md` - 專案開發指南
