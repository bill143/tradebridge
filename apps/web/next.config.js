const { existsSync } = require("node:fs");
const { join } = require("node:path");

// Next.js only auto-loads .env files from the app directory, not the monorepo
// root. Load the repo-root .env here (same approach as packages/db migrate.ts)
// so dev/start need no pre-set DATABASE_URL. process.loadEnvFile is built in on
// Node >= 20.12 and never overrides variables already set in the environment.
const ROOT_ENV = join(__dirname, "..", "..", ".env");
if (typeof process.loadEnvFile === "function" && existsSync(ROOT_ENV)) {
  process.loadEnvFile(ROOT_ENV);
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Compile the in-repo shared package's TypeScript source on the fly.
  transpilePackages: ["@tradebridge/shared"],
};

module.exports = nextConfig;
