/**
 * The router on testnet, step by step: a payment that the token refuses, then the same payment through the router.
 *
 * `npm run demo:testnet` and the button on the site both run this. The payer is a new key each time, funded by
 * friendbot. The key stays in memory and is in none of the steps.
 */
import { randomBytes } from "node:crypto";
import { Address, Keypair, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { field, toPlain } from "./json.js";
import type { RpcPool } from "./rpc.js";
import { muxedIdOf, readSimulation, type SimulationOutcome } from "./simulate.js";
import { encodeMuxed } from "./strkey.js";
import { TestnetClient } from "./testnet-client.js";
import { simulateTransfer } from "./transfer.js";

export * from "./testnet-client.js";

/** The mock token has 7 decimals. */
export const DEMO_UNIT = 10_000_000n;
export const DEMO_AMOUNT = 25n * DEMO_UNIT;

export interface DemoContracts {
  router: string;
  /** Mock token whose `transfer` takes a plain address. Anyone can mint it. */
  token: string;
  receiver: string;
}

/** What each step found. Plain JSON, so the site can send it as it is. Amounts are in the smallest unit. */
export type DemoStep =
  /** The payer exists and holds the mock token. `to` is the W address of the receiver with a new id. */
  | { step: "funded"; payer: string; to: string; id: string; amount: string; tx: string; ledger: number }
  /** The token took the plain address and refused the W address. Both were simulated, so there is no transaction. */
  | { step: "refused"; error: string; ledger: number; plain: SimulationOutcome; muxed: SimulationOutcome }
  | { step: "routed"; tx: string }
  /** Read from the `routed` event in the router's transaction. */
  | { step: "event"; id: string; amount: string; tx: string };

/** Testnet answered, but not as this demo expects. */
export class DemoError extends Error {
  override readonly name = "DemoError";
}

export interface DemoOptions {
  pool: RpcPool;
  passphrase: string;
  contracts: DemoContracts;
  payer?: Keypair;
  /** Stops the run before its next request. */
  signal?: AbortSignal;
}

export async function* runRouterDemo(options: DemoOptions): AsyncGenerator<DemoStep, void, undefined> {
  const { pool, passphrase, contracts, payer = Keypair.random(), signal } = options;
  const { router, token, receiver } = contracts;
  const client = new TestnetClient(pool, passphrase, payer, signal);
  const from = payer.publicKey();
  const id = randomBytes(8).readBigUInt64BE();
  const to = encodeMuxed(receiver, id);
  const amount = nativeToScVal(DEMO_AMOUNT, { type: "i128" });

  await client.fund();
  const mint = await client.call(token, "mint", address(from), amount);
  yield { step: "funded", payer: from, to, id: String(id), amount: String(DEMO_AMOUNT), tx: mint.txHash, ledger: mint.ledger };

  yield { step: "refused", ...(await simulateRefusal({ pool, passphrase, token, from, receiver, to, signal })) };

  const paid = await client.call(router, "pay", address(token), address(from), address(to), amount);
  yield { step: "routed", tx: paid.txHash };

  const routed = routedEvent(paid, router);
  if (routed?.id !== String(id) || routed.amount !== String(DEMO_AMOUNT)) {
    throw new DemoError("The router's event should name the id and the amount");
  }
  yield { step: "event", ...routed, tx: paid.txHash };
}

interface Refusal {
  pool: RpcPool;
  passphrase: string;
  token: string;
  from: string;
  receiver: string;
  /** M or W address of `receiver`. */
  to: string;
  signal: AbortSignal | undefined;
}

/** Simulates one unit to the plain address and to the one with an id. Throws unless the token takes the first and refuses the second. */
export async function simulateRefusal({ pool, passphrase, token, from, receiver, to, signal }: Refusal) {
  const simulate = (destination: string) =>
    pool.call("simulateTransaction", (server) => simulateTransfer(server, passphrase, token, from, destination), signal);
  const plain = readSimulation(token, (await simulate(receiver)).transfer.response);
  const { transfer, ledger } = await simulate(to);
  const muxed = readSimulation(token, transfer.response);
  if (!plain.ok || muxed.error === null) {
    throw new DemoError("The token should take the plain address and refuse the one with an id");
  }
  return { error: muxed.error, ledger, plain, muxed };
}

/** Id and amount in the `routed` event that `router` itself emitted, or null when there is none. */
export const routedEvent = (transaction: Pick<Api.GetSuccessfulTransactionResponse, "events">, router: string) =>
  idEvent(transaction, router, "routed");

/** Id and amount in the first event called `event` that `contract` itself emitted, or null when there is none. */
export function idEvent(
  transaction: Pick<Api.GetSuccessfulTransactionResponse, "events">,
  contract: string,
  event: string,
): { id: string; amount: string } | null {
  for (const emitted of transaction.events.contractEventsXdr.flat()) {
    const plain = toPlain(emitted);
    const body = field(field(plain, "body"), "v0");
    const topics = field(body, "topics");
    const name = Array.isArray(topics) ? field(topics[0], "symbol") : undefined;
    if (field(plain, "contract_id") !== contract || name !== event) continue;
    const data = field(body, "data") ?? null;
    const id = muxedIdOf(data);
    const entries = field(data, "map");
    const entry = Array.isArray(entries) ? entries.find((e) => field(field(e, "key"), "symbol") === "amount") : undefined;
    const amount = field(field(entry, "val"), "i128");
    if (id !== null && typeof amount === "string") return { id, amount };
  }
  return null;
}

const address = (value: string) => new Address(value).toScVal();
