# TRADEBRIDGE

Webhook trade-execution bridge — **Phase 1A** (local, paper trading only). See [SPEC.md](./SPEC.md) for the full specification.

## Workspace layout

```
apps/web        Next.js 14 dashboard + webhook API (TypeScript strict, Tailwind, shadcn/ui)
apps/executor   Node.js/TypeScript execution service (polling loop, paper broker)
packages/shared Shared domain types + idempotency/secret primitives
packages/db     PostgreSQL migrations + a forward-only migration runner
```

## Prerequisites

- Node.js ≥ 18 (developed against v25)
- pnpm 10.x
- PostgreSQL (local)

## Setup

```bash
pnpm install
cp .env.example .env   # then edit DATABASE_URL
```

## Database

1. Create the database:
   ```bash
   createdb tradebridge      # or: psql -c "CREATE DATABASE tradebridge;"
   ```
2. Apply migrations:
   ```bash
   pnpm --filter @tradebridge/db migrate
   ```

## Run

```bash
pnpm --filter @tradebridge/web dev        # dashboard + webhook API on :3000
pnpm --filter @tradebridge/executor dev   # execution service (idles until Phase 3)
```

## Verify

```bash
pnpm typecheck   # tsc --noEmit across all packages
pnpm test        # jest (placeholder suites until Phases 2–3)
pnpm lint
```

## Build status

Phase 1A **Scaffold** is complete: structure, configs, migrations, and typed
stubs are in place. Business logic (webhook ingestion, queue consumer, risk
checks, paper broker, dashboard wiring) lands in Phases 2–4 per the spec.
