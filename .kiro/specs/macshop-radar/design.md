# 設計文件

## 概述

MacShop Radar 是一個建構在 Supabase 和 Vercel 上的無伺服器網路應用程式，提供來自 PTT MacShop 版的即時 Apple 產品價格洞察。系統遵循資料管線架構：爬取 → AI 解析 → 儲存 → 統計計算 → 網頁呈現和 API 服務。

架構透過無伺服器函數優先考慮成本效益，透過具有信心門檻的 AI 驅動解析確保資料準確性，並透過響應式設計和快速 API 回應提升使用者體驗。

## 架構

### 技術棧版本（context7 驗證於 2025-10-02）

- Next.js 15.1.8（Stable channel，來源：context7 `/vercel/next.js` 版本列表）
- Supabase 平台 1.25.04（來源：context7 `/supabase/supabase` 版本列表）
- Tailwind CSS v3 系列（來源：context7 `/websites/v3_tailwindcss` 文件）
- Recharts 2.x 穩定分支（來源：context7 `/recharts/recharts` 發行與安裝指引）
- Supabase CLI 使用 Homebrew 安裝最新穩定版（來源：context7 `/supabase/cli` README）

### 高階系統架構

```mermaid
graph TB
    A[PTT MacShop Forum] --> B[Supabase Edge Function - Scraper]
    B --> C[Google Gemini API]
    C --> D[Supabase PostgreSQL]
    D --> E[Supabase Edge Function - Stats Calculator]
    D --> F[Next.js Frontend]
    D --> G[Public API]
    
    H[Cron Scheduler] --> B
    H --> E
    
    F --> I[Vercel CDN]
    G --> J[Rate Limiter]
    
    subgraph "Data Processing"
        B
        C
        E
    end
    
    subgraph "Data Storage"
        D
    end
    
    subgraph "User Interface"
        F
        I
    end
    
    subgraph "External Services"
        A
        J
    end
```

### 資料流架構

1. **收集階段**：Cron 每 5 分鐘觸發爬蟲
2. **處理階段**：AI 解析並產生信心分數
3. **儲存階段**：正規化資料儲存並去重
4. **計算階段**：每 30 分鐘進行統計計算
5. **服務階段**：快取 API 回應和網頁介面

## 元件和介面

### 1. 資料收集服務（Supabase Edge Function）

**目的**：爬取 PTT MacShop 版貼文並提取原始內容

**主要功能**：
- `scrapeLatestPosts()`：取得最新論壇頁面
- `parsePostContent()`：使用 Cheerio 提取標題、內容、中繼資料
- `detectPostIntent()`：根據標題模式分類為販售/徵求
- `checkDuplicates()`：防止重複處理現有貼文

**外部相依性**：
- PTT MacShop 版（https://www.ptt.cc/bbs/MacShop/）
- Cheerio 用於 HTML 解析

**錯誤處理**：
- 失敗請求最多重試 3 次，採用指數退避
- 跳過格式錯誤的貼文並繼續處理
- 記錄爬取統計資料以供監控

### 2. AI Parsing Service (Google Gemini Integration)

**Purpose**: Extract structured product data from raw post content

**Input Schema**:
```typescript
interface RawPost {
  title: string;
  content: string;
  postUrl: string;
  postTime: Date;
  sellerId?: string;
}
```

**Output Schema**:
```typescript
interface ParsedPost {
  category: 'iphone' | 'ipad' | 'mac' | 'watch' | 'airpods';
  model: string;
  capacity?: number; // GB, for iPhone only
  colorRaw?: string;
  colorSeries?: string;
  colorFamily?: ColorFamily;
  priceTwd: number;
  tradeType?: 'face_to_face' | 'shipping' | 'both';
  soldOrAcquired: boolean;
  // Mac-specific fields
  chip?: string;
  ramGb?: number;
  ssdGb?: number;
  year?: number;
  // Confidence scoring
  overallConfidence: number;
}
```

**AI Prompt Strategy**:
- Zero-shot prompting with structured JSON output
- Confidence scoring for each extracted field
- Fallback to rule-based parsing if AI fails

### 3. Data Storage Layer (Supabase PostgreSQL)

**Primary Table: listings**

```sql
CREATE TABLE listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_url TEXT UNIQUE NOT NULL,
    post_intent post_intent_enum NOT NULL,
    category category_enum NOT NULL,
    model TEXT NOT NULL,
    capacity INTEGER, -- GB, nullable for non-iPhone
    color_raw TEXT,
    color_series TEXT,
    color_family color_family_enum,
    price_twd INTEGER NOT NULL,
    trade_type trade_type_enum,
    post_time TIMESTAMPTZ NOT NULL,
    seller_id TEXT,
    sold_or_acquired BOOLEAN DEFAULT FALSE,
    -- Mac-specific fields
    chip TEXT,
    ram_gb INTEGER,
    ssd_gb INTEGER,
    year INTEGER,
    -- Metadata
    normalized_key TEXT NOT NULL,
    stats_included BOOLEAN DEFAULT TRUE,
    overall_confidence FLOAT NOT NULL,
    raw_title TEXT NOT NULL,
    raw_content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Indexes**:
```sql
CREATE INDEX idx_listings_category_model_time ON listings(category, model, capacity, post_intent, post_time);
CREATE INDEX idx_listings_normalized_key ON listings(normalized_key, post_intent, post_time);
CREATE INDEX idx_listings_post_time ON listings(post_time);
CREATE INDEX idx_listings_stats_included ON listings(stats_included, post_time) WHERE stats_included = true;
```

**Materialized Views for Performance**:
```sql
CREATE MATERIALIZED VIEW rolling_14d_stats AS
SELECT 
    normalized_key,
    post_intent,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY price_twd) as median,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY price_twd) as p25,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY price_twd) as p75,
    COUNT(*) as sample_size,
    NOW() as updated_at
