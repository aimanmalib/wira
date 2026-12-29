import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** The import alias of the site, as in apps/web/tsconfig.json. */
export const alias = { "@": fileURLToPath(new URL("apps/web", import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
    // Tests that need a Stellar RPC are named *.live.test.ts and run separately.
    exclude: ["**/node_modules/**", "**/dist/**", "**/*.live.test.ts"],
    // The command line tests start a Node process per call, which is slow on a busy machine.
    testTimeout: 120_000,
  },
});
