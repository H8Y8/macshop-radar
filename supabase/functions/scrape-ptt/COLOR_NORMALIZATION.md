# Color Normalization in Edge Function

## Overview

The Edge Function now includes **catalog-based color normalization** to ensure consistent color data across all listings.

## How It Works

### Two-Stage Matching Strategy

1. **Stage 1: Fast Catalog Direct Matching** (Confidence: 1.0)
   - Exact match against catalog colors
   - Uses synonym mapping for common variations
   - Example: "藍鈦" → "藍色鈦金屬"

2. **Stage 2: Fuzzy Matching** (Confidence: 0.7)
   - Fallback when direct match fails
   - Searches for color keywords in text
   - Example: "神秘黑" → "黑色鈦金屬" (if "黑" appears in catalog)

### Color Family Determination

After matching to a catalog color (series), the system determines the color family:
- `black`, `white`, `silver`, `gray`
- `gold`, `pink`, `blue`, `green`
- `purple`, `red`, `orange`, `titanium`, `other`

## Implementation

### Files

1. **`color-normalization.ts`** - Core normalization logic
   - `normalizeColor()` - Main normalization function
   - `getCatalogColors()` - Extract colors from catalog for a product
   - Two-stage matching implementation

2. **`index.ts`** - Integration
   - Line 19: Import color normalization functions
   - Line 1107-1108: Get catalog colors and normalize
   - Line 1141-1142: Store normalized results

### Data Flow

```typescript
// 1. Extract raw color (from AI or rule-based parser)
colorRaw = "藍鈦";

// 2. Get catalog colors for the product
catalogColors = getCatalogColors(catalog, "iphone", "iPhone 15 Pro Max");
// → ["黑色鈦金屬", "白色鈦金屬", "藍色鈦金屬", "原色鈦金屬"]

// 3. Normalize using catalog
const result = normalizeColor(colorRaw, combinedText, catalogColors);
// → {
//     raw: "藍鈦",
//     series: "藍色鈦金屬",      // ✅ Standard catalog name
//     family: "blue",
//     matchMethod: "catalog",
//     confidence: 1.0
//   }

// 4. Store in database
color_raw: "藍鈦"           // Original user input
color_series: "藍色鈦金屬"   // Standardized catalog name
color_family: "blue"        // Color category for filtering
```

## Testing

### Manual Test

Run the test script locally with Deno:

```bash
cd supabase/functions/scrape-ptt
deno run --allow-read test-color-normalization.ts
```

### Expected Output

```
📱 Testing: iPhone 15 Pro Max 256GB 藍色鈦金屬
   Raw Color: 藍色鈦金屬
   Catalog Colors: 黑色鈦金屬, 白色鈦金屬, 藍色鈦金屬, 原色鈦金屬
   ✅ Result:
      - Series: 藍色鈦金屬
      - Family: blue
      - Match Method: catalog
      - Confidence: 1.0
```

### Integration Test

Deploy to Supabase and check logs:

```bash
supabase functions deploy scrape-ptt
```

Look for log entries like:
```
🎨 Color normalization: raw="藍鈦" → series="藍色鈦金屬" (catalog, confidence: 1)
```

## Benefits

### Before Color Normalization

```sql
-- Inconsistent color_series values
color_raw: "藍鈦"          → color_series: "藍鈦"
color_raw: "藍色鈦金屬"    → color_series: "藍色鈦金屬"
color_raw: "blue titanium" → color_series: "blue titanium"
```

**Problem**: Same color has 3 different `color_series` values!

### After Color Normalization

```sql
-- All normalized to catalog standard
color_raw: "藍鈦"          → color_series: "藍色鈦金屬"
color_raw: "藍色鈦金屬"    → color_series: "藍色鈦金屬"
color_raw: "blue titanium" → color_series: "藍色鈦金屬"
```

**Result**: Consistent data for statistics and filtering! ✅

## Comparison with Python Script

Both implementations use the **same logic**:

| Feature | Edge Function (TypeScript) | Python Script |
|---------|---------------------------|---------------|
| Two-stage matching | ✅ | ✅ |
| Catalog colors | ✅ | ✅ |
| Synonym mapping | ✅ | ✅ |
| Color family | ✅ | ✅ |
| Confidence scoring | ✅ | ✅ |

The Edge Function now provides the same high-quality color normalization that was previously only available in the Python batch processing script.

## Troubleshooting

### Issue: All colors show as `null`

**Cause**: Model not found in catalog or catalog not loaded

**Solution**: Check that:
1. Model name is correctly extracted
2. Model exists in `catalog.json`
3. Catalog JSON is valid

### Issue: Colors not matching despite being in catalog

**Cause**: Color name variation not in synonym map

**Solution**: Add synonym to `COLOR_SYNONYMS` in `color-normalization.ts`:

```typescript
const COLOR_SYNONYMS: Record<string, string[]> = {
  // ... existing mappings
  '新顏色名稱': ['variant1', 'variant2'],
};
```

### Issue: Wrong color family assigned

**Cause**: Keyword conflict in `COLOR_KEYWORDS`

**Solution**: Reorder keywords (more specific first):

```typescript
const COLOR_KEYWORDS: Array<[string, string[]]> = [
  ['titanium', ['鈦金屬', '鈦']],  // Check first!
  ['gold', ['金', 'gold']],         // Check after titanium
];
```

## Future Enhancements

- [ ] Add color confidence to `overall_confidence` calculation
- [ ] Track normalization success rate in logs
- [ ] Support for custom color names (non-catalog colors)
- [ ] Color similarity scoring for fuzzy matches