FROM listings 
WHERE stats_included = true 
    AND post_time >= NOW() - INTERVAL '14 days'
GROUP BY normalized_key, post_intent;
```

### 4. Statistics Computation Service (Supabase Edge Function)

**Purpose**: Calculate market statistics and trends

**Key Calculations**:
- 14-day median, p25, p75 by normalized_key and post_intent
- 7-day moving median for trend analysis
- Daily post volume counts
- Popular models ranking (by post count)

**Refresh Strategy**:
- Materialized views refreshed every 30 minutes
- Incremental updates for performance
- Fallback to real-time calculation if views are stale

### 5. Web Frontend (Next.js)

**Pages Structure**:
```
/                    # Homepage with latest listings
/models/[key]        # Model detail page with charts
/listings            # Filterable post listing
/api/[...endpoints]  # API routes
```

**Key Components**:
- `LatestListingsTable`: Homepage pricing table with infinite scroll
- `PopularModelsCards`: Top 6 models by volume
- `PriceDistributionChart`: Box plot using Recharts
- `TrendChart`: 7-day moving median with volume bars
- `FilterPanel`: Category, model, capacity, trade type filters

**State Management**:
- React Query for API data fetching and caching
- URL state for filters and pagination
- Local storage for user preferences

### 6. Public API Layer

**Endpoints**:

```typescript
// Latest listings with filtering
GET /api/latest?intent=sale&w=72h&category=iphone&model=iPhone%2015%20Pro&capacity=256&limit=50

// Market statistics
GET /api/stats?normalized_key=iphone::iPhone%2015%20Pro::256&intent=sale

// Trend data
GET /api/trend?normalized_key=iphone::iPhone%2015%20Pro::256&intent=sale&range=90d

// Available models
GET /api/models
```

**Response Caching**:
- 10-minute cache for all endpoints
- CDN caching with appropriate TTL
- ETag support for conditional requests

## Data Models

### Normalized Key Generation

**iPhone**: `iphone::{model}::{capacity}`
- Example: `iphone::iPhone 15 Pro::256`

**iPad/Watch/AirPods**: `{category}::{model}`
- Example: `ipad::iPad Pro 12.9-inch (6th generation)`

**Mac**: `mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}`
- Example: `mac::MacBook Pro 14-inch::M2 Pro::16::512::2023`

### Color Normalization Pipeline

```typescript
const colorMapping = {
  raw: string,           // Original text from post
  series: string,        // Normalized series name
  family: ColorFamily    // Standardized color family
};

// Example mappings
"太空灰" → "Space Gray" → "gray"
"午夜色" → "Midnight" → "black"
"星光色" → "Starlight" → "white"
```

### Confidence Scoring Logic

```typescript
interface ConfidenceThresholds {
  nonMac: 0.7;           // Minimum for stats inclusion
  macWithSpecs: 0.7;     // When all specs present
  macMissingSpecs: 0.8;  // When LLM fills missing specs
}
```

## Error Handling

### Scraping Resilience
- **Network failures**: Exponential backoff with jitter
- **Rate limiting**: Respect robots.txt and implement delays
- **HTML structure changes**: Graceful degradation with alerts

### AI Processing Failures
- **API timeouts**: Retry with shorter timeout
- **Invalid JSON**: Fall back to rule-based parsing
- **Low confidence**: Store post but exclude from statistics

### Database Constraints
- **Duplicate posts**: Use ON CONFLICT IGNORE for post_url
- **Invalid data**: Validate before insertion with detailed logging
- **Performance issues**: Query timeout and connection pooling

### API Error Responses
```typescript
interface APIError {
  error: string;
  code: 'RATE_LIMIT' | 'NOT_FOUND' | 'INVALID_PARAMS' | 'SERVER_ERROR';
  message: string;
  retryAfter?: number; // For rate limiting
}
```

## Testing Strategy

### Unit Testing
- **Data parsing functions**: Test with real PTT post samples
- **Normalization logic**: Verify color and model mapping
- **Statistical calculations**: Validate median and percentile computation
- **API serialization**: Ensure consistent response formats

### Integration Testing
- **End-to-end scraping**: Mock PTT responses and verify data flow
- **AI parsing pipeline**: Test with various post formats and edge cases
- **Database operations**: Verify constraints and index performance
- **API endpoints**: Test filtering, pagination, and caching behavior

### Performance Testing
- **Database queries**: Ensure sub-second response times
- **API load testing**: Verify rate limiting and caching effectiveness
- **Frontend rendering**: Test with large datasets and slow networks
- **Scraping efficiency**: Monitor memory usage and processing time

### Monitoring and Alerting
- **Data freshness**: Alert if no new posts processed in 15 minutes
- **Parsing success rate**: Alert if confidence scores drop below thresholds
- **API performance**: Monitor P95 latency and error rates
- **Database health**: Track connection pool usage and query performance

## Security Considerations

### Data Privacy
- Store only publicly available forum data
- Implement data retention policies (24-month limit)
- Provide mechanism for post removal requests

### API Security
- Rate limiting per IP address
- Input validation and sanitization
- CORS configuration for public access
- No authentication required for read-only access

### Infrastructure Security
- Supabase RLS policies for data access
- Environment variable management for API keys
- Regular dependency updates and security scanning