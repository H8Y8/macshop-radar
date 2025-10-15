# Repository Guidelines

## Project Structure & Module Organization
- `.claude/agents/` contains department-focused agent briefs; keep filenames `department/role.md`; update `README.md` when adding or retiring briefs.
- `.kiro/specs/macshop-radar/` (design, requirements, tasks) is the planning source of truth; cite the requirement IDs in implementation notes and PRs.
- Product UI references live in `mac_shop_radar_wireframes（首頁_型號詳情）.jsx`, a low-fidelity React wireframe for the home feed and model detail screens—mirror its information hierarchy before building hi-fi components.
- The shipping app belongs under `apps/web/` (Next.js + TypeScript) with domain folders such as `listings/`, `stats/`, and `filters/`. Supabase Edge Functions and migrations reside in `supabase/functions/` and `supabase/migrations/`, while shared utilities should be promoted into `packages/shared/`.

## Build, Test, and Development Commands
- `pnpm install` — install dependencies and respect the lockfile after scaffolding.
- `pnpm dev --filter web` — run the Next.js app; requires Supabase env vars in `.env.local`.
- `supabase start` — launch the local Postgres, auth, and storage stack for integration work.
- `pnpm lint` and `pnpm test` — run ESLint and unit tests; both must pass before committing.
- `pnpm run db:reset` (wire to `supabase db reset`) — rebuild schema whenever migrations change.

## Coding Style & Naming Conventions
- TypeScript/TSX with 2-space indentation, Prettier defaults, and ESLint `next/core-web-vitals`. Components use PascalCase, hooks camelCase prefixed with `use`.
- Domain types live in `apps/web/src/types/` and use suffixes like `Dto` or `Schema`; SQL identifiers remain snake_case and migrations follow `YYYYMMDDHHMM__description.sql`.
- Environment variables are uppercase snake case documented in `.env.example`. Agent briefs stay lowercase with hyphenated filenames and cross-links updated after edits.

## Testing Guidelines
- Unit specs live beside source as `*.test.ts` or `*.spec.ts`, focusing on parsing, normalization, and rate-limiter logic.
- Integration suites (Vitest + Supabase containers) go in `tests/integration/` with Gemini calls stubbed; E2E flows (Playwright) live in `tests/e2e/` and must cover the 72h feed, filters, and trend charts.
- Run `pnpm test -- --coverage` before merging, target ≥80% on parsing/stat modules, and document any manual cron or Edge Function checks in the PR.

## Commit & Pull Request Guidelines
- Use Conventional Commits (e.g. `feat(listings): add normalized key generator`) and squash fixups locally.
- PRs reference the relevant `.kiro/specs/macshop-radar/tasks.md` item, list touched surfaces (frontend, Edge Functions, SQL), and include screenshots or sample API payloads for user-facing changes.
- Call out new migrations, env vars, Supabase CLI steps, and rollback plans so reviewers can reproduce the change.
