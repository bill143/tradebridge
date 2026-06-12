/**
 * Queue-consumer tests (SPEC §7, §10.1). Integration against the live DB.
 * Assertions are scoped to each test's own strategy, so they hold even if other
 * suites share the database (pollOnce drains the queue globally).
 */
import { closePool, getPool } from "../src/db";
import { pollOnce } from "../src/queue";
import {
  alert,
  countTrades,
  createStrategy,
  deleteStrategy,
  enqueuePending,
  getPosition,
  getQueueStatus,
} from "./_db";

const created: string[] = [];

afterAll(async () => {
  for (const id of created) await deleteStrategy(id);
  await closePool();
});

describe("pollOnce queue consumer (SPEC §7, §10.1)", () => {
  it("fills a valid pending alert: row -> filled, position + trade created", async () => {
    const id = await createStrategy({ maxPositionSize: 1000 });
    created.push(id);
    const qid = await enqueuePending(id, alert({ action: "buy", quantity: 10, price: 100 }));

    const processed = await pollOnce(getPool());

    expect(processed).toBeGreaterThanOrEqual(1);
    expect(await getQueueStatus(qid)).toBe("filled");
    expect((await getPosition(id, "AAPL"))?.quantity).toBe(10);
    expect(await countTrades(id)).toBe(1);
  });

  it("rejects a risk-blocked alert: row -> rejected, no trade or position", async () => {
    const id = await createStrategy({ killSwitch: true });
    created.push(id);
    const qid = await enqueuePending(id, alert());

    await pollOnce(getPool());

    expect(await getQueueStatus(qid)).toBe("rejected");
    expect(await countTrades(id)).toBe(0);
    expect(await getPosition(id, "AAPL")).toBeNull();
  });

  it("marks a row failed when the fill cannot be simulated (missing price)", async () => {
    const id = await createStrategy({});
    created.push(id);
    const noPrice = alert();
    delete noPrice.price;
    const qid = await enqueuePending(id, noPrice);

    await pollOnce(getPool());

    expect(await getQueueStatus(qid)).toBe("failed");
    expect(await countTrades(id)).toBe(0);
  });

  it("never processes one row twice under concurrent polls (SKIP LOCKED)", async () => {
    const id = await createStrategy({ maxPositionSize: 1000 });
    created.push(id);
    const qid = await enqueuePending(id, alert({ action: "buy", quantity: 5, price: 100 }));

    const [a, b] = await Promise.all([pollOnce(getPool()), pollOnce(getPool())]);

    expect(a + b).toBeGreaterThanOrEqual(1);
    expect(await getQueueStatus(qid)).toBe("filled");
    // The decisive §10.1 invariant: the row produced exactly one fill, not two.
    expect(await countTrades(id)).toBe(1);
  });
});
