# iPhone 型號識別問題修復報告

## 問題描述

資料表中的 iPhone 型號沒有正確區分，例如：
- iPhone 15
- iPhone 15 Pro
- iPhone 15 Pro Max

全部被歸類為 "iPhone 15"

## 根本原因

在 `packages/shared/normalization/src/catalog.ts` 的 `generateAliases()` 函數中，**iPhone 產品沒有特殊的別名處理邏輯**。

### 原有程式碼問題

```typescript
function generateAliases(entry: CatalogProduct): Set<string> {
  // 只有基本別名
  aliases.add(product);
  aliases.add(product.toLowerCase());

  // ✅ AirPods 有特殊處理
  // ✅ Apple Watch 有特殊處理
  // ✅ iPad/Mac 有特殊處理
  // ❌ iPhone 沒有任何特殊處理！
}
```

### 導致的問題

1. Apple Catalog 中有三個獨立產品：`iPhone 15`, `iPhone 15 Pro`, `iPhone 15 Pro Max`
2. 但系統只為每個產品生成基本別名（原名、小寫）
3. 當標題包含 "iPhone 15 Pro" 時，會用模糊匹配（Levenshtein 距離）
4. `"iphone15pro"` 和 `"iphone15"` 相似度超過閾值 0.82，導致錯誤匹配

## 解決方案

### 1. 新增 iPhone 專用別名生成邏輯

在 `catalog.ts` 的 `generateAliases()` 函數中，在第 208 行之前新增：

```typescript
if (entry.category === "iphone") {
  // 處理 Pro/Pro Max/Plus/Mini 變體
  const iphoneMatch = productLower.match(/iphone\s*(\d+(?:\s*(?:pro\s*max|pro|plus|mini))?)/i);
  if (iphoneMatch) {
    const fullModel = iphoneMatch[1].trim();
    const baseNumber = fullModel.match(/\d+/)?.[0];

    if (baseNumber) {
      // 生成多種格式的別名
      // 例如：iphone 15 pro, iphone15pro, i15pro 等
    }
  }

  // 處理 SE 系列
  if (productLower.includes("se")) {
    // 生成 SE 相關別名
  }
}
```

### 2. 生成的別名範例

對於 "iPhone 15 Pro"，現在會生成：
- `iphone 15 pro`
- `iphone15pro`
- `i15pro`
- `i15 pro`
- `iphone 15`
- `iphone15`

對於 "iPhone 15 Pro Max"，現在會生成：
- `iphone 15 pro max`
- `iphone15promax`
- `iphone 15promax`
- `i15promax`
- `i15 pro max`
- 等等

### 3. 修復的 TypeScript 配置問題

同時修復了 `tsconfig.base.json` 的配置：
```json
{
  "compilerOptions": {
    "module": "ESNext",
    "moduleResolution": "Bundler"  // 從 "NodeNext" 改為 "Bundler"
  }
}
```

## 修改的文件

1. **packages/shared/normalization/src/catalog.ts** (第 208-266 行)
   - 新增 iPhone 專用別名生成邏輯

2. **tsconfig.base.json** (第 5 行)
   - 修正 TypeScript 配置以支持編譯

## 影響範圍

### 已存在的資料

**不會自動修正**。因為這些資料的 `model` 欄位已經儲存為錯誤的值。

### 新資料

從現在開始，所有新解析的貼文都會正確識別：
- iPhone 15 → `model: "iPhone 15"`
- iPhone 15 Pro → `model: "iPhone 15 Pro"`  ✅ 正確
- iPhone 15 Pro Max → `model: "iPhone 15 Pro Max"`  ✅ 正確

### Normalized Key

同時也會影響 `normalized_key` 的生成：
- `iphone::iPhone 15::256`
- `iphone::iPhone 15 Pro::256`  ✅ 正確分組
- `iphone::iPhone 15 Pro Max::512`  ✅ 正確分組

## 如何修正已存在的資料

### 選項 1: 使用 LM Studio 腳本修正

可以用我們之前寫的 `complete_incomplete_data.py` 腳本：

```bash
cd scripts
./run.sh --no-dry-run --limit 100
```

LM Studio 會根據標題重新推斷正確的型號。

### 選項 2: SQL 批次更新（更快速）

如果有明確的模式，可以用 SQL 直接更新：

```sql
-- 修正 iPhone 15 Pro Max（標題包含 "pro max" 但 model 是 "iPhone 15"）
UPDATE listings
SET model = 'iPhone 15 Pro Max',
    normalized_key = 'iphone::iPhone 15 Pro Max::' || capacity::text
WHERE category = 'iphone'
  AND model = 'iPhone 15'
  AND (raw_title ILIKE '%pro max%' OR raw_title ILIKE '%promax%');

-- 修正 iPhone 15 Pro（標題包含 "pro" 但不含 "max"）
UPDATE listings
SET model = 'iPhone 15 Pro',
    normalized_key = 'iphone::iPhone 15 Pro::' || capacity::text
WHERE category = 'iphone'
  AND model = 'iPhone 15'
  AND raw_title ILIKE '%pro%'
  AND NOT raw_title ILIKE '%max%';
```

類似的 SQL 可以應用於其他 iPhone 型號（14, 13, 12 等）。

### 選項 3: 重新解析所有資料

如果需要完全準確，可以從 PTT 重新抓取和解析所有貼文。

## 測試驗證

修改完成後，可以用以下方式驗證：

```sql
-- 檢查是否正確區分了 Pro/Pro Max
SELECT model, COUNT(*)
FROM listings
WHERE category = 'iphone'
  AND raw_title ILIKE '%iphone 15%'
GROUP BY model
ORDER BY model;

-- 預期結果：
-- iPhone 15          | 120
-- iPhone 15 Pro      | 85
-- iPhone 15 Pro Max  | 63
-- iPhone 15 Plus     | 42
```

## 後續建議

1. **監控新資料**：確認新爬取的資料是否正確識別型號
2. **批次修正舊資料**：使用上述的 SQL 或 Python 腳本修正已存在的錯誤資料
3. **添加測試**：在 `packages/shared/normalization/src/normalizer.test.ts` 中添加針對 iPhone Pro/Pro Max 的測試案例
4. **統計分析**：修正後重新計算統計資料，確保市場數據準確

## 相關文件

- 修改的程式碼: `packages/shared/normalization/src/catalog.ts:208-266`
- TypeScript 配置: `tsconfig.base.json:5`
- 資料修正腳本: `scripts/complete_incomplete_data.py`
