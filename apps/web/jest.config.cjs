/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  testEnvironment: "jsdom",
  roots: ["<rootDir>/src", "<rootDir>/tests"],
  // Load the repo-root .env (DATABASE_URL) before any test module is imported.
  setupFiles: ["<rootDir>/tests/setupEnv.cjs"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    // Resolve the workspace package to its TS source so ts-jest transforms it.
    "^@tradebridge/shared$": "<rootDir>/../../packages/shared/src/index.ts",
  },
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: { jsx: "react-jsx", module: "commonjs" } }],
  },
};
