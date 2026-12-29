import { StrKey, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import type { WiraConfig } from "../src/config.js";
import { recordFromEvidence } from "../src/evidence.js";
import { findHolders, recipientOf } from "../src/holders.js";
import { toPlain } from "../src/json.js";
import { measureToken } from "../src/measure.js";
import { RpcPool } from "../src/rpc.js";
import { encodeMuxed } from "../src/strkey.js";

const CONTRACT = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN";
const PROBE = {
  contract: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
  account: "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
};
const EMPTY = "GCRSQGJODU4HERIEJXVAXESW3W3RR2BT7AA65IYMTXECW64FZIDVNZ3E";
const FUNDED = "GD3YZRXK4IO2XA7G3PHXGRKR3KWDPVZLI6MSQK45WQUNGX72ENQK7PPZ";
const ADMIN = "GCHGNYQDWCOEKS5JIQ7QLI6V4MR6VACXVGENRDP35D2ZSDR4COTURRFB";

const config: WiraConfig = {
  networks: { mainnet: { passphrase: "Public Global Stellar Network ; September 2015", rpc: ["https://a"], probe: PROBE } },
  rpc: { timeoutMs: 1000, concurrency: 2, retries: 0, backoffMs: 0 },
  holders: { candidates: 2, budgetMs: 1000, pageSize: 10, windowLedgers: 2000, windowEvents: 100 },
  discover: { ledgers: 100, windowLedgers: 10, sacWindows: 2, sacWindowLedgers: 5, pageEvents: 10, custom: 2, sac: 1, smallBelow: 10 },
  demand: { events: 1, windowLedgers: 1, maxWindows: 1, pageEvents: 1, assets: [] },
  builds: { busiest: 3 },
  routerDemo: { enabled: true, concurrentRuns: 1, queue: 1, runsPerClientPerHour: 1, runsPerHour: 1, timeoutMs: 1 },
  probe: { id: "4815162342" },
};

const event = (name: string, ...addresses: string[]) => ({
  topic: [nativeToScVal(name, { type: "symbol" }), ...addresses.map((a) => nativeToScVal(a, { type: "address" }))],
});

function poolOf(server: Record<string, unknown>): RpcPool {
  return new RpcPool(["https://a"], config.rpc, { connect: () => server as unknown as Server });
}

const missing = async () => Promise.reject({ code: -32601, message: "method not found" });

describe("findHolders", () => {
  const find = (server: Record<string, unknown>) => findHolders(poolOf(server), CONTRACT, config.holders, [PROBE.contract]);

  it("takes the recipient of transfers and of both mint forms", () => {
    expect(recipientOf(event("transfer", ADMIN, FUNDED).topic)).toBe(FUNDED);
    expect(recipientOf(event("mint", FUNDED).topic)).toBe(FUNDED);
    expect(recipientOf([...event("mint", ADMIN, FUNDED).topic, nativeToScVal("USDC:G")])).toBe(FUNDED);
    expect(recipientOf([nativeToScVal("mint", { type: "symbol" })])).toBeNull();
  });

  it("keeps distinct recipients, newest first, without the token and the probe", async () => {
    const events = [CONTRACT, PROBE.contract, EMPTY, EMPTY, FUNDED, ADMIN].map((to) => event("transfer", ADMIN, to));
    expect(await find({ queryEvents: async () => ({ events, scanStatus: "HAS_MORE", cursor: "1" }) })).toEqual([EMPTY, FUNDED]);
  });

  it("passes over a liquidity pool and a claimable balance, which cannot call transfer", async () => {
    const ids = [StrKey.encodeLiquidityPool(Buffer.alloc(32, 1)), StrKey.encodeClaimableBalance(Buffer.alloc(33, 0))];
    const events = [...ids, FUNDED].map((to) => event("transfer", ADMIN, to));
    expect(ids.map((id) => id[0])).toEqual(["L", "B"]);
    expect(await find({ queryEvents: async () => ({ events, scanStatus: "COMPLETE" }) })).toEqual([FUNDED]);
  });

  it("follows the cursor past an empty page and stops at the end of the history", async () => {
    const asked: unknown[] = [];
    const pages = [
      { events: [], scanStatus: "HAS_MORE", cursor: "next" },
      { events: [event("mint", FUNDED)], scanStatus: "HAS_MORE", cursor: "more" },
    ];
    const queryEvents = async (request: { cursor?: string }) => (asked.push(request.cursor), pages.shift());
    expect(await find({ queryEvents })).toEqual([FUNDED]);
    expect(asked).toEqual([undefined, "next"]);
    expect(await find({ queryEvents: async () => ({ events: [], scanStatus: "OLDEST_REACHED", cursor: "x" }) })).toEqual([]);
  });

  it("falls back to getEvents, which lists oldest first", async () => {
    const events = [event("transfer", ADMIN, EMPTY), event("transfer", ADMIN, FUNDED)];
    const server = { queryEvents: missing, getLatestLedger: async () => ({ sequence: 5000 }), getEvents: async () => ({ events }) };
    expect(await find(server)).toEqual([FUNDED, EMPTY]);
  });

  it("returns nothing when no endpoint can list events", async () => {
    expect(await find({ queryEvents: missing, getLatestLedger: missing })).toEqual([]);
  });
});

describe("measureToken", () => {
  /** A Stellar Asset Contract where only `payers` can pay; it tags the id of a muxed destination. */
  function sac(payers: string[]) {
    return poolOf({
      getContractInstance: async () => ({ executable: { type: "contractExecutableStellarAsset" } }),
      queryEvents: async () => ({ events: [EMPTY, FUNDED].map((to) => event("transfer", ADMIN, to)), scanStatus: "COMPLETE" }),
      getLatestLedger: async () => ({ sequence: 7 }),
      simulateTransaction: async (transaction: { operations: unknown[] }) => {
        const call = JSON.stringify(toPlain(transaction.operations[0]));
        if (!call.includes('"transfer"')) return { error: "Error(Value, InvalidInput)", latestLedger: 8 };
        if (!payers.some((payer) => call.includes(payer))) return { error: "HostError: Error(Contract, #10)\n log", latestLedger: 9 };
        const muxed = Object.values(PROBE).some((to) => call.includes(encodeMuxed(to, config.probe.id)));
        const data = muxed ? { map: [{ key: { symbol: "to_muxed_id" }, val: { u64: config.probe.id } }] } : { i128: "1" };
        const body = { v0: { topics: [{ symbol: "transfer" }], data } };
        return {
          events: [{ in_successful_contract_call: true, event: { type: "contract", contract_id: CONTRACT, body } }],
          latestLedger: 9,
        };
      },
    });
  }

  it("tries the next recipient when the first cannot pay", async () => {
    const { evidence, record } = await measureToken(sac([FUNDED]), config, CONTRACT, { network: "mainnet" });
    expect(record).toMatchObject({
      ledger: 9,
      kind: "sac",
      symbol: null,
      dynamic: { holder: FUNDED, holders_tried: 2 },
      verdict: { w: "tags_id", m: "tags_id" },
      basis: { w: "simulation", m: "simulation" },
    });
    expect(recordFromEvidence(JSON.parse(JSON.stringify(evidence)))).toEqual(record);
  });

  it("keeps the failed control of the first recipient when nobody can pay", async () => {
    const { record } = await measureToken(sac([]), config, CONTRACT, { network: "mainnet" });
    expect(record.dynamic).toMatchObject({ holder: EMPTY, holders_tried: 2 });
    expect(record.basis).toEqual({ w: "sac", m: "sac" });
    expect(record.notes[0]).toContain("Error(Contract, #10)");
  });

  it("uses only the holder it is given", async () => {
    const { record } = await measureToken(sac([FUNDED, ADMIN]), config, CONTRACT, { network: "mainnet", holder: ADMIN });
    expect(record.dynamic).toMatchObject({ holder: ADMIN, holders_tried: 1 });
  });

  it("refuses evidence whose destinations are not the probe, without and with the id", async () => {
    const { evidence } = await measureToken(sac([FUNDED]), config, CONTRACT, { network: "mainnet" });
    const otherId = structuredClone(evidence);
    otherId.contract_dest!.muxed.to = encodeMuxed(PROBE.contract, "1");
    expect(() => recordFromEvidence(otherId)).toThrow("do not match the probe");
    const otherControl = structuredClone(evidence);
    otherControl.account_dest!.control.to = ADMIN;
    expect(() => recordFromEvidence(otherControl)).toThrow("do not match the probe");
  });
});
