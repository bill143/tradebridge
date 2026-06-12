import type { Strategy } from "@tradebridge/shared";
import { StrategyRow } from "@/components/StrategyRow";

interface StrategyListProps {
  strategies: Strategy[];
  /** Base URL (proto + host) used to build each strategy's webhook URL. */
  host: string;
}

/**
 * Strategy table (SPEC §8): name, symbol, active toggle, kill switch, editable
 * limits, and webhook URL + regenerate-secret. Server component; each row is the
 * interactive StrategyRow client component.
 */
export function StrategyList({ strategies, host }: StrategyListProps): JSX.Element {
  if (strategies.length === 0) {
    return <p className="text-sm text-muted-foreground">No strategies yet. Add one below.</p>;
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Name</th>
          <th className="py-2 font-medium">Symbol</th>
          <th className="py-2 font-medium">Active</th>
          <th className="py-2 font-medium">Kill switch</th>
          <th className="py-2 font-medium">Limits</th>
          <th className="py-2 font-medium">Webhook</th>
        </tr>
      </thead>
      <tbody>
        {strategies.map((s) => (
          <StrategyRow
            key={s.id}
            strategy={s}
            webhookUrl={`${host}/api/webhook?strategy_id=${s.id}`}
          />
        ))}
      </tbody>
    </table>
  );
}
