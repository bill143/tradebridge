import { NextResponse } from "next/server";

/**
 * POST /api/webhook — TradingView alert ingestion (SPEC §6).
 *
 * Phase 2 will implement: strategy lookup + active check, timing-safe secret
 * validation (X-Webhook-Secret), payload validation, idempotency-key
 * computation, and the DB-enforced idempotent queue insert. Scaffold returns
 * 501 so the route exists and typechecks today.
 */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "Not implemented (Phase 2)" },
    { status: 501 },
  );
}
