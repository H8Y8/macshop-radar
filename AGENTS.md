# Repository Guidelines

## Project Structure & Module Organization
The shipping app lives in `apps/web/` (Next.js + TypeScript). Feature domains such as `listings/`, `stats/`, and `filters/` belong under `apps/web/src/`. Shared utilities go in `packages/shared/`, and database logic resides in `supabase/functions/` and `supabase/migrations/`. Planning artifacts and requirement IDs are maintained in `.kiro/specs/macshop-radar/`; cite these IDs in commit notes and PR checklists. Department agent briefs stay under `.claude/agents/` using the `department/role.md` naming pattern, updating `README.md` when briefs change. Product wireframes live in `mac_shop_radar_wireframes（首頁_型號詳情）.jsx`; mirror its information hierarchy when designing UI components.

## Build, Test, and Development Commands
Use `pnpm install` to sync dependencies. Start the Next.js app with `pnpm dev --filter web` after providing Supabase credentials in `.env.local`. `supabase start` launches the local database stack, while `pnpm run db:reset` replays migrations. Run `pnpm lint` for ESLint (`next/core-web-vitals`) and `pnpm test` for unit suites.

## Coding Style & Naming Conventions
Code uses TypeScript/TSX with 2-space indentation and Prettier defaults. Components are PascalCase, hooks use camelCase prefixed by `use`, and domain types in `apps/web/src/types/` end with `Dto` or `Schema`. SQL identifiers remain snake_case, and migrations follow `YYYYMMDDHHMM__description.sql`. Document new env vars in `.env.example`.

## Testing Guidelines
Unit specs live beside their sources as `*.test.ts` or `*.spec.ts`, focusing on parsing, normalization, and rate limiting. Integration suites use Vitest under `tests/integration/` with Supabase containers, and Playwright E2E flows reside in `tests/e2e/` covering the 72h feed, filters, and trend charts. Aim for ≥80% coverage on parsing/stat modules, and run `pnpm test -- --coverage` before merging. Record manual edge-function or cron checks in PR notes.

## Commit & Pull Request Guidelines
Follow Conventional Commits, e.g., `feat(listings): add normalized key generator`. Squash fixups locally. PRs must reference the relevant `.kiro/specs/macshop-radar/tasks.md` item, list touched surfaces (frontend, Edge Functions, SQL), and include screenshots or API samples for user-facing changes. Call out new migrations, env vars, Supabase CLI steps, and rollback plans so reviewers can reproduce the change.
