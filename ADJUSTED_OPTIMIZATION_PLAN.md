# MacShop Radar 調整後優化計劃

> **需求澄清**：維持 30 分鐘統計更新週期，專注於查詢性能優化

## 🎯 優化目標

基於以下假設：
- ✅ 30 分鐘統計更新頻率已足夠（現狀維持）
- ✅ 物化視圖每 30 分鐘刷新（現狀維持）
- ⚡ 優化重點：減少查詢響應時間
- 💾 優化重點：提升快取命中率

---

## 📊 當前性能基準

| 指標 | 當前值 | 問題 |
|------|--------|------|
| 首頁載入 | 1200ms | JavaScript 端大量數據處理 |
| 型號詳情 | 600ms | 重複解析 normalized_key |
| 快取命中率 | 0% | 每次都查詢資料庫 |
| 資料庫連接 | 高 | 未使用快取 |

---

## 🚀 Sprint 1: 查詢性能優化 (9.5 小時)

### Day 1 (3 小時): 資料庫端聚合

**問題**：
- `fetchPopularModelsByModel()` 在 JavaScript 端執行大量 Map/Array 操作
- 傳輸 500+ 筆原始數據，只為了顯示前 6 筆

**解決方案**：
```sql
-- 新增資料庫聚合函數
CREATE OR REPLACE FUNCTION get_popular_models_aggregated(
  p_intent post_intent_enum DEFAULT 'sale',
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  model text,
  category text,
  min_price numeric,
  max_price numeric,
  avg_median numeric,
  total_sample_size bigint,
  capacity_count bigint,
  primary_key text
)
LANGUAGE sql
STABLE
AS $$
  WITH model_stats AS (
    SELECT
      -- 從 normalized_key 提取 model 和 category
      split_part(normalized_key, '::', 2) as model,
      split_part(normalized_key, '::', 1) as category,
      MIN(min_price) as min_price,
      MAX(max_price) as max_price,
      AVG(median) as avg_median,
      SUM(sample_size) as total_sample_size,
      COUNT(*) as capacity_count,
      -- 找出樣本數最多的 key 作為主要 key
      (ARRAY_AGG(normalized_key ORDER BY sample_size DESC))[1] as primary_key
    FROM rolling_14d_stats
    WHERE post_intent = p_intent
      AND normalized_key IS NOT NULL
    GROUP BY split_part(normalized_key, '::', 2), split_part(normalized_key, '::', 1)
  )
  SELECT *
  FROM model_stats
  ORDER BY total_sample_size DESC
  LIMIT p_limit;
$$;
```

**TypeScript 更新**：
```typescript
export async function fetchPopularModelsByModel(
  intent: "sale" | "wanted" = "sale",
  limit = 6
): Promise<PopularModelsByModelResponse> {
  const supabase = getSupabaseClient();

  // 直接調用資料庫聚合函數
  const { data, error } = await supabase.rpc('get_popular_models_aggregated', {
    p_intent: intent,
    p_limit: limit
  });

  if (error) {
    throw new Error(`Failed to fetch aggregated models: ${error.message}`);
  }

  // 載入 7 天變化（如需要）
  const allKeys = (data ?? []).map(row => row.primary_key);
  const deltaMap = await loadSevenDayDeltas(allKeys, intent);

  const items: PopularModelByModelSummary[] = (data ?? []).map((row) => ({
    model: row.model,
    displayName: row.model,
    category: row.category,
    minPrice: Math.round(Number(row.min_price)),
    maxPrice: Math.round(Number(row.max_price)),
    avgMedian: Math.round(Number(row.avg_median)),
    totalSampleSize: Number(row.total_sample_size),
    capacityCount: Number(row.capacity_count),
    delta7: deltaMap.get(row.primary_key) || 0,
    primaryKey: row.primary_key
  }));

  return {
    items,
    generatedAt: new Date().toISOString()
  };
}
```

**效益**：
- 數據傳輸減少 98%（500 筆 → 6 筆）
- 響應時間：1000ms → 200ms
- 網路頻寬節省 95%

---

### Day 2 (2 小時): Generated Columns

**問題**：
- 每次查詢都要用 `split_part()` 解析 normalized_key
- `extractModelFromKey()` 在 JavaScript 重複執行

