import type { Pool } from "pg";

/**
 * Claim and process one batch of pending alerts (SPEC §7, §10.1).
 *
 * The real implementation MUST, per alert:
 *   - SELECT ... FROM webhook_queue WHERE status = 'pending'
 *     ORDER BY created_at ASC FOR UPDATE SKIP LOCKED
 *   - set status = 'processing' inside the SAME locking transaction
 *   - run risk checks (./risk) and the paper broker (./paperBroker)
 *   - commit exactly one terminal status only after those complete:
 *       'filled'   — broker filled the order
 *       'rejected' — a risk check blocked the order (RiskCheckResult.ok === false)
 *       'failed'   — an unexpected system/broker error was thrown
 * so no alert is ever processed by two executor cycles.
 *
 * Returns the number of alerts processed this cycle.
 *
 * TODO(Phase 3): implement the locking consumer. Scaffold returns 0 so the
 * polling loop in index.ts is runnable today without side effects.
 */
export async function pollOnce(_pool: Pool): Promise<number> {
  return 0;
}
