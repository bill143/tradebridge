import { computeIdempotencyKey } from "@tradebridge/shared";
import { enqueueAlert } from "@/lib/queue";
import { getStrategyById } from "@/lib/strategies";
import { isValidWebhookSecret } from "@/lib/webhookAuth";
import { parseAlertPayload } from "@/lib/webhookValidation";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * POST /api/webhook?strategy_id=<uuid> — TradingView alert ingestion (SPEC §6).
 *
 * Order (secret before active state, so unauthenticated callers learn nothing):
 *   1. strategy_id query param present            → else 400
 *   2. strategy exists                            → else 404
 *   3. X-Webhook-Secret valid (timing-safe, §10.3) → else 401
 *   4. strategy active                            → else 400
 *   5. payload well-formed                        → else 422
 *   6. idempotent insert (§10.2): new → 202, duplicate (23505) → 200
 *
 * Per §14, unexpected errors are logged server-side and never surfaced.
 */
export async function POST(req: Request): Promise<Response> {
  try {
    const strategyId = new URL(req.url).searchParams.get("strategy_id");
    if (!strategyId) {
      return json({ error: "strategy_id query parameter is required" }, 400);
    }

    const strategy = await getStrategyById(strategyId);
    if (!strategy) {
      return json({ error: "strategy not found" }, 404);
    }

    if (!isValidWebhookSecret(req.headers.get("x-webhook-secret"), strategy.webhook_secret)) {
      return json({ error: "invalid webhook secret" }, 401);
    }

    if (!strategy.active) {
      return json({ error: "strategy is inactive" }, 400);
    }

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ error: "request body must be valid JSON" }, 422);
    }
    const parsed = parseAlertPayload(raw);
    if (!parsed.ok) {
      return json({ error: parsed.error }, 422);
    }
    const alert = parsed.payload;

    const idempotencyKey = computeIdempotencyKey({
      strategyId: strategy.id,
      ticker: alert.ticker,
      time: alert.time,
      webhookSecret: strategy.webhook_secret,
    });

    const result = await enqueueAlert(strategy.id, alert, idempotencyKey);
    return result === "duplicate"
      ? json({ status: "duplicate" }, 200)
      : json({ status: "accepted" }, 202);
  } catch (err) {
    // SPEC §14: log, never expose stack traces or secrets in the response.
    console.error("[webhook] unexpected error:", err);
    return json({ error: "internal error" }, 500);
  }
}
