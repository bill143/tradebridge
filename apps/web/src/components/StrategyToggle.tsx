"use client";

import * as React from "react";

interface StrategyToggleProps {
  active: boolean;
  onToggle?: (next: boolean) => void;
  disabled?: boolean;
}

/**
 * Active on/off switch for a strategy (SPEC §8). Scaffold renders a controlled
 * checkbox; the persistence call (setStrategyActive) is wired in Phase 4.
 */
export function StrategyToggle({ active, onToggle, disabled }: StrategyToggleProps): JSX.Element {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={active}
        disabled={disabled}
        onChange={(e) => onToggle?.(e.target.checked)}
        className="h-4 w-4 accent-primary"
      />
      <span className="text-sm text-muted-foreground">{active ? "Active" : "Inactive"}</span>
    </label>
  );
}
