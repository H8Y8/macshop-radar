# 批次顏色正規化腳本

## 概述

`batch_normalize_colors.py` 是用於快速對整個資料庫進行顏色正規化的腳本。

### 核心特性

1. **智能跳過**：自動檢查 `color_series` 是否已經是該型號的標準顏色，避免重複處理
2. **批次處理**：一次處理大量記錄，支持分頁和進度顯示
3. **類別篩選**：可以只處理特定類別（iPhone、iPad、Mac 等）
4. **Dry Run**：預設為安全模式，可以先預覽結果再實際更新

## 使用方法

### 前置條件

1. **Python 虛擬環境**
   ```bash
   source venv/bin/activate
   ```

2. **安裝依賴**
   ```bash
   python -m pip install -r scripts/requirements.txt
   ```

3. **環境變數**
   確保 `.env.local` 或 `.env` 包含：
   ```
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   ```

### 基本用法

#### 1. Dry Run 模式（安全測試）

```bash
# 處理前 100 筆記錄（預設）
python3 scripts/batch_normalize_colors.py

# 處理前 10 筆記錄
python3 scripts/batch_normalize_colors.py --limit 10

# 只處理 iPhone，前 20 筆
python3 scripts/batch_normalize_colors.py --category iphone --limit 20
```

#### 2. 實際更新資料庫

```bash
# 更新所有記錄
python3 scripts/batch_normalize_colors.py --no-dry-run --limit 0

# 只更新 iPhone
python3 scripts/batch_normalize_colors.py --category iphone --no-dry-run --limit 0

# 更新前 1000 筆 iPad
python3 scripts/batch_normalize_colors.py --category ipad --no-dry-run --limit 1000
```

### 快速測試

```bash
./scripts/test-batch-normalize.sh
```

## 處理邏輯

### 流程圖

```
查詢記錄（有 model 的）
    ↓
對每筆記錄：
    ↓
獲取該型號的 Catalog 顏色列表
    ↓
檢查 color_series 是否在 Catalog 中？
    ├── 是 → ✅ 跳過（已是標準顏色）
    └── 否 → 執行正規化
            ↓
        比較正規化結果與原值
            ├── 相同 → 跳過
            └── 不同 → 更新資料庫
```

### 跳過條件

記錄會被**自動跳過**，如果：

1. **沒有 model 資料** - 無法找到對應的 Catalog 顏色列表
2. **color_series 已經是標準顏色** - 例如：
   ```python
   model = "iPhone 15 Pro Max"
   color_series = "藍色鈦金屬"  # ✅ 在 Catalog 中，跳過
   ```
3. **正規化後結果相同** - 避免無意義的更新

### 更新條件

記錄會被**更新**，如果：

1. **color_series 不在 Catalog 中** - 例如：
   ```python
   model = "iPhone 15 Pro Max"
   color_series = "藍鈦"  # ❌ 非標準名稱，需要正規化
   # → 更新為 "藍色鈦金屬"
   ```

2. **color_series 為 NULL** - 需要從 color_raw 推斷

3. **color_family 不正確** - 即使 color_series 正確，family 也會被修正

## 輸出範例

### Dry Run 模式

```
============================================================
開始批次顏色正規化
  類別: 全部
  限制: 10
  模式: Dry Run (不更新)
============================================================

正在查詢記錄...
  類別篩選: 全部
  數量限制: 10
✓ 共查詢到 10 筆記錄

[1/10] ⏭️  跳過: iPhone 15 Pro Max - color_series已是標準顏色

[2/10] 🔄 處理記錄: 01a6ba40-5edb-4be1-86b2-35c4639a3b68
  型號: iPhone 15 Pro Max
  原始顏色: 藍鈦
  舊 color_series: 藍鈦
  新 color_series: 藍色鈦金屬
  舊 color_family: blue
  新 color_family: blue
  → (dry run 模式，不實際更新)

[3/10] ⏭️  跳過: iPhone 16 Pro - color_series已是標準顏色

============================================================
處理完成摘要:
  總計: 10 筆
  跳過: 8 筆 (已是標準顏色)
  更新: 2 筆
  失敗: 0 筆

  (這是 dry run 模式，沒有實際更新資料庫)
============================================================
```

### 實際更新模式

