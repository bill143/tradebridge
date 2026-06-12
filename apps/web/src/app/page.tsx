import { headers } from "next/headers";
import { NewStrategyForm } from "@/components/NewStrategyForm";
import { PositionsTable } from "@/components/PositionsTable";
import { StrategyList } from "@/components/StrategyList";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listPositions } from "@/lib/positions";
import { listStrategies } from "@/lib/strategies";

// Always reflect current DB state (the dashboard is read-then-mutate).
export const dynamic = "force-dynamic";

/**
 * Dashboard (SPEC §8). Server component: loads strategies + positions from the
 * DB and renders the strategy table (with live toggles/secret/limits) and the
 * paper P&L table. The webhook host is derived from the incoming request.
 */
export default async function DashboardPage(): Promise<JSX.Element> {
  const [strategies, positions] = await Promise.all([listStrategies(), listPositions()]);

  const headerList = headers();
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const host = `${proto}://${headerList.get("host") ?? "localhost:3000"}`;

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
          <CardTitle className="text-xl">Connected Strategies</CardTitle>
          <CardDescription>
            Each row receives alerts from one TradingView strategy and applies risk limits
            before paper execution.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <StrategyList strategies={strategies} host={host} />
          <div className="border-t pt-4">
            <p className="mb-3 text-sm font-medium">New strategy</p>
            <NewStrategyForm />
          </div>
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
