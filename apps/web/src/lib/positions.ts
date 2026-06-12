import type { Position } from "@tradebridge/shared";
import { getPool } from "@/lib/db";

/**
 * All paper positions for the dashboard P&L table (SPEC §8), ordered by symbol.
 */
export async function listPositions(): Promise<Position[]> {
  const { rows } = await getPool().query<Position>(
    `SELECT id, strategy_id, symbol, quantity, avg_entry_price, realized_pnl, created_at, updated_at
       FROM positions
      ORDER BY symbol`,
  );
  return rows;
}
