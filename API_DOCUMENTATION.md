# MacShop Radar API Documentation

## Overview

MacShop Radar provides a public, read-only REST API for accessing Apple product pricing data from PTT MacShop forum.

**Base URL**: `https://your-domain.com/api`

## Features

- ✅ **Public Access**: No authentication required
- ✅ **CORS Enabled**: Can be called from any origin
- ✅ **Caching**: 10-minute cache (CDN + s-maxage)
- ✅ **Rate Limiting**: 60 requests per minute per IP
- ✅ **JSON Format**: All responses in JSON

## Rate Limiting

All endpoints are rate limited to **60 requests per minute per IP address**.

Rate limit information is included in response headers:
- `X-RateLimit-Limit`: Maximum requests per window
- `X-RateLimit-Remaining`: Remaining requests in current window
- `X-RateLimit-Reset`: Unix timestamp when the limit resets

When rate limit is exceeded, the API returns `429 Too Many Requests` with a `Retry-After` header.

## Endpoints

### GET /api/latest

Returns latest product listings with optional filtering.

**Query Parameters**:
- `intent` (required): `"sale"` or `"wanted"`
- `limit` (optional): Number of results (1-200, default: 50)
- `cursor` (optional): Pagination cursor (ISO 8601 timestamp)
- `timeframeHours` (optional): Time window in hours (1-168, default: 72)

**Example Request**:
```bash
GET /api/latest?intent=sale&limit=20&timeframeHours=48
```

**Example Response**:
```json
{
  "intent": "sale",
  "listings": [
    {
      "id": "uuid",
      "normalizedKey": "iphone::iPhone 15 Pro::256",
      "postUrl": "https://www.ptt.cc/bbs/MacShop/...",
      "intent": "sale",
      "category": "iphone",
      "title": "iPhone 15 Pro 256GB 太空黑",
      "model": "iPhone 15 Pro",
      "capacity": 256,
      "color": {
        "raw": "太空黑",
        "series": "Black",
        "family": "black"
      },
      "priceTwd": 35000,
      "referenceMedian": 36000,
      "deviation": -0.0278,
      "tradeType": "both",
      "postTimeIso": "2025-10-10T12:00:00Z",
      "sellerId": "user123"
    }
  ],
  "nextCursor": "2025-10-10T11:00:00Z",
  "generatedAt": "2025-10-10T14:30:00Z"
}
```

---

### GET /api/models

Returns popular models ranked by sample size (14-day rolling window).

**Query Parameters**:
- `intent` (optional): `"sale"` or `"wanted"` (default: `"sale"`)
- `limit` (optional): Number of results (1-50, default: 6)

**Example Request**:
```bash
GET /api/models?intent=sale&limit=10
```

**Example Response**:
```json
{
  "items": [
    {
      "normalizedKey": "iphone::iPhone 15 Pro::256",
      "displayName": "iPhone 15 Pro 256GB",
      "median": 36000,
      "delta7": 0.05,
      "sampleSize": 45
    }
  ],
  "generatedAt": "2025-10-10T14:30:00Z"
}
```

**Fields**:
- `median`: 14-day rolling median price (TWD)
- `delta7`: 7-day price change ratio (e.g., 0.05 = +5%, -0.03 = -3%)
- `sampleSize`: Number of listings in 14-day window

---

### GET /api/stats

Returns 14-day rolling statistics for a specific model.

**Query Parameters**:
- `key` (required): Normalized key of the product (e.g., `"iphone::iPhone 15 Pro::256"`)
- `intent` (optional): `"sale"` or `"wanted"` (default: `"sale"`)

**Example Request**:
```bash
GET /api/stats?key=iphone::iPhone%2015%20Pro::256&intent=sale
```

**Example Response**:
```json
{
  "normalizedKey": "iphone::iPhone 15 Pro::256",
  "intent": "sale",
  "median": 36000,
  "p25": 35000,
  "p75": 37000,
  "min": 33000,
  "max": 39000,
  "sampleSize": 45,
  "updatedAt": "2025-10-10T14:00:00Z",
  "generatedAt": "2025-10-10T14:30:00Z"
}
```

