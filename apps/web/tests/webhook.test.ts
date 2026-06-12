/**
 * @jest-environment node
 *
 * Webhook ingestion tests (SPEC §6, §9). Integration tests against the live
 * local Postgres; each test owns its strategy row and cleans up afterward.
 */
import { POST } from "@/app/api/webhook/route";
import { closePool } from "@/lib/db";
import {
  countQueueRows,
  createStrategy,
  deleteStrategy,
  validAlert,
  webhookRequest,
} from "./_db";

const created: string[] = [];

afterAll(async () => {
  for (const id of created) await deleteStrategy(id);
  await closePool();
});

describe("POST /api/webhook", () => {
  it("valid alert returns 202 and creates a queue row", async () => {
    const s = await createStrategy({ active: true });
    created.push(s.id);

    const res = await POST(webhookRequest(s.id, s.secret, validAlert()));

    expect(res.status).toBe(202);
    expect(await countQueueRows(s.id)).toBe(1);
  });

  it("missing/invalid secret returns 401 and creates no row", async () => {
    const s = await createStrategy({ active: true });
    created.push(s.id);

    const wrong = await POST(webhookRequest(s.id, "not-the-secret", validAlert()));
    expect(wrong.status).toBe(401);

    const missing = await POST(webhookRequest(s.id, undefined, validAlert()));
    expect(missing.status).toBe(401);

    expect(await countQueueRows(s.id)).toBe(0);
  });

  it("inactive strategy returns 400 (with a valid secret)", async () => {
    const s = await createStrategy({ active: false });
    created.push(s.id);

    const res = await POST(webhookRequest(s.id, s.secret, validAlert()));

    expect(res.status).toBe(400);
    expect(await countQueueRows(s.id)).toBe(0);
  });

  it("malformed payload returns 422", async () => {
    const s = await createStrategy({ active: true });
    created.push(s.id);

    // Invalid action + missing required quantity/time.
    const res = await POST(webhookRequest(s.id, s.secret, { ticker: "AAPL", action: "hold" }));

    expect(res.status).toBe(422);
    expect(await countQueueRows(s.id)).toBe(0);
  });
});
