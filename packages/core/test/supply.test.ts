import { nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import atlasFile from "../../../atlas/mainnet.json" with { type: "json" };
import saved from "../../../atlas/supply.json" with { type: "json" };
import { RpcPool } from "../src/rpc.js";
import type { Atlas } from "../src/stats.js";
import { auditSupply, labelledFirst, readSupply, supplyText, type Supply } from "../src/supply.js";

const real = atlasFile as unknown as Atlas;
const [first, second] = real.sample.custom as [string, string];
const atlas = { ...real, sample: { ...real.sample, custom: [first, second] } };

/** Answers by function name. A name without an answer is refused, as a contract does with a function it lacks. */
async function read(answers: Record<string, unknown>, fail = false) {
  const asked: string[] = [];
  let ledger = 100;
  const simulateTransaction = async (transaction: { operations: { func: { invokeContract?: unknown } }[] }) => {
    if (fail) throw new Error("down");
    const name = /"function_name":"(\w+)"/.exec(JSON.stringify(transaction.operations[0]))![1]!;
    asked.push(name);
    const latestLedger = ++ledger;
    return name in answers ? { latestLedger, result: { retval: answers[name] } } : { latestLedger, error: "Error(WasmVm, MissingValue)" };
  };
  const pool = new RpcPool(["https://a"], { timeoutMs: 100, concurrency: 1, retries: 0, backoffMs: 0 }, { connect: () => ({ simulateTransaction }) as unknown as Server });
  const config = { networks: { mainnet: { passphrase: "test", rpc: [], probe: { contract: "", account: "" } } }, supply: { functions: ["total_supply", "get_total_supply"], quoted: [] } };
  return { result: await readSupply(pool, config, atlas), asked };
}
const amount = (value: bigint) => nativeToScVal(value, { type: "i128" });
const decimals = nativeToScVal(7, { type: "u32" });

describe("readSupply", () => {
  it("keeps the amount, the function that gave it and the ledger of the answer", async () => {
    const { result, asked } = await read({ decimals, total_supply: amount(12_345n) });
    expect(result.tokens[0]).toMatchObject({ contract: first, supply: "12345", function: "total_supply", decimals: 7, ledger: 102 });
    expect(asked).toEqual(["decimals", "total_supply", "decimals", "total_supply"]);
    expect([result.from_ledger, result.to_ledger]).toEqual([102, 104]);
  });

  it("tries the other name, and says so when no function gives an amount", async () => {
    expect((await read({ decimals, get_total_supply: amount(5n) })).result.tokens[0]).toMatchObject({ supply: "5", function: "get_total_supply" });
    for (const answers of [{ decimals }, { decimals, total_supply: amount(-1n) }, { decimals, total_supply: nativeToScVal("9") }]) {
      expect((await read(answers)).result.tokens[0]).toMatchObject({ supply: null, function: null });
    }
  });

  it("fails when no endpoint answers, instead of saying that the token reports nothing", async () => {
    await expect(read({}, true)).rejects.toThrow("down");
  });
});

describe("supplyText", () => {
  it.each([
    ["195205390774999", 5, "1,952,053,907.74"], ["15", 1, "1.50"], ["100", 2, "1"], ["7", 0, "7"], ["0", 7, "0"],
    ["1", 7, "0.0000001"], ["5000000", 7, "0.50"], ["90071992547409931234567", 7, "9,007,199,254,740,993.12"],
  ])("%s with %i decimals is %s", (supply, places, text) => expect(supplyText({ supply, decimals: places })).toBe(text));

  it("says nothing without a supply or usable decimals", () => {
    expect([{ supply: null, decimals: 7 }, { supply: "1", decimals: null }, { supply: "1", decimals: 4_000_000_000 }].map(supplyText)).toEqual([null, null, null]);
  });
});

describe("atlas/supply.json", () => {
  const change = (edit: (copy: Supply) => void) => {
    const copy = structuredClone(saved) as Supply;
    edit(copy);
    return auditSupply(copy, real);
  };

  it("fits the atlas", () => expect(change(() => {})).toEqual([]));

  it.each<[string, (copy: Supply) => void]>([
    ["a missing token", ({ tokens }) => tokens.pop()],
    ["a token twice", ({ tokens }) => tokens.push(tokens[0]!)],
    ["a token of elsewhere", ({ tokens }) => (tokens[0]!.contract = "CELSEWHERE")],
    ["other decimals", ({ tokens }) => (tokens[0]!.decimals! += 1)],
    ["another symbol", ({ tokens }) => (tokens[0]!.symbol = "OTHER")],
    ["a ledger outside the readings", ({ tokens }) => (tokens[0]!.ledger = 1)],
    ["a ledger before the atlas", (copy) => (copy.from_ledger = real.ledger - 1)],
    ["a supply without its function", ({ tokens }) => (tokens[0]!.function = null)],
    ["a supply that is no amount", ({ tokens }) => (tokens[0]!.supply = "1e9")],
    ["another network", (copy) => (copy.network = "testnet")],
  ])("is refused with %s", (_, edit) => expect(change(edit)).not.toEqual([]));
});

it("labelledFirst keeps the order inside both groups and leaves none out", () => {
  const tokens = [{ n: 1, label: null }, { n: 2, label: {} }, { n: 3, label: null }, { n: 4, label: {} }];
  expect(labelledFirst(tokens).map(({ n }) => n)).toEqual([2, 4, 1, 3]);
});