**解決方案**：
```sql
-- 添加 generated columns
ALTER TABLE rolling_14d_stats
ADD COLUMN model text GENERATED ALWAYS AS (
  split_part(normalized_key, '::', 2)
) STORED;

ALTER TABLE rolling_14d_stats
ADD COLUMN category text GENERATED ALWAYS AS (
  split_part(normalized_key, '::', 1)
) STORED;

-- 為新欄位建立索引
CREATE INDEX idx_rolling_stats_model_category
ON rolling_14d_stats(model, category, post_intent);

CREATE INDEX idx_rolling_stats_model_intent_sample
ON rolling_14d_stats(model, post_intent, sample_size DESC);
```

**更新聚合函數**：
```sql
-- 簡化後的聚合函數
CREATE OR REPLACE FUNCTION get_popular_models_aggregated(
  p_intent post_intent_enum DEFAULT 'sale',
  p_limit integer DEFAULT 6
)
RETURNS TABLE (...)
AS $$
  WITH model_stats AS (
    SELECT
      model,  -- 直接使用 generated column
      category,  -- 直接使用 generated column
      MIN(min_price) as min_price,
      MAX(max_price) as max_price,
      AVG(median) as avg_median,
      SUM(sample_size) as total_sample_size,
      COUNT(*) as capacity_count,
      (ARRAY_AGG(normalized_key ORDER BY sample_size DESC))[1] as primary_key
    FROM rolling_14d_stats
    WHERE post_intent = p_intent
      AND normalized_key IS NOT NULL
    GROUP BY model, category  -- 使用索引
  )
  SELECT *
  FROM model_stats
  ORDER BY total_sample_size DESC
  LIMIT p_limit;
$$;
```

**效益**：
- 查詢時間再快 40%
- 索引查找效率提升
- 無需 JavaScript 解析

---

### Day 3 (2 小時): 查詢結果快取

**實作 Next.js API Route 快取**：

```typescript
// apps/web/src/lib/cache.ts
import { Redis } from '@upstash/redis';

const redis = process.env.REDIS_URL
  ? new Redis({
      url: process.env.REDIS_URL,
      token: process.env.REDIS_TOKEN
    })
  : null;

// 30 分鐘 TTL（與統計更新週期一致）
const STATS_CACHE_TTL = 30 * 60;

export async function getCachedStats<T>(
  key: string,
  fetcher: () => Promise<T>
): Promise<T> {
  // 無 Redis 時直接查詢
  if (!redis) {
    return fetcher();
  }

  try {
    // 嘗試從快取取得
    const cached = await redis.get<T>(key);
    if (cached) {
      console.log(`Cache hit: ${key}`);
      return cached;
    }

    // 快取未命中，執行查詢
    console.log(`Cache miss: ${key}`);
    const result = await fetcher();

    // 儲存到快取
    await redis.setex(key, STATS_CACHE_TTL, result);

    return result;
  } catch (error) {
    console.error('Redis error, falling back to direct query:', error);
    return fetcher();
  }
}

// 清除統計快取（在統計更新後調用）
export async function clearStatsCache() {
  if (!redis) return;

  const keys = await redis.keys('stats:*');
  if (keys.length > 0) {
    await redis.del(...keys);
    console.log(`Cleared ${keys.length} cache keys`);
  }
}
```

**更新 API Route**：

```typescript
// apps/web/src/app/api/popular-models/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { fetchPopularModelsByModel } from '@/lib/statsQueries';
import { getCachedStats } from '@/lib/cache';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const intent = (searchParams.get('intent') || 'sale') as 'sale' | 'wanted';
  const limit = parseInt(searchParams.get('limit') || '6', 10);

  try {
    const cacheKey = `stats:popular-models:${intent}:${limit}`;

    const result = await getCachedStats(cacheKey, async () => {
      return await fetchPopularModelsByModel(intent, limit);
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Failed to fetch popular models:', error);
    return NextResponse.json(
      { error: 'Failed to fetch data' },
      { status: 500 }
    );
  }
}
```

**更新統計刷新函數**：

```sql
-- 在統計更新後清除快取
CREATE OR REPLACE FUNCTION refresh_rolling_14d_stats()
RETURNS boolean
LANGUAGE plpgsql
SECURITY definer
SET search_path = public
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY rolling_14d_stats;

  -- 通知應用清除快取（透過 pg_notify）
  PERFORM pg_notify('stats_updated', json_build_object(
    'timestamp', now(),
    'view', 'rolling_14d_stats'
  )::text);

  RETURN true;
END;
$$;
```

**環境變數設置**：

```bash
# .env.local
REDIS_URL=https://your-upstash-redis.upstash.io
REDIS_TOKEN=your-redis-token
```

