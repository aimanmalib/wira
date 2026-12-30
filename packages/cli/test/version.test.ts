import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { repoPath } from "../src/files.js";

const text = (path: string) => readFileSync(repoPath(path), "utf8");
interface Manifest {
  version: string;
  workspaces: string[];
  dependencies?: Record<string, string>;
}
const manifest = (folder: string) => JSON.parse(text(`${folder}/package.json`)) as Manifest;

const released = /^## (\S+)/m.exec(text("CHANGELOG.md"))?.[1];
const folders = manifest(".").workspaces;

it("the newest changelog entry has a version number", () => {
  expect(released).toMatch(/^\d+\.\d+\.\d+$/);
});

it.each([".", ...folders])("the package in %s has the version of the changelog", (folder) => {
  const { version, dependencies = {} } = manifest(folder);
  expect(version).toBe(released);
  for (const [name, wanted] of Object.entries(dependencies)) {
    if (name.startsWith("@wira/")) expect(wanted, name).toBe(released);
  }
});

it("the lock file has the same versions", () => {
  const { version, packages } = JSON.parse(text("package-lock.json")) as Manifest & { packages: Record<string, Manifest> };
  expect(version).toBe(released);
  for (const folder of ["", ...folders]) expect(packages[folder]?.version, folder || "root").toBe(released);
});

it.each(["README.md", "docs/api.md"])("%s names the action at this version", (file) => {
  const named = [...text(file).matchAll(/wira-check@v(\S+)/g)].map((match) => match[1]);
  expect(named.length).toBeGreaterThan(0);
  expect(new Set(named)).toEqual(new Set([released]));
});
