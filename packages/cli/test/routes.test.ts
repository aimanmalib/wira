import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { repoPath } from "../src/files.js";
import { loadRoutes } from "../src/routes-files.js";
import { reached, ROUTES_GUIDE, routeFacts, untestedClaims } from "../src/routes-text.js";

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
  });

  it("holds no address that somebody could pay by mistake: only the tokens themselves", () => {
    const tokens = new Set(routes.tokens.map(({ contract }) => contract));
    for (const [address] of page.matchAll(/\b[CWGM][A-Z2-7]{55,}\b/g)) expect(tokens).toContain(address);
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
