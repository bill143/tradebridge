/**
 * Paper-broker tests (SPEC §7, §9). Integration against the live DB; each test
 * runs inside a transaction that is rolled back in afterEach, so nothing
 * persists and tests stay isolated.
 */
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import type { AlertPayload, Strategy } from "@tradebridge/shared";
import { closePool, getPool } from "../src/db";
import { fillOrder } from "../src/paperBroker";

let client: PoolClient;
let strategy: Strategy;

beforeEach(async () => {
  client = await getPool().connect();
  await client.query("BEGIN");
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO strategies (name, symbol, active, webhook_secret, max_position_size, daily_loss_limit)
     VALUES ('broker-test', 'AAPL', true, $1, 100000, 100000) RETURNING id`,
    [randomBytes(8).toString("hex")],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("failed to insert test strategy");
  strategy = {
    id,
    name: "broker-test",
    symbol: "AAPL",
    active: true,
    webhook_secret: "x",
    max_position_size: 100000,
    daily_loss_limit: 100000,
    kill_switch: false,
    created_at: "",
    updated_at: "",
  };
});

afterEach(async () => {
  await client.query("ROLLBACK");
  client.release();
});

afterAll(async () => {
  await closePool();
});

const buy = (quantity: number, price: number): AlertPayload => ({ ticker: "AAPL", action: "buy", quantity, price, time: "t" });
const sell = (quantity: number, price: number): AlertPayload => ({ ticker: "AAPL", action: "sell", quantity, price, time: "t" });

async function position(): Promise<{ quantity: number; avg_entry_price: number; realized_pnl: number }> {
  const { rows } = await client.query("SELECT * FROM positions WHERE strategy_id = $1 AND symbol = $2", [
    strategy.id,
    "AAPL",
  ]);
  return rows[0];
}

async function tradeCount(): Promise<number> {
  const { rows } = await client.query("SELECT count(*)::int AS n FROM trades WHERE strategy_id = $1", [strategy.id]);
  return rows[0].n;
}

describe("paper broker (SPEC §7)", () => {
  it("buy creates a position and records a trade", async () => {
    await fillOrder(client, strategy, buy(10, 100));

    const p = await position();
    expect(p.quantity).toBe(10);
    expect(p.avg_entry_price).toBe(100);
    expect(await tradeCount()).toBe(1);
  });

  it("same-side buy adds quantity and recomputes the average price", async () => {
    await fillOrder(client, strategy, buy(10, 100));
    await fillOrder(client, strategy, buy(10, 200));

    const p = await position();
    expect(p.quantity).toBe(20);
    expect(p.avg_entry_price).toBe(150); // (100*10 + 200*10) / 20
  });

  it("opposite-side sell reduces the position and realizes P&L", async () => {
    await fillOrder(client, strategy, buy(10, 100));
    const fill = await fillOrder(client, strategy, sell(4, 120));

    const p = await position();
    expect(p.quantity).toBe(6);
    expect(p.avg_entry_price).toBe(100);
    expect(fill.realizedPnl).toBe(80); // (120 - 100) * 4
  });

  it("sell larger than the position flips it short and realizes the closed leg", async () => {
    await fillOrder(client, strategy, buy(10, 100));
    const fill = await fillOrder(client, strategy, sell(15, 120));

    const p = await position();
    expect(p.quantity).toBe(-5);
    expect(p.avg_entry_price).toBe(120);
    expect(fill.realizedPnl).toBe(200); // (120 - 100) * 10 closed long
  });
});
