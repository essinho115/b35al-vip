# B35AL VIP ANALYTICS — Double VIP Betou

A real-time analytics panel that ingests the DoubleFamble "Double" wheel SSE feed and tracks how often the white (the zero) appears, plus color/time distributions. It includes a statistical history layer (KPIs, distributions, B0–B35 modules) AND a green-signal "cérebro" prediction engine (`brainInfluence`, market modes, green signals) served from `/status` and `/brain`.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- API contract (source of truth): `lib/api-spec/openapi.yaml` (VIP routes under `/b35al-vip/*`)
- DB schema: `lib/db/src/schema/spins.ts`
- SSE collector service: `artifacts/api-server/src/lib/vip-collector.ts`
- Stats engine: `artifacts/api-server/src/lib/vip-stats.ts`
- VIP routes: `artifacts/api-server/src/routes/b35al-vip.ts`
- Frontend (single-page dashboard): `artifacts/b35al-vip/src/pages/home.tsx`, theme in `artifacts/b35al-vip/src/index.css`

## Architecture decisions

- Source stream is DoubleFamble SSE at `https://doublefamble.sortehub.online/api/stream`; the first event is a `snapshot` with `{total, recent:[...]}`, followed by incremental events.
- Color is always derived from the number (0=white, 1-7=red, 8-14=black), never trusted from the source payload.
- Dedup is race-safe via unique indexes on `game_id` and `signal_id` + `onConflictDoNothing`; records lacking both fall back to a number+createdAt read check.
- Collector is an in-memory singleton with AbortController and exponential-backoff auto-reconnect; connection state is process-local (not persisted).
- Stats gaps count spins strictly *between* whites (`delta - 1`), consistent with `currentAbsence` (non-white spins since the last white).

## Product

Single-page live analytics terminal: connection controls for the SSE collector, white-focused KPIs (overall white %, current absence, average gap, max absence), a live recent-results strip, frequency windows (24h/7d/30d, last 100/300), hour- and minute-of-day distributions, day-block quadrants, a semaphore status, B0–B35 statistical modules, and data controls (import/export JSON, clear, source-stream debug). It also runs a green-signal "cérebro" prediction engine: `brainInfluence` (market modes, aggressive/conservative modes, confidence, finalScore), `greenAudit`, and `activeGreenSignal`, exposed in `/status` and via the dedicated `/brain` route.

## User preferences

- Prediction/signal content IS allowed and wanted: the green-signal "cérebro" engine (brainInfluence, market modes, green signals) is a first-class feature. (This reverses the earlier "statistics-only" rule as of the user's July 2026 decision.)
- "red"/"black"/"white" refer to wheel number colors; "green"/"green signal" refers to the prediction engine's positive-signal state.
- The app targets the Betou "Double VIP Betou" wheel. The older `/b35-white` (Blaze) routes are a separate, pre-existing concern — do not confuse the two, but prediction logic is no longer forbidden here.

## Gotchas

- Changing `lib/db/src/schema/*` requires `pnpm run typecheck:libs` then `pnpm --filter @workspace/db run push` before the API server typecheck sees the new types.
- After editing `lib/api-spec/openapi.yaml`, re-run `pnpm --filter @workspace/api-spec run codegen` before using the generated hooks/schemas.
- The collector must be connected (`POST /api/b35al-vip/connect`) to ingest data; it does not auto-start on server boot.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
