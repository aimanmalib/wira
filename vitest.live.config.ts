import { defineConfig } from "vitest/config";

// Reads mainnet through public RPC endpoints. Nothing is submitted.
export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.live.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
