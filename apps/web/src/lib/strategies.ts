import { randomBytes } from "node:crypto";
import type { Strategy } from "@tradebridge/shared";
import { getPool } from "@/lib/db";

/**
 * Strategy data-access layer (SPEC §5, §8).
 */

const STRATEGY_COLUMNS = `id, name, symbol, active, webhook_secret,
  max_position_size, daily_loss_limit, kill_switch, created_at, updated_at`;

/** A fresh 32-byte webhook secret as 64 hex chars (SPEC §5). */
function newWebhookSecret(): string {
  return randomBytes(32).toString("hex");
}

export async function listStrategies(): Promise<Strategy[]> {
  const { rows } = await getPool().query<Strategy>(
    `SELECT ${STRATEGY_COLUMNS} FROM strategies ORDER BY created_at`,
  );
  return rows;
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

export interface CreateStrategyInput {
  name: string;
  symbol: string;
  maxPositionSize: number;
  dailyLossLimit: number;
}

export async function createStrategy(input: CreateStrategyInput): Promise<Strategy> {
  const { rows } = await getPool().query<Strategy>(
    `INSERT INTO strategies (name, symbol, webhook_secret, max_position_size, daily_loss_limit)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${STRATEGY_COLUMNS}`,
    [input.name, input.symbol, newWebhookSecret(), input.maxPositionSize, input.dailyLossLimit],
  );
  const strategy = rows[0];
  if (!strategy) throw new Error("createStrategy: INSERT returned no row");
  return strategy;
}

/** Rotate the webhook secret and return the new value (shown once, SPEC §8). */
export async function regenerateWebhookSecret(id: string): Promise<string> {
  const { rows } = await getPool().query<{ webhook_secret: string }>(
    "UPDATE strategies SET webhook_secret = $2, updated_at = now() WHERE id = $1 RETURNING webhook_secret",
    [id, newWebhookSecret()],
  );
  const row = rows[0];
  if (!row) throw new Error("regenerateWebhookSecret: strategy not found");
  return row.webhook_secret;
}

export async function setStrategyActive(id: string, active: boolean): Promise<void> {
  await getPool().query("UPDATE strategies SET active = $2, updated_at = now() WHERE id = $1", [
    id,
    active,
  ]);
}

export async function setKillSwitch(id: string, on: boolean): Promise<void> {
  await getPool().query("UPDATE strategies SET kill_switch = $2, updated_at = now() WHERE id = $1", [
    id,
    on,
  ]);
}

export async function updateStrategyLimits(
  id: string,
  maxPositionSize: number,
  dailyLossLimit: number,
): Promise<void> {
  await getPool().query(
    "UPDATE strategies SET max_position_size = $2, daily_loss_limit = $3, updated_at = now() WHERE id = $1",
    [id, maxPositionSize, dailyLossLimit],
  );
}
