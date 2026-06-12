import type { AlertPayload, TradeSide } from "@tradebridge/shared";

export type ParseResult =
  | { ok: true; payload: AlertPayload }
  | { ok: false; error: string };

/**
 * Validate a raw webhook body into a typed AlertPayload (SPEC §6).
 *
 * Required: ticker (non-empty string), action ("buy" | "sell"),
 * quantity (finite number > 0), time (non-empty string). Optional: price
 * (number), strategy_id (string — the human label from TradingView, distinct
 * from the DB UUID in the query string). Hand-rolled to avoid a dependency.
 */
export function parseAlertPayload(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "payload must be a JSON object" };
  }
  const r = raw as Record<string, unknown>;

  if (typeof r.ticker !== "string" || r.ticker.length === 0) {
    return { ok: false, error: "ticker is required" };
  }
  if (r.action !== "buy" && r.action !== "sell") {
    return { ok: false, error: "action must be 'buy' or 'sell'" };
  }
  if (typeof r.quantity !== "number" || !Number.isFinite(r.quantity) || r.quantity <= 0) {
    return { ok: false, error: "quantity must be a positive number" };
  }
  if (typeof r.time !== "string" || r.time.length === 0) {
    return { ok: false, error: "time is required" };
  }

  const payload: AlertPayload = {
    ticker: r.ticker,
    action: r.action as TradeSide,
    quantity: r.quantity,
    time: r.time,
  };
  if (typeof r.price === "number" && Number.isFinite(r.price)) {
    payload.price = r.price;
  }
  if (typeof r.strategy_id === "string") {
    payload.strategy_id = r.strategy_id;
  }
  return { ok: true, payload };
}
