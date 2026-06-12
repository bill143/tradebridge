-- TRADEBRIDGE Phase 1A — initial schema
-- Mirrors SPEC.md §5 (Data Model) and the non-negotiable constraints in §10.

-- gen_random_uuid() lives in pgcrypto on older servers; it is built-in on PG13+.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Enums ─────────────────────────────────────────────────────────────────────
-- Queue status lifecycle (SPEC §5, §10.1): pending -> processing -> one terminal
-- state. The three terminal states are distinct on purpose:
--   filled   = paper broker filled the order
--   rejected = a pre-trade risk check blocked the order (SPEC §7) — by design
--   failed   = an unexpected system / broker error while processing
DO $$ BEGIN
  CREATE TYPE webhook_queue_status AS ENUM ('pending', 'processing', 'filled', 'rejected', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE trade_side AS ENUM ('buy', 'sell');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── strategies ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS strategies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  symbol            TEXT NOT NULL,
  active            BOOLEAN NOT NULL DEFAULT TRUE,
  webhook_secret    TEXT NOT NULL,
  max_position_size NUMERIC NOT NULL DEFAULT 0,
  daily_loss_limit  NUMERIC NOT NULL DEFAULT 0,
  kill_switch       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── webhook_queue ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS webhook_queue (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id     UUID NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  alert_payload   JSONB NOT NULL,
  status          webhook_queue_status NOT NULL DEFAULT 'pending',
  -- SPEC §10.2: database is the source of truth for idempotency.
  idempotency_key TEXT NOT NULL UNIQUE,
  processed_at    TIMESTAMPTZ,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supports the executor's "oldest pending first" polling query (SPEC §7).
CREATE INDEX IF NOT EXISTS idx_webhook_queue_status_created
  ON webhook_queue (status, created_at);

-- ── positions ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS positions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id     UUID NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  symbol          TEXT NOT NULL,
  quantity        NUMERIC NOT NULL DEFAULT 0,
  avg_entry_price NUMERIC NOT NULL DEFAULT 0,
  realized_pnl    NUMERIC NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_positions_strategy ON positions (strategy_id);

-- ── trades ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trades (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id  UUID NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  position_id  UUID REFERENCES positions(id) ON DELETE SET NULL,
  symbol       TEXT NOT NULL,
  side         trade_side NOT NULL,
  quantity     NUMERIC NOT NULL,
  price        NUMERIC NOT NULL,
  realized_pnl NUMERIC,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trades_strategy_created ON trades (strategy_id, created_at);
