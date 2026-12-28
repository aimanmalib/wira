import { describe, expect, it } from "vitest";
import { classify, type TokenInterface } from "../src/classify.js";
import type { Json } from "../src/json.js";
import type { SimulationOutcome, SimulationPair } from "../src/simulate.js";

const ID = 4815162342n;
const SAC: TokenInterface = { kind: "sac" };
const PLAIN = custom("address");
const MUXED = custom("muxed_address");

function custom(to: "address" | "muxed_address"): TokenInterface {
  return {
    kind: "custom",
    static: { transfer_params: ["address", to, "i128"], to_type: to, sep41_shape: true },
  };
}

const amount: Json = { i128: "1" };
const tagged = (val: Json): Json => ({
  map: [
    { key: { symbol: "amount" }, val: amount },
    { key: { symbol: "to_muxed_id" }, val },
  ],
});
const passes = (event_data: Json = amount): SimulationOutcome => ({ ok: true, error: null, event_data });
const fails = (error = "Error(WasmVm, InvalidAction)"): SimulationOutcome => ({ ok: false, error, event_data: null });
const pair = (control: SimulationOutcome, muxed: SimulationOutcome): SimulationPair => ({ control, muxed });

describe("verdict table", () => {
  it("sac: says why an account could not be paid when the probe has no trustline", () => {
    const { verdict, basis, note } = classify(SAC, pair(fails("Error(Contract, #13)"), fails("Error(Contract, #13)")), ID);
    expect({ verdict, basis }).toEqual({ verdict: "tags_id", basis: "sac" });
    expect(note).toContain("no trustline");
    expect(classify(PLAIN, pair(fails("Error(Contract, #13)"), fails()), ID).note).not.toContain("trustline");
  });

  it("tags_id: control passes, muxed passes and the event carries the id sent", () => {
    const sent = pair(passes(tagged("void")), passes(tagged({ u64: ID.toString() })));
    for (const token of [MUXED, SAC]) {
      expect(classify(token, sent, ID)).toEqual({
        verdict: "tags_id",
        basis: "simulation",
        conflict: false,
        note: null,
      });
    }
  });

  it.each([
    ["only an amount", amount],
    ["an empty id", tagged("void")],
  ])("drops_id: control passes, muxed passes, the event has %s", (_name, data) => {
    expect(classify(MUXED, pair(passes(), passes(data)), ID)).toEqual({
      verdict: "drops_id",
      basis: "simulation",
      conflict: false,
      note: null,
    });
  });

  it("drops_id: says so when the token emitted no transfer event", () => {
    const { verdict, note } = classify(MUXED, pair(passes(), passes(null)), ID);
    expect(verdict).toBe("drops_id");
    expect(note).toContain("no transfer event");
  });

  it("rejects: control passes and muxed fails, whatever the spec says", () => {
    for (const token of [PLAIN, MUXED, SAC]) {
      expect(classify(token, pair(passes(), fails()), ID)).toMatchObject({ verdict: "rejects", basis: "simulation" });
    }
  });

  it("rejects_static: plain address and no working control, with the reason the control failed", () => {
    const result = classify(PLAIN, pair(fails("Error(Contract, #100)"), fails()), ID);
    expect(result).toMatchObject({ verdict: "rejects_static", basis: "spec", conflict: false });
    expect(result.note).toContain("Error(Contract, #100)");
    expect(classify(PLAIN, null, ID)).toMatchObject({ verdict: "rejects_static", basis: "spec", note: null });
  });

  it("accepts_static: muxed address and no working control", () => {
    const result = classify(MUXED, pair(fails("Error(Contract, #710)"), fails("Error(Contract, #710)")), ID);
    expect(result).toMatchObject({ verdict: "accepts_static", basis: "spec", conflict: false });
    expect(result.note).toContain("Error(Contract, #710)");
    expect(classify(MUXED, null, ID)).toMatchObject({ verdict: "accepts_static", basis: "spec" });
  });

  it("accepts_static: a muxed success without a working control proves nothing", () => {
    const sent = pair(fails(), passes(tagged({ u64: ID.toString() })));
    expect(classify(MUXED, sent, ID)).toMatchObject({ verdict: "accepts_static", basis: "spec" });
  });

  it("Stellar Asset Contract that was not simulated: tags_id by host behaviour", () => {
    expect(classify(SAC, null, ID)).toEqual({ verdict: "tags_id", basis: "sac", conflict: false, note: null });
  });

  it("not_sep41: transfer has another shape", () => {
    const token: TokenInterface = {
      kind: "custom",
      static: { transfer_params: ["address", "address", "u64"], to_type: "address", sep41_shape: false },
    };
    expect(classify(token, null, ID)).toMatchObject({ verdict: "not_sep41", basis: "spec", conflict: false });
    expect(classify(token, pair(fails(), fails()), ID).verdict).toBe("not_sep41");
  });

  it("unknown: a plain address in the spec, yet the muxed destination passed", () => {
    for (const control of [passes(), fails()]) {
      expect(classify(PLAIN, pair(control, passes()), ID)).toMatchObject({ verdict: "unknown", conflict: true });
    }
  });

  it("unknown: the event carries an id that was not sent", () => {
    const result = classify(MUXED, pair(passes(), passes(tagged({ u64: "7" }))), ID);
    expect(result).toMatchObject({ verdict: "unknown", conflict: true });
    expect(result.note).toContain("7");
  });
});
