import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync, chmodSync, copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The Stellar CLI runs `stellar wira …` as the program `stellar-wira` found on the PATH.
const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const { bin } = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { bin: Record<string, string> };

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "wira-plugin-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const run = (path: string, ...args: string[]) =>
  spawnSync("stellar-wira", args, {
    cwd: folder,
    encoding: "utf8",
    env: { ...process.env, PATH: [path, dirname(process.execPath), process.env.PATH].join(delimiter) },
  });

describe("the Stellar CLI plugin", () => {
  it("runs through a link on the PATH, from any folder", () => {
    symlinkSync(join(packageRoot, bin["stellar-wira"]!), join(folder, "stellar-wira"));
    const { status, stdout } = run(folder, "verify", "--offline");
    expect(stdout).toContain("same");
    expect(status).toBe(0);
    expect(run(folder, "check", "SolvBTC").status).toBe(2);
  });

  it("asks for a build when there is none", () => {
    const unbuilt = join(folder, "bin");
    mkdirSync(unbuilt);
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    copyFileSync(join(packageRoot, bin["stellar-wira"]!), join(unbuilt, "stellar-wira.js"));
    chmodSync(join(unbuilt, "stellar-wira.js"), 0o755);
    symlinkSync(join(unbuilt, "stellar-wira.js"), join(folder, "stellar-wira"));
    const { status, stderr } = run(folder, "stats");
    expect(stderr).toContain("npm run build");
    expect(status).toBe(1);
  });
});
