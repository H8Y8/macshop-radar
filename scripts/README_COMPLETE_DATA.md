# 資料補充腳本使用說明

此腳本使用本地運行的 LM Studio 和 Apple Catalog 來分析和補充數據庫中不完整的資料。

## 功能

- 查詢數據庫中不完整的記錄（缺少 capacity, color, 或 Mac 規格）
- 使用 LM Studio API (qwen/qwen2.5-vl-7b) 分析標題和內容
- 根據 Apple Taiwan Catalog 推斷缺失的產品規格
- 更新數據庫記錄

## 前置需求

### 1. 安裝 Python 依賴

```bash
cd scripts
pip install -r requirements.txt
```

### 2. 設置環境變數

在項目根目錄創建 `.env` 文件（如果還沒有），確保包含以下變數：

```bash
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### 3. 啟動 LM Studio

1. 打開 LM Studio
2. 載入模型：qwen/qwen2.5-vl-7b
3. 啟動本地服務器，確保運行在 `http://localhost:1234`

## 使用方式

### 測試模式（推薦先運行）

只顯示分析結果，不實際更新資料庫：

```bash
# 處理 10 筆記錄（測試用）
python complete_incomplete_data.py --limit 10

# 處理 50 筆記錄（預設）
python complete_incomplete_data.py
```

### 實際更新模式

確認測試結果正確後，再實際更新資料庫：

```bash
# 更新 5 筆記錄
python complete_incomplete_data.py --no-dry-run --limit 5

# 更新最多 50 筆記錄
python complete_incomplete_data.py --no-dry-run
```

## 命令參數

- `--dry-run`: 只顯示結果，不實際更新資料庫（預設）
- `--no-dry-run`: 實際更新資料庫
- `--limit N`: 處理的最大記錄數（預設: 50）

## 不完整記錄的定義

腳本會查詢以下類型的不完整記錄：

1. **缺少容量 (capacity)**：非 AirPods 和 Watch 類別但 capacity 為 NULL
2. **缺少顏色 (color_raw)**：color_raw 為 NULL
3. **Mac 缺少規格**：Mac 類別但缺少 chip, ram_gb, ssd_gb 或 year

## 輸出範例

```
============================================================
開始處理不完整的記錄 (limit=10, dry_run=True)
============================================================

正在查詢不完整的記錄...
找到 10 筆不完整的記錄

[1/10] 處理記錄: abc-123-def
  類別: iphone
  型號: iPhone 15 Pro
  標題: iPhone 15 Pro 太空黑 面交...
  正在使用 LM Studio 分析...
  推斷結果 (信心度: 85.00%):
    capacity: 256
    color_raw: 太空黑色
  → (dry run 模式，不實際更新)

...

============================================================
處理完成摘要:
  總計: 10 筆
  成功: 8 筆
  跳過: 2 筆
  失敗: 0 筆

  (這是 dry run 模式，沒有實際更新資料庫)
============================================================
```

## 注意事項

1. **先測試**：建議先用 `--dry-run` 模式測試，確認分析結果正確
2. **小批量處理**：建議先用 `--limit 5` 處理少量記錄，確認無誤後再增加
3. **LM Studio 必須運行**：確保 LM Studio 在 `http://localhost:1234` 正常運行
4. **模型正確載入**：確保載入的是 `qwen/qwen2.5-vl-7b` 模型
5. **API 超時**：每個請求設置 30 秒超時，如果模型回應慢可能需要調整
6. **信心度閾值**：腳本會顯示每個推斷的信心度，建議檢查低信心度的結果

## 故障排除

### 連接 Supabase 失敗

檢查 `.env` 文件中的 `SUPABASE_URL` 和 `SUPABASE_SERVICE_ROLE_KEY` 是否正確。

### LM Studio API 錯誤

1. 確認 LM Studio 正在運行
2. 確認模型已經載入
3. 檢查 API 端口是否為 1234
4. 嘗試在瀏覽器訪問 `http://localhost:1234`

### 找不到 Apple Catalog

確保 `apple_tw_2015-2025-10-03.json` 文件在項目根目錄。

### JSON 解析錯誤

模型回應格式不正確。可以：
1. 降低處理的批次大小 (`--limit` 設小一點)
2. 調整 prompt（在腳本中修改）
3. 檢查模型是否正確載入

## 腳本位置

- 主腳本：`scripts/complete_incomplete_data.py`
- 依賴文件：`scripts/requirements.txt`
- Catalog：`apple_tw_2015-2025-10-03.json`（項目根目錄）
