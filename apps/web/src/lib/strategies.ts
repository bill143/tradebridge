import type { Strategy } from "@tradebridge/shared";

/**
 * Strategy data-access layer (SPEC §5, §8). Scaffolded with final signatures;
 * queries land in Phase 2 (webhook lookups) and Phase 4 (dashboard CRUD).
 */

export async function listStrategies(): Promise<Strategy[]> {
  throw new Error("listStrategies not implemented (Phase 4)");
}

export async function getStrategyById(_id: string): Promise<Strategy | null> {
  throw new Error("getStrategyById not implemented (Phase 2)");
}

export async function regenerateWebhookSecret(_id: string): Promise<string> {
  throw new Error("regenerateWebhookSecret not implemented (Phase 4)");
}

export async function setStrategyActive(_id: string, _active: boolean): Promise<void> {
  throw new Error("setStrategyActive not implemented (Phase 4)");
}
