import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RouteOutcome, TokenRoute } from "@wira/core";
import { compare, describe as describeTry, type Tried } from "../src/try.js";

const saved = (JSON.parse(readFileSync(new URL("../../../atlas/routes.json", import.meta.url), "utf8")) as { tokens: TokenRoute[] }).tokens;
const named: RouteOutcome = { arrived: true, named: true, error: null };
const unnamed: RouteOutcome = { arrived: true, named: false, error: null };
const failed: RouteOutcome = { arrived: false, named: false, error: "refused" };
const PAYER = "GBFM2LZ7A6AL4A2OENSZLALYT6UNDHIHTLJQYCPTZV7A4X4BXWPPII3N";

/** What a run on mainnet gives when each token does what the saved test says. */
const agreeing = (): Tried[] => saved.map(({ contract, symbol, plain, muxed, deposit, twin_w, twin_m }) =>
  ({ contract, symbol, holder: PAYER, error: null, result: structuredClone({ ledger: 7, plain, muxed, deposit, twin_w, twin_m, signers: [PAYER] }) }));

function outputOf(rows: Tried[]) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  return { code: compare(rows), text: log.mock.calls.flat().join("\n") };
}
afterEach(() => { vi.restoreAllMocks(); });

describe("a run on mainnet beside the saved test", () => {
  it("agrees when each way does the same for each token", () => {
    const { code, text } = outputOf(agreeing());
    expect(code).toBe(0);
    expect(text).not.toContain("DIFFERENT");
    expect(text).toContain(`in a simulation: ${saved.filter(({ route }) => route === "direct").length} of ${saved.length} tokens`);
    expect(text).toContain("Nothing was signed or sent.");
  });

  it.each(["plain", "muxed", "deposit", "twin_w", "twin_m"] as const)("differs when only %s does something else", (way) => {
    for (const key of ["arrived", "named"] as const) {
      const rows = agreeing();
      rows[3]!.result![way][key] = !rows[3]!.result![way][key];
      const { code, text } = outputOf(rows);
      expect(code).toBe(1);
      expect(text).toContain(`DIFFERENT  ${rows[3]!.contract}`);
    }
  });

  it("accepts a token that nobody holds only when no payment of it worked in the test", () => {
    const without = (route: (token: TokenRoute) => boolean) => {
      const rows = agreeing();
      const row = rows[saved.findIndex(route)]!;
      Object.assign(row, { holder: null, result: null, error: "nobody holds it" });
      return outputOf(rows).code;
    };
    expect(without(({ route }) => route === "none")).toBe(0);
    expect(without(({ route }) => route !== "none")).toBe(1);
  });
});

describe("the lines about one token", () => {
  const row = (ways: Partial<NonNullable<Tried["result"]>>): Tried => ({
    contract: saved[0]!.contract, symbol: "TKN", holder: PAYER, error: null,
    result: { ledger: 7, plain: unnamed, muxed: failed, deposit: failed, twin_w: named, twin_m: named, signers: [PAYER], ...ways },
  });

  it("say what each way did and who signs", () => {
    expect(describeTry(row({})).split("\n").slice(1)).toEqual([
      "  number in the address   fails",
      "  the customer's address  fails",
      "  the twin of the token   names the customer",
      "  who has to sign         the payer only",
    ]);
    expect(describeTry(row({ muxed: unnamed }))).toContain("number in the address   arrives without the number");
  });

  it("need both kinds of address for the twin", () => {
    expect(describeTry(row({ twin_m: failed }))).toContain("the twin of the token   fails");
  });

  it("leave our contracts out for a token that keeps the number", () => {
    expect(describeTry(row({ muxed: named }))).not.toMatch(/customer's address|twin/);
  });

  it("name every other signer", () => {
    expect(describeTry(row({ signers: [PAYER, "GOTHER"] }))).toContain(`${PAYER}, GOTHER`);
  });
});
