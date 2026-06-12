import { Pool } from "pg";

/**
 * Shared pg Pool for the web app. In Next.js dev the module can be re-evaluated
 * on hot reload, so we cache the pool on globalThis to avoid exhausting
 * connections.
 */
const globalForDb = globalThis as unknown as { __tradebridgePool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.__tradebridgePool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example and configure it.");
    }
    globalForDb.__tradebridgePool = new Pool({ connectionString });
  }
  return globalForDb.__tradebridgePool;
}

/** Close and clear the cached pool. Used by tests to release connections. */
export async function closePool(): Promise<void> {
  if (globalForDb.__tradebridgePool) {
    await globalForDb.__tradebridgePool.end();
    globalForDb.__tradebridgePool = undefined;
  }
}
