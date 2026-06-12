# TRADEBRIDGE — Phase 1A Build Specification

## 1. Overview

TRADEBRIDGE is a webhook trade-execution bridge. In Phase 1A we build the minimum viable local stack: a web dashboard for managing strategies, a webhook endpoint that ingests TradingView-style alerts, and a Node.js execution service that processes alerts against a paper (mock) broker. No real money, no real broker APIs, no OAuth, no billing.

## 2. Architecture

```
┌─────────────┐     webhook        ┌──────────────────┐     queue      ┌─────────────────────┐
│  TradingView │ ────────────────> │  Next.js API     │ ────────────> │  Execution Service  │
│   alert      │   JSON + secret   │  /api/webhook    │   (Redis/DB)  │  (Node/TypeScript)  │
└─────────────┘                   └──────────────────┘               └─────────────────────┘
                                           │                                      │
                                           │                                      │
                                           ▼                                      ▼
                                  ┌──────────────────┐                   ┌─────────────────┐
                                  │  PostgreSQL DB   │                   │  Paper Broker   │
                                  │  strategies,     │                   │  (mock fills)   │
                                  │  positions,      │                   │                 │
                                  │  queue, events   │                   │                 │
                                  └──────────────────┘                   └─────────────────┘
                                           ▲
                                           │
                                  ┌──────────────────┐
                                  │  Next.js Dashboard│
                                  │  (shadcn/ui)      │
                                  └──────────────────┘
```

## 3. Tech Stack

- **Dashboard / Webhook API**: Next.js 14 (App Router), TypeScript strict, Tailwind CSS, shadcn/ui
- **Execution Service**: Node.js, TypeScript strict, runs independently
- **Database**: PostgreSQL (use `pg` or Prisma ORM)
- **Queue**: PostgreSQL-backed queue for Phase 1A (single table with `pending`/`processing`/`filled`/`rejected`/`failed` states). No external message broker required.
- **Testing**: Jest + React Testing Library for dashboard components; Jest for service logic.
- **Package management**: pnpm workspace monorepo.

## 4. Directory Structure

```
C:\dev\echo-builds\tradebridge\
├── package.json                  # pnpm workspace root
├── pnpm-workspace.yaml           # apps: web, executor
├── turbo.json                    # optional task orchestration
├── SPEC.md                       # this file
├── apps/
│   ├── web/                      # Next.js 14 dashboard + webhook API
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── layout.tsx
│   │   │   │   ├── page.tsx              # dashboard shell
│   │   │   │   └── api/webhook/route.ts  # webhook ingestion endpoint
│   │   │   ├── components/
│   │   │   │   ├── StrategyList.tsx
│   │   │   │   ├── StrategyToggle.tsx
│   │   │   │   ├── WebhookCard.tsx
│   │   │   │   └── PositionsTable.tsx
│   │   │   ├── lib/
│   │   │   │   ├── db.ts
│   │   │   │   ├── strategies.ts
│   │   │   │   └── webhookAuth.ts
│   │   │   └── types/
│   │   │       └── index.ts
│   │   ├── tests/
│   │   │   ├── webhook.test.ts
│   │   │   └── idempotency.test.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── tailwind.config.ts
│   │   └── next.config.js
│   └── executor/                 # Node.js execution service
│       ├── src/
│       │   ├── index.ts          # service entry / polling loop
│       │   ├── queue.ts          # queue consumer
│       │   ├── risk.ts           # risk checks
│       │   ├── paperBroker.ts    # mock broker implementation
│       │   ├── db.ts             # DB connection
│       │   └── types/
│       │       └── index.ts
│       ├── tests/
│       │   ├── risk.test.ts
│       │   └── paperBroker.test.ts
│       ├── package.json
│       └── tsconfig.json
└── packages/
    └── shared/                   # shared types & utilities
        ├── src/
        │   ├── types.ts
        │   └── idempotency.ts
        ├── package.json
        └── tsconfig.json
```

