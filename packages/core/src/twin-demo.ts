/**
 * A payment through the twin of a token on testnet: opened by the payer if nobody did, then paid with a plain `transfer`.
 *
 * `npm run demo:twin` runs this. The payer is a new key each time, funded by friendbot. The key stays in memory and is in
 * none of the steps.
 */
import { randomBytes } from "node:crypto";
import { Address, Keypair, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { DEMO_AMOUNT, DemoError, idEvent, simulateRefusal, type DemoOptions } from "./router-demo.js";
import { encodeMuxed } from "./strkey.js";
import { TestnetClient } from "./testnet-client.js";
import { twinAddress } from "./twin-address.js";

export interface TwinContracts {
  factory: string;
  /** Mock token whose `transfer` takes a plain address. Anyone can mint it. */
  token: string;
  /** The G or C address that the money goes to. */
  receiver: string;
}

/** What each step found. Plain JSON. Amounts are in the smallest unit, fees in stroops. */
export type TwinStep =
  /** The payer exists and holds the mock token. `to` is the M or W address of the receiver with a new id. */
  | { step: "funded"; payer: string; to: string; id: string; amount: string; tx: string; ledger: number }
  /** The token took the plain address and refused the one with the id. Both were simulated, so there is no transaction. */
  | { step: "refused"; error: string }
  /** Computed without a node. The factory gives the same address when it is asked to open it. */
  | { step: "opened"; twin: string; tx: string; ledger: number }
  /** `transfer` of the twin. `id` and `amount` are read from the event of the twin in this transaction. */
  | { step: "paid"; id: string; amount: string; tx: string; ledger: number; fee: string }
  /** What the receiver gained in the token itself, which is what the twin shows too. */
  | { step: "received"; amount: string };

export interface TwinDemoOptions extends Omit<DemoOptions, "contracts"> {
  contracts: TwinContracts;
}

export async function* runTwinDemo(options: TwinDemoOptions): AsyncGenerator<TwinStep, void, undefined> {
  const { pool, passphrase, contracts, payer = Keypair.random(), signal } = options;
  const { factory, token, receiver } = contracts;
  const client = new TestnetClient(pool, passphrase, payer, signal);
  const from = payer.publicKey();
  const id = randomBytes(8).readBigUInt64BE();
  const to = encodeMuxed(receiver, id);
  const amount = nativeToScVal(DEMO_AMOUNT, { type: "i128" });

  await client.fund();
  const mint = await client.call(token, "mint", address(from), amount);
  yield { step: "funded", payer: from, to, id: String(id), amount: String(DEMO_AMOUNT), tx: mint.txHash, ledger: mint.ledger };

  const { error } = await simulateRefusal({ pool, passphrase, token, from, receiver, to, signal });
  yield { step: "refused", error };

  const twin = twinAddress(passphrase, factory, token);
  const opened = await client.call(factory, "open", address(token));
  if (!opened.returnValue || Address.fromScVal(opened.returnValue).toString() !== twin) {
    throw new DemoError("The factory should give the address that was computed without it");
  }
  yield { step: "opened", twin, tx: opened.txHash, ledger: opened.ledger };

  const balance = async (contract: string, holder: string) => BigInt(scValToNative(await client.read(contract, "balance", address(holder))));
  const before = await balance(token, receiver);
  const paid = await client.call(twin, "transfer", address(from), address(to), amount);
  const event = twinEvent(paid, twin);
  if (event?.id !== String(id) || event.amount !== String(DEMO_AMOUNT)) {
    throw new DemoError("The event of the twin should name the id and the amount");
  }
  yield { step: "paid", ...event, tx: paid.txHash, ledger: paid.ledger, fee: String(paid.resultXdr.feeCharged) };

  // Others can pay the same receiver at the same time, so it may have gained more. The payer is new, and only this run spends from it.
  const gained = (await balance(token, receiver)) - before;
  if (gained < DEMO_AMOUNT || (await balance(token, from)) !== 0n || (await balance(twin, from)) !== 0n) {
    throw new DemoError("The token itself should have moved from the payer to the receiver");
  }
  yield { step: "received", amount: String(DEMO_AMOUNT) };
}

/** Id and amount in the `transfer` event that `twin` itself emitted, or null when there is none. */
export const twinEvent = (transaction: Pick<Api.GetSuccessfulTransactionResponse, "events">, twin: string) =>
  idEvent(transaction, twin, "transfer");

const address = (value: string) => new Address(value).toScVal();
