/**
 * Risk-check tests (SPEC §7, §9). Pure function — no DB.
 */
import type { AlertPayload, Position, Strategy } from "@tradebridge/shared";
import { runRiskChecks } from "../src/risk";

function strategy(over: Partial<Strategy> = {}): Strategy {
  return {
    id: "s1",
    name: "test",
    symbol: "AAPL",
    active: true,
    webhook_secret: "secret",
    max_position_size: 100,
    daily_loss_limit: 500,
    kill_switch: false,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

function position(over: Partial<Position> = {}): Position {
  return {
    id: "p1",
    strategy_id: "s1",
    symbol: "AAPL",
    quantity: 0,
    avg_entry_price: 0,
    realized_pnl: 0,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

const buy = (quantity: number): AlertPayload => ({ ticker: "AAPL", action: "buy", quantity, time: "t" });
const sell = (quantity: number): AlertPayload => ({ ticker: "AAPL", action: "sell", quantity, time: "t" });

describe("runRiskChecks (SPEC §7)", () => {
  it("rejects when the kill switch is on", () => {
    const r = runRiskChecks(strategy({ kill_switch: true }), null, buy(1));
    expect(r.ok).toBe(false);
  });

  it("rejects when the resulting position would exceed max_position_size", () => {
    // 90 long + 20 buy = 110 > 100
    const r = runRiskChecks(strategy({ max_position_size: 100 }), position({ quantity: 90 }), buy(20));
    expect(r.ok).toBe(false);
  });

  it("allows a trade that reduces an oversized position back within the limit", () => {
    // 90 long, sell 20 -> 70 <= 100 (reductions must not be blocked by size)
    const r = runRiskChecks(strategy({ max_position_size: 100 }), position({ quantity: 90 }), sell(20));
    expect(r.ok).toBe(true);
  });

  it("rejects when accumulated realized P&L breaches the daily loss limit", () => {
    const r = runRiskChecks(strategy({ daily_loss_limit: 500 }), position({ realized_pnl: -600 }), buy(1));
    expect(r.ok).toBe(false);
  });

  it("passes a valid trade within all limits", () => {
    const r = runRiskChecks(strategy(), position({ quantity: 10, realized_pnl: -100 }), buy(10));
    expect(r.ok).toBe(true);
  });
});
