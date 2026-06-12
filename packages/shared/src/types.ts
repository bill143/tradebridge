/**
 * Canonical domain types shared between the web app and the executor service.
 * These mirror the PostgreSQL schema (see packages/db/migrations).
 */

/**
 * Queue row lifecycle (SPEC §5, §10.1): pending -> processing -> exactly one
 * terminal state. `filled` = broker fill succeeded; `rejected` = a pre-trade
 * risk check blocked the order (by design); `failed` = unexpected system error.
 */
export type WebhookQueueStatus =
  | "pending"
  | "processing"
  | "filled"
  | "rejected"
  | "failed";

export type TradeSide = "buy" | "sell";

/** Raw TradingView-style alert payload posted to POST /api/webhook. */
export interface AlertPayload {
  ticker: string;
  /** Human-readable strategy identifier supplied by TradingView (not the DB UUID). */
  strategy_id?: string;
  action: TradeSide;
  quantity: number;
  price?: number;
  /** ISO-8601 timestamp from the alert; part of the idempotency key. */
  time: string;
}

export interface Strategy {
  id: string;
  name: string;
  symbol: string;
  active: boolean;
  webhook_secret: string;
  max_position_size: number;
  daily_loss_limit: number;
  kill_switch: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebhookQueueRow {
  id: string;
  strategy_id: string;
  alert_payload: AlertPayload;
  status: WebhookQueueStatus;
  idempotency_key: string;
  processed_at: string | null;
  error_message: string | null;
  created_at: string;
}

export interface Position {
  id: string;
  strategy_id: string;
  symbol: string;
  /** Positive = long, negative = short. */
  quantity: number;
  avg_entry_price: number;
  realized_pnl: number;
  created_at: string;
  updated_at: string;
}

export interface Trade {
  id: string;
  strategy_id: string;
  position_id: string | null;
  symbol: string;
  side: TradeSide;
  quantity: number;
  price: number;
  realized_pnl: number | null;
  created_at: string;
}
