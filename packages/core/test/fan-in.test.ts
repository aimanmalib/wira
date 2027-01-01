import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import { countFanIn, type FanIn, readFanInConfig } from "../src/fan-in.js";
import { RpcPool } from "../src/rpc.js";

const PLAIN = { i128: "1" };
const TAGGED = { map: [{ key: { symbol: "amount" }, val: PLAIN }, { key: { symbol: "to_muxed_id" }, val: { u64: "7" } }] };
type Transfer = [ledger: number, token: string, from: string, to: string, value?: unknown];

const TRANSFERS: Transfer[] = [
  [9, "T1", "GEARLY", "GSHOP"], [10, "T1", "GA", "GSHOP"], [11, "T1", "GA", "GSHOP"], [14, "T2", "GB", "GSHOP", TAGGED],
  [15, "T1", "GC", "GSHOP"], [16, "T1", "GA", "CPOOL"], [17, "T1", "GB", "CPOOL"], [18, "T1", "GSHOP", "GA"],
  [19, "OTHER", "GA", "GEXCHANGE"], [20, "T1", "GLATE", "GSHOP"],
];

function count(transfers = TRANSFERS, payers = 2, opened?: Parameters<typeof countFanIn>[5]): Promise<FanIn> {
  const server = {
    getEvents: async ({ startLedger, endLedger }: { startLedger: number; endLedger: number }) => ({
      events: transfers.filter(([at]) => at >= startLedger && at < endLedger).map(([ledger, contractId, from, to, value = PLAIN], i) =>
        ({ ledger, contractId, topic: [{ symbol: "transfer" }, { address: from }, { address: to }], value, txHash: String(i) })),
      cursor: `${(BigInt(endLedger) << 32n) - 1n}-0`,
    }),
  };
  const pool = new RpcPool(["https://a"], { timeoutMs: 100, concurrency: 2, retries: 0, backoffMs: 0 }, { connect: () => server as unknown as Server });
  const atlas = { network: "mainnet", sample: { custom: ["T1", "T2"] }, tokens: ["T1", "T2"].map((contract) => ({ contract, verdict: { m: "rejects", w: "rejects" } })) };
  const exchanges = { ledger: 20, addresses: [{ address: "GEXCHANGE" }, { address: "GOTHER" }] };
  return countFanIn(pool, { payers, discover: { ledgers: 10, windowLedgers: 5, pageEvents: 100 } }, atlas as never, exchanges as never, 20, opened);
}

describe("countFanIn", () => {
  it("counts each payer once, over the ledgers before the given one, most payers first", async () => {
    expect(await count()).toMatchObject({
      from_ledger: 10, to_ledger: 20, tokens: 2, transfers: 7, tagged: 1, recipients: 3, min_payers: 2,
      addresses: [
        { address: "GSHOP", payers: 3, transfers: 4, tagged: 1, tokens: [{ contract: "T1", transfers: 3 }, { contract: "T2", transfers: 1 }] },
        { address: "CPOOL", payers: 2, transfers: 2, tagged: 0 },
      ],
    });
  });

  it("lists an address from the configured number of payers on", async () => {
    expect((await count(TRANSFERS, 3)).addresses.map(({ address }) => address)).toEqual(["GSHOP"]);
  });

  it("counts the exchange addresses that received one of the tokens, and not those paid in another", async () => {
    expect((await count()).exchanges).toEqual({ ledger: 20, addresses: 2, received: 0 });
    expect((await count([...TRANSFERS, [12, "T2", "GA", "GOTHER"]])).exchanges.received).toBe(1);
  });

  it("asks who opened the account with the most payers, and not about a contract", async () => {
    const asked: unknown[] = [];
    const answer = { account: "GSHOP" } as FanIn["opened"];
    const found = await count([...TRANSFERS, [12, "T1", "GC", "CPOOL"], [12, "T1", "GD", "CPOOL"]], 2, async (account, payers, addresses) => {
      asked.push(account, [...payers].sort(), addresses);
      return answer;
    });
    expect(found.addresses[0]!.address).toBe("CPOOL");
    expect(asked).toEqual(["GSHOP", ["GA", "GB", "GC"], ["CPOOL", "GSHOP"]]);
    expect(found.opened).toBe(answer);
    expect((await count()).opened).toBeNull();
  });

  it("fails on a transfer that does not name two addresses", async () => {
    await expect(count([[12, "T1", "GA", undefined as unknown as string]])).rejects.toThrow("two addresses");
  });
});

describe("readFanInConfig", () => {
  const fanIn = { payers: 10, sample: 40, seed: "s" };
  it.each([{}, { fanIn: { payers: 1 } }, { fanIn: { payers: 2.5 } }])("refuses %j", (json) => expect(() => readFanInConfig(json)).toThrow("fanIn.payers"));
  it.each(["sample", "seed"])("refuses a config without %s", (key) => expect(() => readFanInConfig({ fanIn: { ...fanIn, [key]: undefined } })).toThrow(`fanIn.${key}`));
  it("takes the limits", () => expect(readFanInConfig({ fanIn })).toEqual(fanIn));
});
