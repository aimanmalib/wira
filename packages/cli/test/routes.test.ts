import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { repoPath } from "../src/files.js";
import { loadRoutes } from "../src/routes-files.js";
import { outcomeTable, reached, ROUTES_GUIDE, routeFacts, untestedClaims, worksFor, wrongGrowth } from "../src/routes-text.js";

const atlas = loadAtlas();
const { routes, problems, report } = loadRoutes(atlas);
const page = readFileSync(repoPath(ROUTES_GUIDE), "utf8");
const n = reached(routes);
const all = routes.totals.tokens;

describe("docs/routes.md", () => {
  it("is what the saved test gives", () => {
    expect(problems).toEqual([]);
    expect(`${report}\n`).toBe(page);
    const edited = structuredClone(routes);
    edited.tokens[0]!.route = "none";
    expect(loadRoutes(atlas, edited).problems).not.toEqual([]);
  });

  it("holds only counts and ledgers that the test gives", () => {
    const check = (text: string) => unsupportedClaims(text, atlas, undefined, undefined, [routes.ledger], routeFacts(routes));
    expect(check(page)).toEqual([]);
    expect(check(`a test found ${n} of the ${all}`)).toEqual([]);
    expect(check(`a test found ${n + 1} of the ${all}`)).toHaveLength(1);
    expect(unsupportedClaims(`${n} of the ${all}`, atlas)).toHaveLength(1);
    const twinOnly = routes.tokens.filter(({ route }) => route === "router").length;
    expect(check(`${twinOnly} of the ${n} go through a twin in the test`)).toEqual([]);
    expect(check(`${twinOnly + 1} of the ${n} go through a twin in the test`)).toHaveLength(1);
  });

  it("gives a count for each contract, and a text that repeats one has to call it a test", () => {
    const works = worksFor(routes);
    for (const count of Object.values(works)) {
      expect(routeFacts(routes)).toContain(`${count} of ${all}`);
      expect(untestedClaims(`It works for ${count} of the ${all}.`, routes)).toHaveLength(1);
      expect(untestedClaims(`It works for ${count} of the ${all} in the test.`, routes)).toEqual([]);
      expect(untestedClaims(`On mainnet now, in a simulation, it works for ${count} of the ${all}.`, routes)).toEqual([]);
    }
    const one = structuredClone(routes);
    one.tokens.find(({ twin_m }) => twin_m.named)!.twin_m.named = false;
    expect(worksFor(one)).toEqual({ ...works, twin: works.twin - 1 });
  });

  it("holds no address that somebody could pay by mistake: only the tokens themselves", () => {
    const tokens = new Set(routes.tokens.map(({ contract }) => contract));
    for (const [address] of page.matchAll(/\b[CWGM][A-Z2-7]{55,}\b/g)) expect(tokens).toContain(address);
  });
});

describe("the table that opens the README", () => {
  it("is what the atlas and the test give", () => {
    const table = outcomeTable(atlas, routes);
    expect(readFileSync(repoPath("README.md"), "utf8")).toContain(`\n${table}\n`);
    expect(untestedClaims(table, routes)).toEqual([]);
  });

  it("counts each token once in both columns", () => {
    const cells = outcomeTable(atlas, routes).split("\n").slice(2).map((row) => row.replaceAll("*", "").split("|").slice(2, 4).map(Number));
    for (const column of [0, 1]) expect(cells.reduce((sum, row) => sum + row[column]!, 0)).toBe(all);
    expect(cells[0]).toEqual([atlas.totals.w.verdicts.tags_id, n]);
  });
});

describe("untestedClaims", () => {
  it("wants the word test next to the number of tokens reached", () => {
    expect(untestedClaims(`In a test, ${n} of the\n${all} tokens work.`, routes)).toEqual([]);
    expect(untestedClaims(`| **${n} of ${all}**, tested |`, routes)).toEqual([]);
    expect(untestedClaims(`Now ${n} of ${all} work.`, routes)).toHaveLength(1);
    expect(untestedClaims(`This was a test. With Wira, ${n} of the ${all} work.`, routes)).toHaveLength(1);
    expect(untestedClaims(`| a test |\n| ${n}/${all} |`, routes)).toHaveLength(1);
    expect(untestedClaims(`the latest ${n} of ${all}`, routes)).toHaveLength(1);
    expect(untestedClaims(page, routes)).toEqual([]);
  });
});

describe("wrongGrowth", () => {
  it("wants the two figures of the test, also over a line break", () => {
    const { direct } = routes.totals;
    expect(wrongGrowth(`In that test, ${direct} became\n${n}.`, routes)).toEqual([]);
    expect(wrongGrowth(`In that test, ${direct} became ${n - 1}.`, routes)).toHaveLength(1);
    expect(wrongGrowth(`In that test, ${direct + 1} became ${n}.`, routes)).toHaveLength(1);
  });
});
