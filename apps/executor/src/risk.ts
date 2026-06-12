import type { AlertPayload, Position, Strategy } from "@tradebridge/shared";
import type { RiskCheckResult } from "./types";

/**
 * Run the pre-trade risk checks (SPEC §7), in order:
 *   1. Kill switch     — reject if strategy.kill_switch is true.
 *   2. Daily loss limit — reject if accumulated realized P&L < -daily_loss_limit.
 *   3. Max position    — reject if |position.quantity after the trade| > max_position_size.
 *
 * A rejection (ok: false) maps to the queue's terminal `rejected` status — a
 * deliberate block, distinct from an unexpected `failed`.
 *
 * NUMERIC columns can arrive from pg as strings; we coerce defensively so the
 * comparisons are numeric regardless of how the row was loaded.
 */
export function runRiskChecks(
  strategy: Strategy,
  currentPosition: Position | null,
  alert: AlertPayload,
): RiskCheckResult {
  if (strategy.kill_switch) {
    return { ok: false, reason: "kill switch is active" };
  }

  const dailyLossLimit = Number(strategy.daily_loss_limit);
  const realizedPnl = Number(currentPosition?.realized_pnl ?? 0);
  if (realizedPnl < -dailyLossLimit) {
    return { ok: false, reason: "daily loss limit breached" };
  }

  const currentQty = Number(currentPosition?.quantity ?? 0);
  const signedQty = alert.action === "buy" ? alert.quantity : -alert.quantity;
  const resultingQty = currentQty + signedQty;
  const maxPositionSize = Number(strategy.max_position_size);
  if (Math.abs(resultingQty) > maxPositionSize) {
    return { ok: false, reason: "max position size exceeded" };
  }

  return { ok: true };
}
