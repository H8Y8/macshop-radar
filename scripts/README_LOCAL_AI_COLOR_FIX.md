# 使用本地 AI 修復缺少 color_series 的記錄

## 功能說明

`fix_colors_with_local_ai.py` 腳本使用本地 AI 模型來自動修復資料庫中缺少 `color_series` 的記錄。

### 核心功能

1. **查詢資料庫**：找出所有 `color_series` 為 NULL 的記錄
2. **AI 分析**：使用本地 AI 從產品的 catalog 顏色列表中選擇最合適的顏色
3. **自動更新**：將 AI 選擇的顏色更新到 `color_series` 和 `color_family` 欄位

### 優勢

- ✅ **免費**：使用本地 AI，無需 API 費用
- ✅ **智能**：AI 理解上下文，不需要維護同義詞表
- ✅ **準確**：從 catalog 顏色列表中精確選擇
- ✅ **安全**：支援 dry-run 模式，預覽後再更新

## 前置要求

### 1. 安裝 Python 依賴

```bash
pip install supabase python-dotenv requests
```

### 2. 設置本地 AI

確保本地 AI 服務正在運行，例如使用 [LM Studio](https://lmstudio.ai/) 或 [Ollama](https://ollama.ai/)。

**LM Studio 設置：**
1. 下載並安裝 LM Studio
2. 下載一個模型（推薦：Llama 3.2 或類似的小型模型）
3. 啟動 Local Server（預設端口：1234）
4. 確認服務運行在 `http://127.0.0.1:1234`

**Ollama 設置：**
```bash
# 安裝 Ollama
curl -fsSL https://ollama.com/install.sh | sh

# 拉取模型
ollama pull llama3.2

# 運行 OpenAI 兼容 API
OLLAMA_HOST=127.0.0.1:1234 ollama serve
```

### 3. 配置環境變數（可選）

在 `.env.local` 中添加：

```bash
# 本地 AI API 地址
LOCAL_AI_URL=http://127.0.0.1:1234

# 本地 AI 模型名稱
LOCAL_AI_MODEL=llama-3.2-3b-instruct
```

## 使用方法

### 基本用法

```bash
# Dry run 模式（預設）- 查看前 10 筆會如何處理
python3 scripts/fix_colors_with_local_ai.py --limit 10
```

### 實際更新資料庫

```bash
# 更新所有記錄
python3 scripts/fix_colors_with_local_ai.py --no-dry-run --limit 0

# 更新前 50 筆記錄
python3 scripts/fix_colors_with_local_ai.py --no-dry-run --limit 50
```

### 按類別處理

```bash
# 只處理 iPhone
python3 scripts/fix_colors_with_local_ai.py --category iphone --no-dry-run

# 只處理 iPad 的前 20 筆
python3 scripts/fix_colors_with_local_ai.py --category ipad --limit 20 --no-dry-run
```

## 參數說明

| 參數 | 說明 | 預設值 |
|------|------|--------|
| `--dry-run` | 只顯示結果，不實際更新資料庫 | `True` |
| `--no-dry-run` | 實際更新資料庫 | - |
| `--limit N` | 最大處理記錄數（0 = 無限制） | `10` |
| `--category` | 只處理特定類別 (iphone/ipad/mac/watch/airpods) | 全部 |

## 執行範例

### 範例 1：預覽 iPhone 的前 5 筆

```bash
python3 scripts/fix_colors_with_local_ai.py --category iphone --limit 5
```

輸出：
```
✓ 已載入 .env.local
✓ 已連接到 Supabase
✓ 已載入 Apple Catalog (5 個產品類別)
✓ 本地 AI URL: http://127.0.0.1:1234

============================================================
使用本地 AI 修復缺少 color_series 的記錄
  類別: iphone
  限制: 5
  模式: Dry Run (不更新)
============================================================

正在查詢記錄...
  類別篩選: iphone
  數量限制: 5
✓ 共查詢到 5 筆 color_series 為 NULL 的記錄

[1/5] 處理記錄: abc123
  型號: iPhone 17 Pro
  原始顏色: 橘色
  標題: [售] iPhone 17 Pro 256GB 橘色 全新未拆...
  → 調用本地 AI 分析...
  ✓ AI 選擇: 宇宙橙色 (orange)
  → (dry run 模式，不實際更新)

[2/5] 處理記錄: def456
  型號: iPhone 17 Pro
  原始顏色: 藍
  標題: [售] iPhone 17 Pro 512GB 藍色...
  → 調用本地 AI 分析...
  ✓ AI 選擇: 藏藍色 (blue)
  → (dry run 模式，不實際更新)

...

============================================================
處理完成摘要:
  總計: 5 筆
  成功: 4 筆
  失敗: 1 筆

  (這是 dry run 模式，沒有實際更新資料庫)
============================================================
```

### 範例 2：實際更新 iPhone 的前 20 筆

```bash
python3 scripts/fix_colors_with_local_ai.py --category iphone --limit 20 --no-dry-run
```

## 工作原理

### AI Prompt 範例

腳本會發送以下格式的 prompt 給本地 AI：

```
你是一個專業的 Apple 產品顏色識別助手。請從以下 catalog 顏色列表中選擇最合適的顏色。

## Catalog 可用顏色：
["銀色", "宇宙橙色", "藏藍色"]

## 文章標題：
[售] iPhone 17 Pro 256GB 橘色

## 文章內容：
物品狀況: 全新未拆
購買來源: Apple Store
...

## 指示：
請從上面的 catalog 顏色列表中選擇一個最匹配的顏色。
如果標題或內容中提到 "橘"、"橘色"、"宇宙橘"，應該匹配到 "宇宙橙色"。
如果提到 "藍"、"藍色"、"藏藍"，應該匹配到 "藏藍色"。
如果提到 "銀"，應該匹配到 "銀色"。

請直接回答顏色名稱，不要有其他文字。
```

### 顏色驗證流程

1. AI 回答顏色名稱（例如："宇宙橙色"）
2. 腳本驗證 AI 的回答是否在 catalog 顏色列表中
3. 如果驗證通過，使用該顏色
4. 如果驗證失敗，跳過該記錄

## 常見問題

### Q: 本地 AI 連接失敗？

**A:** 確認本地 AI 服務正在運行：

```bash
# 測試連接
curl http://127.0.0.1:1234/v1/models

# 如果失敗，檢查 LM Studio 或 Ollama 是否已啟動
```

### Q: AI 回答不準確？

**A:** 嘗試以下方法：
1. 使用更強大的模型（如 Llama 3.2 8B）
2. 調整 temperature 參數（降低到 0.05）
3. 在 prompt 中添加更多範例

### Q: 處理速度很慢？

**A:**
- 本地 AI 速度取決於硬體和模型大小
- 使用較小的模型（3B 參數）會更快
- 使用 `--limit` 參數分批處理

### Q: 想要檢查某個特定記錄？

**A:** 可以修改腳本的查詢條件，或使用 SQL 直接查詢：

```sql
SELECT id, model, color_raw, raw_title
FROM listings
WHERE color_series IS NULL
  AND model = 'iPhone 17 Pro'
LIMIT 10;
```

## 進階配置

### 自定義 AI Prompt

編輯 `fix_colors_with_local_ai.py` 中的 `_call_local_ai` 方法，修改 prompt 模板。

### 調整 AI 參數

在 API 請求中修改：

```python
{
    "model": LOCAL_AI_MODEL,
    "temperature": 0.1,  # 降低隨機性
    "max_tokens": 50,    # 限制回應長度
    "top_p": 0.9,        # 可選
}
```

## 與其他腳本的比較

| 腳本 | 方法 | 優點 | 缺點 |
|------|------|------|------|
| `fix_colors_with_local_ai.py` | 本地 AI | 免費、智能、可處理複雜描述 | 需要本地 AI、速度較慢 |
| `batch_normalize_colors.py` | 同義詞匹配 | 快速、可靠 | 需要維護同義詞表 |
| `reprocess-colors.ts` | TypeScript 同義詞 | 類型安全、快速 | 需要維護同義詞表 |

## 建議工作流程

1. **先用 dry-run 預覽**：
   ```bash
   python3 scripts/fix_colors_with_local_ai.py --limit 10
   ```

2. **檢查結果是否正確**，如果滿意：
   ```bash
   python3 scripts/fix_colors_with_local_ai.py --limit 50 --no-dry-run
   ```

3. **分批處理**，避免一次處理太多：
   ```bash
   # 每次處理 100 筆
   python3 scripts/fix_colors_with_local_ai.py --limit 100 --no-dry-run
   ```

4. **驗證結果**：
   ```sql
   SELECT model, color_series, COUNT(*) as count
   FROM listings
   WHERE category = 'iphone'
     AND color_series IS NOT NULL
   GROUP BY model, color_series
   ORDER BY model, count DESC;
   ```

## 故障排除

### 錯誤：無法連接到本地 AI

```
⚠ 無法連接到本地 AI (http://127.0.0.1:1234)
提示: 請確保本地 AI 服務正在運行
```

**解決方法：**
1. 啟動 LM Studio 並開啟 Local Server
2. 或運行 Ollama serve
3. 確認端口是 1234

### 錯誤：AI 選擇的顏色不在 catalog 中

```
⚠ AI 選擇的顏色 '深藍色' 不在 catalog 中
```

**原因：** AI 沒有嚴格按照 catalog 列表選擇

**解決方法：**
1. 在 prompt 中強調必須從列表中選擇
2. 使用更好的模型
3. 降低 temperature 提高準確性

## 許可與貢獻

此腳本是 MacShop Radar 項目的一部分。歡迎提交 Issue 和 Pull Request。