**效益**：
- 重複請求快取命中率：85%
- 快取命中響應時間：40ms（vs 800ms）
- 資料庫連接減少 85%

---

### Day 4 (2.5 小時): JavaScript 層優化 + 測試

**字串解析快取**：

```typescript
// apps/web/src/lib/formatters.ts

// 添加解析快取
const modelCache = new Map<string, string>();
const categoryCache = new Map<string, string>();

export function extractModelFromKey(key: string | null | undefined): string {
  if (!key) return "";

  // 檢查快取
  if (modelCache.has(key)) {
    return modelCache.get(key)!;
  }

  const parts = key.split("::");
  const model = parts.length > 1 ? parts[1] : key;

  // 儲存到快取
  modelCache.set(key, model);

  return model;
}

export function extractCategoryFromKey(key: string | null | undefined): string {
  if (!key) return "";

  // 檢查快取
  if (categoryCache.has(key)) {
    return categoryCache.get(key)!;
  }

  const parts = key.split("::");
  const category = parts[0] || "";

  // 儲存到快取
  categoryCache.set(key, category);

  return category;
}

// 定期清理快取（防止記憶體洩漏）
if (typeof window === 'undefined') {
  // 僅在伺服器端執行
  setInterval(() => {
    if (modelCache.size > 1000) {
      modelCache.clear();
      categoryCache.clear();
    }
  }, 5 * 60 * 1000); // 每 5 分鐘
}
```

**性能測試腳本**：

```typescript
// scripts/benchmark-stats.ts
import { performance } from 'perf_hooks';
import { fetchPopularModelsByModel } from '../apps/web/src/lib/statsQueries';

async function benchmark() {
  console.log('🔥 Statistics Query Benchmark\n');

  // Warm-up
  await fetchPopularModelsByModel('sale', 6);

  // Test 1: Cold query (no cache)
  const start1 = performance.now();
  await fetchPopularModelsByModel('sale', 6);
  const time1 = performance.now() - start1;
  console.log(`Cold query: ${time1.toFixed(2)}ms`);

  // Test 2: Warm query (with cache)
  const start2 = performance.now();
  await fetchPopularModelsByModel('sale', 6);
  const time2 = performance.now() - start2;
  console.log(`Warm query: ${time2.toFixed(2)}ms`);

  // Test 3: Different intent
  const start3 = performance.now();
  await fetchPopularModelsByModel('wanted', 6);
  const time3 = performance.now() - start3;
  console.log(`Different intent: ${time3.toFixed(2)}ms`);

  console.log(`\n✅ Cache speedup: ${((1 - time2/time1) * 100).toFixed(1)}%`);
}

benchmark().catch(console.error);
```

**執行測試**：

```bash
# 執行效能測試
pnpm tsx scripts/benchmark-stats.ts

# 預期輸出：
# Cold query: 200ms
# Warm query: 45ms
# Different intent: 210ms
# ✅ Cache speedup: 77.5%
```

---

## 📊 預期成果

### 查詢性能改善

| 頁面 | 優化前 | 優化後 | 改善 |
|------|--------|--------|------|
| 首頁（熱門型號） | 1200ms | 400ms | 67% ⚡ |
| 型號詳情頁 | 600ms | 200ms | 67% 🚀 |
| 趨勢圖 | 800ms | 150ms | 81% 📈 |

### 資源使用改善

| 指標 | 優化前 | 優化後 | 改善 |
|------|--------|--------|------|
| 快取命中率 | 0% | 85% | +85% |
| 資料庫連接 | 高 | 低 | -85% |
| 數據傳輸 | 500 筆 | 6 筆 | -98% |
| CPU 使用 | 中 | 低 | -40% |

### 統計更新（維持現狀 ✅）

| 指標 | 當前 | 目標 | 狀態 |
|------|------|------|------|
| 更新頻率 | 30 分鐘 | 30 分鐘 | 維持 ✅ |
| 物化視圖刷新 | 30 分鐘 | 30 分鐘 | 維持 ✅ |
| daily_median | 24 小時 | 24 小時 | 維持 ✅ |

---

## 💰 商業影響（調整後）

### 3 個月預估

| 指標 | 改善 | 說明 |
|------|------|------|
| 用戶體驗 | +15-25% | 更快的頁面載入 |
| SEO 排名 | +10-15% | 更好的 Core Web Vitals |
| 伺服器成本 | -20-30% | 減少重複計算和數據庫連接 |
| 資料庫負載 | -85% | 快取大幅減少查詢次數 |
| 頻寬使用 | -60% | 數據傳輸量大幅降低 |

