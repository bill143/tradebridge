import { Pool, types } from "pg";

// pg returns NUMERIC (OID 1700) as strings to preserve precision. The paper
// broker and risk checks do arithmetic on quantities, prices, and P&L, so we
// parse NUMERIC as JS numbers. Acceptable for a Phase 1A paper broker (small
// magnitudes, no money-grade precision requirement).
types.setTypeParser(1700, (value) => (value === null ? null : Number(value)));

let pool: Pool | undefined;

/** Lazily-created shared connection pool for the executor service. */
export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example and configure it.");
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
