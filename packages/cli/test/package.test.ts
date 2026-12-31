import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lockedPaths, stagePackage } from "../../../scripts/release/package.js";
import { repoPath } from "../src/files.js";

const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

describe("the package that runs without a clone", () => {
  let folder: string;
  let stage: string;
  let files: string[];
  // More than a thousand files, which a busy machine does not copy in the ten seconds that a hook gets.
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "wira-package-"));
    stage = join(folder, "package");
    mkdirSync(stage);
    stagePackage(repoPath("."), stage);
    files = readdirSync(stage, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(stage.length + 1));
  }, 120_000);
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("runs from another folder with nothing but its own files", () => {
    const { bin } = readJson(join(stage, "package.json"));
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(stage, bin.wira), "verify", "--offline"], { cwd: folder, encoding: "utf8" });
    expect(stderr).toBe("");
    expect(stdout).toContain("tokens and the totals follow from atlas/evidence");
    expect(status).toBe(0);
  });

  it("holds the contract builds that a try on mainnet creates", () => {
    expect(files).toEqual(expect.arrayContaining(["deposit_factory", "twin_factory", "twin", "deposit"].map((name) => `fixtures/own-wasm/${name}.wasm`)));
  });

  it("has the version and the commands of the repository", () => {
    const { version, bin, private: unpublished } = readJson(join(stage, "package.json"));
    expect(version).toBe(readJson(repoPath("package.json")).version);
    expect(Object.keys(bin)).toEqual(Object.keys(readJson(repoPath("packages/cli/package.json")).bin));
    expect(unpublished).toBe(true);
  });

  it("holds the raised versions, and the SDK inside asks for them", () => {
    const { overrides } = readJson(repoPath("package.json"));
    const raised = overrides["@stellar/stellar-sdk"];
    expect(readJson(join(stage, "node_modules/@stellar/stellar-sdk/package.json")).dependencies).toMatchObject(raised);
    for (const [name, version] of Object.entries(raised)) {
      expect(readJson(join(stage, "node_modules", name, "package.json")).version, name).toBe(version);
    }
  });

  it("leaves out tests, types, source maps and the snapshots", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => /\.(map|[cm]?ts|tsbuildinfo)$|\.test\.|^atlas\/snapshots/.test(file))).toEqual([]);
  });

  it("leaves out the builds of the SDK that the command does not load", () => {
    const sdk = files.filter((file) => file.startsWith("node_modules/@stellar/stellar-sdk/"));
    expect(new Set(sdk.filter((file) => file.includes("/lib/")).map((file) => file.split("/")[4]))).toEqual(new Set(["esm"]));
    expect(sdk.filter((file) => file.split("/")[3] === "dist")).toEqual([]);
  });

  it.each([["packages/cli", "packages/cli"], ["packages/core", "node_modules/@wira/core"]])("holds one built file for each source in %s", (source, packed) => {
    const sources = readdirSync(repoPath(`${source}/src`)).map((file) => `${packed}/dist/${file.replace(/\.ts$/, ".js")}`);
    expect(files.filter((file) => file.startsWith(`${packed}/dist/`)).sort()).toEqual(sources.sort());
  });

  it("names no folder of the machine that built it", () => {
    const own = files.filter((file) => !file.startsWith("node_modules/") || file.startsWith("node_modules/@wira/"));
    expect(own.filter((file) => readFileSync(join(stage, file)).includes(repoPath(".")))).toEqual([]);
  });

  it("keeps the licence of each package inside", () => {
    const packages = files.filter((file) => /^node_modules\/(@[^/]+\/)?[^/]+\/package\.json$/.test(file) && !file.includes("@wira/"));
    expect(packages.length).toBeGreaterThan(10);
    const silent = packages.filter((file) => {
      const root = file.slice(0, -"package.json".length);
      const texts = files.filter((name) => name.startsWith(root) && /^(licen[cs]e|readme)[^/]*$/i.test(name.slice(root.length)));
      return !texts.some((name) => /permission is hereby granted|apache license|redistribution and use/i.test(readFileSync(join(stage, name), "utf8")));
    });
    expect(silent).toEqual([]);
  });
});

describe("the packages that a name leads to", () => {
  const locked = {
    "node_modules/a": { dependencies: { b: "2", c: "1" } },
    "node_modules/a/node_modules/b": { dependencies: { c: "1", e: "2" } },
    "node_modules/a/node_modules/e": {},
    "node_modules/b": {},
    "node_modules/c": { optionalDependencies: { a: "1", d: "1" } },
    "node_modules/d": {},
    "node_modules/e": {},
    "node_modules/unused": {},
  };

  it("takes the nearest one, follows optional ones and ends in a circle", () => {
    const nested = ["node_modules/a/node_modules/b", "node_modules/a/node_modules/e"];
    expect(lockedPaths(locked, ["a"])).toEqual(["node_modules/a", ...nested, "node_modules/c", "node_modules/d"]);
  });

  it("refuses a name that is not locked", () => {
    expect(() => lockedPaths({ "node_modules/a": { dependencies: { gone: "1" } } }, ["a"])).toThrow("package-lock.json has no gone");
  });
});
