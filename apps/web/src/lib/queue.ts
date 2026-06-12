import type { AlertPayload } from "@tradebridge/shared";
import { getPool } from "@/lib/db";

export type EnqueueResult = "inserted" | "duplicate";

/**
 * Insert a pending alert into webhook_queue (SPEC §6, §10.2).
 *
 * Idempotency is enforced by the DB: the UNIQUE constraint on idempotency_key is
 * the source of truth. We attempt the insert and translate a unique-violation
 * (SQLSTATE 23505) into "duplicate" instead of failing — no app-level pre-check,
 * which would be racy. Any other error propagates.
 */
export async function enqueueAlert(
  strategyId: string,
  alert: AlertPayload,
  idempotencyKey: string,
): Promise<EnqueueResult> {
  try {
    await getPool().query(
      `INSERT INTO webhook_queue (strategy_id, alert_payload, status, idempotency_key)
       VALUES ($1, $2, 'pending', $3)`,
      [strategyId, alert, idempotencyKey],
    );
    return "inserted";
  } catch (err) {
    if (err && typeof err === "object" && (err as { code?: string }).code === "23505") {
      return "duplicate";
    }
    throw err;
  }
}
