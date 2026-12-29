import { defineConfig } from "vitest/config";
import { alias } from "./vitest.config.js";

// Reads mainnet through public RPC endpoints, and runs the router demo once on testnet. Nothing is submitted to mainnet.
export default defineConfig({
  resolve: { alias },
  test: {
    include: ["packages/*/test/**/*.live.test.ts", "apps/web/test/**/*.live.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
