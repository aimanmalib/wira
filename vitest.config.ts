import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
    // Tests that need a Stellar RPC are named *.live.test.ts and run separately.
    exclude: ["**/node_modules/**", "**/dist/**", "**/*.live.test.ts"],
    // The command line tests start a Node process per call, which is slow on a busy machine.
    testTimeout: 30_000,
  },
});