## 5. Data Model

### `strategies`
- `id` UUID PK
- `name` string
- `symbol` string (e.g., `AAPL`, `BTCUSD`)
- `active` boolean (default true)
- `webhook_secret` string (random 32-byte hex, generated on creation)
- `max_position_size` decimal
- `daily_loss_limit` decimal
- `kill_switch` boolean (default false)
- `created_at`, `updated_at`

### `webhook_queue`
- `id` UUID PK
- `strategy_id` UUID FK
- `alert_payload` JSONB
- `status` enum: `pending`, `processing`, `filled`, `rejected`, `failed` (`filled` = broker fill succeeded, `rejected` = blocked by a pre-trade risk check, `failed` = system/broker error)
- `idempotency_key` string unique (derived from `strategy_id` + `alert_payload.ticker` + `alert_payload.time` + `alert_payload.strategy_id`)
- `processed_at` timestamp nullable
- `error_message` text nullable
- `created_at`

### `positions`
- `id` UUID PK
- `strategy_id` UUID FK
- `symbol` string
- `quantity` decimal (positive long, negative short)
- `avg_entry_price` decimal
- `realized_pnl` decimal (default 0)
- `created_at`, `updated_at`

### `trades`
- `id` UUID PK
- `strategy_id` UUID FK
- `position_id` UUID FK nullable
- `symbol` string
- `side` enum: `buy`, `sell`
- `quantity` decimal
- `price` decimal
- `realized_pnl` decimal nullable
- `created_at`

## 6. Webhook Ingestion (`POST /api/webhook`)

### Request Body (TradingView-style JSON)
```json
{
  "ticker": "AAPL",
  "strategy_id": "my-strategy-name",
  "action": "buy",
  "quantity": 10,
  "price": 150.0,
  "time": "2026-06-12T12:00:00Z"
}
```

### Validation
1. Strategy exists and `active` is true.
2. Per-strategy secret matches header `X-Webhook-Secret`.
3. Required fields present: `ticker`, `action`, `quantity`, `time`.
4. `action` is `buy` or `sell`.
5. `quantity` > 0.

### Behavior
- Compute idempotency key: `sha256(strategy_id + ticker + time + strategy.webhook_secret)` or similar deterministic hash.
- If a queue record with the same idempotency key already exists (status `processing`, `filled`, or `rejected`), return `200 OK` immediately (no double-fill). The DB `UNIQUE` constraint on `idempotency_key` (§10.2) is the authoritative backstop.
- If pending, return `202 Accepted`.
- If new, insert `pending` record and return `202 Accepted`.

## 7. Execution Service

### Polling Loop
- Poll `webhook_queue` for `pending` rows ordered by `created_at ASC`.
- Mark row `processing`.
- Run risk checks.
- Call paper broker.
- Mark row `filled` (broker fill succeeded), `rejected` (a risk check blocked the order), or `failed` (system/broker error).

### Risk Checks (applied before any order)
1. **Kill switch**: if `strategies.kill_switch` is true, reject with error.
2. **Max position size**: after proposed trade, absolute `positions.quantity` must not exceed `strategies.max_position_size`.
3. **Daily loss limit**: if `positions.realized_pnl` for the strategy today is below `-daily_loss_limit`, reject.

### Paper Broker
- Simulates immediate fill at the price provided in the alert.
- Updates `positions`:
  - If no position exists, create one with `quantity` and `avg_entry_price`.
  - If position exists and same side, add quantity and recalc average price.
  - If opposite side, reduce position. If fully closed, compute realized P&L and delete/zero position. If oversold, flip side.
- Records trade in `trades` table.
- Never calls external APIs.

## 8. Dashboard Shell

