import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readConfig, readTry, type Json } from "../src/index.js";

const FUND = "CBOOCGZSVRSZFRE4U2NWR2B4RXYVJWRCBTGOUD2JPI2TDJPWMTJX7FZP";
const TWIN = "CAMWPDOJ36GACSX3SKXFAZEEUKOIATDWTYOLPESYDCXYSHCIN7FLVXMI";
const FACTORY = "CCPJR46K6GIIDOYS3FDPEF2NVILUJ43M5RUY7MNKGMKXAKOXFQE4YDCF";
const CALLER = "GALAXYVOIDAOPZTDLHILAJQKCVVFMD4IKLXLSZV5YHO7VY74IWZILUTO";
const HOLDER = "GBFM2LZ7A6AL4A2OENSZLALYT6UNDHIHTLJQYCPTZV7A4X4BXWPPII3N";
const ID = "4815162342";
const context = { ledger: 66289642, token: FUND, id: ID, caller: CALLER, twin: TWIN, factory: FACTORY };

const units = (...values: number[]): Json[] => values.map((value) => ({ i128: String(value) }));
const failed: Json = { error: { context: "invalid_action" } };

/** Answers of a token that pays plain addresses only, as mainnet gave them for a Spiko fund on 31 December 2026. */
function answers(changes: Record<string, Json> = {}): Map<string, Json> {
  const [w0, w1, w2, w3, w4] = units(10, 11, 11, 11, 12);
  const [m0, m1] = units(5, 6);
  const calls = { w0, plain: "void", w1, muxed: failed, w2, to_customer: failed, sweep: { error: { contract: 3 } }, w3, open: { address: TWIN }, twin_w: "void", w4, m0, twin_m: "void", m1 };
  return new Map(Object.entries({ ...calls, ...changes }) as [string, Json][]);
}

const event = (contract: string, id: string | null, counted = true, type = "contract"): Json => ({
  in_successful_contract_call: counted,
  event: {
    contract_id: contract,
    type,
    body: { v0: { topics: [{ symbol: "transfer" }], data: id === null ? { i128: "1" } : { map: [{ key: { symbol: "to_muxed_id" }, val: { u64: id } }] } } },
  },
});
const signature = (kind: string, address: string): Json => ({ credentials: { [kind]: { address, signature: "void" } } });

describe("one payment in a real token, read from the answer of the node", () => {
  it("tells which way reached the recipient and named the customer", () => {
    const result = readTry(answers(), [event(FUND, null), event(TWIN, ID), event(TWIN, ID)], ["x", signature("address_v2", HOLDER)], context);
    expect(result.plain).toEqual({ arrived: true, named: false, error: null });
    expect(result.muxed).toEqual({ arrived: false, named: false, error: '{"context":"invalid_action"}' });
    expect(result.deposit).toMatchObject({ arrived: false, named: false });
    expect(result.twin_w).toEqual({ arrived: true, named: true, error: null });
    expect(result.twin_m).toEqual({ arrived: true, named: true, error: null });
    expect(result.ledger).toBe(66289642);
  });

  it("needs one event for each payment through the twin", () => {
    const result = readTry(answers(), [event(TWIN, ID)], [], context);
    expect([result.twin_w.named, result.twin_m.named]).toEqual([true, false]);
  });

  it("does not take the number from a failed call, a diagnostic event, another contract or another number", () => {
    const events = [event(TWIN, ID, false), event(TWIN, ID, true, "diagnostic"), event(FACTORY, ID), event(TWIN, "7")];
    const result = readTry(answers(), events, [], context);
    expect([result.twin_w.named, result.twin_m.named]).toEqual([false, false]);
    // The factory named it, but the balance did not grow.
    expect(result.deposit.named).toBe(false);
  });

  it("believes the balance, not the absence of an error", () => {
    const [same] = units(11);
    const result = readTry(answers({ w4: same! }), [event(TWIN, ID), event(TWIN, ID)], [], context);
    expect(result.twin_w).toEqual({ arrived: false, named: false, error: null });
  });

  it("lists everyone who would have to sign, once, without the account that pays the fee", () => {
    const auth = [{ credentials: "source_account" }, signature("address", HOLDER), signature("address_v2", HOLDER), signature("address", CALLER), signature("address_with_delegates", FUND)];
    expect(readTry(answers(), [], auth, context).signers).toEqual([HOLDER, FUND]);
    // Each kind of entry on its own, so that one kind cannot hide another.
    for (const kind of ["address", "address_v2", "address_with_delegates"]) {
      expect(readTry(answers(), [], [signature(kind, HOLDER)], context).signers).toEqual([HOLDER]);
    }
  });
});

describe("the contracts that carry the call", () => {
  const config = JSON.parse(readFileSync(new URL("../../../wira.config.json", import.meta.url), "utf8")) as { try: Record<string, string> };

  it("are in the configuration", () => {
    expect(() => readConfig(config)).not.toThrow();
  });

  it.each(["multicall", "registry", "caller"])("%s has to be an address of the right kind", (key) => {
    const wrong = key === "caller" ? FUND : CALLER;
    expect(() => readConfig({ ...config, try: { ...config.try, [key]: wrong } })).toThrow(`try.${key}`);
  });
});
