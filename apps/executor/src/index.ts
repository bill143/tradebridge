/**
 * Executor service entry point (SPEC §7).
 *
 * Phase 1A scaffold: wires up the polling loop and graceful shutdown. The actual
 * queue consumer (pollOnce) is a no-op until Phase 3, so running this today just
 * idles without touching the database.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { closePool, getPool } from "./db";
import { pollOnce } from "./queue";

// Load the repo-root .env (same approach as packages/db migrate.ts) so a manual
// run needs no pre-set environment. process.loadEnvFile is built in on Node >=
// 20.12 and never overrides variables already set (CI/production still win);
// on older runtimes we silently skip. Works from src/ (tsx) and dist/ (tsc)
// alike — both sit three levels below the repo root.
const ROOT_ENV = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", ".env");
if (typeof process.loadEnvFile === "function" && existsSync(ROOT_ENV)) {
  process.loadEnvFile(ROOT_ENV);
}

const POLL_INTERVAL_MS = Number(process.env.EXECUTOR_POLL_INTERVAL_MS ?? "1000");

let running = true;

async function loop(): Promise<void> {
  const pool = getPool();
  console.log(`[executor] started — polling every ${POLL_INTERVAL_MS}ms`);

  while (running) {
    try {
      const processed = await pollOnce(pool);
      if (processed > 0) {
        console.log(`[executor] processed ${processed} alert(s)`);
      }
    } catch (err) {
      // SPEC §14: log errors, never expose secrets/stack traces downstream.
      console.error("[executor] poll cycle failed:", err instanceof Error ? err.message : err);
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function shutdown(signal: string): Promise<void> {
  console.log(`[executor] received ${signal}, shutting down...`);
  running = false;
  await closePool();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

loop().catch((err: unknown) => {
  console.error("[executor] fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
