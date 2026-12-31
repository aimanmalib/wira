import { readFileSync } from "node:fs";
import { Account, Address, Keypair, Networks, SorobanDataBuilder, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { expect, it } from "vitest";
import { depositAddress } from "../src/deposit-address.js";
import { DEPOSIT_ROUNDS, newReceiver, runDepositDemo, type DepositStep } from "../src/deposit-demo.js";
import { toPlain } from "../src/json.js";
import { DEMO_AMOUNT, DemoError } from "../src/router-demo.js";
import { RpcPool } from "../src/rpc.js";
import { parseAddress } from "../src/strkey.js";

const { deposit_factory, sample_token, receiver } = JSON.parse(
  readFileSync(new URL("../../../deployments/testnet.json", import.meta.url), "utf8"),
);
const contracts = { factory: deposit_factory.contract, token: sample_token.contract, receiver: receiver.contract };
const FEE = 1234n;

interface Changes {
  /** Replaces the answer of `address_of`. */
  addressOf?: string;
  existsBefore?: boolean;
  /** Replaces the id or the contract in the `credited` event. */
  creditedId?: string;
  creditedBy?: string;
  /** The token takes a W address. */
  tokenTakesW?: boolean;
}

/** A testnet with a factory. It remembers who asked for what, and refuses to sweep an address that was not paid. */
function testnet(changes: Changes = {}) {
  const payer = Keypair.random();
  const sweeper = Keypair.random();
  const names = new Map([[payer.publicKey(), "payer"], [sweeper.publicKey(), "sweeper"]]);
  const funded = new Set<string>();
  const asked: string[] = [];
  const sent = new Map<string, string>();
  let id = "";
  let unswept = 0;
  let ledger = 100;
  const ok = (retval = nativeToScVal(null)) => ({
    latestLedger: 12, id: "1", events: [], minResourceFee: "1", transactionData: new SorobanDataBuilder(), result: { auth: [], retval }, _parsed: true,
  });
  const server = {
    getAccount: async (address: string) => {
      if (!funded.has(address)) throw new Error("Account not found");
      return new Account(address, "1");
    },
    fundAddress: async (address: string) => void funded.add(address),
    getContractInstance: async () => {
      asked.push("look");
      if (changes.existsBefore) return {};
      throw { code: 404, message: "not found" };
    },
    simulateTransaction: async (transaction: { source: string; toEnvelope(): unknown }) => {
      const call = JSON.stringify(toPlain(transaction.toEnvelope()));
      const method = /"function_name":"(\w+)"/.exec(call)![1]!;
      const muxed = /W[A-Z2-7]{68}/.exec(call)?.[0];
      asked.push(`${names.get(transaction.source) ?? "anyone"} ${method}`);
      if (muxed) id = String((parseAddress(muxed) as { id: bigint }).id);
      if (method === "address_of") {
        return ok(new Address(changes.addressOf ?? depositAddress(Networks.TESTNET, contracts.factory, contracts.receiver, id)).toScVal());
      }
      if (method === "transfer" && muxed && !changes.tokenTakesW) {
        return { error: "HostError: Error(WasmVm, InvalidAction)", latestLedger: 12, id: "1", events: [] };
      }
      return ok();
    },
    sendTransaction: async (transaction: { hash(): Uint8Array; toEnvelope(): unknown }) => {
      const hash = Buffer.from(transaction.hash()).toString("hex");
      const call = JSON.stringify(toPlain(transaction.toEnvelope()));
      const method = /"function_name":"(\w+)"/.exec(call)![1]!;
      if (method === "transfer") {
        expect(call).toContain(depositAddress(Networks.TESTNET, contracts.factory, contracts.receiver, id));
        unswept++;
      }
      if (method === "sweep" && unswept-- < 1) throw new Error("swept before it was paid");
      sent.set(hash, method);
      asked.push(`send ${method}`);
      return { status: "PENDING", hash };
    },
    pollTransaction: async (hash: string) => ({
      status: "SUCCESS",
      txHash: hash,
      ledger: ++ledger,
      resultXdr: { feeCharged: FEE },
      events: { transactionEventsXdr: [], contractEventsXdr: [sent.get(hash) === "sweep" ? [credited()] : []] },
    }),
  };
  function credited() {
    const value = { amount: DEMO_AMOUNT, to_muxed_id: BigInt(changes.creditedId ?? id) };
    const data = nativeToScVal(value, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } });
    return { contract_id: changes.creditedBy ?? contracts.factory, body: { v0: { topics: [{ symbol: "credited" }], data: toPlain(data) } } };
  }
  const config = { timeoutMs: 1, concurrency: 2, retries: 0, backoffMs: 0 };
  const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
  const start = (signal?: AbortSignal, id?: bigint) =>
    runDepositDemo({ pool, passphrase: Networks.TESTNET, contracts, payer, sweeper, ...(signal && { signal }), ...(id !== undefined && { id }) });
  return { payer, sweeper, asked, start };
}

