import type { Strategy } from "@tradebridge/shared";
import { getPool } from "@/lib/db";

/**
 * Strategy data-access layer (SPEC §5, §8). Scaffolded with final signatures;
 * queries land in Phase 2 (webhook lookups) and Phase 4 (dashboard CRUD).
 */

export async function listStrategies(): Promise<Strategy[]> {
  throw new Error("listStrategies not implemented (Phase 4)");
}

/**
 * Load a strategy by its UUID for webhook ingestion (SPEC §6). Returns null when
 * the id is unknown or not a valid UUID (Postgres rejects malformed UUIDs with
 * SQLSTATE 22P02 — we treat that as "no such strategy" rather than a 500).
 */
export async function getStrategyById(id: string): Promise<Strategy | null> {
  try {
    const { rows } = await getPool().query<Strategy>(
      `SELECT id, name, symbol, active, webhook_secret,
              max_position_size, daily_loss_limit, kill_switch,
              created_at, updated_at
         FROM strategies
        WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  } catch (err) {
    if (err && typeof err === "object" && (err as { code?: string }).code === "22P02") {
      return null;
    }
    throw err;
  }
}

export async function regenerateWebhookSecret(_id: string): Promise<string> {
  throw new Error("regenerateWebhookSecret not implemented (Phase 4)");
}

export async function setStrategyActive(_id: string, _active: boolean): Promise<void> {
  throw new Error("setStrategyActive not implemented (Phase 4)");
}