**Fields**:
- `median`: 14-day rolling median price (TWD)
- `p25`: 25th percentile price (TWD)
- `p75`: 75th percentile price (TWD)
- `min`: Minimum price in 14-day window (TWD)
- `max`: Maximum price in 14-day window (TWD)
- `sampleSize`: Number of listings in 14-day window
- `updatedAt`: When statistics were last calculated (updated every 30 minutes)

---

### GET /api/trend

Returns daily median price and volume trend data for a specific model.

**Query Parameters**:
- `key` (required): Normalized key of the product
- `intent` (optional): `"sale"` or `"wanted"` (default: `"sale"`)
- `range` (optional): `"30d"`, `"90d"`, `"180d"`, or `"365d"` (default: `"90d"`)

**Example Request**:
```bash
GET /api/trend?key=iphone::iPhone%2015%20Pro::256&intent=sale&range=90d
```

**Example Response**:
```json
{
  "series": {
    "normalizedKey": "iphone::iPhone 15 Pro::256",
    "intent": "sale",
    "range": "90d",
    "data": [
      {
        "day": "2025-07-12",
        "median": 35500,
        "volume": 12
      },
      {
        "day": "2025-07-13",
        "median": 36000,
        "volume": 8
      }
    ]
  },
  "generatedAt": "2025-10-10T14:30:00Z"
}
```

**Fields**:
- `day`: Date in YYYY-MM-DD format
- `median`: Daily median price (TWD)
- `volume`: Number of listings on that day

---

### GET /api/health

Health check endpoint for monitoring system availability.

**Query Parameters**: None

**Example Request**:
```bash
GET /api/health
```

**Example Response (Healthy)**:
```json
{
  "status": "healthy",
  "timestamp": "2025-10-13T14:30:00Z",
  "checks": {
    "database": {
      "status": "healthy",
      "responseTime": 45
    },
    "dataFreshness": {
      "status": "healthy",
      "latestPostTime": "2025-10-13T14:25:00Z",
      "minutesSinceLastPost": 5,
      "message": "Data is fresh"
    }
  },
  "uptime": 86400
}
```

**Example Response (Degraded)**:
```json
{
  "status": "degraded",
  "timestamp": "2025-10-13T14:30:00Z",
  "checks": {
    "database": {
      "status": "healthy",
      "responseTime": 52
    },
    "dataFreshness": {
      "status": "degraded",
      "latestPostTime": "2025-10-13T14:10:00Z",
      "minutesSinceLastPost": 20,
      "message": "Warning: No new posts in 20 minutes"
    }
  },
  "uptime": 86400
}
```

**Status Codes**:
- `200 OK`: System healthy or degraded
- `503 Service Unavailable`: System unhealthy

**Health Status Definitions**:
- `healthy`: All systems operational, data fresh (< 15 minutes)
- `degraded`: Systems operational but data stale (15-30 minutes)
- `unhealthy`: Database error or data very stale (> 30 minutes)

**Fields**:
- `responseTime`: Database query response time in milliseconds
- `minutesSinceLastPost`: Time since most recent listing
- `uptime`: Server uptime in seconds

**Cache**: No caching (always returns fresh status)

---

### GET /api/scraper-status

Returns scraper execution history and statistics.

**Query Parameters**:
- `limit` (optional): Number of recent executions to return (1-50, default: 10)

**Example Request**:
```bash
GET /api/scraper-status?limit=5
```

**Example Response**:
```json
{
  "executions": [
    {
      "id": "uuid",
      "startTime": "2025-10-13T14:25:00Z",
      "endTime": "2025-10-13T14:26:30Z",
      "status": "success",
      "itemsProcessed": 45,
      "itemsInserted": 12,
      "errorMessage": null
    },
    {
      "id": "uuid",
      "startTime": "2025-10-13T14:20:00Z",
      "endTime": "2025-10-13T14:21:15Z",
      "status": "success",
      "itemsProcessed": 38,
      "itemsInserted": 8
    }
  ],
  "summary": {
    "lastSuccessfulRun": "2025-10-13T14:25:00Z",
    "totalRuns": 1234,
    "successRate": 98,
    "averageItemsProcessed": 42
  },
  "generatedAt": "2025-10-13T14:30:00Z"
}
```

**Execution Status**:
- `success`: Scraper completed successfully
- `failed`: Scraper encountered an error
- `running`: Scraper is currently executing

