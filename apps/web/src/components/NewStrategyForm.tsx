"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { createStrategyAction } from "@/app/actions";

/**
 * Create-strategy form (SPEC §8, §13 step 5). Submits to the createStrategy
 * Server Action, which revalidates "/" so the new row appears, then resets.
 */
export function NewStrategyForm(): JSX.Element {
  const formRef = React.useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={async (formData) => {
        await createStrategyAction(formData);
        formRef.current?.reset();
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <label className="text-sm">
        Name
        <input
          name="name"
          required
          className="mt-1 block w-40 rounded border px-2 py-1 text-sm"
          placeholder="My strategy"
        />
      </label>
      <label className="text-sm">
        Symbol
        <input
          name="symbol"
          required
          className="mt-1 block w-28 rounded border px-2 py-1 font-mono text-sm uppercase"
          placeholder="AAPL"
        />
      </label>
      <label className="text-sm">
        Max position
        <input
          name="maxPositionSize"
          type="number"
          step="any"
          min="0"
          defaultValue="100"
          required
          className="mt-1 block w-28 rounded border px-2 py-1 text-sm"
        />
      </label>
      <label className="text-sm">
        Daily loss
        <input
          name="dailyLossLimit"
          type="number"
          step="any"
          min="0"
          defaultValue="500"
          required
          className="mt-1 block w-28 rounded border px-2 py-1 text-sm"
        />
      </label>
      <Button type="submit">Add strategy</Button>
    </form>
  );
}
