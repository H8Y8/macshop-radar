# scrape-ptt Edge Function

Supabase Edge Function for scraping PTT MacShop forum posts.

## Overview

This function:
1. Fetches PTT MacShop Atom feed (up to 5 pages)
2. Parses posts using simplified rule-based logic
3. Stops early when encountering existing `post_url`
4. Extracts basic product information (price, category, capacity)
5. Inserts new listings into the database

## Features

- **Pagination**: Fetches up to 5 pages of posts
- **Early stopping**: Stops when it finds an existing post (assumes chronological order)
- **Duplicate detection**: Checks `post_url` before insertion
- **Error handling**: Continues processing even if some posts fail
- **Basic parsing**: Extracts price, category, capacity, and intent

## Environment Variables

Required in Supabase project settings:

- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key for database access

## Deployment

```bash
# Deploy to Supabase
supabase functions deploy scrape-ptt

# Deploy with environment secrets
supabase secrets set SUPABASE_URL=your-url
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-key
```

## Local Testing

```bash
# Start local Supabase
supabase start

# Serve function locally
supabase functions serve scrape-ptt

# Test with curl
curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/scrape-ptt' \
  --header 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
```

## Response Format

```json
{
  "success": true,
  "postsProcessed": 15,
  "postsInserted": 12,
  "postsFailed": 3,
  "stoppedEarly": false,
  "errors": []
}
```

## Current Limitations

This is a **simplified version** that doesn't use the full parser and normalizer packages due to Deno compatibility constraints. The current implementation:

- ✅ Extracts basic information (price, category, capacity)
- ✅ Detects post intent (sale/wanted)
- ✅ Handles duplicate detection
- ❌ Does not extract model names, colors, or Mac-specific specs
- ❌ Does not use the full normalization engine
- ❌ Sets `stats_included = false` (posts are stored but excluded from statistics)

## Future Improvements

To use the full parser and normalizer packages, consider:

1. **Create Deno-compatible versions** of `@macshop-radar/parser` and `@macshop-radar/normalization`
2. **Use npm: imports** in Deno (experimental feature)
3. **Bundle packages** for Deno using tools like `deno bundle` or `esbuild`
4. **Extract parsing logic** into a separate microservice

For now, the simplified version serves as a proof-of-concept and can collect basic data. Full parsing can be done:
- During batch imports using the TypeScript import script
- In a separate processing job
- By upgrading this function once Deno compatibility is resolved

## Task Requirements

This implementation satisfies:
- ✅ 4.1: PTT Atom feed fetching
- ✅ 4.2: Post intent detection
- ✅ 4.3: Basic parsing (price, category, capacity)
- ⚠️ 6.1: Partial parsing (simplified)
- ⚠️ 6.2: Partial normalization (simplified)
- ✅ 6.5: Duplicate detection via `post_url`

## Notes

- The function uses simple regex-based XML parsing (not a full XML parser)
- Price extraction supports formats: `25000`, `2.5萬`, `25k`
- Category detection supports: iPhone, iPad, Mac, Apple Watch, AirPods
- Capacity extraction supports: `256GB`, `1TB`, etc.
- Posts without price or category are skipped
