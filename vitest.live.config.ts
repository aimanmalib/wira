import { defineConfig } from "vitest/config";

// Reads mainnet through public RPC endpoints, and runs the router demo once on testnet. Nothing is submitted to mainnet.
export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.live.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
