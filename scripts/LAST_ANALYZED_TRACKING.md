# 分析記錄追蹤功能

## 問題

之前使用 `--all` 模式時，每次執行都會處理相同的記錄，導致：
- 重複分析已處理過的記錄
- 浪費 LM Studio API 呼叫
- 無法漸進式地處理大量資料

## 解決方案

添加 `last_analyzed_at` 欄位追蹤每筆記錄最後分析的時間。

### 資料庫變更

**Migration 文件**: `supabase/migrations/20251012154615_add_last_analyzed_at_to_listings.sql`

新增欄位：
```sql
ALTER TABLE listings ADD COLUMN last_analyzed_at timestamptz;
```

- 對現有記錄：`last_analyzed_at` 為 `NULL`（表示未分析過）
- 新分析的記錄：設為當前 UTC 時間
- 建立索引以優化查詢效能

### Python 腳本變更

**檔案**: `scripts/complete_incomplete_data.py`

#### 1. 查詢邏輯

```python
def query_incomplete_records(
    limit: int = 50,
    process_all: bool = False,
    force_reanalyze: bool = False
) -> List[IncompleteRecord]:
```

- **預設行為**：只查詢 `last_analyzed_at IS NULL` 的記錄
- **`--force-reanalyze`**：忽略 `last_analyzed_at`，重新處理所有記錄

#### 2. 更新邏輯

```python
def update_record(record_id: str, updates: Dict[str, Any]) -> bool:
    # 自動設置 last_analyzed_at 為當前時間
    updates_copy['last_analyzed_at'] = datetime.now(timezone.utc).isoformat()
```

每次更新記錄時，自動標記為已分析。

## 使用方式

### 場景 1: 首次分析所有資料

```bash
cd scripts

# 測試 - 處理前 20 筆未分析的記錄
./run.sh --all --limit 20

# 實際執行
./run.sh --all --no-dry-run --limit 20
```

**行為**：
- 只處理 `last_analyzed_at IS NULL` 的記錄
- 處理完成後，這些記錄的 `last_analyzed_at` 被設置

### 場景 2: 繼續處理剩餘資料

```bash
# 再次執行，自動跳過已分析的記錄
./run.sh --all --no-dry-run --limit 20
```

**行為**：
- 自動跳過第一次處理的 20 筆
- 處理下一批未分析的記錄

### 場景 3: 修正不完整的資料

```bash
# 只處理缺少欄位的記錄（原有行為）
./run.sh --no-dry-run --limit 50
```

**行為**：
- 查詢缺少 capacity, color, Mac specs 的記錄
- 且 `last_analyzed_at IS NULL`
- 避免重複分析已處理過的記錄

### 場景 4: 強制重新分析（罕見）

```bash
# 忽略 last_analyzed_at，重新分析所有記錄
./run.sh --all --force-reanalyze --limit 10
```

**何時使用**：
- 修改了 iPhone 型號識別邏輯（如 IPHONE_MODEL_FIX.md）
- LLM 提示詞有重大改進
- 發現之前的分析有系統性錯誤

**注意**：會重新處理已分析過的記錄，更新 `last_analyzed_at`

## 應用 Migration

### 本地開發

```bash
# 啟動 Docker (如 OrbStack 或 Docker Desktop)

# 應用 migration
cd /Users/ethan/code/macshop-radar
supabase db reset

# 或使用
supabase migration up
```

### 生產環境

透過 Supabase Dashboard 或 CLI 推送到遠端：
```bash
supabase db push
```

## 好處

✅ **避免重複處理**：每筆記錄只分析一次（除非使用 `--force-reanalyze`）
✅ **漸進式處理**：可以分批處理大量資料
✅ **節省資源**：減少不必要的 LM Studio API 呼叫
✅ **靈活控制**：可選擇性重新分析特定記錄

## 範例工作流程

### 修正 iPhone 型號錯誤

1. **首次處理**（處理未分析的記錄）:
   ```bash
   ./run.sh --all --no-dry-run --limit 50
   ```

2. **繼續處理**（自動跳過已處理的）:
   ```bash
   ./run.sh --all --no-dry-run --limit 50
   # 重複執行直到沒有更多記錄
   ```

3. **修改 catalog.ts 後重新分析**（需要時）:
   ```bash
   # 強制重新分析已處理的記錄
   ./run.sh --all --force-reanalyze --no-dry-run --limit 100
   ```

## 監控分析進度

```sql
-- 查看已分析和未分析的記錄數
SELECT
  CASE
    WHEN last_analyzed_at IS NULL THEN '未分析'
    ELSE '已分析'
  END as status,
  COUNT(*) as count
FROM listings
GROUP BY status;

-- 查看最近分析的記錄
SELECT id, model, raw_title, last_analyzed_at
FROM listings
WHERE last_analyzed_at IS NOT NULL
ORDER BY last_analyzed_at DESC
LIMIT 10;

-- 查看特定類別的分析狀況
SELECT
  category,
  COUNT(*) FILTER (WHERE last_analyzed_at IS NULL) as unanalyzed,
  COUNT(*) FILTER (WHERE last_analyzed_at IS NOT NULL) as analyzed
FROM listings
GROUP BY category;
```

## 相關文件

- Migration: `supabase/migrations/20251012154615_add_last_analyzed_at_to_listings.sql`
- 腳本: `scripts/complete_incomplete_data.py:96-194` (查詢邏輯)
- 腳本: `scripts/complete_incomplete_data.py:366-383` (更新邏輯)
- 腳本: `scripts/complete_incomplete_data.py:512-517` (參數定義)
- iPhone 修正: `IPHONE_MODEL_FIX.md`
