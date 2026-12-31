import { StrKey, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WiraConfig } from "../src/config.js";
import { recordFromEvidence } from "../src/evidence.js";
import { Participants, recipientOf } from "../src/holders.js";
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
const HOLDING = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const ADMIN = "GCHGNYQDWCOEKS5JIQ7QLI6V4MR6VACXVGENRDP35D2ZSDR4COTURRFB";

const config: WiraConfig = {
  networks: { mainnet: { passphrase: "Public Global Stellar Network ; September 2015", rpc: ["https://a"], probe: PROBE } },
  rpc: { timeoutMs: 1000, concurrency: 2, retries: 0, backoffMs: 0 },
  holders: { candidates: 2, recipients: 2, budgetMs: 1000, pageSize: 10, windowLedgers: 2000, windowEvents: 100 },
  discover: { ledgers: 100, windowLedgers: 10, sacWindows: 2, sacWindowLedgers: 5, pageEvents: 10, custom: 2, sac: 1, smallBelow: 10 },
  demand: { events: 1, windowLedgers: 1, maxWindows: 1, pageEvents: 1, assets: [] },
  builds: { busiest: 3 },
  supply: { functions: ["total_supply"], quoted: [] },
  routerDemo: { enabled: true, concurrentRuns: 1, queue: 1, runsPerClientPerHour: 1, runsPerHour: 1, timeoutMs: 1 },
  watch: { pollMs: 1, retryMs: 1, inclusionFee: 1, maxFee: 1 },
  try: { multicall: PROBE.contract, registry: PROBE.contract, caller: PROBE.account },
  probe: { id: "4815162342" },
};

const event = (name: string, ...addresses: string[]) => ({
  topic: [nativeToScVal(name, { type: "symbol" }), ...addresses.map((a) => nativeToScVal(a, { type: "address" }))],
});

function poolOf(server: Record<string, unknown>): RpcPool {
  return new RpcPool(["https://a"], config.rpc, { connect: () => server as unknown as Server });
}

