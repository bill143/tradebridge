import * as React from "react";

import type { Strategy } from "@tradebridge/shared";
import { StrategyToggle } from "@/components/StrategyToggle";

interface StrategyListProps {
  strategies: Strategy[];
}

/**
 * Strategy table: name, symbol, active toggle, kill switch (SPEC §8). Scaffold
 * is presentational; row actions are wired in Phase 4.
 */
export function StrategyList({ strategies }: StrategyListProps): JSX.Element {
  if (strategies.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No strategies yet.</p>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Name</th>
          <th className="py-2 font-medium">Symbol</th>
          <th className="py-2 font-medium">Active</th>
          <th className="py-2 font-medium">Kill switch</th>
        </tr>
      </thead>
      <tbody>
        {strategies.map((s) => (
          <tr key={s.id} className="border-b">
            <td className="py-2">{s.name}</td>
            <td className="py-2 font-mono">{s.symbol}</td>
            <td className="py-2">
              <StrategyToggle active={s.active} />
            </td>
            <td className="py-2">{s.kill_switch ? "ON" : "off"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
