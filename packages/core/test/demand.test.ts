import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import type { WiraConfig } from "../src/config.js";
import { measureDemand, taggedShare } from "../src/demand.js";
import { RpcPool } from "../src/rpc.js";

const XLM = "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA";
const PLAIN = { i128: "1" };
const tag = (val: unknown) => ({ map: [{ key: { symbol: "amount" }, val: PLAIN }, { key: { symbol: "to_muxed_id" }, val }] });

interface Request { startLedger: number; endLedger: number; limit: number; filters: { contractIds: string[]; topics: string[][] }[] }

function measure(events: [ledger: number, value: unknown][], ledger?: number, demand = {}) {
  const asked: Request[] = [];
  const server = {
    getLatestLedger: async () => ({ sequence: 100 }),
    getEvents: async (request: Request) => {
      asked.push(request);
      const found = events.filter(([at]) => at >= request.startLedger && at < request.endLedger);
      return {
        events: found.slice(0, request.limit).map(([at, value], i) => ({ ledger: at, value, id: `${at}-${i}` })),
        cursor: `${(BigInt(request.endLedger) << 32n) - 1n}-0`,
      };
    },
  };
  const pool = new RpcPool(["https://a"], { timeoutMs: 1, concurrency: 2, retries: 0, backoffMs: 0 }, { connect: () => server as unknown as Server });
  const config = { demand: { events: 4, windowLedgers: 10, maxWindows: 3, pageEvents: 100, assets: [{ code: "XLM", contract: XLM }], ...demand } };
  return { asked, result: measureDemand(pool, config as unknown as WiraConfig, "mainnet", ledger) };
}

describe("measureDemand", () => {
  it("counts the tags by type in the latest transfers only", async () => {
    // The oldest two are beyond the four that are asked for.
    const { result, asked } = measure([
      [81, tag({ u64: "1" })], [82, tag({ u64: "2" })], [85, tag({ string: "memo" })],
      [91, PLAIN], [95, tag({ bytes: "00" })], [99, tag({ u64: "7" })],
    ]);
    expect(await result).toMatchObject({
      to_ledger: 100,
      assets: [{ code: "XLM", from_ledger: 85, transfers: 4, tagged: 3, kinds: { string: 1, u64: 1, bytes: 1 } }],
    });
    expect(asked.map(({ startLedger, endLedger }) => [startLedger, endLedger])).toEqual([[90, 100], [80, 90]]);
    expect(asked[0]!.filters[0]).toMatchObject({ contractIds: [XLM] });
    expect(asked[0]!.filters[0]!.topics[0]).toHaveLength(4);
  });

  it("does not take an empty tag for a tag", async () => {
    const { result } = measure([[91, tag("void")], [92, PLAIN], [93, PLAIN], [94, tag({ u64: "0" })]]);
    expect((await result).assets[0]).toMatchObject({ tagged: 1, kinds: { u64: 1 } });
  });

  it("reads back from the ledger that is given", async () => {
    const { result } = measure([[41, PLAIN], [42, PLAIN], [43, PLAIN], [44, PLAIN], [60, tag({ u64: "1" })]], 50);
    expect(await result).toMatchObject({ to_ledger: 50, assets: [{ from_ledger: 41, tagged: 0 }] });
  });

  it("fails when an asset has too few transfers, or a tag of a type it does not know", async () => {
    await expect(measure([[99, PLAIN]]).result).rejects.toThrow("only 1 transfers in 30 ledgers");
    await expect(measure([[99, tag({ address: "G" })]], undefined, { events: 1 }).result).rejects.toThrow("unknown type");
  });
});

it("rounds the share to one decimal", () => {
  const asset = { code: "A", contract: "C", from_ledger: 1, transfers: 5000, tagged: 744, kinds: { string: 0, u64: 0, bytes: 0 } };
  expect(taggedShare(asset)).toBe(14.9);
});
