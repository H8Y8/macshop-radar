# 低信心度記錄重新分析功能

## 概述

這個功能允許你針對資料庫中信心度（`overall_confidence`）低於指定閾值的記錄，使用本地 LLM 重新判斷一次，確保：

1. **顏色正規化**：使用最新的顏色正規化邏輯重新處理
2. **產品 Catalog 匹配**：使用最新的 Apple Taiwan Catalog 進行型號匹配
3. **完整資料驗證**：重新驗證 model、capacity、color、chip、ram、ssd、year 等所有欄位
4. **信心度更新**：更新 `overall_confidence` 為新的信心度值

## 使用方法

### 前置條件

1. **啟動 LM Studio**
   ```bash
   # 確保 LM Studio 在 http://localhost:1234 運行
   # 並載入了 qwen/qwen2.5-vl-7b 模型
   ```

2. **環境變數**
   ```bash
   # 確保 .env.local 或 .env 包含：
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   ```

### 基本用法

#### 1. Dry Run 模式（安全測試，不實際更新）

```bash
# 檢查信心度低於 1.0 的前 5 筆記錄
python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --limit 5

# 檢查信心度低於 0.9 的前 10 筆記錄
python3 scripts/complete_incomplete_data.py --low-confidence 0.9 --limit 10

# 檢查信心度低於 0.8 的前 20 筆記錄
python3 scripts/complete_incomplete_data.py --low-confidence 0.8 --limit 20
```

#### 2. 實際更新資料庫

```bash
# 更新所有信心度低於 1.0 的記錄（推薦）
python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --no-dry-run --limit 0

# 更新前 50 筆信心度低於 0.9 的記錄
python3 scripts/complete_incomplete_data.py --low-confidence 0.9 --no-dry-run --limit 50

# 更新前 100 筆信心度低於 0.8 的記錄
python3 scripts/complete_incomplete_data.py --low-confidence 0.8 --no-dry-run --limit 100
```

#### 3. 強制重新分析（包括已分析過的記錄）

```bash
# 強制重新分析所有信心度低於 1.0 的記錄
# 即使這些記錄之前已經被 LLM 分析過（last_analyzed_at 不為 NULL）
python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --force-reanalyze --no-dry-run --limit 0
```

### 快速測試

```bash
# 使用測試腳本
./scripts/test-low-confidence.sh
```

## 信心度閾值建議

| 閾值 | 適用場景 | 說明 |
|------|---------|------|
| 1.0  | 完整驗證 | 處理所有非完美信心度的記錄（推薦定期執行） |
| 0.9  | 中等驗證 | 處理較低信心度的記錄 |
| 0.8  | 重點驗證 | 只處理信心度明顯較低的記錄 |
| 0.7  | 問題記錄 | 只處理可能有問題的記錄 |

## 處理流程

當使用 `--low-confidence` 選項時，腳本會：

1. **查詢記錄**：從資料庫查詢 `overall_confidence < threshold` 的記錄
2. **重新分析**：使用 LLM 重新分析所有欄位（model、capacity、color 等）
3. **顏色正規化**：
   - 使用最新的顏色正規化邏輯
   - 從 Apple Catalog 中找到匹配的產品顏色列表
   - 執行三層正規化：raw → series → family
4. **更新資料庫**：
   - 更新所有欄位（包括顏色的 color_raw、color_series、color_family）
   - 重新計算 normalized_key
   - 更新 overall_confidence 為新的信心度
   - 設置 last_analyzed_at 為當前時間

## 輸出範例

```
============================================================
開始處理信心度低於 1.0 的記錄 (limit=5, dry_run=True)
============================================================

正在查詢信心度低於 1.0 的記錄...
  模式: 處理信心度低於 1.0 的記錄
  篩選: 只處理未分析過的記錄 (last_analyzed_at IS NULL)
  數量限制: 5
  已查詢 5 筆記錄...
找到 5 筆不完整的記錄

[1/5] 處理記錄: 01a6ba40-5edb-4be1-86b2-35c4639a3b68
  類別: iphone
  型號: iPhone 15 Pro Max
  當前信心度: 85.00%
  標題: [販售] 全國 iphone 15 pro max 256g 藍色鈦金屬...
  正在使用 LM Studio 分析（重新分析所有欄位）...
  推斷結果 (信心度: 95.00%):
    model: iPhone 15 Pro Max
    capacity: 256
    color_raw: 藍色鈦金屬
    color_series: 藍色鈦金屬
    color_family: blue
    overall_confidence: 0.95
  → 將更新 normalized_key: iphone::iPhone 15 Pro Max::256
  → (dry run 模式，不實際更新)

[2/5] 處理記錄: ...
```

## 注意事項

1. **LM Studio 必須運行**：確保 LM Studio 在處理前已啟動並載入模型
2. **Service Role Key**：需要使用 service role key 才能更新資料庫
3. **處理時間**：每筆記錄需要調用 LLM API，處理時間較長
4. **先測試**：建議先用 dry run 模式測試，確認無誤後再實際更新
5. **limit 設為 0**：表示無限制，會處理所有符合條件的記錄

## 整合到定期維護

建議將此功能整合到定期維護流程中：

```bash
# 每週執行一次，重新驗證所有非完美信心度的記錄
# 0 2 * * 0 cd /path/to/macshop-radar && python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --no-dry-run --limit 0
```

## 故障排除

### 錯誤：找不到 Apple Catalog 文件

確保 `apple_tw_2015-2025-10-03.json` 存在於項目根目錄。

### 錯誤：LM Studio API 錯誤

1. 確認 LM Studio 正在運行
2. 確認模型已載入
3. 確認 API 端點為 `http://localhost:1234/v1/chat/completions`

### 錯誤：Supabase 連接失敗

檢查 `.env.local` 中的環境變數是否正確設置。