/** The clock of these tests moves only when a test moves it, so a busy machine cannot spend a time budget. */
let now = 0;
beforeEach(() => {
  now = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

const missing = async () => Promise.reject({ code: -32601, message: "method not found" });

describe("Participants", () => {
  const open = (server: Record<string, unknown>) => new Participants(poolOf(server), CONTRACT, config.holders, [PROBE.contract]);
  const find = (server: Record<string, unknown>) => open(server).payers();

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

  it("reads on for a contract to pay, and continues where the search for a payer stopped", async () => {
    const pages = [
      { events: [event("mint", ADMIN, FUNDED), event("transfer", EMPTY, FUNDED)], scanStatus: "HAS_MORE", cursor: "2" },
      { events: [], scanStatus: "HAS_MORE", cursor: "3" },
      { events: [event("transfer", FUNDED, HOLDING)], scanStatus: "HAS_MORE", cursor: "4" },
    ];
    const participants = open({ queryEvents: async () => pages.shift() });
    expect(await participants.payers()).toEqual([FUNDED]);
    expect(pages).toHaveLength(2);
    // The administrator of a mint need not hold the token. A payer cannot be its own recipient.
    expect(await participants.recipients([FUNDED], ["G", "C"])).toEqual([EMPTY, HOLDING]);
  });

  it("stops asking when the queries took their time, however long the simulations between them take", async () => {
    let asked = 0;
    const slow = { ...config.holders, budgetMs: 100 };
    const queryEvents = async () => {
      // Without the limit the search would never end, because each page names another.
      if (++asked > 5) throw new Error("The search did not stop");
      now += 40;
      return { events: asked === 1 ? [event("mint", FUNDED)] : [], scanStatus: "HAS_MORE", cursor: "x" };
    };
    const participants = new Participants(poolOf({ queryEvents }), CONTRACT, slow, []);
    await participants.payers();
    now += 80;
    expect(await participants.recipients([FUNDED], ["G"])).toEqual([]);
    expect(asked).toBe(3);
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

  it("refuses evidence whose two destinations are not one address without and with the id", async () => {
    const { evidence } = await measureToken(sac([FUNDED]), config, CONTRACT, { network: "mainnet" });
    const otherId = structuredClone(evidence);
    otherId.contract_dest!.muxed.to = encodeMuxed(PROBE.contract, "1");
    expect(() => recordFromEvidence(otherId)).toThrow("not one address");
    const otherControl = structuredClone(evidence);
    otherControl.account_dest!.control.to = ADMIN;
    expect(() => recordFromEvidence(otherControl)).toThrow("not one address");
    const itself = structuredClone(evidence);
    itself.account_dest!.control.to = FUNDED;
    itself.account_dest!.muxed.to = encodeMuxed(FUNDED, config.probe.id);
    expect(() => recordFromEvidence(itself)).toThrow("not one address");
    const otherKind = structuredClone(evidence);
    otherKind.account_dest = otherKind.contract_dest;
    expect(() => recordFromEvidence(otherKind)).toThrow("not one address");
  });
});

/** An allow list as Spiko tokens have one: the recorded answers show it refusing the probe and accepting participants. */
describe("measureToken with a token that refuses the probe address", () => {
  const REFUSED = { error: "HostError: Error(WasmVm, InvalidAction)", latestLedger: 9 };

  /** `listed` may take part. A muxed destination always fails. `asked` collects each destination of a transfer. */
  function allowList(listed: string[], asked: string[] = []) {
    const destination = (call: string) =>
      [...Object.values(PROBE), HOLDING, EMPTY, FUNDED, ADMIN].flatMap((a) => [a, encodeMuxed(a, config.probe.id)])
        .filter((address) => call.includes(address));
    return poolOf({
      getContractInstance: async () => ({ executable: { type: "contractExecutableStellarAsset" } }),
      queryEvents: async () => ({
        events: [event("transfer", HOLDING, FUNDED), event("transfer", FUNDED, EMPTY), event("transfer", ADMIN, HOLDING)],
        scanStatus: "COMPLETE",
      }),
      simulateTransaction: async (transaction: { operations: unknown[] }) => {
        const call = JSON.stringify(toPlain(transaction.operations[0]));
        if (!call.includes('"transfer"')) return REFUSED;
        // An address that pays itself is named once.
        const [from, to = from] = destination(call).sort((a, b) => call.indexOf(a) - call.indexOf(b)) as [string, string?];
        asked.push(`${from} ${to}`);
        return listed.includes(from) && listed.includes(to) ? { events: [], latestLedger: 9 } : REFUSED;
      },
    });
  }

  it("pays another participant of each kind and says which", async () => {
    const { evidence, record } = await measureToken(allowList([FUNDED, EMPTY, HOLDING]), config, CONTRACT, { network: "mainnet" });
    expect(record).toMatchObject({
      dynamic: {
        holder: FUNDED,
        holders_tried: 2,
        contract_dest: { to: HOLDING, control: { ok: true }, muxed: { ok: false } },
        account_dest: { to: EMPTY, control: { ok: true }, muxed: { ok: false } },
      },
      verdict: { w: "rejects", m: "rejects" },
      basis: { w: "simulation", m: "simulation" },
      reproduce: `./wira check ${CONTRACT} --holder ${FUNDED} --recipient ${HOLDING} --recipient ${EMPTY}`,
    });
    expect(recordFromEvidence(JSON.parse(JSON.stringify(evidence)))).toEqual(record);
  });

  it("does not count a refusal when the plain payment to the participant failed too", async () => {
    const { record } = await measureToken(allowList([FUNDED, EMPTY]), config, CONTRACT, { network: "mainnet" });
    expect(record.basis).toEqual({ w: "sac", m: "simulation" });
    expect(record.dynamic.contract_dest).toMatchObject({ to: PROBE.contract, control: { ok: false } });
    expect(record.notes).toEqual(["W: No working control transfer: Error(WasmVm, InvalidAction)"]);
  });

  it("pays only the recipients it is given, never the payer itself", async () => {
    const asked: string[] = [];
    const options = { network: "mainnet", holder: FUNDED, recipients: [FUNDED, HOLDING] };
    const { record } = await measureToken(allowList([FUNDED, EMPTY, HOLDING], asked), config, CONTRACT, options);
    expect(record.basis).toEqual({ w: "simulation", m: "sac" });
    expect(asked.some((pair) => pair.includes(EMPTY) || pair === `${FUNDED} ${FUNDED}`)).toBe(false);
  });
});
