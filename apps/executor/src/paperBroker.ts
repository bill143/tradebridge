import type { PoolClient } from "pg";
import type { AlertPayload, Strategy } from "@tradebridge/shared";
import type { FillResult } from "./types";

/**
 * Paper (mock) broker (SPEC §7). Simulates an immediate fill at the alert price,
 * updates `positions` (open / add / reduce / close / flip), records the trade,
 * and computes realized P&L on reductions. Never calls an external API.
 *
 * Runs inside the executor's per-alert transaction, hence the PoolClient param.
 *
 * TODO(Phase 3): implement position math and trade recording.
 */
export async function fillOrder(
  _client: PoolClient,
  _strategy: Strategy,
  _alert: AlertPayload,
): Promise<FillResult> {
  throw new Error("fillOrder not implemented (Phase 3)");
}
