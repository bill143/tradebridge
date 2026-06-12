import { verifySecret } from "@tradebridge/shared";

/**
 * Validate a caller-provided secret (from the X-Webhook-Secret header or the
 * body's `secret` field — TradingView cannot set custom headers) against a
 * strategy's stored secret using the timing-safe comparison from the shared
 * package (SPEC §10.3).
 */
export function isValidWebhookSecret(
  provided: string | null | undefined,
  storedSecret: string,
): boolean {
  if (!provided) {
    return false;
  }
  return verifySecret(provided, storedSecret);
}