### `/` (Dashboard)
- Header: TRADEBRIDGE + Phase 1A indicator.
- Strategy list table: name, symbol, active toggle, webhook URL, regenerate secret button, kill switch toggle, edit limits.
- Webhook URL format: `https://<host>/api/webhook?strategy_id=<id>`.
- Paper positions & P&L table: symbol, quantity, avg entry, realized P&L.

### Strategy On/Off Toggle
- Sets `strategies.active` true/false.
- When inactive, webhook returns `400` with clear error.

### Webhook Secret Generator
- Button to regenerate `webhook_secret` for a strategy.
- Show secret once after generation (like GitHub personal access token).

## 9. Tests

### Webhook Tests (`apps/web/tests/webhook.test.ts`)
- Valid alert returns 202 and creates queue row.
- Missing/invalid secret returns 401.
- Inactive strategy returns 400.
- Malformed payload returns 422.

### Idempotency Tests (`apps/web/tests/idempotency.test.ts`)
- Same alert sent twice creates only one queue row and only one trade after execution.
- Same alert sent while first is processing returns 200 and still results in one fill.

### Risk Tests (`apps/executor/tests/risk.test.ts`)
- Kill switch rejects.
- Exceeding max position size rejects.
- Breaching daily loss limit rejects.
- Valid trade passes.

### Paper Broker Tests (`apps/executor/tests/paperBroker.test.ts`)
- Buy creates position.
- Sell reduces position.
- Sell flips position when quantity exceeds current position.
- Realized P&L calculated correctly.

## 10. Non-Negotiable Implementation Requirements

The following requirements are hard constraints for Claude Code and must be implemented exactly as specified.

### 10.1 Queue Processing with Row-Level Locking

The executor's polling query MUST use `SELECT ... FOR UPDATE SKIP LOCKED` against the `webhook_queue` table. The executor MUST perform explicit status transitions for every alert:

```
pending -> processing -> filled      (broker fill succeeded)
                     -> rejected   (a pre-trade risk check blocked the order)
                     -> failed     (system / broker error)
```

`rejected` and `failed` are deliberately distinct: `rejected` is a risk-check block (the system worked as designed and refused the order), while `failed` is an unexpected system or broker error.

No alert may ever be processed by two executor cycles. The `processing` status must be set inside the same transaction that locks the row, and exactly one terminal status (`filled`, `rejected`, or `failed`) must be committed only after the broker call and risk checks complete.

### 10.2 Database-Enforced Idempotency

The `idempotency_key` column in the `webhook_queue` table MUST have a `UNIQUE` constraint at the database level. The webhook handler must catch the resulting unique-violation error (e.g., Postgres error code `23505`) and return HTTP `200 OK` with no side effects. App-level duplicate checks alone are insufficient; the database is the source of truth for idempotency.

### 10.3 Timing-Safe Secret Validation

Webhook secret validation MUST use `crypto.timingSafeEqual` from Node.js. Before comparing, hash both the incoming `X-Webhook-Secret` header value and the stored `webhook_secret` with SHA-256. Compare the two SHA-256 digests as `Buffer` objects with `crypto.timingSafeEqual`. This guarantees equal-length buffers and prevents length-mismatch errors. Never use `===`, `==`, or any string equality operator for secret comparison.

## 11. Implementation Phases (for Claude Code)

1. **Scaffold**: pnpm workspace, Next.js 14 app with shadcn/ui, executor Node/TS service, shared package, PostgreSQL schema migrations.
2. **Webhook Ingestion**: implement `/api/webhook`, validation, idempotency key generation, queue writes. Add webhook and idempotency tests.
3. **Paper Broker + Execution Service**: implement queue consumer, risk checks, mock broker, position tracking. Add risk and broker tests.
4. **Dashboard**: strategy list, toggles, webhook URL + secret generator, positions/P&L table.
5. **Integration**: run all tests, verify end-to-end flow, document manual run steps.

## 12. Out of Scope / Hard Stop

