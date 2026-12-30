import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { supplyText } from "@wira/core";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { repoPath } from "../src/files.js";
import { loadSupply } from "../src/supply-files.js";
import { SUPPLY_GUIDE, supplyFacts } from "../src/supply-text.js";

const atlas = loadAtlas();
const { supply, problems, report, sentence } = loadSupply(atlas);
const page = readFileSync(repoPath(SUPPLY_GUIDE), "utf8");

describe("docs/supply.md", () => {
  it("is what the saved readings give, so one changed value shows", () => {
    expect(problems).toEqual([]);
    expect(`${report}\n`).toBe(page);
    const edited = structuredClone(supply);
    edited.tokens[0]!.supply = `${BigInt(edited.tokens[0]!.supply!) * 2n}`;
    expect(`${loadSupply(atlas, edited).report}\n`).not.toBe(page);
  });

  it("has a row for each custom token, those with a public label first", () => {
    const rows = page.split("\n").filter((line) => /\| `C[A-Z2-7]{55}` \|/.test(line));
    const contracts = rows.map((line) => /`(C[A-Z2-7]{55})`/.exec(line)![1]!);
    expect([...contracts].sort()).toEqual([...atlas.sample.custom].sort());
    const labelled = rows.map((line) => !line.includes("| no public label |"));
    expect(labelled).toEqual([...labelled].sort((a, b) => Number(b) - Number(a)));
    expect(labelled.filter(Boolean)).toHaveLength(atlas.tokens.filter(({ contract, label }) => label && atlas.sample.custom.includes(contract)).length);
  });

  it("holds only counts and ledgers of the readings", () => {
    const check = (text: string) => unsupportedClaims(text, atlas, undefined, undefined, supply.tokens.map(({ ledger }) => ledger), supplyFacts(supply, atlas));
    expect(check(page)).toEqual([]);
    expect(check(sentence)).toEqual([]);
  });
});

it("the README states the supplies of the file, with their ledgers", () => {
  expect(readFileSync(repoPath("README.md"), "utf8").replace(/\s+/g, " ")).toContain(sentence);
  const quoted = supply.tokens.filter((token) => sentence.includes(`${supplyText(token)} ${token.symbol}`));
  expect(quoted.length).toBeGreaterThan(1);
  expect(sentence).toContain(String(supply.to_ledger));
});
