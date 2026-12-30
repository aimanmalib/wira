import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditRoutes, countRoutes, routeOf, ROUTE_BUILDS, twinWorks, type RouteOutcome, type Routes } from "../src/routes.js";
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

  it("counts a twin only when both kinds of address name the customer", () => {
    expect(twinWorks({ twin_w: yes, twin_m: yes })).toBe(true);
    for (const bad of [unnamed, no]) {
      expect(twinWorks({ twin_w: bad, twin_m: yes })).toBe(false);
      expect(twinWorks({ twin_w: yes, twin_m: bad })).toBe(false);
    }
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
    // The five contracts that the test runs, as the saved file names them.
    expect([...ROUTE_BUILDS].sort()).toEqual(Object.keys(saved().wasm).sort());
    for (const build of ROUTE_BUILDS) {
      expect(after(({ wasm }) => { wasm[build] = "0".repeat(64); })).toContain(`another build of ${build}.wasm`);
    }
    const { wasm } = saved();
    expect(auditRoutes(saved(), atlas, sums.replace(wasm.deposit, wasm.router))).toHaveLength(1);
  });

  it("does not pass without the payments through the twin, or when they contradict the plain one", () => {
    for (const way of ["twin_w", "twin_m"] as const) {
      expect(after(({ tokens }) => { delete (tokens[0] as Partial<(typeof tokens)[0]>)[way]; })).toContain("not tested through its twin");
    }
    expect(after(({ tokens }) => { tokens.find(({ plain }) => !plain.arrived)!.twin_w.arrived = true; })).toContain("where a plain payment fails");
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
