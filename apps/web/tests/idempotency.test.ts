/**
 * @jest-environment node
 *
 * Idempotency tests (SPEC §9, §10.2). The DB UNIQUE constraint on
 * idempotency_key is the source of truth: a duplicate alert never creates a
 * second queue row, regardless of the first row's status.
 *
 * Note: the "yields one fill" half of §9 depends on the executor (Phase 3); here
 * we assert the ingestion invariant — at most one queue row per logical alert.
 */
import { POST } from "@/app/api/webhook/route";
import { closePool } from "@/lib/db";
import {
  countQueueRows,
  createStrategy,
  deleteStrategy,
  setQueueStatus,
  validAlert,
  webhookRequest,
} from "./_db";

const created: string[] = [];

afterAll(async () => {
  for (const id of created) await deleteStrategy(id);
  await closePool();
});

describe("webhook idempotency", () => {
  it("same alert sent twice creates only one queue row", async () => {
    const s = await createStrategy({ active: true });
    created.push(s.id);
    const alert = validAlert();

    const first = await POST(webhookRequest(s.id, s.secret, alert));
    const second = await POST(webhookRequest(s.id, s.secret, alert));

    expect(first.status).toBe(202);
    expect(second.status).toBe(200);
    expect(await countQueueRows(s.id)).toBe(1);
  });

  it("duplicate while first is processing returns 200 and stays at one row", async () => {
    const s = await createStrategy({ active: true });
    created.push(s.id);
    const alert = validAlert();

    const first = await POST(webhookRequest(s.id, s.secret, alert));
    expect(first.status).toBe(202);

    // Simulate the executor having claimed the row.
    await setQueueStatus(s.id, "processing");

    const duplicate = await POST(webhookRequest(s.id, s.secret, alert));
    expect(duplicate.status).toBe(200);
    expect(await countQueueRows(s.id)).toBe(1);
  });
});
