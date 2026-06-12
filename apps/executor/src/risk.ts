import type { AlertPayload, Position, Strategy } from "@tradebridge/shared";
import type { RiskCheckResult } from "./types";

/**
 * Run the pre-trade risk checks (SPEC §7):
 *   1. Kill switch     — reject if strategy.kill_switch is true.
 *   2. Max position    — reject if |position.quantity ± alert.quantity| > max_position_size.
 *   3. Daily loss limit — reject if today's realized P&L < -daily_loss_limit.
 *
 * TODO(Phase 3): implement. Scaffolded here with the final signature so the
 * queue consumer and tests can be written against it.
 */
export function runRiskChecks(
  _strategy: Strategy,
  _currentPosition: Position | null,
  _alert: AlertPayload,
): RiskCheckResult {
  throw new Error("runRiskChecks not implemented (Phase 3)");
}
