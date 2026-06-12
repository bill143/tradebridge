/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/src", "<rootDir>/tests"],
  // Load the repo-root .env (DATABASE_URL) before any test module is imported.
  setupFiles: ["<rootDir>/tests/setupEnv.cjs"],
  // Resolve the workspace package to its TS source so ts-jest can transform it
  // (the package "main" points at src/index.ts; there is no build step in dev).
  moduleNameMapper: {
    "^@tradebridge/shared$": "<rootDir>/../../packages/shared/src/index.ts",
  },
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: { module: "commonjs" } }],
  },
};
