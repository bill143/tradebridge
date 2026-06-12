/**
 * Integration-test helpers for the executor (SPEC §9). Talk to the live local
 * Postgres (DATABASE_URL loaded by tests/setupEnv.cjs). Deleting a strategy
 * cascades to its webhook_queue / positions / trades rows.
 */
import { randomBytes } from "node:crypto";
import type { AlertPayload, Position } from "@tradebridge/shared";
import { getPool } from "../src/db";

export interface NewStrategyOptions {
  active?: boolean;
  killSwitch?: boolean;
  maxPositionSize?: number;
  dailyLossLimit?: number;
  symbol?: string;
}

export async function createStrategy(opts: NewStrategyOptions = {}): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO strategies
       (name, symbol, active, webhook_secret, max_position_size, daily_loss_limit, kill_switch)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      "exec-test",
      opts.symbol ?? "AAPL",
      opts.active ?? true,
      randomBytes(16).toString("hex"),
      opts.maxPositionSize ?? 1000,
      opts.dailyLossLimit ?? 100000,
      opts.killSwitch ?? false,
    ],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("createStrategy: INSERT returned no id");
  return id;
}

export async function deleteStrategy(id: string): Promise<void> {
  await getPool().query("DELETE FROM strategies WHERE id = $1", [id]);
}

/** Insert a pending webhook_queue row with a unique idempotency_key. */
export async function enqueuePending(strategyId: string, alert: AlertPayload): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO webhook_queue (strategy_id, alert_payload, status, idempotency_key)
     VALUES ($1, $2, 'pending', $3)
     RETURNING id`,
    [strategyId, alert, randomBytes(32).toString("hex")],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("enqueuePending: INSERT returned no id");
  return id;
}

export async function getQueueStatus(id: string): Promise<string | null> {
  const { rows } = await getPool().query<{ status: string }>(
    "SELECT status FROM webhook_queue WHERE id = $1",
    [id],
  );
  return rows[0]?.status ?? null;
}

export async function getPosition(strategyId: string, symbol: string): Promise<Position | null> {
  const { rows } = await getPool().query<Position>(
    "SELECT * FROM positions WHERE strategy_id = $1 AND symbol = $2",
    [strategyId, symbol],
  );
  return rows[0] ?? null;
}

export async function countTrades(strategyId: string): Promise<number> {
  const { rows } = await getPool().query<{ n: number }>(
    "SELECT count(*)::int AS n FROM trades WHERE strategy_id = $1",
    [strategyId],
  );
  return rows[0]?.n ?? 0;
}

export const alert = (over: Partial<AlertPayload> = {}): AlertPayload => ({
  ticker: "AAPL",
  action: "buy",
  quantity: 10,
  price: 100,
  time: new Date().toISOString(),
  ...over,
});
