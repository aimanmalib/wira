import { Contract, Networks, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import {
  creditDeposits,
  findDeposits,
  ledgerOf,
  readDeposit,
  type ContractEvent,
} from "../src/deposits.js";
import type { Json } from "../src/json.js";
import { RpcPool } from "../src/rpc.js";
import { encodeMuxed } from "../src/strkey.js";
import { twinAddress } from "../src/twin-address.js";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const LEGACY = deployment.sample_token.contract;
const ROUTER = deployment.router.contract;
const RECEIVER = deployment.receiver.contract;
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const STRANGER = "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA";
const PAYER = deployment.demo.payer;
const ID = "18446744073709551615";
const FACTORY = deployment.deposit_factory.contract;
const receiver = { address: RECEIVER, tokens: [LEGACY, XLM], router: ROUTER, factory: FACTORY };
const TWINS = { factory: deployment.twin_factory.contract, passphrase: Networks.TESTNET };
const TWIN = deployment.sample_twin.contract;
const withTwins = { ...receiver, twins: TWINS };

const addr = (address: string) => ({ address });
const data = (amount: string, id: Json) => ({
  map: [
    { key: { symbol: "amount" }, val: { i128: amount } },
    { key: { symbol: "to_muxed_id" }, val: id },
  ],
});
const transfer = (change: Partial<ContractEvent> = {}): ContractEvent => ({
  contract: XLM,
  topics: [{ symbol: "transfer" }, addr(PAYER), addr(RECEIVER), { string: "native" }],
  data: data("5", { u64: ID }),
  tx: "t1",
  ...change,
});
const routed = (change: Partial<ContractEvent> = {}): ContractEvent => ({
  contract: ROUTER,
  topics: [{ symbol: "routed" }, addr(RECEIVER), addr(LEGACY)],
  data: data("7", { u64: ID }),
  tx: "t2",
  ...change,
});
/** Money that the deposit factory moved on. The event has the fields of `routed`, and names the deposit address too. */
const credited = (change: Partial<ContractEvent> = {}): ContractEvent =>
  routed({ contract: FACTORY, topics: [{ symbol: "credited" }, addr(RECEIVER), addr(LEGACY)], tx: "t4", ...change });

/** The event of a twin: `transfer` like that of a token, with the fields of `routed`. */
const twinPaid = (change: Partial<ContractEvent> = {}): ContractEvent =>
  transfer({ contract: TWIN, topics: [{ symbol: "transfer" }, addr(PAYER), addr(RECEIVER)], tx: "t5", ...change });

describe("a payment through a twin", () => {
  it("is credited to the token that moved", () => {
    expect(readDeposit(twinPaid(), withTwins)).toEqual({ id: ID, token: LEGACY, amount: 5n, via: "twin", tx: "t5" });
  });

  it("still leaves the other events as they were", () => {
    expect(readDeposit(transfer(), withTwins)).toMatchObject({ token: XLM, via: "transfer" });
    expect(readDeposit(routed(), withTwins)).toMatchObject({ token: LEGACY, via: "routed" });
    expect(readDeposit(transfer({ contract: LEGACY, data: { i128: "5" } }), withTwins)).toBeNull();
  });

  it.each<[string, string, typeof withTwins]>([
    ["of another factory", twinAddress(Networks.TESTNET, FACTORY, LEGACY), withTwins],
    ["of another network", twinAddress(Networks.PUBLIC, TWINS.factory, LEGACY), withTwins],
    ["of a token that is not accepted", twinAddress(Networks.TESTNET, TWINS.factory, STRANGER), withTwins],
    ["that only looks like one", STRANGER, withTwins],
    ["of an accepted token, when the recipient takes another factory", TWIN, { ...receiver, twins: { ...TWINS, factory: FACTORY } }],
  ])("is not believed from a twin %s", (_name, contract, accepted) => {
    expect(readDeposit(twinPaid({ contract }), accepted)).toBeNull();
  });

  it("is not believed when the recipient takes no twins, or is not the recipient", () => {
    expect(readDeposit(twinPaid(), receiver)).toBeNull();
    expect(readDeposit(twinPaid({ topics: [{ symbol: "transfer" }, addr(RECEIVER), addr(PAYER)] }), withTwins)).toBeNull();
  });
});

describe("readDeposit", () => {
  it("credits a transfer that carries an id, without losing digits", () => {
    expect(readDeposit(transfer(), receiver)).toEqual({ id: ID, token: XLM, amount: 5n, via: "transfer", tx: "t1" });
  });

  it("credits a routed payment to the token named in the event", () => {
    expect(readDeposit(routed(), receiver)).toEqual({ id: ID, token: LEGACY, amount: 7n, via: "routed", tx: "t2" });
  });

  it("credits money from a deposit address to the token named in the event", () => {
    expect(readDeposit(credited(), receiver)).toEqual({ id: ID, token: LEGACY, amount: 7n, via: "credited", tx: "t4" });
  });

  it("believes no factory when none is named", () => {
    const { factory: _, ...without } = receiver;
    expect(readDeposit(credited(), without)).toBeNull();
  });

  it.each([
    ["a credited event from another factory", credited({ contract: STRANGER })],
    ["a credited event from the router", credited({ contract: ROUTER })],
    ["a routed event from the factory", routed({ contract: FACTORY })],
    ["a deposit in a token that is not accepted", credited({ topics: [{ symbol: "credited" }, addr(RECEIVER), addr(STRANGER)] })],
    ["a deposit to someone else", credited({ topics: [{ symbol: "credited" }, addr(STRANGER), addr(LEGACY)] })],
    ["the plain transfer below a routed payment", transfer({ contract: LEGACY, data: { i128: "7" } })],
    ["a transfer of a token that is not accepted", transfer({ contract: STRANGER })],
    ["a transfer to someone else", transfer({ topics: [{ symbol: "transfer" }, addr(RECEIVER), addr(PAYER)] })],
    ["a routed event from another contract", routed({ contract: STRANGER })],
    ["a routed event from an accepted token", routed({ contract: LEGACY })],
    ["a routed payment in a token that is not accepted", routed({ topics: [{ symbol: "routed" }, addr(RECEIVER), addr(STRANGER)] })],
    ["a routed payment to someone else", routed({ topics: [{ symbol: "routed" }, addr(STRANGER), addr(LEGACY)] })],
    ["an id that is text", transfer({ data: data("5", { string: "42" }) })],
    ["an empty id", transfer({ data: data("5", "void") })],
    ["an amount of zero", routed({ data: data("0", { u64: ID }) })],
    ["a negative amount", routed({ data: data("-7", { u64: ID }) })],
    ["another event", transfer({ topics: [{ symbol: "mint" }, addr(PAYER), addr(RECEIVER)] })],
  ])("ignores %s", (_name, event) => {
    expect(readDeposit(event, receiver)).toBeNull();
  });
});

it("creditDeposits adds up per id and per token", () => {
  const deposit = (id: string, token: string, amount: bigint) => ({ id, token, amount, via: "transfer" as const, tx: "" });
  const ledger = creditDeposits([deposit("1", "A", 2n), deposit("1", "A", 3n), deposit("1", "B", 4n), deposit("2", "A", 5n)]);
  expect(ledger.get("1")).toEqual(new Map([["A", 5n], ["B", 4n]]));
  expect(ledger.get("2")).toEqual(new Map([["A", 5n]]));
});

describe("findDeposits", () => {
  const cursor = (ledger: number) => `${BigInt(ledger) << 32n}-0000000000`;
  const event = {
    contractId: new Contract(XLM),
    topic: [nativeToScVal("transfer", { type: "symbol" }), ...[PAYER, RECEIVER].map((a) => nativeToScVal(a, { type: "address" }))],
    value: nativeToScVal({ amount: 5n, to_muxed_id: 9n }, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } }),
    txHash: "t3",
  };

  function poolOf(pages: { events: unknown[]; cursor: string; latestLedger: number }[]) {
    const asked: Record<string, unknown>[] = [];
    const getEvents = async (request: Record<string, unknown>) => {
      asked.push(request);
      return pages[asked.length - 1]!;
    };
    const config = { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 };
    const pool = new RpcPool(["https://rpc.example"], config, { connect: () => ({ getEvents }) as unknown as Server });
    return { pool, asked };
  }

  it("reads on past an empty page until the latest ledger", async () => {
    const { pool, asked } = poolOf([
      { events: [], cursor: cursor(10_100), latestLedger: 10_200 },
      { events: [event], cursor: cursor(10_200), latestLedger: 10_200 },
    ]);
    const deposits = await findDeposits(pool, receiver, 100);
    expect(deposits).toEqual([{ id: "9", token: XLM, amount: 5n, via: "transfer", tx: "t3" }]);
    expect(asked.map((request) => request["startLedger"] ?? request["cursor"])).toEqual([100, cursor(10_100)]);
  });

  it("asks for the factory's events only when a factory is named", async () => {
    const end = { events: [], cursor: cursor(200), latestLedger: 200 };
    const { pool, asked } = poolOf([end, end]);
    const { factory: _, ...without } = receiver;
    await findDeposits(pool, receiver, 100);
    await findDeposits(pool, without, 100);
    const contracts = asked.map(({ filters }) => (filters as { contractIds: string[] }[]).map(({ contractIds }) => contractIds));
    expect(contracts).toEqual([[[LEGACY, XLM], [ROUTER], [FACTORY]], [[LEGACY, XLM], [ROUTER]]]);
  });

  it("asks for the events of the twins of the accepted tokens, and of no other twin", async () => {
    const { pool, asked } = poolOf([{ events: [], cursor: cursor(200), latestLedger: 200 }]);
    await findDeposits(pool, withTwins, 100);
    const filters = asked[0]!["filters"] as { contractIds: string[] }[];
    expect(filters.at(-1)!.contractIds).toEqual([TWIN, twinAddress(Networks.TESTNET, TWINS.factory, XLM)]);
  });

  it("reads on after a full page, even at the latest ledger", async () => {
    const { pool, asked } = poolOf([
      { events: Array(100).fill(event), cursor: cursor(200), latestLedger: 200 },
      { events: [event], cursor: cursor(201), latestLedger: 201 },
    ]);
    expect(await findDeposits(pool, receiver, 100)).toHaveLength(101);
    expect(asked).toHaveLength(2);
  });

  it("refuses an address with an id: deposits are looked up by the base address", async () => {
    const { pool } = poolOf([]);
    const address = encodeMuxed(RECEIVER, "1");
    await expect(findDeposits(pool, { ...receiver, address }, 100)).rejects.toThrow("G or C address");
  });

  it("ledgerOf reads the ledger out of a cursor", () => {
    expect(ledgerOf("0027864162973515775-4294967295")).toBe(6487630);
  });
});
