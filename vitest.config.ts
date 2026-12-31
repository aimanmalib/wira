import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** The import alias of the site, as in apps/web/tsconfig.json. */
export const alias = { "@": fileURLToPath(new URL("apps/web", import.meta.url)) };

// Tests that need a Stellar RPC are named *.live.test.ts and run separately.
const exclude = ["**/node_modules/**", "**/dist/**", "**/*.live.test.ts"];

/** Tests of the packages that replace nothing, such as a module, a clock or `fetch`. They can share the modules they load. */
const replaces = /\bvi\.(mock|doMock|stub|spyOn|useFakeTimers|setSystemTime)|process\.(env|exitCode)[^=;\n]*=[^=]|globalThis\./;
const shared = ["packages/core/test", "packages/cli/test"]
  .flatMap((folder) => readdirSync(new URL(folder, import.meta.url)).map((name) => `${folder}/${name}`))
  .filter((file) => file.endsWith(".test.ts") && !file.endsWith(".live.test.ts"))
  .filter((file) => !replaces.test(readFileSync(new URL(file, import.meta.url), "utf8")));

export default defineConfig({
  test: {
    projects: [
      { extends: true, test: { name: "shared", include: shared, exclude, isolate: false } },
      {
        extends: true,
        test: { name: "alone", include: ["packages/*/test/**/*.test.ts", "apps/web/test/**/*.test.ts"], exclude: [...exclude, ...shared] },
      },
    ],
    // The command line tests start a Node process per call, which is slow on a busy machine.
    testTimeout: 120_000,
  },
  resolve: { alias },
});