**Fields**:
- `itemsProcessed`: Total posts examined in this run
- `itemsInserted`: New posts added to database
- `successRate`: Percentage of successful runs
- `averageItemsProcessed`: Average posts per successful run

**Cache**: 1-minute cache

**Note**: If scraper not yet deployed, returns empty array with helpful message.

---

## Normalized Keys

Products are identified by normalized keys in the format:
- **iPhone**: `iphone::{model}::{capacity}` (e.g., `iphone::iPhone 15 Pro::256`)
- **iPad/Watch/AirPods**: `{category}::{model}` (e.g., `ipad::iPad Pro 12.9-inch (6th generation)`)
- **Mac**: `mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}` (e.g., `mac::MacBook Pro 14-inch::M2 Pro::16::512::2023`)

## Error Handling

All errors follow this format:

```json
{
  "error": "Error Type",
  "message": "Human-readable error message"
}
```

**Common Error Codes**:
- `400 Bad Request`: Invalid parameters
- `404 Not Found`: Resource not found
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Server error

**Example Error Response**:
```json
{
  "error": "Bad Request",
  "message": "Parameter \"intent\" must be either \"sale\" or \"wanted\""
}
```

## Response Headers

All successful responses include:
- `Content-Type: application/json`
- `Cache-Control: public, s-maxage=600, stale-while-revalidate=300`
- `Access-Control-Allow-Origin: *`
- `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`

## Usage Examples

### JavaScript/TypeScript (Fetch API)

```typescript
async function fetchLatestSales() {
  const response = await fetch(
    'https://your-domain.com/api/latest?intent=sale&limit=20'
  );

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const data = await response.json();
  return data.listings;
}
```

### Python (requests)

```python
import requests

response = requests.get(
    'https://your-domain.com/api/latest',
    params={'intent': 'sale', 'limit': 20}
)

response.raise_for_status()
data = response.json()
listings = data['listings']
```

### cURL

```bash
curl -X GET \
  'https://your-domain.com/api/latest?intent=sale&limit=20' \
  -H 'Accept: application/json'
```

## Best Practices

1. **Respect Rate Limits**: Monitor `X-RateLimit-Remaining` header
2. **Use Caching**: Responses are cached for 10 minutes
3. **Handle Errors**: Always check response status and handle errors gracefully
4. **URL Encoding**: Remember to URL-encode query parameters (especially `key`)
5. **Pagination**: Use `nextCursor` for paginating through `/api/latest`

## Data Freshness

- **Listings**: Updated every 5 minutes via scraper
- **Statistics**: Recalculated every 30 minutes
- **API Cache**: 10-minute CDN cache (except `/api/health` which is not cached)

## Monitoring & Operations

### Health Monitoring

Monitor system health using the `/api/health` endpoint:

```bash
# Check overall system health
curl https://your-domain.com/api/health

# Monitor in production with Uptime Robot, Pingdom, or similar
# Configure alerts for status != "healthy"
```

### Scraper Monitoring

Track scraper performance using the `/api/scraper-status` endpoint:

```bash
# Check recent scraper executions
curl https://your-domain.com/api/scraper-status?limit=10

# Monitor success rate and average items processed
# Alert if successRate < 90% or lastSuccessfulRun > 1 hour ago
```

### Recommended Monitoring Setup

1. **Uptime Monitoring**: Ping `/api/health` every 5 minutes
2. **Alert Thresholds**:
   - Critical: `status === "unhealthy"` (database down or data stale > 30min)
   - Warning: `status === "degraded"` (data stale 15-30min)
   - Warning: Scraper success rate < 90%
3. **Metrics to Track**:
   - Database response time (should be < 100ms)
   - Data staleness (should be < 15 minutes)
   - Scraper success rate (should be > 95%)
   - API response times (should be < 500ms)

## Support

For issues or questions:
- GitHub Issues: [Repository URL]
- Documentation: `/CLAUDE.md`, `/CRON_SETUP.md`

## Requirements Coverage

This API implementation satisfies the following requirements:
- **3.1**: Public API with latest listings
- **3.2**: CORS enabled for public access
- **3.3**: Caching strategy (10 minutes)
- **3.4**: Rate limiting (60 req/min)
- **4.5**: Health check and monitoring endpoints
- **8.3**: API security and performance measures
- **8.5**: System monitoring and observability
