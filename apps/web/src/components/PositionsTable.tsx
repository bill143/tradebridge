import * as React from "react";

import type { Position } from "@tradebridge/shared";

interface PositionsTableProps {
  positions: Position[];
}

/**
 * Paper positions & P&L table: symbol, quantity, avg entry, realized P&L
 * (SPEC §8). Scaffold is presentational; data fetching is wired in Phase 4.
 */
export function PositionsTable({ positions }: PositionsTableProps): JSX.Element {
  if (positions.length === 0) {
    return <p className="text-sm text-muted-foreground">No open positions.</p>;
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Symbol</th>
          <th className="py-2 font-medium">Quantity</th>
          <th className="py-2 font-medium">Avg entry</th>
          <th className="py-2 font-medium">Realized P&amp;L</th>
        </tr>
      </thead>
      <tbody>
        {positions.map((p) => (
          <tr key={p.id} className="border-b">
            <td className="py-2 font-mono">{p.symbol}</td>
            <td className="py-2">{p.quantity}</td>
            <td className="py-2">{p.avg_entry_price}</td>
            <td className="py-2">{p.realized_pnl}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
