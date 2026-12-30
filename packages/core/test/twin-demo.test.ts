import { readFileSync } from "node:fs";
import { Account, Address, Keypair, Networks, SorobanDataBuilder, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { expect, it } from "vitest";
import { toPlain } from "../src/json.js";
import { DEMO_AMOUNT, DemoError } from "../src/router-demo.js";
import { RpcPool } from "../src/rpc.js";
import { encodeMuxed } from "../src/strkey.js";
import { twinAddress } from "../src/twin-address.js";
import { runTwinDemo, type TwinStep } from "../src/twin-demo.js";

const { twin_factory, sample_token, receiver, deployer } = JSON.parse(
  readFileSync(new URL("../../../deployments/testnet.json", import.meta.url), "utf8"),
);
const contracts = { factory: twin_factory.contract, token: sample_token.contract, receiver: deployer };
const TWIN = twinAddress(Networks.TESTNET, contracts.factory, contracts.token);
const FEE = 1234n;

interface Changes {
  /** Replaces what the factory returns from `open`. */
  opens?: string;
  /** Replaces the id, the amount or the contract in the event of the payment. */
  paidId?: string;
  paidAmount?: bigint;
  paidBy?: string;
  /** The token takes the address with an id. */
  tokenTakesId?: boolean;
  /** The payment leaves an event and moves nothing. */
  movesNothing?: boolean;
  /** The payer loses the money and the receiver gains nothing. */
  goesElsewhere?: boolean;
  /** The twin shows this for each holder. */
  twinShows?: bigint;
}

/** A testnet with a token, its twin and the balances of both. */
function testnet(changes: Changes = {}) {
  const payer = Keypair.random();
  const balances = new Map<string, bigint>([[contracts.receiver, 7n]]);
  const asked: string[] = [];
  const sent = new Map<string, string>();
  let funded = false;
  let id = "";
  let ledger = 100;
  const ok = (retval = nativeToScVal(null)) => ({
    latestLedger: 12, id: "1", events: [], minResourceFee: "1", transactionData: new SorobanDataBuilder(), result: { auth: [], retval }, _parsed: true,
  });
  const read = (transaction: { toEnvelope(): unknown }) => {
    const call = JSON.stringify(toPlain(transaction.toEnvelope()));
    const contract = /"contract_address":"(\w+)"/.exec(call)![1]!;
    const name = new Map([[TWIN, "twin"], [contracts.token, "token"], [contracts.factory, "factory"]]).get(contract) ?? contract;
    return { call, name, method: /"function_name":"(\w+)"/.exec(call)![1]! };
  };
  const server = {
    getAccount: async (address: string) => {
      if (!funded) throw new Error("Account not found");
      return new Account(address, "1");
    },
    fundAddress: async () => void (funded = true),
    simulateTransaction: async (transaction: { toEnvelope(): unknown }) => {
      const { call, name, method } = read(transaction);
      if (method === "balance") {
        const holder = /"address":"(\w+)"/.exec(call)![1]!;
        const held = balances.get(holder) ?? 0n;
        return ok(nativeToScVal(name === "twin" ? (changes.twinShows ?? held) : held, { type: "i128" }));
      }
      asked.push(`${name} ${method}`);
      if (name === "token" && /M[A-Z2-7]{68}/.test(call) && !changes.tokenTakesId) {
        return { error: "HostError: Error(WasmVm, InvalidAction)", latestLedger: 12, id: "1", events: [] };
      }
      return ok();
    },
    sendTransaction: async (transaction: { hash(): Uint8Array; toEnvelope(): unknown }) => {
      const { call, name, method } = read(transaction);
      if (method === "mint") balances.set(payer.publicKey(), DEMO_AMOUNT);
      if (method === "transfer") {
        expect(call).toContain(encodeMuxed(contracts.receiver, id));
        if (!changes.movesNothing) {
          balances.set(payer.publicKey(), 0n);
          if (!changes.goesElsewhere) balances.set(contracts.receiver, 7n + DEMO_AMOUNT);
        }
      }
      const hash = Buffer.from(transaction.hash()).toString("hex");
      sent.set(hash, method);
      asked.push(`send ${name} ${method}`);
      return { status: "PENDING", hash };
    },
    pollTransaction: async (hash: string) => ({
      status: "SUCCESS",
      txHash: hash,
      ledger: ++ledger,
      returnValue: sent.get(hash) === "open" ? new Address(changes.opens ?? TWIN).toScVal() : undefined,
      resultXdr: { feeCharged: FEE },
      events: { transactionEventsXdr: [], contractEventsXdr: [sent.get(hash) === "transfer" ? [plainTransfer(), paid()] : []] },
    }),
  };
  /** What the token emits below the twin: no id. */
  const plainTransfer = () => ({ contract_id: contracts.token, body: { v0: { topics: [{ symbol: "transfer" }], data: { i128: String(DEMO_AMOUNT) } } } });
  function paid() {
    const value = { amount: changes.paidAmount ?? DEMO_AMOUNT, to_muxed_id: BigInt(changes.paidId ?? id) };
    const data = nativeToScVal(value, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } });
    return { contract_id: changes.paidBy ?? TWIN, body: { v0: { topics: [{ symbol: "transfer" }], data: toPlain(data) } } };
  }
  const config = { timeoutMs: 1, concurrency: 2, retries: 0, backoffMs: 0 };
  const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
  async function collect(into: TwinStep[] = []) {
    for await (const step of runTwinDemo({ pool, passphrase: Networks.TESTNET, contracts, payer })) {
      if (step.step === "funded") id = step.id;
      into.push(step);
    }
    return into;
  }
  return { payer, asked, collect };
}

it("opens the computed twin and pays it with a plain transfer", async () => {
  const { asked, payer, collect } = testnet();
  const steps = await collect();
  expect(steps.map(({ step }) => step)).toEqual(["funded", "refused", "opened", "paid", "received"]);
  expect(asked).toEqual([
    "token mint", "send token mint", "token transfer", "token transfer", "factory open", "send factory open", "twin transfer", "send twin transfer",
  ]);
  const { id } = steps[0] as { id: string };
  expect(steps[0]).toMatchObject({ payer: payer.publicKey(), to: encodeMuxed(contracts.receiver, id) });
  expect(steps[2]).toMatchObject({ twin: TWIN });
  expect(steps[3]).toMatchObject({ id, amount: String(DEMO_AMOUNT), fee: String(FEE) });
  expect(JSON.stringify(steps)).not.toContain(payer.secret());
});

it.each<[string, Changes, string[]]>([
  ["the token takes the address with an id", { tokenTakesId: true }, ["funded"]],
  ["the factory opens another address", { opens: receiver.contract }, ["funded", "refused"]],
  ["the event names another id", { paidId: "7" }, ["funded", "refused", "opened"]],
  ["the event names another amount", { paidAmount: 1n }, ["funded", "refused", "opened"]],
  ["the event comes from another contract", { paidBy: contracts.factory }, ["funded", "refused", "opened"]],
  ["the token did not move", { movesNothing: true }, ["funded", "refused", "opened", "paid"]],
  ["the money went somewhere else", { goesElsewhere: true }, ["funded", "refused", "opened", "paid"]],
  ["the twin shows another balance than the token", { twinShows: 5n }, ["funded", "refused", "opened", "paid"]],
])("stops when %s", async (_, changes, before) => {
  const steps: TwinStep[] = [];
  await expect(testnet(changes).collect(steps)).rejects.toThrow(DemoError);
  expect(steps.map(({ step }) => step)).toEqual(before);
});
