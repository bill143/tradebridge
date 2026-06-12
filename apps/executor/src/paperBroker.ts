import type { PoolClient } from "pg";
import type { AlertPayload, Strategy } from "@tradebridge/shared";
import type { FillResult } from "./types";

interface PositionRow {
  id: string;
  quantity: number;
  avg_entry_price: number;
  realized_pnl: number;
}

/**
 * Paper (mock) broker (SPEC §7). Simulates an immediate fill at the alert price,
 * updates `positions` (open / add / reduce / close / flip), records the trade,
 * and computes realized P&L on reductions. Never calls an external API.
 *
 * Runs inside the executor's per-alert transaction (PoolClient param). Locks the
 * position row FOR UPDATE so concurrent fills on the same position serialize.
 */
export async function fillOrder(
  client: PoolClient,
  strategy: Strategy,
  alert: AlertPayload,
): Promise<FillResult> {
  const symbol = alert.ticker;
  const price = alert.price;
  if (price === undefined) {
    // Cannot simulate a fill without a price; surfaces as a `failed` alert.
    throw new Error("alert is missing a price; cannot simulate a fill");
  }
  const signedQty = alert.action === "buy" ? alert.quantity : -alert.quantity;

  // Ensure exactly one position row exists for (strategy, symbol), then lock it.
  // The seed INSERT ... ON CONFLICT DO NOTHING is safe under the
  // UNIQUE(strategy_id, symbol) constraint (migration 0002) even when fills race
  // across transactions: the loser no-ops and then reads the winner's row under
  // FOR UPDATE, so quantities merge instead of duplicating or erroring.
  await client.query(
    `INSERT INTO positions (strategy_id, symbol, quantity, avg_entry_price, realized_pnl)
     VALUES ($1, $2, 0, 0, 0)
     ON CONFLICT (strategy_id, symbol) DO NOTHING`,
    [strategy.id, symbol],
  );
  const locked = await client.query<PositionRow>(
    "SELECT id, quantity, avg_entry_price, realized_pnl FROM positions WHERE strategy_id = $1 AND symbol = $2 FOR UPDATE",
    [strategy.id, symbol],
  );
  const current = locked.rows[0];
  if (!current) throw new Error("position row missing after upsert seed");

  const curQty = current.quantity;
  const curAvg = current.avg_entry_price;
  const curRealized = current.realized_pnl;

  let newQty: number;
  let newAvg: number;
  let tradeRealized: number | null;

  if (curQty === 0) {
    // Open a fresh position.
    newQty = signedQty;
    newAvg = price;
    tradeRealized = null;
  } else if (Math.sign(curQty) === Math.sign(signedQty)) {
    // Same side — add and recompute the weighted average entry price.
    const absCur = Math.abs(curQty);
    const absAdd = Math.abs(signedQty);
    newQty = curQty + signedQty;
    newAvg = (curAvg * absCur + price * absAdd) / (absCur + absAdd);
    tradeRealized = null;
  } else {
    // Opposite side — reduce, close, or flip. Realize P&L on the closed leg.
    const closing = Math.min(Math.abs(signedQty), Math.abs(curQty));
    tradeRealized = curQty > 0 ? (price - curAvg) * closing : (curAvg - price) * closing;
    newQty = curQty + signedQty;
    if (newQty === 0) {
      newAvg = 0; // fully closed
    } else if (Math.sign(newQty) === Math.sign(curQty)) {
      newAvg = curAvg; // partial reduction — remaining leg keeps its entry
    } else {
      newAvg = price; // flipped — remaining quantity opens at the fill price
    }
  }

  const newRealizedTotal = curRealized + (tradeRealized ?? 0);

  await client.query(
    `UPDATE positions
        SET quantity = $2, avg_entry_price = $3, realized_pnl = $4, updated_at = now()
      WHERE id = $1`,
    [current.id, newQty, newAvg, newRealizedTotal],
  );
  const positionId = current.id;

  const trade = await client.query<{ id: string }>(
    `INSERT INTO trades (strategy_id, position_id, symbol, side, quantity, price, realized_pnl)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [strategy.id, positionId, symbol, alert.action, alert.quantity, price, tradeRealized],
  );
  const tradeId = trade.rows[0]?.id;
  if (!tradeId) throw new Error("failed to insert trade");

  return { tradeId, positionId, realizedPnl: tradeRealized };
}
