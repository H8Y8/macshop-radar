# 快速開始指南

## 前置條件

1. 確保 LM Studio 正在運行，並且已經載入 `qwen/qwen2.5-vl-7b` 模型
2. LM Studio 服務運行在 `http://localhost:1234`
3. `.env.local` 文件中包含 Supabase 連接資訊
4. **新功能**: 應用資料庫 migration（添加 `last_analyzed_at` 欄位）

## 應用資料庫 Migration（首次使用）

```bash
cd /Users/ethan/code/macshop-radar

# 啟動 Docker/OrbStack

# 應用 migration
supabase db reset
```

## 使用虛擬環境運行

### 方式 1: 使用包裝腳本（推薦）

```bash
cd scripts

# 測試模式（不實際更新），處理 5 筆未分析的記錄
./run.sh --limit 5

# 實際更新資料庫，處理 10 筆未分析的記錄
./run.sh --no-dry-run --limit 10
```

### 方式 2: 手動啟動虛擬環境

```bash
cd scripts

# 啟動虛擬環境
source venv/bin/activate

# 運行腳本
python complete_incomplete_data.py --limit 5

# 退出虛擬環境
deactivate
```

## 常用命令

### 處理不完整的記錄（預設）

```bash
# 測試 2 筆不完整的記錄
./run.sh --limit 2

# 實際更新 5 筆不完整的記錄
./run.sh --no-dry-run --limit 5
```

### 處理所有記錄（重新分析 model 欄位）

```bash
# 測試模式 - 處理 20 筆未分析的記錄
./run.sh --all --limit 20

# 實際執行 - 處理 20 筆未分析的記錄
./run.sh --all --no-dry-run --limit 20

# 處理所有未分析的記錄（無限制）
./run.sh --all --no-dry-run --limit 0

# 繼續處理下一批（自動跳過已分析的）
./run.sh --all --no-dry-run --limit 20
```

### 強制重新分析（罕見使用）

```bash
# 忽略 last_analyzed_at，重新分析所有記錄
./run.sh --all --force-reanalyze --no-dry-run --limit 10
```

**何時使用 `--force-reanalyze`**：
- 修改了產品識別邏輯（如 iPhone Pro/Pro Max 修正）
- LLM 提示詞有重大改進
- 發現系統性分析錯誤需要重新處理

## 輸出說明

腳本會顯示：
- ✓ 成功載入的配置
- 找到的不完整記錄數量
- 每筆記錄的分析結果和信心度
- 最終處理摘要（成功/跳過/失敗）

## 故障排除

### LM Studio 連接失敗
確認 LM Studio 正在運行並已載入正確的模型

### Supabase 連接失敗
檢查 `.env.local` 文件中的：
- `SUPABASE_URL` 或 `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` 或 `SUPABASE_SERVICE_KEY`

### 找不到 Apple Catalog
確保項目根目錄有 `apple_tw_2015-2025-10-03.json` 文件

更詳細的說明請查看 README_COMPLETE_DATA.md