The following must NOT be built in Phase 1A:
- Real broker integrations (Alpaca, Tradovate, IBKR, etc.).
- OAuth or broker credential storage.
- Live order placement of any kind.
- Payment, billing, subscriptions, or user plans.
- Authentication/users beyond the per-strategy webhook secret.
- Deployment, CI/CD, or production configuration.
- Real-time WebSocket price feeds.

## 13. Manual Run Instructions (to verify)

1. Start PostgreSQL locally and create database `tradebridge`.
2. Run migrations from `apps/web` (or a `packages/db` package if created).
3. In `apps/web`, run `pnpm dev`.
4. In `apps/executor`, run `pnpm dev` or `pnpm start`.
5. Create a strategy in the dashboard.
6. Send a test webhook using curl with the generated secret.
7. Observe queue row, trade, and position update.
8. Run `pnpm test` in both apps.

## 14. Error Handling

- If Claude Code errors or stalls during implementation, stop immediately, capture the full error output, and report it to Bill. Do not workaround or improvise.
- All service errors must be logged but never expose stack traces or secrets in HTTP responses.

## 15. Execution Safety — Real-Broker Prerequisite

Execution must be **exactly-once** even across process crashes: an accepted alert must
result in exactly one fill, never zero, never two.

### Why Phase 1A (paper broker) is already safe

The Phase 1A executor processes each alert in a **single database transaction** (see §10.1):
it sets `status = 'processing'`, runs the paper broker (`fillOrder`), and writes the terminal
`status` — all in one transaction, committed atomically. The paper broker writes the trade and
position **in that same transaction**, so the fill and the status change are inseparable:

- If the transaction commits, the row is `filled` (or `rejected`) and the fill is recorded.
- If the process crashes or the transaction is interrupted at any point, the `processing` write
  **and** the fill both roll back, and the row reverts to its last committed state, `pending`,
  for a clean re-claim.

Consequently a committed `processing` row cannot occur, no fill can be "orphaned," and no
recovery sweep is needed. **Do not add a stale-`processing` recovery sweep to the paper-broker
design** — it would be dead code (it can never match a row).

### Why a real broker breaks this — and what is mandatory before adding one

A real broker is an **external network call** that **cannot** live inside the database
transaction. That breaks the atomicity above. With the single-transaction model, this sequence
is possible:

1. The executor calls the broker; the broker **accepts and places a real order**.
2. The process crashes **before** `COMMIT`.
3. The transaction rolls back → the row reverts to `pending`.
4. Another executor cycle re-claims the row and **places a second real order** — a double-fill
   of real money.

Therefore, **before integrating any real broker (Alpaca, Tradovate, IBKR, etc.; see §12), the
executor MUST first be refactored to a two-phase, fenced model:**

1. **Claim transaction:** `SELECT … FOR UPDATE SKIP LOCKED`, set `status = 'processing'`,
   `COMMIT`. (`processing` becomes a real, observable, recoverable state; §10.1's
   no-double-claim guarantee still holds because only `pending` rows are claimable.)
2. **Fill transaction (separate):** run risk checks and call the broker, then commit the
   terminal status **guarded by a fencing token**:
   `UPDATE webhook_queue SET status = 'filled' WHERE id = $1 AND status = 'processing' AND recovery_count = $claimed`.
   If 0 rows match (a recovery sweep already re-queued the row and another worker took it), the
   fill transaction MUST roll back rather than commit a duplicate.
3. **Stale-`processing` recovery sweep:** rows in `processing` past a configurable timeout
   (`PROCESSING_TIMEOUT_MS`, default 5 min) are reset to `pending` with `recovery_count`
   incremented; after a small cap (e.g. 3) the row is marked `failed` with a clear
   `error_message` instead of re-queued. A migration adds the `recovery_count` column.

In this model a stale `processing` row provably has **no committed fill** (the fill lives in a
later, separate transaction that rolled back), so re-queueing cannot double-fill. This two-phase
+ fencing refactor is a **hard prerequisite** for real-broker work and must not be skipped.
