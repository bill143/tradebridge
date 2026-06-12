/**
 * positions UNIQUE(strategy_id, symbol) + broker ON CONFLICT upsert (migration 0002).
 *
 * 1. The DB rejects a second position row for the same (strategy_id, symbol).
 * 2. When two fills contend for the same brand-new position, they merge into ONE
 *    row (sum quantity) instead of inserting a duplicate or erroring on the
 *    unique violation. The ordering below is deterministic: A fills and holds its
 *    row lock uncommitted; B's fill must then contend for the SAME row.
 */
import { randomBytes } from "node:crypto";
import type { AlertPayload, Strategy } from "@tradebridge/shared";
import { closePool, getPool } from "../src/db";
import { fillOrder } from "../src/paperBroker";

const createdStrategies: string[] = [];

afterAll(async () => {
  const pool = getPool();
  for (const id of createdStrategies) await pool.query("DELETE FROM strategies WHERE id = $1", [id]);
  await closePool();
});

async function newStrategy(): Promise<string> {
  const res = await getPool().query<{ id: string }>(
    `INSERT INTO strategies (name, symbol, active, webhook_secret, max_position_size, daily_loss_limit)
     VALUES ('uniq-test', 'AAPL', true, $1, 100000, 100000) RETURNING id`,
    [randomBytes(8).toString("hex")],
  );
  const id = res.rows[0]?.id;
  if (!id) throw new Error("failed to create strategy");
  return id;
}

function strategyObj(id: string): Strategy {
  return {
    id,
    name: "uniq-test",
    symbol: "AAPL",
    active: true,
    webhook_secret: "x",
    max_position_size: 100000,
    daily_loss_limit: 100000,
    kill_switch: false,
    created_at: "",
    updated_at: "",
  };
}

describe("positions UNIQUE(strategy_id, symbol) + ON CONFLICT (migration 0002)", () => {
  it("rejects a duplicate (strategy_id, symbol) position row with 23505", async () => {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const sRes = await client.query<{ id: string }>(
        `INSERT INTO strategies (name, symbol, active, webhook_secret, max_position_size, daily_loss_limit)
         VALUES ('uniq-test', 'AAPL', true, $1, 1, 1) RETURNING id`,
        [randomBytes(8).toString("hex")],
      );
      const sid = sRes.rows[0]?.id;
      if (!sid) throw new Error("no strategy id");

      await client.query(
        "INSERT INTO positions (strategy_id, symbol, quantity, avg_entry_price, realized_pnl) VALUES ($1, 'AAPL', 1, 1, 0)",
        [sid],
      );

      let code: string | undefined;
      try {
        await client.query(
          "INSERT INTO positions (strategy_id, symbol, quantity, avg_entry_price, realized_pnl) VALUES ($1, 'AAPL', 2, 2, 0)",
          [sid],
        );
      } catch (err) {
        code = (err as { code?: string }).code;
      }
      expect(code).toBe("23505");
    } finally {
      // Always roll back — even if the assertion above fails — so no row leaks.
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
  });

  it("merges two contending fills on a new position into one row (ON CONFLICT)", async () => {
    const pool = getPool();
    const sid = await newStrategy();
    createdStrategies.push(sid);
    const strat = strategyObj(sid);
    const buy: AlertPayload = { ticker: "AAPL", action: "buy", quantity: 10, price: 100, time: "t" };

    const cA = await pool.connect();
    const cB = await pool.connect();
    try {
      await cA.query("BEGIN");
      await cB.query("BEGIN");

      // A fills and holds its row lock (uncommitted).
      await fillOrder(cA, strat, buy);
      // B now contends for the SAME (strategy_id, symbol) row. Give B time to
      // reach — and block on — its insert against A's uncommitted row before we
      // release A, so the contention is deterministic (not a scheduling race).
      const bFill = fillOrder(cB, strat, buy);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await cA.query("COMMIT"); // release A so B can proceed
      await bFill;
      await cB.query("COMMIT");
    } finally {
      // Roll back before releasing so a failed assertion can't return an
      // aborted-transaction connection to the pool (which would poison the
      // afterAll cleanup and later tests). No-op when already committed.
      await cA.query("ROLLBACK").catch(() => undefined);
      await cB.query("ROLLBACK").catch(() => undefined);
      cA.release();
      cB.release();
    }

    const posRes = await pool.query<{ n: number; quantity: number }>(
      "SELECT count(*)::int AS n, max(quantity) AS quantity FROM positions WHERE strategy_id = $1",
      [sid],
    );
    const tradeRes = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM trades WHERE strategy_id = $1",
      [sid],
    );
    expect(posRes.rows[0]?.n).toBe(1);
    expect(Number(posRes.rows[0]?.quantity)).toBe(20);
    expect(tradeRes.rows[0]?.n).toBe(2);
  });
});
