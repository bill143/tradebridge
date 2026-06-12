/**
 * Unit guard for the shared idempotency helper (SPEC §6 / §10.2).
 *
 * Lives in the executor suite because it already runs ts-jest in a Node env.
 * The contract under test: the NUL byte is only ever part of the hash PREIMAGE;
 * the returned/stored value is always the SHA-256 hex digest (Postgres TEXT
 * cannot store NUL bytes, so the digest is the only DB-safe representation).
 */
import { computeIdempotencyKey } from "@tradebridge/shared";

const base = {
  strategyId: "11111111-1111-1111-1111-111111111111",
  ticker: "AAPL",
  time: "2026-06-12T12:00:00Z",
  webhookSecret: "deadbeefdeadbeefdeadbeefdeadbeef",
};

describe("computeIdempotencyKey (SPEC §6 / §10.2)", () => {
  it("returns a 64-char lowercase SHA-256 hex digest", () => {
    expect(computeIdempotencyKey(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("never emits a NUL byte (Postgres TEXT cannot store 0x00)", () => {
    expect(computeIdempotencyKey(base).includes("\0")).toBe(false);
  });

  it("is deterministic for identical parts", () => {
    expect(computeIdempotencyKey(base)).toBe(computeIdempotencyKey({ ...base }));
  });

  it("does not collide across field boundaries (NUL delimiter)", () => {
    const a = computeIdempotencyKey({ ...base, strategyId: "ab", ticker: "c" });
    const b = computeIdempotencyKey({ ...base, strategyId: "a", ticker: "bc" });
    expect(a).not.toBe(b);
  });
});
