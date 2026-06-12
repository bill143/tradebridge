import type { Position, Strategy } from "@tradebridge/shared";
import { StrategyList } from "@/components/StrategyList";
import { PositionsTable } from "@/components/PositionsTable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Dashboard shell (SPEC §8). Phase 1A scaffold renders the layout with empty
 * data; live data + actions are wired in Phase 4.
 */
export default function DashboardPage(): JSX.Element {
  // Phase 4 will load these from the database.
  const strategies: Strategy[] = [];
  const positions: Position[] = [];

  return (
    <main className="container mx-auto max-w-5xl space-y-8 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">TRADEBRIDGE</h1>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          Phase 1A · paper trading
        </span>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Strategies</CardTitle>
        </CardHeader>
        <CardContent>
          <StrategyList strategies={strategies} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Paper positions &amp; P&amp;L</CardTitle>
        </CardHeader>
        <CardContent>
          <PositionsTable positions={positions} />
        </CardContent>
      </Card>
    </main>
  );
}
