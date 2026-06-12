# TRADEBRIDGE

Webhook trade-execution bridge — **Phase 1A** (local, paper trading only). A
TradingView-style alert hits a webhook, is queued idempotently, and an execution
service runs risk checks and simulates fills against a mock broker. No real money,
no real broker APIs. See [SPEC.md](./SPEC.md) for the full specification.

## Workspace layout

```
apps/web        Next.js 14 dashboard + webhook API (TypeScript strict, Tailwind, shadcn/ui)
apps/executor   Node.js/TypeScript execution service (polling consumer + paper broker)
packages/shared Shared domain types + idempotency/secret primitives
packages/db     PostgreSQL migrations + a forward-only migration runner
```

## Prerequisites

- Node.js ≥ 18 (developed against v25)
- pnpm 10.x
- PostgreSQL 16 (local)

> **Port note:** if Docker (or anything else) already owns `5432`/`3000`, run
> PostgreSQL on `5433` and the web app on an alternate port (see below). Set the
> port in `DATABASE_URL`.

## Setup

```bash
pnpm install
cp .env.example .env     # then edit DATABASE_URL (host/port/password/db)
```

`.env` (git-ignored) only needs:

```
DATABASE_URL=postgresql://postgres:<password>@localhost:5433/tradebridge
EXECUTOR_POLL_INTERVAL_MS=1000
```

The web app, executor, and migration runner all load this root `.env`
automatically (via Node's built-in `process.loadEnvFile`) — nothing needs to be
set in the shell. Variables already present in the environment are never
overridden, so CI/production values still win.

## Database

1. Create the database (any client; `psql` is **not** required):
   ```sql
   CREATE DATABASE tradebridge;
   ```
2. Apply migrations (Node-based runner, tracks applied files in `schema_migrations`):
   ```bash
   pnpm db:migrate
   ```

## Manual end-to-end run (SPEC §13)

1. Ensure PostgreSQL is running and `pnpm db:migrate` has been applied.
2. Start the dashboard + webhook API:
   ```bash
   pnpm --filter @tradebridge/web dev            # http://localhost:3000
   # if 3000 is taken:
   pnpm --filter @tradebridge/web dev -- -p 3010
   ```
3. Start the execution service (polls for pending alerts every `EXECUTOR_POLL_INTERVAL_MS`):
   ```bash
   pnpm --filter @tradebridge/executor dev
   ```
4. In the dashboard, **Add strategy** (name, symbol, max position, daily loss).
5. Click **Regenerate secret** on the new row — the webhook secret is shown
   **once**; copy it.
6. Send a TradingView-style alert (use your strategy id + revealed secret):
   ```bash
   curl -i -X POST "http://localhost:3000/api/webhook?strategy_id=<STRATEGY_ID>" \
     -H "content-type: application/json" \
     -H "x-webhook-secret: <REVEALED_SECRET>" \
     -d '{"ticker":"AAPL","action":"buy","quantity":10,"price":150,"time":"2026-06-12T12:00:00Z"}'
   ```
   | Response | Meaning |
   |----------|---------|
   | `202` | accepted, queued |
   | `200` | duplicate (idempotent — same alert already seen) |
   | `401` | missing/invalid `X-Webhook-Secret` |
   | `400` | strategy inactive (or missing `strategy_id`) |
   | `422` | malformed payload |
7. The executor logs `processed 1 alert(s)`. Refresh the dashboard — the queue row
   becomes `filled`, and the **position & P&L** table shows the new position.
8. Run the tests:
   ```bash
   pnpm test
   ```

## Status lifecycle

```
pending → processing → filled     (broker filled)
                     → rejected    (a pre-trade risk check blocked it)
                     → failed      (unexpected system/broker error)
```

## Verify

```bash
pnpm typecheck   # tsc --noEmit across all 4 packages
pnpm test        # jest — web (13) + executor (19) tests against the live DB
pnpm lint
pnpm build       # next build (web) + tsc build (executor)
```

> Integration tests talk to the live database in `DATABASE_URL`; each test creates
> and cleans up its own rows. The executor's `pollOnce` drains the queue globally,
> so running the web and executor suites in parallel against one DB can cross-fill
> rows — assertions are per-strategy, so this is benign, but a dedicated test DB
> fully isolates them.

## Build status

Phases 1–4 (SPEC §11) are complete and the end-to-end flow (dashboard create →
webhook POST → executor fill → dashboard position) is verified:

- **1 · Scaffold** — pnpm/turbo monorepo, schema, migration runner.
- **2 · Webhook ingestion** — `POST /api/webhook`, timing-safe secret check,
  validation, DB-enforced idempotent enqueue.
- **3 · Paper broker + executor** — `FOR UPDATE SKIP LOCKED` consumer, risk checks,
  mock fills with position tracking. Migration `0002` adds `UNIQUE(strategy_id,
  symbol)` + broker `ON CONFLICT` upsert.
- **4 · Dashboard** — strategy list/CRUD, active + kill-switch toggles, editable
  limits, webhook URL, regenerate-secret (shown once), positions/P&L.

## Out of scope (Phase 1A)

Real broker integrations, OAuth/credential storage, live orders, billing, auth
beyond the per-strategy webhook secret, deployment/CI, and real-time price feeds.