```
[5/100] 🔄 處理記錄: db5dc0c8-35c5-46a5-bbf5-b2cdc59cb07a
  型號: iPhone 14 Pro Max
  原始顏色: 深紫
  舊 color_series: 深紫
  新 color_series: 深紫色
  舊 color_family: purple
  新 color_family: purple
  ✅ 已更新
```

## 參數說明

| 參數 | 說明 | 預設值 |
|------|------|--------|
| `--dry-run` | 只顯示結果，不更新 | True |
| `--no-dry-run` | 實際更新資料庫 | - |
| `--limit N` | 處理最大記錄數（0=無限制） | 100 |
| `--category` | 只處理特定類別 | None（所有） |

## 性能考量

### 處理速度

- **每筆記錄**: ~10-50ms（包含資料庫查詢和正規化）
- **1000 筆**: ~10-50 秒
- **10000 筆**: ~2-8 分鐘

### 跳過優化

腳本會**優先檢查**是否需要處理，大幅減少不必要的計算：

```python
# ✅ 高效：先檢查是否需要處理
if is_color_in_catalog(color_series, catalog_colors):
    return None  # 跳過，無需正規化

# 只有需要時才執行正規化
color_result = normalize_color(...)
```

預期**大部分記錄會被跳過**（如果之前已經正規化過或顏色正確）。

## 常見問題

### Q: 為什麼某些記錄被跳過？

**A**: 記錄被跳過的原因：
1. `color_series` 已經是該型號的標準顏色
2. 沒有 `model` 資料（無法找到 Catalog）
3. 正規化後結果與原值相同

### Q: 如何確認哪些記錄需要處理？

**A**: 使用 dry run 模式先預覽：
```bash
python3 scripts/batch_normalize_colors.py --limit 100
```

### Q: 可以只處理某個型號嗎？

**A**: 目前不支援型號篩選，只支援類別篩選。如果需要，可以先用 SQL 查詢特定型號的 ID，然後修改腳本。

### Q: 處理時發生錯誤怎麼辦？

**A**: 腳本會：
1. 記錄錯誤訊息
2. 繼續處理下一筆記錄
3. 在摘要中顯示失敗數量

## 與其他腳本的比較

| 功能 | `batch_normalize_colors.py` | `complete_incomplete_data.py` |
|------|---------------------------|------------------------------|
| 用途 | 批次顏色正規化 | 補充缺失資料 + 正規化 |
| 速度 | ⚡ 快速（只處理顏色） | 🐢 較慢（使用 LLM） |
| 需要 LLM | ❌ 否 | ✅ 是 |
| 智能跳過 | ✅ 是 | ⚠️ 部分支援 |
| 適用場景 | 已有 model 和 color_raw | 缺少完整資料 |

## 最佳實踐

### 1. 先小範圍測試

```bash
# 先測試 10 筆
python3 scripts/batch_normalize_colors.py --limit 10

# 確認結果正確後再擴大
python3 scripts/batch_normalize_colors.py --limit 100
```

### 2. 分類別處理

```bash
# 先處理 iPhone（數量最多）
python3 scripts/batch_normalize_colors.py --category iphone --no-dry-run --limit 0

# 再處理 iPad
python3 scripts/batch_normalize_colors.py --category ipad --no-dry-run --limit 0
```

### 3. 定期執行

建議每週執行一次，清理非標準顏色：

```bash
# 每週日凌晨 2:00 執行
0 2 * * 0 cd /path/to/macshop-radar && python3 scripts/batch_normalize_colors.py --no-dry-run --limit 0
```

## 資料完整性

### 更新欄位

腳本只會更新以下欄位：
- `color_series` - 正規化後的顏色系列名稱
- `color_family` - 顏色家族
- `updated_at` - 更新時間戳記

### 不會更新的欄位

- `color_raw` - 保留原始用戶輸入
- `model` - 不會修改型號
- `overall_confidence` - 不會影響信心度
- 其他欄位 - 完全不受影響

## 故障排除

### 錯誤：找不到 Apple Catalog 文件

確保 `apple_tw_2015-2025-10-03.json` 存在於項目根目錄。

### 錯誤：Supabase 連接失敗

檢查 `.env.local` 中的環境變數是否正確設置。

### 錯誤：ModuleNotFoundError

確保已安裝依賴：
```bash
python -m pip install -r scripts/requirements.txt
```
