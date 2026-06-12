// Jest setupFile: load the repo-root .env into THIS sandbox's process.env so
// DB integration tests get DATABASE_URL. Parse + assign directly (jest gives
// each test file a snapshot of process.env, so process.loadEnvFile's writes to
// the real process.env are invisible here). Minimal parser; no dependency.
const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const envPath = join(__dirname, "..", "..", "..", ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