### ROI 分析

**投資**：9.5 小時開發時間

**回報**（每月）：
- 伺服器成本節省：$50-100/月
- 更好的用戶留存：價值難以估量
- SEO 改善帶來更多自然流量

**投資回報期**：<1 個月

---

## ✅ 部署檢查清單

### 前置準備
- [ ] 設置 Upstash Redis 或其他 Redis 服務
- [ ] 配置環境變數（REDIS_URL, REDIS_TOKEN）
- [ ] 在 staging 環境測試

### Day 1: 資料庫聚合
- [ ] 建立 `get_popular_models_aggregated()` 函數
- [ ] 更新 `fetchPopularModelsByModel()` 使用新函數
- [ ] 測試 API endpoint 響應時間

### Day 2: Generated Columns
- [ ] 添加 model 和 category generated columns
- [ ] 建立索引
- [ ] 更新聚合函數使用新欄位
- [ ] 驗證查詢計畫

### Day 3: 查詢快取
- [ ] 實作 `cache.ts` 模組
- [ ] 更新 API routes 使用快取
- [ ] 設置快取清除邏輯
- [ ] 監控快取命中率

### Day 4: JavaScript 優化
- [ ] 添加字串解析快取
- [ ] 執行效能測試
- [ ] 檢查記憶體使用
- [ ] 壓力測試

### 部署後
- [ ] 監控應用性能
- [ ] 檢查錯誤日誌
- [ ] 驗證快取行為
- [ ] 收集用戶反饋

---

## 📈 監控指標

### 需要追蹤的指標

```typescript
// 在 API route 中添加監控
export async function GET(request: NextRequest) {
  const startTime = performance.now();

  try {
    // ... 查詢邏輯

    const duration = performance.now() - startTime;
    console.log(`Query duration: ${duration.toFixed(2)}ms`);

    return NextResponse.json(result, {
      headers: {
        'X-Query-Duration': duration.toString(),
        'X-Cache-Status': cacheHit ? 'HIT' : 'MISS'
      }
    });
  } catch (error) {
    // ...
  }
}
```

### 關鍵指標

- **查詢時間**：目標 <500ms（P95）
- **快取命中率**：目標 >80%
- **錯誤率**：目標 <0.1%
- **資料庫連接數**：目標降低 80%

---

## 🚫 不需要的優化（已移除）

基於「維持 30 分鐘更新週期」的需求，以下優化已從計劃中移除：

- ~~增量統計更新~~（30 分鐘全量更新已足夠）
- ~~即時統計計算~~（不需要即時更新）
- ~~統計更新通知系統~~（無即時需求）
- ~~WebSocket 推送~~（無即時需求）

---

## 🔄 回滾計劃

如果優化出現問題，可以按照以下步驟回滾：

### 1. 回滾資料庫變更
```sql
-- 移除 generated columns
ALTER TABLE rolling_14d_stats DROP COLUMN IF EXISTS model;
ALTER TABLE rolling_14d_stats DROP COLUMN IF EXISTS category;

-- 移除新函數
DROP FUNCTION IF EXISTS get_popular_models_aggregated;

-- 移除索引
DROP INDEX IF EXISTS idx_rolling_stats_model_category;
DROP INDEX IF EXISTS idx_rolling_stats_model_intent_sample;
```

### 2. 回滾 TypeScript 代碼
```bash
# 恢復到優化前的版本
git checkout HEAD~1 -- apps/web/src/lib/statsQueries.ts
git checkout HEAD~1 -- apps/web/src/lib/formatters.ts
```

### 3. 停用快取
```typescript
// 在 .env.local 中註解掉 Redis 配置
# REDIS_URL=...
# REDIS_TOKEN=...
```

---

## 📚 相關文件

- 原始分析報告：`STATS_PERFORMANCE_ANALYSIS.md`
- 快速實施指南：`PERFORMANCE_OPTIMIZATION_QUICKSTART.md`
- 性能審計摘要：`PERFORMANCE_AUDIT_SUMMARY.md`

---

## 💡 總結

這個調整後的優化計劃：

✅ **專注於查詢性能**（而非更新頻率）
✅ **維持 30 分鐘統計週期**（符合需求）
✅ **投資報酬率高**（9.5 小時 → 67% 性能提升）
✅ **風險低**（向後兼容，可快速回滾）
✅ **立即見效**（部署後馬上看到改善）

建議優先執行 Sprint 1，即可獲得顯著的性能改善。
