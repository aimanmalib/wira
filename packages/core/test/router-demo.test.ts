import { readFileSync } from "node:fs";
import { Account, Keypair, Networks, SorobanDataBuilder, TransactionBuilder, nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { expect, it } from "vitest";
import { DEMO_AMOUNT, DemoError, routedEvent, runRouterDemo, type DemoStep } from "../src/router-demo.js";
import { toPlain } from "../src/json.js";
import { RpcPool, RpcUnreachableError } from "../src/rpc.js";
import { parseAddress } from "../src/strkey.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../deployments/${path}`, import.meta.url), "utf8"));
const { router, sample_token, receiver, demo } = read("testnet.json");
const contracts = { router: router.contract, token: sample_token.contract, receiver: receiver.contract };
const recordedEvents = read(`testnet-evidence/${demo.router_pay_tx}.json`).events.contractEventsXdr as string[][];
const events = { events: { transactionEventsXdr: [], contractEventsXdr: recordedEvents.map((list) => list.map((e) => xdr.ContractEvent.fromXDR(e, "base64"))) } };

/** A testnet that accepts what the real one accepted. `change` replaces single methods. */
function testnet(change: Partial<Record<keyof Server, unknown>> = {}) {
  const payer = Keypair.random();
  const asked: string[] = [];
  let id = "";
  const server = {
    getAccount: async (address: string) => {
      if (!asked.includes("friendbot")) throw new Error("Account not found");
      return new Account(address, "1");
    },
    fundAddress: async () => void asked.push("friendbot"),
    simulateTransaction: async (transaction: unknown) => {
      const call = JSON.stringify(toPlain((transaction as { toEnvelope(): unknown }).toEnvelope()));
      const method = /"function_name":"(\w+)"/.exec(call)![1]!;
      const muxed = /W[A-Z2-7]{68}/.exec(call)?.[0];
      asked.push(`simulate ${method}${muxed ? " to W" : ""}`);
      if (method === "transfer" && muxed) return { error: "HostError: Error(WasmVm, InvalidAction)\n\nlog", latestLedger: 12, id: "1", events: [] };
      if (method === "pay") id = String((parseAddress(muxed!) as { id: bigint }).id);
      return { latestLedger: 12, id: "1", events: [], minResourceFee: "1", transactionData: new SorobanDataBuilder(), result: { auth: [], retval: nativeToScVal(null) }, _parsed: true };
    },
    sendTransaction: async (transaction: { hash(): Uint8Array }) => {
      asked.push("send");
      return { status: "PENDING", hash: Buffer.from(transaction.hash()).toString("hex") };
    },
    pollTransaction: async (hash: string) => ({ status: "SUCCESS", txHash: hash, ledger: 11, events: withId(id) }),
    ...change,
  };
  const failures: string[] = [];
  const config = { timeoutMs: 1, concurrency: 1, retries: 1, backoffMs: 0 };
  const pool = new RpcPool(["https://rpc.example"], config, {
    connect: () => server as unknown as Server,
    onFailure: ({ method, message }) => failures.push(`${method}: ${message}`),
  });
  const start = (signal?: AbortSignal) => runRouterDemo({ pool, passphrase: Networks.TESTNET, contracts, payer, ...(signal ? { signal } : {}) });
  const startAsAnyone = () => runRouterDemo({ pool, passphrase: Networks.TESTNET, contracts });
  return { payer, asked, failures, start, startAsAnyone };
}

/** The recorded event with the id of this run. */
function withId(id: string) {
  const data = nativeToScVal({ amount: DEMO_AMOUNT, to_muxed_id: BigInt(id || 0) }, { type: { amount: ["symbol", "i128"], to_muxed_id: ["symbol", "u64"] } });
  const event = { contract_id: contracts.router, body: { v0: { topics: [{ symbol: "routed" }], data: toPlain(data) } } };
  return { transactionEventsXdr: [], contractEventsXdr: [[event]] };
}

async function collect(steps: AsyncIterable<DemoStep>, into: DemoStep[] = []) {
  for await (const step of steps) into.push(step);
  return into;
}

it("funds, is refused, pays through the router and reads the event, in this order", async () => {
  const { asked, payer, failures, start } = testnet();
  const steps = await collect(start());
  expect(steps.map(({ step }) => step)).toEqual(["funded", "refused", "routed", "event"]);
  expect(asked).toEqual([
    "friendbot",
    "simulate mint", "send",
    "simulate transfer", "simulate transfer to W",
    "simulate pay to W", "send",
  ]);
  const [funded, refused, routed, event] = steps as [Extract<DemoStep, { step: "funded" }>, ...DemoStep[]];
  expect(parseAddress(funded.to)).toMatchObject({ kind: "W", base: contracts.receiver, id: BigInt(funded.id) });
  expect(refused).toMatchObject({ error: "Error(WasmVm, InvalidAction)", ledger: 12, plain: { ok: true }, muxed: { ok: false } });
  expect(event).toEqual({ step: "event", id: funded.id, amount: String(DEMO_AMOUNT), tx: (routed as { tx: string }).tx });
  expect(JSON.stringify([steps, failures])).not.toContain(payer.secret());
  expect(JSON.stringify([steps, failures])).not.toMatch(/\bS[A-Z2-7]{55}\b/);
});

it("makes a new payer and a new id for each run", async () => {
  const [first] = await collect(testnet().startAsAnyone());
  const [second] = await collect(testnet().startAsAnyone());
  for (const key of ["payer", "id", "to"] as const) expect(first).not.toHaveProperty(key, (second as Record<typeof key, string>)[key]);
});

it("ends before the first step when friendbot does not answer", async () => {
  const { start, asked } = testnet({ fundAddress: () => Promise.reject(new Error("Service Unavailable")) });
  const steps: DemoStep[] = [];
  await expect(collect(start(), steps)).rejects.toThrow(RpcUnreachableError);
  expect(steps).toEqual([]);
  expect(asked).toEqual([]);
});

it("does not call a payment refused when the token took it", async () => {
  const accepted = { latestLedger: 12, id: "1", events: [], minResourceFee: "1", transactionData: new SorobanDataBuilder(), result: { auth: [], retval: nativeToScVal(null) }, _parsed: true };
  const { start } = testnet({ simulateTransaction: async () => accepted });
  const steps: DemoStep[] = [];
  await expect(collect(start(), steps)).rejects.toThrow(DemoError);
  expect(steps.map(({ step }) => step)).toEqual(["funded"]);
});

it("does not report an event that names another id", async () => {
  const { start } = testnet({ pollTransaction: async (hash: string) => ({ status: "SUCCESS", txHash: hash, ledger: 11, events: withId("7") }) });
  const steps: DemoStep[] = [];
  await expect(collect(start(), steps)).rejects.toThrow(DemoError);
  expect(steps.at(-1)).toMatchObject({ step: "routed" });
});

it("sends nothing more once it is stopped, and does not ask again", async () => {
  const { start, asked, failures } = testnet();
  const visit = new AbortController();
  const steps = start(visit.signal);
  await steps.next();
  const before = [...asked];
  visit.abort();
  await expect(steps.next()).rejects.toThrow("aborted");
  expect(asked).toEqual(before);
  expect(failures).toEqual([]);
});

it("reads the recorded routed event, and only from the router itself", () => {
  expect(routedEvent(events, contracts.router)).toEqual({ id: demo.id, amount: demo.routed_amount });
  expect(routedEvent(events, contracts.token)).toBeNull();
});

it("the recorded payment is a transaction of the same shape", () => {
  const envelope = read(`testnet-evidence/${demo.router_pay_tx}.json`).envelopeXdr as string;
  expect(TransactionBuilder.fromXDR(envelope, Networks.TESTNET).operations).toHaveLength(1);
});
