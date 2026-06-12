"use client";

import * as React from "react";
import type { Strategy } from "@tradebridge/shared";
import { Button } from "@/components/ui/button";
import {
  regenerateSecretAction,
  setActiveAction,
  setKillSwitchAction,
  updateLimitsAction,
} from "@/app/actions";

interface StrategyRowProps {
  strategy: Strategy;
  webhookUrl: string;
}

/**
 * One strategy row (SPEC §8): active + kill-switch toggles, editable limits,
 * webhook URL, and regenerate-secret (revealed once). Mutations go through the
 * Server Actions, which revalidate "/" so the row re-renders with fresh data.
 *
 * A local `busy` flag (rather than useTransition's async form, which only tracks
 * sync work on React 18) disables controls while an action is in flight.
 */
export function StrategyRow({ strategy, webhookUrl }: StrategyRowProps): JSX.Element {
  const [busy, setBusy] = React.useState(false);
  const [revealed, setRevealed] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);

  async function run(fn: () => Promise<void>): Promise<void> {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  function regenerate(): void {
    void run(async () => {
      setRevealed(await regenerateSecretAction(strategy.id));
    });
  }

  async function saveLimits(formData: FormData): Promise<void> {
    const max = Number(formData.get("maxPositionSize"));
    const daily = Number(formData.get("dailyLossLimit"));
    if (!Number.isFinite(max) || !Number.isFinite(daily)) return;
    await run(async () => {
      await updateLimitsAction(strategy.id, max, daily);
      setEditing(false);
    });
  }

  return (
    <tr className="border-b align-top">
      <td className="py-3">{strategy.name}</td>
      <td className="py-3 font-mono">{strategy.symbol}</td>

      <td className="py-3">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={strategy.active}
            disabled={busy}
            onChange={(e) => void run(() => setActiveAction(strategy.id, e.target.checked))}
          />
          <span className="text-xs text-muted-foreground">{strategy.active ? "Active" : "Inactive"}</span>
        </label>
      </td>

      <td className="py-3">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-destructive"
            checked={strategy.kill_switch}
            disabled={busy}
            onChange={(e) => void run(() => setKillSwitchAction(strategy.id, e.target.checked))}
          />
          <span className="text-xs text-muted-foreground">{strategy.kill_switch ? "ON" : "off"}</span>
        </label>
      </td>

      <td className="py-3">
        {editing ? (
          <form action={saveLimits} className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              Max pos
              <input
                name="maxPositionSize"
                type="number"
                step="any"
                defaultValue={String(strategy.max_position_size)}
                className="mt-1 block w-24 rounded border px-2 py-1 text-xs"
              />
            </label>
            <label className="text-xs">
              Daily loss
              <input
                name="dailyLossLimit"
                type="number"
                step="any"
                defaultValue={String(strategy.daily_loss_limit)}
                className="mt-1 block w-24 rounded border px-2 py-1 text-xs"
              />
            </label>
            <Button size="sm" type="submit" disabled={busy}>
              Save
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="text-xs text-muted-foreground">
            max {String(strategy.max_position_size)} · loss {String(strategy.daily_loss_limit)}
            <Button size="sm" variant="ghost" className="ml-2" onClick={() => setEditing(true)}>
              Edit limits
            </Button>
          </div>
        )}
      </td>

      <td className="py-3">
        <code className="block max-w-[18rem] break-all rounded bg-muted px-2 py-1 text-xs">{webhookUrl}</code>
        <Button size="sm" variant="outline" className="mt-2" disabled={busy} onClick={regenerate}>
          Regenerate secret
        </Button>
        {revealed ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Secret (shown once): <code className="break-all font-mono">{revealed}</code>
          </p>
        ) : null}
      </td>
    </tr>
  );
}
