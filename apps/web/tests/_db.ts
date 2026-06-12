/**
 * Integration-test helpers (SPEC §9). These talk to the live local Postgres
 * (DATABASE_URL loaded by tests/setupEnv.cjs). Each test creates its own
 * strategy row and removes it in afterAll; deleting a strategy cascades to its
 * webhook_queue rows, so no cross-test leakage.
 */
import { randomBytes } from "node:crypto";
import type { AlertPayload, WebhookQueueStatus } from "@tradebridge/shared";
import { getPool } from "@/lib/db";

export interface TestStrategy {
  id: string;
  secret: string;
}

export async function createStrategy(opts: { active?: boolean } = {}): Promise<TestStrategy> {
  const active = opts.active ?? true;
  const secret = randomBytes(16).toString("hex");
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO strategies
       (name, symbol, active, webhook_secret, max_position_size, daily_loss_limit)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    ["test-strategy", "AAPL", active, secret, 1000, 1000],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("createStrategy: INSERT returned no id");
  return { id, secret };
}

export async function deleteStrategy(id: string): Promise<void> {
  await getPool().query("DELETE FROM strategies WHERE id = $1", [id]);
}

export async function countQueueRows(strategyId: string): Promise<number> {
  const { rows } = await getPool().query<{ n: number }>(
    "SELECT count(*)::int AS n FROM webhook_queue WHERE strategy_id = $1",
    [strategyId],
  );
  return rows[0]?.n ?? 0;
}

export async function latestQueuePayload(strategyId: string): Promise<Record<string, unknown> | null> {
  const { rows } = await getPool().query<{ alert_payload: Record<string, unknown> }>(
    "SELECT alert_payload FROM webhook_queue WHERE strategy_id = $1 ORDER BY created_at DESC LIMIT 1",
    [strategyId],
  );
  return rows[0]?.alert_payload ?? null;
}

export async function setQueueStatus(strategyId: string, status: WebhookQueueStatus): Promise<void> {
  await getPool().query("UPDATE webhook_queue SET status = $2 WHERE strategy_id = $1", [
    strategyId,
    status,
  ]);
}

/** A valid TradingView-style alert with a unique timestamp (avoids stale-row idempotency clashes). */
export function validAlert(overrides: Partial<AlertPayload> = {}): AlertPayload {
  return {
    ticker: "AAPL",
    action: "buy",
    quantity: 10,
    price: 150,
    time: new Date().toISOString(),
    ...overrides,
  };
}

/** Build a POST /api/webhook Request. Omit `secret` to send no X-Webhook-Secret header. */
export function webhookRequest(strategyId: string, secret: string | undefined, body: unknown): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret !== undefined) headers["x-webhook-secret"] = secret;
  return new Request(`http://localhost/api/webhook?strategy_id=${encodeURIComponent(strategyId)}`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
