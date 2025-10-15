# 提供完整 Apple Catalog 給 AI

## 修改內容

**檔案**: `scripts/complete_incomplete_data.py:284-287`

### 修改前

```python
**Apple Taiwan 官方產品目錄 (僅供參考)**:
```json
{json.dumps(category_catalog[:10], ensure_ascii=False, indent=2)}
```
```

**問題**：
- ❌ 只提供前 10 筆產品
- ❌ 如果目標產品不在前 10 筆，AI 無法識別
- ❌ 可能導致型號誤判（例如 iPhone 15 Pro Max → iPhone 15）

### 修改後

```python
**Apple Taiwan 官方產品目錄（完整列表，請參考以確保型號正確）**:
```json
{json.dumps(category_catalog, ensure_ascii=False, indent=2)}
```
```

**改進**：
- ✅ 提供完整產品列表
- ✅ AI 能看到所有可能的產品
- ✅ 提高型號識別準確度
- ✅ 明確要求 AI 參考此列表確保正確性

## 影響

### Prompt 大小

**之前**：約 1,000-2,000 tokens（只有 10 筆產品）

**現在**：約 5,000-15,000 tokens（依類別而定）

| 產品類別 | 產品數量（估計） | Prompt 增加 |
|---------|----------------|------------|
| iPhone | ~50 個型號 | +3KB |
| iPad | ~30 個型號 | +2KB |
| Mac | ~40 個型號 | +3KB |
| Watch | ~25 個型號 | +1.5KB |
| AirPods | ~8 個型號 | +0.5KB |

### AI 準確度提升

**場景 1: iPhone 15 Pro Max 識別**

之前（前 10 筆）：
```
產品目錄: [iPhone 15, iPhone 15 Plus, iPhone 14, iPhone 14 Pro, ...]
標題: "販售 iPhone 15 Pro Max 256G"
AI 推斷: iPhone 15 (因為沒看到 Pro Max)  ❌
```

現在（完整列表）：
```
產品目錄: [iPhone 15, iPhone 15 Plus, iPhone 15 Pro, iPhone 15 Pro Max, ...]
標題: "販售 iPhone 15 Pro Max 256G"
AI 推斷: iPhone 15 Pro Max  ✅
```

**場景 2: 舊款產品識別**

之前：
```
產品目錄: [最新的 10 款]
標題: "販售 iPhone SE (3rd generation) 128G"
AI 推斷: iPhone SE (可能版本錯誤)  ⚠️
```

現在：
```
產品目錄: [包含所有 SE 版本]
標題: "販售 iPhone SE (3rd generation) 128G"
AI 推斷: iPhone SE (3rd generation)  ✅
```

## Token 消耗分析

### LM Studio 本地運行

由於使用本地 LM Studio，token 消耗**不影響成本**：
- ✅ 無 API 費用
- ✅ 無 token 限制
- ⚠️ 可能增加推理時間（約 1-2 秒）

### 每次 API 呼叫的 Token 使用

**估計**（以 iPhone 為例）：

```
系統提示: ~100 tokens
標題: ~50 tokens
內文: ~100-500 tokens
已存在資料: ~50 tokens
完整 iPhone Catalog: ~5,000 tokens
指示和規則: ~200 tokens
────────────────────────────
總計: ~5,500-6,000 tokens (輸入)
回應: ~100 tokens (輸出)
────────────────────────────
每筆記錄: ~6,000 tokens
```

**處理 100 筆記錄**：
- 輸入: ~550,000 tokens
- 輸出: ~10,000 tokens
- **成本**: $0（本地運行）
- **時間**: 約 30-50 分鐘（依 LM Studio 效能）

## 優勢

### 1. 型號準確度大幅提升

特別是對於：
- iPhone Pro/Pro Max/Plus/Mini 變體
- iPad Pro 不同尺寸（11-inch, 12.9-inch）
- Mac 不同年份和尺寸
- Apple Watch Series vs Ultra

