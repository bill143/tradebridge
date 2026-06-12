"use server";

import { revalidatePath } from "next/cache";
import {
  createStrategy,
  regenerateWebhookSecret,
  setKillSwitch,
  setStrategyActive,
  updateStrategyLimits,
} from "@/lib/strategies";

/**
 * Server Actions for the dashboard (SPEC §8). Each mutates via the data layer
 * and revalidates "/" so the server-rendered dashboard reflects the new state.
 */

export async function setActiveAction(id: string, active: boolean): Promise<void> {
  await setStrategyActive(id, active);
  revalidatePath("/");
}

export async function setKillSwitchAction(id: string, on: boolean): Promise<void> {
  await setKillSwitch(id, on);
  revalidatePath("/");
}

export async function updateLimitsAction(
  id: string,
  maxPositionSize: number,
  dailyLossLimit: number,
): Promise<void> {
  await updateStrategyLimits(id, maxPositionSize, dailyLossLimit);
  revalidatePath("/");
}

/** Rotate the secret and return it so the client can reveal it once (SPEC §8). */
export async function regenerateSecretAction(id: string): Promise<string> {
  const secret = await regenerateWebhookSecret(id);
  revalidatePath("/");
  return secret;
}

export async function createStrategyAction(formData: FormData): Promise<void> {
  const name = String(formData.get("name") ?? "").trim();
  const symbol = String(formData.get("symbol") ?? "").trim().toUpperCase();
  const maxPositionSize = Number(formData.get("maxPositionSize"));
  const dailyLossLimit = Number(formData.get("dailyLossLimit"));

  if (!name || !symbol || !Number.isFinite(maxPositionSize) || !Number.isFinite(dailyLossLimit)) {
    throw new Error("invalid strategy input");
  }

  await createStrategy({ name, symbol, maxPositionSize, dailyLossLimit });
  revalidatePath("/");
}
