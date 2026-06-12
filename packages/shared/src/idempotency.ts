import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Timing-safe webhook secret validation (SPEC §10.3).
 *
 * Both the incoming header value and the stored secret are hashed with SHA-256
 * first, which guarantees two equal-length 32-byte buffers and lets us compare
 * with `crypto.timingSafeEqual` without leaking length information. Never use
 * `===` / `==` for secret comparison.
 */
export function verifySecret(provided: string, expected: string): boolean {
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  // Digests are always 32 bytes, so timingSafeEqual will not throw on length.
  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Fields that uniquely identify a single logical alert. The same alert resent by
 * TradingView (retries, network hiccups) must produce the same key so the DB's
 * UNIQUE constraint can reject the duplicate (SPEC §10.2).
 */
export interface IdempotencyKeyParts {
  strategyId: string;
  ticker: string;
  time: string;
  webhookSecret: string;
}

/**
 * Derive a deterministic idempotency key from the alert (SPEC §6 / §10.2).
 *
 * Two layers, kept strictly separate (ruling from Bill, 2026-06-12):
 *   1. PREIMAGE — the parts are joined on a NUL byte ("\0") only to build the
 *      hash input. NUL cannot appear in any of these textual fields, so it is an
 *      unambiguous delimiter: ("ab","c") and ("a","bc") cannot collide.
 *   2. STORED VALUE — we hash that preimage and return the SHA-256 *hex digest*
 *      (64 chars, [0-9a-f], no NUL bytes). The NUL byte never leaves this
 *      function; only the hex digest is ever stored. This is required because
 *      PostgreSQL TEXT cannot store NUL bytes (0x00), so the raw preimage is not
 *      a valid column value — the digest always is.
 */
export function computeIdempotencyKey(parts: IdempotencyKeyParts): string {
  const preimage = [parts.strategyId, parts.ticker, parts.time, parts.webhookSecret].join("\0");
  return createHash("sha256").update(preimage, "utf8").digest("hex");
}
