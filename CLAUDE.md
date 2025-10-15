# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MacShop Radar is a serverless web application that provides real-time Apple product pricing insights from PTT MacShop forum. The system follows a data pipeline architecture: scrape → AI parse → store → stats calculation → web presentation and API serving.

Built on Supabase (PostgreSQL + Edge Functions) and Vercel (Next.js 15), prioritizing cost-effectiveness through serverless functions and data accuracy through AI-driven parsing with confidence thresholds.

## Monorepo Structure

This is a pnpm workspace monorepo with the following structure:

```
macshop-radar/
├── apps/
│   └── web/              # Next.js 15 frontend application
├── packages/
│   └── shared/
│       ├── normalization/  # Product data normalization utilities
│       └── ptt/           # PTT Atom feed parser
├── supabase/
│   ├── functions/        # Edge Functions (when implemented)
│   └── migrations/       # Database schema migrations
└── scripts/              # Python data processing scripts (legacy)
```

## Common Commands

### Development
```bash
# Start Next.js dev server
cd apps/web && pnpm dev

# Start local Supabase stack
supabase start

# Stop local Supabase
supabase stop
```

### Building & Testing
```bash
# Build all packages (from root)
pnpm build

# Lint all packages
pnpm lint

# Run tests in all packages
pnpm test

# Test specific package (option 1: from root with filter)
pnpm --filter @macshop-radar/normalization test

# Test specific package (option 2: from package directory)
cd packages/shared/normalization && pnpm test
```

### Database Operations
```bash
# Create new migration
supabase migration new <name>

# Apply migrations locally
supabase db reset

# Check migration status
supabase db diff

# Access local database
supabase db connect
```

### Package Management
```bash
# Install dependencies (from root)
pnpm install

# Add dependency to specific package
pnpm --filter web add <package>
pnpm --filter @macshop-radar/normalization add -D <package>
```

## Architecture Overview

### Data Flow
1. **Collection**: Cron triggers scraper every 5 minutes (planned)
2. **Processing**: AI parses with confidence scores
3. **Storage**: Normalized data stored with deduplication
4. **Computation**: Stats calculated every 30 minutes
5. **Serving**: Cached API responses and web interface

### Tech Stack
- **Frontend**: Next.js 15.1.8, React 18, Tailwind CSS v3, Recharts 2.x
- **Backend**: Supabase (PostgreSQL 17, Edge Functions with Deno)
- **Data Processing**: TypeScript shared packages, Google Gemini API (planned)
- **Deployment**: Vercel (frontend), Supabase Cloud (backend)

### Key Packages

**`@macshop-radar/normalization`**
- Product name standardization and catalog matching
- Color normalization pipeline (raw → series → family)
- Normalized key generation for iPhones, iPads, Macs, Watches, AirPods
- Fuzzy matching using Levenshtein distance
- Located: `packages/shared/normalization/`

**`@macshop-radar/ptt`**
- PTT Atom feed XML parsing using fast-xml-parser
- Post intent detection (sell/buy/discussion)
- Located: `packages/shared/ptt/`

**`web`**
- Next.js application with App Router
- TypeScript types in `src/types/`
- Supabase queries in `src/lib/`
- UI components in `src/components/`

## Database Schema

### Primary Table: `listings`
Stores parsed forum posts with product information. Key fields:
- `post_url` (unique): PTT post URL
- `post_intent`: sell/buy enum
- `category`: iphone/ipad/mac/watch/airpods enum
- `model`, `capacity`, `color_*`, `price_twd`: Product details
- `chip`, `ram_gb`, `ssd_gb`, `year`: Mac-specific fields
- `normalized_key`: Standardized product identifier for grouping
- `stats_included`: Whether to include in market statistics
- `overall_confidence`: AI parsing confidence (0-1)

### Normalized Key Format
- **iPhone**: `iphone::{model}::{capacity}` (e.g., `iphone::iPhone 15 Pro::256`)
- **iPad/Watch/AirPods**: `{category}::{model}` (e.g., `ipad::iPad Pro 12.9-inch (6th generation)`)
- **Mac**: `mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}` (e.g., `mac::MacBook Pro 14-inch::M2 Pro::16::512::2023`)

