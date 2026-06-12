// Jest setupFile: load the repo-root .env into THIS sandbox's process.env so
// tests get DATABASE_URL. We parse and assign directly rather than using
// process.loadEnvFile, because that built-in mutates the real (root) process.env
// while jest hands each test file a snapshot copy — so the built-in's writes are
// invisible inside the test. Minimal parser; no external dependency.
const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const envPath = join(__dirname, "..", "..", "..", ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue; // skip blanks and comments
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
