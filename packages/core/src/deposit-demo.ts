/**
 * A deposit address on testnet, step by step: computed, paid while nothing exists there, then emptied by a stranger.
 *
 * `npm run demo:deposit` runs this. The payer and the caller of `sweep` are new keys each time, funded by friendbot. The
 * keys stay in memory and are in none of the steps.
 */
import { randomBytes } from "node:crypto";
import { Address, Keypair, nativeToScVal, StrKey } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { depositAddress } from "./deposit-address.js";
import { DEMO_AMOUNT, DemoError, idEvent, simulateRefusal, type DemoOptions } from "./router-demo.js";
import { errorCode } from "./rpc.js";
import type { SimulationOutcome } from "./simulate.js";
import { encodeMuxed } from "./strkey.js";
import { TestnetClient } from "./testnet-client.js";

export interface DepositContracts {
  factory: string;
  /** Mock token whose `transfer` takes a plain address. Anyone can mint it. */
  token: string;
  /** The base address, where the money ends up. */
  receiver: string;
}

/**
 * A receiver that no run had before. A deposit address belongs to one receiver and one number, so a number that people
 * choose often needs this to get an unused address. The mock token keeps a balance for an address without a contract.
 */
export const newReceiver = (): string => StrKey.encodeContract(randomBytes(32));

/** The customer pays the same address this many times. Only the first `sweep` has to deploy the contract there. */
export const DEPOSIT_ROUNDS = 2;

/** What each step found. Plain JSON. Amounts are in the smallest unit, fees in stroops. */
export type DepositStep =
  /** Two accounts exist, and the payer holds the mock token. `to` is the W address of the receiver with a new id. */
  | { step: "funded"; payer: string; sweeper: string; to: string; id: string; amount: string; tx: string; ledger: number }
  /** The token took the plain address and refused the W address. Both were simulated, so there is no transaction. */
  | { step: "refused"; error: string; ledger: number; plain: SimulationOutcome; muxed: SimulationOutcome }
  /** Computed without a node. The factory gives the same answer, and no contract is there yet. */
  | { step: "address"; deposit: string }
  /** A plain `transfer` from the customer to the deposit address. */
  | { step: "paid"; round: number; amount: string; tx: string; ledger: number }
  /** `id` and `amount` are read from the factory's `credited` event in this transaction. */
  | { step: "credited"; round: number; id: string; amount: string; tx: string; ledger: number; fee: string };

export interface DepositDemoOptions extends Omit<DemoOptions, "contracts"> {
  contracts: DepositContracts;
  /** Calls `sweep`. It has no relation to the payer or the receiver. */
  sweeper?: Keypair;
  /** The number of the customer, from 0 to 2^64 - 1. Without one, each run gets a new one. */
  id?: bigint;
}

export async function* runDepositDemo(options: DepositDemoOptions): AsyncGenerator<DepositStep, void, undefined> {
  const { pool, passphrase, contracts, payer = Keypair.random(), sweeper = Keypair.random(), signal } = options;
  const { id = randomBytes(8).readBigUInt64BE() } = options;
  const { factory, token, receiver } = contracts;
  const customer = new TestnetClient(pool, passphrase, payer, signal);
  const stranger = new TestnetClient(pool, passphrase, sweeper, signal);
  const from = payer.publicKey();
  const to = encodeMuxed(receiver, id);

  await Promise.all([customer.fund(), stranger.fund()]);
  const total = DEMO_AMOUNT * BigInt(DEPOSIT_ROUNDS);
  const mint = await customer.call(token, "mint", address(from), i128(total));
  yield {
    step: "funded",
    payer: from,
    sweeper: sweeper.publicKey(),
    to,
    id: String(id),
    amount: String(total),
    tx: mint.txHash,
    ledger: mint.ledger,
  };

  yield { step: "refused", ...(await simulateRefusal({ pool, passphrase, token, from, receiver, to, signal })) };

  const deposit = depositAddress(passphrase, factory, receiver, id);
  const answer = await customer.read(factory, "address_of", address(to));
  if (Address.fromScVal(answer).toString() !== deposit) {
    throw new DemoError("The factory should give the address that was computed without it");
  }
  if (await exists(options, deposit)) throw new DemoError("Nothing should exist at a new deposit address");
  yield { step: "address", deposit };

  for (let round = 1; round <= DEPOSIT_ROUNDS; round++) {
    const paid = await customer.call(token, "transfer", address(from), address(deposit), i128(DEMO_AMOUNT));
    yield { step: "paid", round, amount: String(DEMO_AMOUNT), tx: paid.txHash, ledger: paid.ledger };

    const swept = await stranger.call(factory, "sweep", address(token), address(to));
    const credited = creditedEvent(swept, factory);
    if (credited?.id !== String(id) || credited.amount !== String(DEMO_AMOUNT)) {
      throw new DemoError("The factory's event should name the id and the amount");
    }
    yield { step: "credited", round, ...credited, tx: swept.txHash, ledger: swept.ledger, fee: String(swept.resultXdr.feeCharged) };
  }
}

/** Id and amount in the `credited` event that `factory` itself emitted, or null when there is none. */
export const creditedEvent = (transaction: Pick<Api.GetSuccessfulTransactionResponse, "events">, factory: string) =>
  idEvent(transaction, factory, "credited");

const exists = ({ pool, signal }: DepositDemoOptions, contract: string): Promise<boolean> =>
  pool.call(
    "getLedgerEntries",
    async (server) => {
      try {
        await server.getContractInstance(contract);
        return true;
      } catch (error) {
        if (errorCode(error) === 404) return false;
        throw error;
      }
    },
    signal,
  );

const address = (value: string) => new Address(value).toScVal();
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });
