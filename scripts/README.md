# MacShop Radar Scripts

This directory contains data import and processing scripts for MacShop Radar.

## Available Scripts

### `import-listings.ts` (Recommended)

TypeScript/Node.js script that uses the `@macshop-radar/parser` and `@macshop-radar/normalization` packages to import listings into Supabase.

**Features:**
- ✅ Uses TypeScript parser for accurate extraction
- ✅ Uses normalization engine for product matching
- ✅ Automatic duplicate detection (via `post_url`)
- ✅ Data validation before import
- ✅ Progress tracking
- ✅ Batch processing (100 records per batch)
- ✅ Detailed import statistics

**Usage:**

```bash
# Import from a specific file
pnpm import --input data/macshop_listings.json

# Import from the latest file in data/
pnpm import

# Force reimport of existing posts (upsert)
pnpm import --no-skip-existing
```

**Requirements:**
1. Build TypeScript packages first: `pnpm build`
2. Set environment variables in `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
   SUPABASE_SERVICE_ROLE_KEY=your-service-key
   ```
3. Have a catalog file at `data/catalog.json` (optional but recommended)

**Input Format:**

The script expects a JSON array of posts with the following structure:

```json
[
  {
    "url": "https://www.ptt.cc/bbs/MacShop/M.123.html",
    "post_id": "M.123",
    "title": "[販售] iPhone 15 Pro 256GB",
    "author": "username",
    "content": "full post content including PTT headers...",
    "post_time": "2024-01-15T10:30:00+08:00"
  }
]
```

**Output:**

The script will:
1. Parse each post to extract product details
2. Normalize product names and generate `normalized_key`
3. Validate data quality
4. Check for existing posts (skip by default)
5. Import to `listings` table in batches

**Statistics Reported:**
- Total posts processed
- Successfully parsed
- Validated for import
- Skipped (already exist)
- Successfully imported
- Failed imports
- Validation failure breakdown

---

### `import_listings_to_supabase.py` (Legacy)

Original Python script for importing pre-normalized data.

**Note:** This script expects data that has already been processed through the Python normalization scripts (`clean_macshop_listings.py` and `normalize_macshop_listings.py`). It's kept for backward compatibility but the TypeScript version is recommended for new imports.

---

### `import_listings_v2.py` (Experimental)

Python script that attempts to call TypeScript packages via Node.js subprocess. This is more complex and slower than the native TypeScript version.

**Not recommended** - use `import-listings.ts` instead.

---

## Data Flow

```
PTT Posts (JSON)
    ↓
Parser (@macshop-radar/parser)
    ↓
Normalizer (@macshop-radar/normalization)
    ↓
Validation
    ↓
Supabase (listings table)
```

## Validation Rules

Posts must pass these checks to be imported:

1. **Has price** - `price_twd` must be present
2. **Valid category** - Must be one of: `iphone`, `ipad`, `mac`, `watch`, `airpods`
3. **Valid intent** - Must be `sale` or `wanted`
4. **For stats inclusion** - Must have `normalized_key` when catalog matched

## Error Handling

The script will:
- Skip posts that fail validation (with reason logged)
- Continue processing even if some posts fail
- Provide detailed error messages for debugging
- Show final statistics of what succeeded/failed

## Performance

- Processes ~1000 posts/minute (depends on Supabase performance)
- Batch size: 100 records per request
- Duplicate checking: Up to 1000 URLs per query

## Troubleshooting

### "Missing Supabase credentials"
- Ensure `.env.local` has `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`

### "catalog.json not found"
- This is optional but recommended for better normalization
- Create `data/catalog.json` with Apple product catalog

### "TypeScript packages not built"
- Run `pnpm build` before importing

### High validation failure rate
- Check input data quality
- Review validation failure breakdown in statistics
- Common issues:
  - Missing prices
  - Non-Apple products (wrong category)
  - Multi-item listings (should be excluded upstream)