### 2. 減少誤判

**之前常見誤判**：
- iPhone 15 Pro Max → iPhone 15
- iPad Pro 12.9-inch → iPad Pro
- MacBook Pro 16-inch → MacBook Pro 14-inch

**現在**：
- AI 能看到所有選項，選擇最匹配的

### 3. 支援舊款產品

完整 catalog 包含 2015-2025 的產品，能正確識別：
- iPhone 6s, 7, 8, X, XR, XS 等
- 舊款 MacBook Air/Pro
- Apple Watch Series 1-9

### 4. 新產品快速支援

更新 `apple_tw_2015-2025-10-03.json` 後：
- ✅ 新產品立即可用
- ✅ 無需修改 prompt 或程式碼

## 監控建議

### 1. 檢查 API 回應時間

```bash
# 在 dry run 中觀察每筆記錄的處理時間
./run.sh --all --limit 5
```

如果發現明顯變慢（>30 秒/記錄），可能需要：
- 升級 LM Studio 硬體
- 使用較小的模型
- 或考慮其他優化方案

### 2. 驗證準確度提升

```sql
-- 執行腳本前後，比較 iPhone 型號分布
SELECT
  model,
  COUNT(*) as count
FROM listings
WHERE category = 'iphone'
  AND raw_title ILIKE '%pro max%'
GROUP BY model
ORDER BY count DESC;
```

**期望改進**：
- 之前: 大量 "iPhone 15" （錯誤）
- 之後: 正確分類為 "iPhone 15 Pro Max"

### 3. 信心度分析

```sql
-- 檢查重新分析後的信心度
SELECT
  AVG(overall_confidence) as avg_confidence,
  MIN(overall_confidence) as min_confidence,
  MAX(overall_confidence) as max_confidence
FROM listings
WHERE last_analyzed_at > NOW() - INTERVAL '1 day';
```

**期望結果**：平均信心度應該維持或提升（≥ 0.85）

## 回退方案

如果發現問題（例如 LM Studio 記憶體不足），可以回退：

```python
# 改回只提供前 20 筆（折衷方案）
{json.dumps(category_catalog[:20], ensure_ascii=False, indent=2)}
```

或實施智能過濾：

```python
# 根據標題關鍵字過濾相關產品
def filter_relevant_products(catalog, title):
    # 提取標題中的數字和關鍵字
    keywords = extract_keywords(title)
    # 只返回匹配的產品
    return [p for p in catalog if matches_keywords(p, keywords)]
```

## 測試計劃

### 階段 1: 小規模測試

```bash
cd scripts

# 測試 5 筆記錄
./run.sh --all --limit 5

# 檢查輸出是否正常，信心度是否合理
```

### 階段 2: 中等規模測試

```bash
# 測試 50 筆記錄，觀察效能
./run.sh --all --no-dry-run --limit 50
```

### 階段 3: 驗證準確度

```sql
-- 檢查修正後的 iPhone 型號分布
SELECT
  model,
  COUNT(*) as count
FROM listings
WHERE category = 'iphone'
  AND last_analyzed_at > NOW() - INTERVAL '1 hour'
GROUP BY model
ORDER BY model;
```

### 階段 4: 全面部署

```bash
# 處理所有未分析的記錄
./run.sh --all --no-dry-run --limit 500
```

## 相關文件

- 修改位置: `scripts/complete_incomplete_data.py:284-287`
- iPhone 型號修正: `IPHONE_MODEL_FIX.md`
- Normalized Key 更新: `NORMALIZED_KEY_UPDATE.md`
- 分析追蹤: `LAST_ANALYZED_TRACKING.md`

## 總結

這個改動能顯著提升 AI 的型號識別準確度，特別是對於 iPhone Pro/Pro Max 等變體。由於使用本地 LM Studio，增加的 token 數量不會產生額外成本，只需要確保硬體效能足夠即可。
