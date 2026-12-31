import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Files outside `apps/web` that the pages import, from the root of the repository. */
function imported(): string[] {
  const found = ["app", "components", "lib"].flatMap((folder) => {
    const from = resolve(root, "apps/web", folder);
    return readdirSync(from, { recursive: true, encoding: "utf8" })
      .filter((name) => /\.tsx?$/.test(name))
      .flatMap((name) => {
        const file = resolve(from, name);
        return [...readFileSync(file, "utf8").matchAll(/from "(\.[^"]+)"/g)].map(([, path]) => relative(root, resolve(dirname(file), path!)));
      });
  });
  return [...new Set(found)].filter((path) => !path.startsWith("apps/web/"));
}

it("the image of the site is built with every file that a page imports", () => {
  const rules = readFileSync(resolve(root, ".dockerignore"), "utf8").split("\n");
  const files = imported();
  expect(files).toContain("docs/images/wallet-paid.png");
  const left = files.filter((path) => rules.includes(path.split("/")[0]!) && !rules.includes(`!${path}`));
  expect(left).toEqual([]);
});
