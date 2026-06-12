import { verifySecret } from "@tradebridge/shared";

/**
 * Validate the X-Webhook-Secret header against a strategy's stored secret using
 * the timing-safe comparison from the shared package (SPEC §10.3).
 *
 * The comparison logic itself is implemented (it is a non-negotiable security
 * primitive); the surrounding request plumbing — extracting the header, loading
 * the strategy — lands with the webhook handler in Phase 2.
 */
export function isValidWebhookSecret(
  providedHeader: string | null | undefined,
  storedSecret: string,
): boolean {
  if (!providedHeader) {
    return false;
  }
  return verifySecret(providedHeader, storedSecret);
}
