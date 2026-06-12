import type { Pool, PoolClient } from "pg";
import type { AlertPayload, Position, Strategy } from "@tradebridge/shared";
import { fillOrder } from "./paperBroker";
import { runRiskChecks } from "./risk";

/** Safety bound on how many alerts a single cycle will drain. */
const MAX_PER_CYCLE = 100;

interface QueueRow {
  id: string;
  strategy_id: string;
  alert_payload: AlertPayload;
}

/**
 * Drain pending alerts (SPEC §7, §10.1). Claims one row at a time with
 * FOR UPDATE SKIP LOCKED so no alert is ever processed by two executor cycles,
 * up to MAX_PER_CYCLE per call. Returns the number of alerts processed.
 */
export async function pollOnce(pool: Pool): Promise<number> {
  let processed = 0;
  while (processed < MAX_PER_CYCLE) {
    const didWork = await claimAndProcess(pool);
    if (!didWork) break;
    processed++;
  }
  return processed;
}

/**
 * Claim the oldest pending alert and run it to a terminal state inside a single
 * transaction that holds the row lock (§10.1). Returns false when no pending row
 * was available. An unexpected error rolls back and marks the row `failed`.
 */
async function claimAndProcess(pool: Pool): Promise<boolean> {
  const client = await pool.connect();
  let claimedId: string | null = null;
  try {
    await client.query("BEGIN");

    const claimed = await client.query<QueueRow>(
      `SELECT id, strategy_id, alert_payload
         FROM webhook_queue
        WHERE status = 'pending'
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1`,
    );
    const row = claimed.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return false;
    }
    claimedId = row.id;

    // §10.1: mark processing inside the same transaction that locked the row.
    await client.query("UPDATE webhook_queue SET status = 'processing' WHERE id = $1", [row.id]);

    const strategyRes = await client.query<Strategy>("SELECT * FROM strategies WHERE id = $1", [
      row.strategy_id,
    ]);
    const strategy = strategyRes.rows[0];
    if (!strategy) {
      await finalize(client, row.id, "failed", "strategy not found");
      await client.query("COMMIT");
      return true;
    }

    const alert = row.alert_payload;
    const posRes = await client.query<Position>(
      "SELECT * FROM positions WHERE strategy_id = $1 AND symbol = $2",
      [strategy.id, alert.ticker],
    );
    const currentPosition = posRes.rows[0] ?? null;

    const risk = runRiskChecks(strategy, currentPosition, alert);
    if (!risk.ok) {
      await finalize(client, row.id, "rejected", risk.reason ?? "risk check failed");
      await client.query("COMMIT");
      return true;
    }

    await fillOrder(client, strategy, alert);
    await finalize(client, row.id, "filled", null);
    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    // SPEC §14: log server-side; persist only a safe message.
    console.error("[executor] alert processing failed:", err);
    if (claimedId) {
      const message = err instanceof Error ? err.message : "unexpected error";
      await pool
        .query(
          "UPDATE webhook_queue SET status = 'failed', error_message = $2, processed_at = now() WHERE id = $1",
          [claimedId, message.slice(0, 500)],
        )
        .catch(() => undefined);
      return true;
    }
    return false;
  } finally {
    client.release();
  }
}

async function finalize(
  client: PoolClient,
  id: string,
  status: "filled" | "rejected" | "failed",
  errorMessage: string | null,
): Promise<void> {
  await client.query(
    "UPDATE webhook_queue SET status = $2, error_message = $3, processed_at = now() WHERE id = $1",
    [id, status, errorMessage],
  );
}
