import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import type { Json } from "../src/json.js";
import { muxedIdOf, readSimulation, shortError, transferEventData } from "../src/simulate.js";
import { recorded } from "./recorded.js";

const { xaum, solv, xlm } = recorded.tokens;
const TOKEN = xaum.contract;
const OTHER = solv.contract;

interface EventOptions {
  contract?: string;
  type?: string;
  topic?: string;
  succeeded?: boolean;
}

function event(amount: string, options: EventOptions = {}) {
  const { contract = TOKEN, type = "contract", topic = "transfer", succeeded = true } = options;
  return {
    in_successful_contract_call: succeeded,
    event: {
      ext: "v0",
      contract_id: contract,
      type,
      body: { v0: { topics: [{ symbol: topic }], data: { i128: amount } } },
    },
  };
}

const withId = (val: Json) => ({
  map: [
    { key: { symbol: "amount" }, val: { i128: "1" } },
    { key: { symbol: "to_muxed_id" }, val },
  ],
}) as Json;

describe("recorded mainnet simulations", () => {
  it.each([xaum, xlm])("$symbol accepts the W address and carries the id", (token) => {
    const control = readSimulation(token.contract, token.control);
    const muxed = readSimulation(token.contract, token.muxed);
    expect(control).toMatchObject({ ok: true, error: null });
    expect(muxedIdOf(control.event_data)).toBeNull();
    expect(muxed).toMatchObject({ ok: true, error: null });
    expect(muxedIdOf(muxed.event_data)).toBe(recorded.probe_id);
  });

  it("SolvBTC accepts the C address and refuses the W address", () => {
    expect(readSimulation(OTHER, solv.control)).toEqual({ ok: true, error: null, event_data: { i128: "1" } });
    expect(readSimulation(OTHER, solv.muxed)).toEqual({
      ok: false,
      error: "Error(WasmVm, InvalidAction)",
      event_data: null,
    });
  });

  it("reads SDK event objects the same way as their recorded JSON", () => {
    const events = (xaum.muxed.events as Json[]).map((e) => xdr.DiagnosticEvent.fromJson(e));
    expect(transferEventData(TOKEN, events)).toEqual(transferEventData(TOKEN, xaum.muxed.events));
    expect(muxedIdOf(transferEventData(TOKEN, events))).toBe(recorded.probe_id);
  });
});

describe("transferEventData", () => {
  it("takes the last transfer of the token", () => {
    expect(transferEventData(TOKEN, [event("1"), event("2")])).toEqual({ i128: "2" });
  });

  it.each([
    ["another contract", { contract: OTHER }],
    ["a diagnostic event", { type: "diagnostic" }],
    ["another topic", { topic: "mint" }],
    ["a rolled back call", { succeeded: false }],
  ] satisfies [string, EventOptions][])("ignores %s", (_name, options) => {
    expect(transferEventData(TOKEN, [event("1"), event("2", options)])).toEqual({ i128: "1" });
  });

  it("is null without any event", () => {
    expect(transferEventData(TOKEN, [])).toBeNull();
    expect(transferEventData(TOKEN, undefined)).toBeNull();
  });
});

describe("muxedIdOf", () => {
  it("reads ids above 2^53 exactly", () => {
    expect(muxedIdOf(withId({ u64: "18446744073709551615" }))).toBe("18446744073709551615");
  });

  it("treats a void id and a bare amount as no id", () => {
    expect(muxedIdOf(withId("void"))).toBeNull();
    expect(muxedIdOf({ i128: "1" })).toBeNull();
    expect(muxedIdOf(null)).toBeNull();
  });

  it("does not mistake a text memo for a muxed id", () => {
    expect(muxedIdOf(withId({ string: recorded.probe_id }))).toBe(`{"string":"${recorded.probe_id}"}`);
  });
});

describe("shortError", () => {
  it("keeps the host error code", () => {
    expect(shortError("HostError: Error(Contract, #100)\n\nEvent log (newest first):\n 0: …")).toBe(
      "Error(Contract, #100)",
    );
  });

  it("falls back to the first line", () => {
    expect(shortError("transaction simulation failed\ndetails")).toBe("transaction simulation failed");
    expect(shortError("")).toBe("unknown error");
  });
});