async function collect(steps: AsyncIterable<DepositStep>, into: DepositStep[] = []) {
  for await (const step of steps) into.push(step);
  return into;
}

it("pays a computed address before anything is there, and a third account empties it, twice", async () => {
  const { asked, payer, sweeper, start } = testnet();
  const steps = await collect(start());
  expect(DEPOSIT_ROUNDS).toBe(2);
  expect(steps.map(({ step }) => step)).toEqual(["funded", "refused", "address", "paid", "credited", "paid", "credited"]);
  const round = ["payer transfer", "send transfer", "sweeper sweep", "send sweep"];
  expect(asked).toEqual([
    "payer mint", "send mint", "anyone transfer", "anyone transfer", "payer address_of", "look", ...round, ...round,
  ]);

  const [funded, , address] = steps as [Extract<DepositStep, { step: "funded" }>, DepositStep, Extract<DepositStep, { step: "address" }>];
  expect(funded).toMatchObject({ payer: payer.publicKey(), sweeper: sweeper.publicKey(), amount: String(DEMO_AMOUNT * 2n) });
  expect(address.deposit).toBe(depositAddress(Networks.TESTNET, contracts.factory, contracts.receiver, funded.id));
  const credited = steps.filter((step) => step.step === "credited");
  expect(credited).toMatchObject([1, 2].map((n) => ({ round: n, id: funded.id, amount: String(DEMO_AMOUNT), fee: String(FEE) })));
  for (const key of [payer, sweeper]) expect(JSON.stringify(steps)).not.toContain(key.secret());
});

it.each<[string, Changes, string[]]>([
  ["the factory gives another address", { addressOf: contracts.receiver }, ["funded", "refused"]],
  ["something is there already", { existsBefore: true }, ["funded", "refused"]],
  ["the token takes the W address", { tokenTakesW: true }, ["funded"]],
  ["the event names another id", { creditedId: "7" }, ["funded", "refused", "address", "paid"]],
  ["the event comes from another contract", { creditedBy: contracts.token }, ["funded", "refused", "address", "paid"]],
])("stops when %s", async (_, changes, before) => {
  const steps: DepositStep[] = [];
  await expect(collect(testnet(changes).start(), steps)).rejects.toThrow(DemoError);
  expect(steps.map(({ step }) => step)).toEqual(before);
});

it.each([0n, 1042n, 2n ** 64n - 1n])("credits the number it was given, %s", async (id) => {
  const steps = await collect(testnet().start(undefined, id));
  expect(steps[0]).toMatchObject({ id: String(id) });
  expect(steps.filter(({ step }) => step === "credited")).toMatchObject([{ id: String(id) }, { id: String(id) }]);
});

it("a number that was paid before has an unused address with a new receiver", () => {
  const receivers = [newReceiver(), newReceiver()];
  for (const receiver of receivers) expect(parseAddress(receiver)).toMatchObject({ kind: "C" });
  expect(new Set(receivers.map((receiver) => depositAddress(Networks.TESTNET, contracts.factory, receiver, 1042n))).size).toBe(2);
});

it("sends nothing more once it is stopped", async () => {
  const { start, asked } = testnet();
  const visit = new AbortController();
  const steps = start(visit.signal);
  await steps.next();
  const before = [...asked];
  visit.abort();
  await expect(steps.next()).rejects.toThrow("aborted");
  expect(asked).toEqual(before);
});
