# Normalized Key 自動更新功能

## 問題

當 LLM 更新 `model` 欄位時（例如從 "iPhone 15" 更正為 "iPhone 15 Pro Max"），`normalized_key` 沒有跟著更新，導致：

- 統計資料分組錯誤
- iPhone 15、iPhone 15 Pro、iPhone 15 Pro Max 被歸為同一組
- 市場分析數據不準確

## 解決方案

在 Python 腳本中添加 `normalized_key` 自動重新計算功能。

### 實現邏輯

**檔案**: `scripts/complete_incomplete_data.py:366-407`

新增 `_calculate_normalized_key()` 方法，根據不同產品類別計算 normalized_key：

```python
def _calculate_normalized_key(self, record: IncompleteRecord, updates: Dict[str, Any]) -> Optional[str]:
    # 合併原始記錄和更新欄位
    category = record.category
    model = updates.get('model') or record.model
    capacity = updates.get('capacity') or record.capacity
    # ... 其他欄位

    # 根據類別計算
    if category == 'iphone':
        return f"iphone::{model}::{capacity}"
    elif category == 'ipad':
        return f"ipad::{model}"
    # ... 其他類別
```

### Normalized Key 格式

| 產品類別 | 格式 | 範例 |
|---------|------|------|
| iPhone | `iphone::{model}::{capacity}` | `iphone::iPhone 15 Pro Max::256` |
| iPad | `ipad::{model}` | `ipad::iPad Pro 12.9-inch (6th generation)` |
| Watch | `watch::{model}` | `watch::Apple Watch Series 9` |
| AirPods | `airpods::{model}` | `airpods::AirPods Pro (2nd generation)` |
| Mac | `mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}` | `mac::MacBook Pro 14-inch::M2 Pro::16::512::2023` |

### 觸發條件

當以下任一欄位被更新時，自動重新計算 `normalized_key`：
- `model`
- `capacity`
- `chip`
- `ram_gb`
- `ssd_gb`
- `year`

### 使用範例

#### 修正 iPhone 型號時自動更新 normalized_key

```bash
cd scripts
./run.sh --all --limit 2
```

**輸出範例**：
```
[1/2] 處理記錄: abc-123-def
  類別: iphone
  型號: iPhone 15
  標題: [販售] iPhone 15 Pro Max 256G 太空黑

  推斷結果 (信心度: 95.00%):
    model: iPhone 15 Pro Max
    capacity: 256
    color_raw: 太空黑色

  → 將更新 normalized_key: iphone::iPhone 15 Pro Max::256

  ✓ 已更新記錄
```

**更新前**：
```sql
model: 'iPhone 15'
normalized_key: 'iphone::iPhone 15::256'
```

**更新後**：
```sql
model: 'iPhone 15 Pro Max'
normalized_key: 'iphone::iPhone 15 Pro Max::256'  ✅ 自動更新
```

## 影響範圍

### 自動更新的情況

✅ **透過 Python 腳本更新**：
- 使用 `complete_incomplete_data.py` 更新記錄時
- `normalized_key` 會自動重新計算並更新

### 不會自動更新的情況

❌ **直接修改資料庫**：
- 手動執行 SQL UPDATE 語句
- 需要手動同時更新 `normalized_key`

❌ **已存在的錯誤資料**：
- 在實施此功能前已經存在的錯誤 `normalized_key`
- 需要使用 `--all --force-reanalyze` 重新處理

## 修正已存在的資料

### 選項 1: 使用腳本重新處理（推薦）

```bash
cd scripts

# 重新處理所有記錄（自動跳過已正確的）
./run.sh --all --no-dry-run --limit 50

# 強制重新處理（包括已分析過的）
./run.sh --all --force-reanalyze --no-dry-run --limit 50
```

### 選項 2: SQL 批次更新

如果只需要修正 iPhone 的 normalized_key：

```sql
-- 修正 iPhone 15 Pro Max
UPDATE listings
SET normalized_key = 'iphone::iPhone 15 Pro Max::' || capacity::text
WHERE category = 'iphone'
  AND model = 'iPhone 15 Pro Max'
  AND normalized_key != 'iphone::iPhone 15 Pro Max::' || capacity::text;

-- 修正 iPhone 15 Pro
UPDATE listings
SET normalized_key = 'iphone::iPhone 15 Pro::' || capacity::text
WHERE category = 'iphone'
  AND model = 'iPhone 15 Pro'
  AND normalized_key != 'iphone::iPhone 15 Pro::' || capacity::text;
```

### 選項 3: 批次修正所有 iPhone

```sql
-- 重新計算所有 iPhone 的 normalized_key
UPDATE listings
SET normalized_key = 'iphone::' || model || '::' || capacity::text
WHERE category = 'iphone'
  AND normalized_key != 'iphone::' || model || '::' || capacity::text;
```

## 驗證修正結果

```sql
-- 檢查 iPhone 15 系列的 normalized_key 是否正確
SELECT
  model,
  capacity,
  normalized_key,
  COUNT(*) as count
FROM listings
WHERE category = 'iphone'
  AND model LIKE 'iPhone 15%'
GROUP BY model, capacity, normalized_key
ORDER BY model, capacity;
```

**期望結果**：每個 model + capacity 組合應該有唯一的 normalized_key

```
model              | capacity | normalized_key                  | count
-------------------|----------|---------------------------------|------
iPhone 15          | 128      | iphone::iPhone 15::128         | 45
iPhone 15          | 256      | iphone::iPhone 15::256         | 67
iPhone 15 Pro      | 256      | iphone::iPhone 15 Pro::256     | 52
iPhone 15 Pro      | 512      | iphone::iPhone 15 Pro::512     | 38
iPhone 15 Pro Max  | 256      | iphone::iPhone 15 Pro Max::256 | 41
iPhone 15 Pro Max  | 512      | iphone::iPhone 15 Pro Max::512 | 29
```

## 相關文件

- 腳本實現: `scripts/complete_incomplete_data.py:366-439`
- iPhone 型號修正: `IPHONE_MODEL_FIX.md`
- 分析追蹤: `LAST_ANALYZED_TRACKING.md`
