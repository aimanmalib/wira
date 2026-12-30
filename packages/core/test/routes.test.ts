import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditRoutes, countRoutes, routeOf, type RouteOutcome, type Routes } from "../src/routes.js";
import type { Atlas } from "../src/stats.js";

const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
const atlas = JSON.parse(read("atlas/mainnet.json")) as Atlas;
const sums = read("fixtures/own-wasm/SHA256SUMS");
const saved = () => JSON.parse(read("atlas/routes.json")) as Routes;
/** The problems after one change to the saved file. */
const after = (change: (routes: Routes) => void) => {
  const routes = saved();
  change(routes);
  return auditRoutes(routes, atlas, sums).join("\n");
};

describe("routeOf", () => {
  const yes: RouteOutcome = { arrived: true, named: true, error: null };
  const unnamed: RouteOutcome = { arrived: true, named: false, error: null };
  const no: RouteOutcome = { arrived: false, named: false, error: "Error(Contract, #1)" };

  it("takes the first way that arrives and names the id", () => {
    expect(routeOf({ muxed: yes, deposit: yes, router: yes })).toBe("direct");
    expect(routeOf({ muxed: no, deposit: yes, router: yes })).toBe("deposit");
    expect(routeOf({ muxed: no, deposit: no, router: yes })).toBe("router");
    expect(routeOf({ muxed: no, deposit: no, router: no })).toBe("none");
  });

  it("does not count money that arrives without the id", () => {
    expect(routeOf({ muxed: unnamed, deposit: yes, router: yes })).toBe("deposit");
    expect(routeOf({ muxed: unnamed, deposit: unnamed, router: unnamed })).toBe("none");
  });
});

describe("atlas/routes.json", () => {
  it("covers the custom tokens of the atlas, and was made with the builds of this repository", () => {
    expect(auditRoutes(saved(), atlas, sums)).toEqual([]);
    const { direct, deposit, router, none, tokens } = countRoutes(saved().tokens);
    expect(direct + deposit + router + none).toBe(tokens);
    expect(tokens).toBe(atlas.sample.custom.length);
  });

  it("does not pass with another token, one too few or one twice", () => {
    expect(after(({ tokens }) => { tokens[0]!.contract = tokens[0]!.contract.replace(/.$/, "A"); })).toMatch(/is not a custom token.*\n.*was not tested/);
    expect(after(({ tokens }) => { tokens.pop(); })).toContain("was not tested");
    expect(after(({ tokens }) => { tokens.push(tokens[0]!); })).toContain("listed twice");
  });

  it("does not pass with another build", () => {
    for (const build of ["router", "deposit", "deposit_factory"] as const) {
      expect(after(({ wasm }) => { wasm[build] = "0".repeat(64); })).toContain(`another build of ${build}.wasm`);
    }
    const { wasm } = saved();
    expect(auditRoutes(saved(), atlas, sums.replace(wasm.deposit, wasm.router))).toHaveLength(1);
  });

  it("does not pass when a way, a payment or a total was edited", () => {
    const first = (routes: Routes, route: string) => routes.tokens.find((token) => token.route === route)!;
    expect(after((routes) => { first(routes, "none").route = "deposit"; })).toContain("does not follow from its payments");
    expect(after((routes) => { first(routes, "direct").muxed.named = false; })).toContain("does not fit the verdict tags_id");
    expect(after((routes) => { first(routes, "router").muxed.arrived = true; })).toContain("does not fit the verdict rejects");
    expect(after(({ totals }) => { totals.router += 1; })).toContain("totals: router");
    expect(after((routes) => { routes.ledger = atlas.ledger - 1; })).toContain("before the atlas");
    expect(after((routes) => { routes.network = "testnet"; })).toContain("network testnet");
    expect(after(({ tokens }) => { tokens[0]!.symbol = "OTHER"; })).toContain("symbol OTHER");
  });
});
