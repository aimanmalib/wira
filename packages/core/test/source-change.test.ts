import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contractChange, sampleChange, SAMPLES, unifiedDiff, type Hunk } from "../src/source-change.js";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const [legacy, muxed] = [read(SAMPLES.before), read(SAMPLES.after)];
const lines = (source: string) => source.split("\n");
const side = (hunk: Hunk, left: "removed" | "added") => hunk.lines.filter(({ kind }) => kind !== left).map(({ text }) => text);

describe("the change between the two sample tokens", () => {
  const change = sampleChange(read);

  it("stands in both files at the lines it names, except for the renamed ones", () => {
    const renamed = SAMPLES.renames.reduce((source, [from, to]) => source.replaceAll(from, to), legacy);
    expect(change.length).toBeGreaterThan(0);
    for (const hunk of change) {
      const [before, after] = [side(hunk, "added"), side(hunk, "removed")];
      expect(lines(renamed).slice(hunk.before - 1, hunk.before - 1 + before.length)).toEqual(before);
      expect(lines(muxed).slice(hunk.after - 1, hunk.after - 1 + after.length)).toEqual(after);
    }
  });

  it("is all that separates the contracts, besides names, opening comments and tests", () => {
    const patched = lines(SAMPLES.renames.reduce((source, [from, to]) => source.replaceAll(from, to), legacy));
    for (const hunk of [...change].reverse()) patched.splice(hunk.before - 1, side(hunk, "added").length, ...side(hunk, "removed"));
    const contract = (all: string[]) => all.slice(0, all.indexOf("#[cfg(test)]")).filter((line) => !line.startsWith("//!"));
    expect(contract(patched)).toEqual(contract(lines(muxed)));
  });

  it("shows any other difference as well", () => {
    const other = muxed.replace("env.storage().instance().extend_ttl(", "env.storage().persistent().extend_ttl(");
    const found = sampleChange((path) => (path === SAMPLES.after ? other : read(path)));
    expect(other).not.toBe(muxed);
    expect(found).toHaveLength(change.length + 1);
  });
});

describe("a change in the format of diff", () => {
  it("names the lines and keeps the context asked for", () => {
    const change = contractChange("a\nb\nc\nd\ne\nf\ng\nold\n", "a\nB\nc\nd\ne\nf\ng\nnew\nmore\n", [], 1);
    expect(unifiedDiff(change)).toBe("@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n@@ -7,2 +7,3 @@\n g\n-old\n+new\n+more");
  });

  it("is empty when only names, the opening comment or the tests differ", () => {
    const before = "//! Old\nstruct Old;\n\n#[cfg(test)]\nmod test {}\n";
    expect(contractChange(before, "//! New\nstruct New;\n\n#[cfg(test)]\nmod other {}\n", [["Old", "New"]])).toEqual([]);
  });
});
