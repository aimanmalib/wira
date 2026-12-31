import { readFileSync } from "node:fs";
import { xdr } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { callsWithId, countCustomTags } from "../src/custom-tags.js";
import { toPlain, type Json } from "../src/json.js";
import { RpcPool } from "../src/rpc.js";

const PLAIN = { i128: "1" };
const TAGGED = { map: [{ key: { symbol: "amount" }, val: PLAIN }, { key: { symbol: "to_muxed_id" }, val: { u64: "7" } }] };

/** The envelope of a payment on testnet, as the network recorded it. */
const recorded = (hash: string) => {
  const { envelopeXdr } = JSON.parse(readFileSync(new URL(`../../../deployments/testnet-evidence/${hash}.json`, import.meta.url), "utf8"));
  return toPlain(xdr.TransactionEnvelope.fromXDR(envelopeXdr, "base64"));
};
const WITH_ID = recorded(deployment.comparison.pay_tx);
const WITHOUT_ID = recorded(deployment.demo.mint_tx);

const EVENTS: [ledger: number, contractId: string, value: unknown, txHash: string][] = [
  [10, "TAGS", PLAIN, "1"], [14, "TAGS", TAGGED, "2"], [15, "DROPS", PLAIN, "with"], [16, "DROPS", PLAIN, "without"],
  [17, "REFUSES", PLAIN, "3"], [19, "OTHER", TAGGED, "4"], [20, "TAGS", TAGGED, "5"],
];

function count(server = {}) {
  const read: string[] = [];
  const answers = {
    getEvents: async ({ startLedger, endLedger }: { startLedger: number; endLedger: number }) => ({
      events: EVENTS.filter(([at]) => at >= startLedger && at < endLedger)
        .map(([ledger, contractId, value, txHash]) => ({ ledger, contractId, value, txHash, topic: [{ symbol: "transfer" }, { address: "GA" }, { address: "GB" }] })),
      cursor: `${(BigInt(endLedger) << 32n) - 1n}-0`,
    }),
    getTransaction: async (hash: string) => (read.push(hash), { envelopeXdr: hash === "with" ? WITH_ID : WITHOUT_ID }),
    ...server,
  };
  const pool = new RpcPool(["https://a"], { timeoutMs: 100, concurrency: 2, retries: 0, backoffMs: 0 }, { connect: () => answers as unknown as Server });
  const verdicts = { TAGS: "tags_id", DROPS: "drops_id", REFUSES: "rejects" };
  const atlas = {
    network: "mainnet",
    window: { from_ledger: 10, to_ledger: 20 },
    sample: { custom: Object.keys(verdicts) },
    tokens: Object.entries(verdicts).map(([contract, m]) => ({ contract, verdict: { m, w: m } })),
  };
  return { read, result: countCustomTags(pool, { pageEvents: 100, windowLedgers: 5 }, atlas as unknown as Parameters<typeof countCustomTags>[2]) };
}

describe("countCustomTags", () => {
  it("counts ids in events, and in the signed call of a token that drops them", async () => {
    const { result, read } = count();
    expect(await result).toMatchObject({
      from_ledger: 10, to_ledger: 20, transfers: 5, tagged: 2, calls_read: 2,
      tokens: [{ contract: "TAGS", transfers: 2, tagged: 1 }, { contract: "DROPS", transfers: 2, tagged: 1 }, { contract: "REFUSES", transfers: 1, tagged: 0 }],
    });
    expect(read.sort()).toEqual(["with", "without"]);
  });

  it("fails when a window or a transaction cannot be read, instead of counting too few", async () => {
    const down = async () => { throw new Error("down"); };
    await expect(count({ getEvents: down }).result).rejects.toThrow();
    await expect(count({ getTransaction: async () => ({ status: "NOT_FOUND" }) }).result).rejects.toThrow("not kept");
  });
});

describe("callsWithId", () => {
  it("finds the id in a recorded payment, also when another account paid the fee", () => {
    expect([callsWithId(WITH_ID), callsWithId(WITHOUT_ID)]).toEqual([true, false]);
    expect(callsWithId({ tx_fee_bump: { tx: { fee_source: "G", inner_tx: WITH_ID } } })).toBe(true);
    expect(() => callsWithId({ other: {} })).toThrow("no operations");
  });

  it("does not take a muxed payer for a muxed recipient", () => {
    const text = JSON.stringify(WITHOUT_ID).replace(/"source_account":"G[A-Z2-7]{55}"/, `"source_account":"M${"A".repeat(68)}"`);
    expect(text).toContain("MAAAA");
    expect(callsWithId(JSON.parse(text) as Json)).toBe(false);
  });
});
