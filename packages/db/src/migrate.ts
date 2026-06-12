/**
 * Minimal forward-only migration runner. Applies every *.sql file in
 * ../migrations in lexical order, recording applied files in schema_migrations
 * so re-runs are idempotent.
 *
 * Usage: DATABASE_URL=postgres://... pnpm --filter @tradebridge/db migrate
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, "..", "migrations");
// Repo root is three levels up from packages/db/src.
const ROOT_ENV = join(__dirname, "..", "..", "..", ".env");

/**
 * Load the repo-root .env into process.env if present, without any external
 * dependency. process.loadEnvFile is built in on Node >= 20.12 / 21.7; on older
 * runtimes we silently skip and rely on a pre-set DATABASE_URL (e.g. in CI).
 */
function loadRootEnv(): void {
  if (typeof process.loadEnvFile === "function" && existsSync(ROOT_ENV)) {
    process.loadEnvFile(ROOT_ENV);
  }
}

async function main(): Promise<void> {
  loadRootEnv();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example and configure it.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const { rowCount } = await client.query(
        "SELECT 1 FROM schema_migrations WHERE filename = $1",
        [file],
      );
      if (rowCount && rowCount > 0) {
        console.log(`✓ already applied: ${file}`);
        continue;
      }

      const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
      console.log(`→ applying: ${file}`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`✓ applied: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log("Migrations complete.");
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