### Performance Optimizations
- Composite indexes on `(category, model, capacity, post_intent, post_time)`
- Index on `normalized_key` for grouping queries
- Materialized view `rolling_14d_stats` for fast statistics (refreshed every 30 min)

## Code Organization

### Web App Structure
```
apps/web/src/
├── app/              # Next.js App Router pages
├── components/       # React components
│   └── home/        # Homepage-specific components
├── lib/             # Utility functions and API clients
│   ├── supabase.ts      # Supabase client singleton
│   ├── listingQueries.ts # Listing data queries
│   └── statsQueries.ts   # Statistics queries
└── types/           # TypeScript type definitions
    ├── index.ts         # Re-exports
    ├── enums.ts         # Enum types
    ├── listings.ts      # Listing-related types
    ├── stats.ts         # Statistics types
    └── api.ts           # API response types
```

### Shared Packages
Each package in `packages/shared/` follows this structure:
- `src/` - TypeScript source files
- `dist/` - Compiled JavaScript output (TypeScript compilation target)
- `package.json` - Contains build script: `tsc -p tsconfig.json`
- Tests use Vitest (run with `vitest run`)

## Development Patterns

### Normalization Workflow
The normalization package provides a multi-stage pipeline:
1. **Catalog matching**: Match product names against known catalog using fuzzy search
2. **Capacity normalization**: Convert various formats (128GB, 256, 512G, 1T) to standard GB values
3. **Color normalization**: Map raw Chinese/English color names → series → family
4. **Key generation**: Create normalized_key for grouping identical products

Example usage:
```typescript
import { normalizeProduct } from "@macshop-radar/normalization";

const result = normalizeProduct({
  title: "iPhone 15 Pro 256G 太空黑",
  categoryHint: "iphone"
});
// result.normalizedKey: "iphone::iPhone 15 Pro::256"
// result.color.family: "black"
```

### Supabase Client Pattern
```typescript
import { getSupabaseClient, hasSupabaseClient } from "@/lib/supabase";

// Check availability before using
if (hasSupabaseClient()) {
  const supabase = getSupabaseClient();
  // Query database
} else {
  // Fall back to mock data or show error
}
```

### Confidence Thresholds
Different thresholds apply based on product type:
- Non-Mac products: 0.7 minimum for `stats_included = true`
- Mac with all specs: 0.7 minimum
- Mac with LLM-inferred specs: 0.8 minimum (higher bar when AI fills missing data)

## Important Notes

### Data Quality
- Only posts with `stats_included = true` are used for market statistics
- Posts with single, unambiguous prices are preferred
- First price mentioned is preserved if multiple prices exist
- Duplicate posts (same `post_url`) are skipped automatically

### Supabase Local Development
- Local Supabase runs on port 54321 (API), 54322 (PostgreSQL), 54323 (Studio)
- Access Studio at http://localhost:54323
- Environment variables needed: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- See `.env.example` for required environment variables

### Edge Functions (Future)
- Planned: `scrape-ptt` (data collection), `calculate-stats` (statistics computation)
- Will integrate `@macshop-radar/ptt` and `@macshop-radar/normalization` packages
- Deno runtime, deployed via `supabase functions deploy`

### Legacy Python Scripts
Scripts in `scripts/` are legacy data processing tools. New code should use TypeScript packages in `packages/shared/`. Python scripts remain for reference and batch data imports.

## API Endpoints (Planned)

When implementing API routes in `apps/web/src/app/api/`:
- `/api/latest` - Latest listings with filtering
- `/api/stats` - Market statistics by normalized_key
- `/api/trend` - Price trend data over time
- `/api/models` - Available product models

All should return JSON, support CORS, implement 10-minute caching, and handle errors gracefully.
- 我現在使用supabase遠端沒有使用本地的 supabase相關api都存在.env.local