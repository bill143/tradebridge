/**
 * @jest-environment node
 *
 * Dashboard data-layer tests (SPEC §8). Integration against the live DB; each
 * test owns its strategy rows and cleans up in afterAll.
 */
import { closePool, getPool } from "@/lib/db";
import { listPositions } from "@/lib/positions";
import {
  createStrategy,
  listStrategies,
  regenerateWebhookSecret,
  setKillSwitch,
  setStrategyActive,
  updateStrategyLimits,
} from "@/lib/strategies";

const ids: string[] = [];

afterAll(async () => {
  for (const id of ids) await getPool().query("DELETE FROM strategies WHERE id = $1", [id]);
  await closePool();
});

async function makeStrategy(name: string) {
  const s = await createStrategy({ name, symbol: "AAPL", maxPositionSize: 100, dailyLossLimit: 500 });
  ids.push(s.id);
  return s;
}

describe("dashboard data layer (SPEC §8)", () => {
  it("createStrategy inserts an active strategy with a 64-char hex secret", async () => {
    const s = await makeStrategy("My Strategy");
    expect(s.active).toBe(true);
    expect(s.kill_switch).toBe(false);
    expect(s.name).toBe("My Strategy");
    expect(s.webhook_secret).toMatch(/^[0-9a-f]{64}$/);
  });

  it("listStrategies returns created strategies", async () => {
    const s = await makeStrategy("Listed");
    const all = await listStrategies();
    expect(all.some((x) => x.id === s.id)).toBe(true);
  });

  it("setStrategyActive toggles the active flag", async () => {
    const s = await makeStrategy("Toggle Active");
    await setStrategyActive(s.id, false);
    const after = (await listStrategies()).find((x) => x.id === s.id);
    expect(after?.active).toBe(false);
  });

  it("setKillSwitch toggles the kill_switch flag", async () => {
    const s = await makeStrategy("Toggle Kill");
    await setKillSwitch(s.id, true);
    const after = (await listStrategies()).find((x) => x.id === s.id);
    expect(after?.kill_switch).toBe(true);
  });

  it("regenerateWebhookSecret returns a new 64-hex secret distinct from the old", async () => {
    const s = await makeStrategy("Regen");
    const next = await regenerateWebhookSecret(s.id);
    expect(next).toMatch(/^[0-9a-f]{64}$/);
    expect(next).not.toBe(s.webhook_secret);
  });

  it("updateStrategyLimits persists new limits", async () => {
    const s = await makeStrategy("Limits");
    await updateStrategyLimits(s.id, 250, 1234);
    const after = (await listStrategies()).find((x) => x.id === s.id);
    expect(Number(after?.max_position_size)).toBe(250);
    expect(Number(after?.daily_loss_limit)).toBe(1234);
  });

  it("listPositions returns position rows", async () => {
    const s = await makeStrategy("WithPosition");
    await getPool().query(
      "INSERT INTO positions (strategy_id, symbol, quantity, avg_entry_price, realized_pnl) VALUES ($1, 'AAPL', 5, 100, 0)",
      [s.id],
    );
    const positions = await listPositions();
    expect(positions.some((p) => p.strategy_id === s.id && p.symbol === "AAPL")).toBe(true);
  });
});
