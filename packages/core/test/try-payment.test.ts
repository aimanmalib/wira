import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import { describe, expect, it, vi } from "vitest";
import { field, readConfig, toPlain, tryPayment, type Json, type RpcPool, type TryQuestion } from "../src/index.js";
import { loadTryBuilds } from "../src/try-files.js";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const config = readConfig(JSON.parse(readFileSync(`${root}/wira.config.json`, "utf8")));
const network = config.networks.mainnet!;
const FUND = "CBOOCGZSVRSZFRE4U2NWR2B4RXYVJWRCBTGOUD2JPI2TDJPWMTJX7FZP";
const NOTED = "GBFM2LZ7A6AL4A2OENSZLALYT6UNDHIHTLJQYCPTZV7A4X4BXWPPII3N";
const RECENT = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const TREASURY = "CDQYISQ33KNOL2IVGHD5FTWNU3YLN5PAG5JY6UUZ6WFPPUZUBSNSZ6J5";

const units = (value: bigint) => nativeToScVal(value, { type: "i128" });

/** A node on which these addresses hold the token, and these were paid lately. It notes the calls of each multicall. */
function node(balances: Record<string, bigint>, paidLately: string[] = []) {
  const asked: { method: string; args: Json[] }[][] = [];
  const transfer = (to: string) => ({ topic: [nativeToScVal("transfer", { type: "symbol" }), nativeToScVal(NOTED, { type: "address" }), nativeToScVal(to, { type: "address" })] });
  const server = {
    queryEvents: async () => ({ events: paidLately.map(transfer), scanStatus: "DONE" }),
    simulateTransaction: async (transaction: { operations: unknown[] }) => {
      const steps = field(field(field(toPlain(transaction.operations[0]), "func"), "invoke_contract"), "args") as Json[];
      const calls = (field(steps[1], "vec") as Json[]).map((step) => {
        const [, method, args] = field(step, "vec") as Json[];
        return { method: String(field(method, "symbol")), args: field(args, "vec") as Json[] };
      });
      asked.push(calls);
      const answers = calls.map(({ method, args }) => (method === "balance" ? units(balances[String(field(args[0], "address"))] ?? 0n) : xdr.ScVal.scvVoid()));
      return { latestLedger: 7, events: [], result: { retval: xdr.ScVal.scvVec(answers), auth: [] } };
    },
  };
  const pool = { call: vi.fn(async (_method: string, request: (from: typeof server) => unknown) => request(server)) } as unknown as RpcPool;
  const pay = (question: Partial<TryQuestion> = {}) => tryPayment(pool, config, network, loadTryBuilds(root), { token: FUND, id: "1042", ...question });
  return { asked, pay, pool };
}

const pair = (to: string) => ({ to, control: { ok: true, error: null, event_data: null }, muxed: { ok: false, error: null, event_data: null } });
const record = { dynamic: { holder: NOTED, holders_tried: 1, contract_dest: pair(TREASURY), account_dest: null } } as unknown as NonNullable<TryQuestion["record"]>;

describe("who pays in a try", () => {
  it("is the holder in the atlas, without a search, and the recipient is the one that the token lets take part", async () => {
    const { asked, pay, pool } = node({ [NOTED]: 5n });
    expect(await pay({ record })).toMatchObject({ holder: NOTED, result: { ledger: 7 } });
    expect(vi.mocked(pool.call).mock.calls.map(([method]) => method)).toEqual(["simulateTransaction", "simulateTransaction"]);
    const plain = asked[1]!.find(({ method }) => method === "transfer")!;
    expect(plain.args.map((arg) => field(arg, "address") ?? field(arg, "i128"))).toEqual([NOTED, TREASURY, "1"]);
  });

  it("is a recent recipient when the holder in the atlas has none left", async () => {
    const { asked, pay } = node({ [RECENT]: 5n }, [RECENT]);
    // The recipient of the atlas is the one here, so the account that pays is free to be the probe.
    expect(await pay({ record: { dynamic: { ...record.dynamic, account_dest: pair(NOTED) as never } } })).toMatchObject({ holder: RECENT });
    expect(asked).toHaveLength(3);
  });

  it("is the named holder or nobody", async () => {
    expect(await node({ [RECENT]: 5n }).pay({ record, holder: RECENT })).toMatchObject({ holder: RECENT });
    expect(await node({ [NOTED]: 5n }, [NOTED]).pay({ record, holder: RECENT })).toBeNull();
  });

  it("is nobody for a contract that nobody was paid in", async () => {
    const { asked, pay } = node({});
    expect(await pay()).toBeNull();
    expect(asked).toHaveLength(0);
  });
});

describe("the calls of a try", () => {
  it("bring four builds and make two factories before the token is paid in each way", async () => {
    const { asked, pay } = node({ [NOTED]: 5n });
    await pay({ record });
    expect(asked[1]!.map(({ method }) => method)).toEqual([
      "publish", "publish", "publish", "publish", "deploy_unnamed", "deploy_unnamed",
      "balance", "transfer", "balance", "transfer", "balance", "transfer", "sweep", "balance",
      "open", "transfer", "balance", "balance", "transfer", "balance",
    ]);
  });
});
