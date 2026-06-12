/** Executor-local types layered on top of the shared domain model. */
export type {
  AlertPayload,
  Position,
  Strategy,
  Trade,
  TradeSide,
  WebhookQueueRow,
  WebhookQueueStatus,
} from "@tradebridge/shared";

/**
 * Outcome of running the risk checks for a single proposed order (SPEC §7).
 * A result with `ok === false` maps to the queue's terminal `rejected` status
 * (a deliberate risk block) — distinct from `failed`, which is reserved for an
 * unexpected system/broker error thrown while processing.
 */
export interface RiskCheckResult {
  ok: boolean;
  /** Populated when `ok` is false: which rule rejected and why. */
  reason?: string;
}

/** Result of a paper-broker fill (SPEC §7). */
export interface FillResult {
  tradeId: string;
  positionId: string | null;
  realizedPnl: number | null;
}
