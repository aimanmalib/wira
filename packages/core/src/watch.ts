/**
 * The process that a recipient keeps running: it empties deposit addresses and writes down who paid.
 *
 * `wira watch` runs this. It can be killed at any moment, because of three rules:
 *   - A payment is counted from its event on the network, never from the `sweep` that this process sent.
 *   - Payments are saved first and the place in the history second. After a restart the same events are read again, and
 *     those that were saved already are left out by their event id.
 *   - A deposit address that was paid stays on a list, saved with that place, until its balance is seen to be zero or a
 *     `sweep` succeeded. Sending `sweep` twice is harmless: the second one finds nothing and fails.
 */
import { Address, scValToNative } from "@stellar/stellar-sdk/base";
import type { WatchConfig } from "./config.js";
import { depositAddress } from "./deposit-address.js";
import { depositFilters, ledgerOf, readDeposit, readEvents, type Deposit, type Receiver, type SeenEvent } from "./deposits.js";
import { field } from "./json.js";
import { errorMessage, type RpcPool } from "./rpc.js";
import { encodeMuxed, parseAddress, parseMuxedId } from "./strkey.js";
import type { Signer, TestnetClient } from "./testnet-client.js";

/** What the recipient writes in a file. */
export interface WatchList {
  /** The G or C address that every payment goes to. */
  receiver: string;
  /** The tokens it accepts. */
  tokens: string[];
  /** The number of each customer, as decimal strings. */
  customers: string[];
}

/** One line of the ledger. */
export interface WatchedPayment {
  /** Unique for each payment. */
  event: string;
  ledger: number;
  tx: string;
  id: string;
  token: string;
  /** Smallest unit of the token, as a decimal string. */
  amount: string;
  via: Deposit["via"];
  /** Whether the id is in the list of customers. The money of an unknown id arrived as well. */
  listed: boolean;
}

/** A deposit address that may hold money. */
export interface Owed {
  id: string;
  token: string;
  /** Where the payment was seen. A balance read before this ledger says nothing about it. */
  ledger: number;
}

export interface WatchState {
  list: WatchList;
  /** Everything up to here is in the ledger. */
  cursor: string;
  owed: Owed[];
}

/** Where the ledger and the state are kept. Both writes have to be on disk when they return. */
export interface WatchStore {
  state(): WatchState | null;
  /** Ids of the events that are saved from this ledger on. */
  eventsFrom(ledger: number): Set<string>;
  append(payments: WatchedPayment[]): void;
  save(state: WatchState): void;
}

export interface Sweeper {
  balance(deposit: string, token: string): Promise<{ amount: bigint; ledger: number }>;
  /** Returns the hash of a transaction that succeeded. */
  sweep(token: string, to: string): Promise<string>;
}

/** The list, the folder or the network does not allow the start. */
export class WatchError extends Error {
  override readonly name = "WatchError";
}

/** One request for events takes this many contracts in one filter. */
const MAX_TOKENS = 5;

/** Checks the parsed content of the file, so a typing mistake is reported before anything is asked. */
export function readWatchList(json: unknown): WatchList {
  const { receiver, tokens, customers } = (json ?? {}) as Partial<WatchList>;
  if (typeof receiver !== "string" || "id" in parseAddress(receiver)) throw new WatchError('"receiver" must be a G or C address');
  if (!Array.isArray(tokens) || tokens.length === 0 || tokens.length > MAX_TOKENS) {
    throw new WatchError(`"tokens" must list 1 to ${MAX_TOKENS} token contracts`);
  }
  for (const token of tokens) {
    if (typeof token !== "string" || parseAddress(token).kind !== "C") throw new WatchError("Each token must be a C address");
  }
  if (!Array.isArray(customers) || customers.length === 0) throw new WatchError('"customers" must list at least one number');
  const ids = customers.map((id) => {
    // JSON numbers lose digits above 2^53.
    if (typeof id !== "string") throw new WatchError(`Write each customer number in quotes, such as "1042"`);
    return String(parseMuxedId(id));
  });
  if (new Set(ids).size !== ids.length || new Set(tokens).size !== tokens.length) throw new WatchError("The list names something twice");
  return { receiver, tokens, customers: ids };
}

export interface WatchOptions {
  pool: RpcPool;
  passphrase: string;
  list: WatchList;
  contracts: { router: string; factory: string; twinFactory: string };
  store: WatchStore;
  sweeper: Sweeper;
  retryMs: number;
  /** Called after a payment is saved. */
  onPayment?: (payment: WatchedPayment) => void;
  /** Called before and after a `sweep`. */
  onSweep?: (owed: Owed, tx: string | null) => void;
  /** Called when something failed that will be tried again. */
  onProblem?: (message: string) => void;
  signal?: AbortSignal;
}

export class Watcher {
  private readonly receiver: Receiver;
  private readonly customers: Set<string>;
  private readonly deposits: Map<string, string>;
  private readonly recorded: Set<string>;
  private readonly retryAt = new Map<string, number>();

  private constructor(private readonly options: WatchOptions, private state: WatchState) {
    const { list, contracts, passphrase, store } = options;
    const { router, factory, twinFactory } = contracts;
    this.receiver = { address: list.receiver, tokens: list.tokens, router, factory, twins: { factory: twinFactory, passphrase } };
    this.customers = new Set(list.customers);
    this.deposits = new Map(list.customers.map((id) => [depositAddress(passphrase, factory, list.receiver, id), id]));
    this.recorded = store.eventsFrom(ledgerOf(state.cursor));
  }

  /**
   * Continues from the saved state, or starts at `startLedger`, by default the latest.
   *
   * A list that is new or changed puts every deposit address on the list to look at, because one may hold money already.
   */
  static async open(options: WatchOptions, startLedger?: number): Promise<Watcher> {
    const { pool, list, store, signal } = options;
    const saved = store.state();
    if (saved && saved.list.receiver !== list.receiver) throw new WatchError(`This folder belongs to ${saved.list.receiver}. Use another one`);
    if (saved && startLedger !== undefined) throw new WatchError("This folder has a ledger that goes on from where it stopped");

    const { oldestLedger, latestLedger } = await pool.call("getHealth", (server) => server.getHealth(), signal);
    const next = saved ? ledgerOf(saved.cursor) : (startLedger ?? latestLedger);
    if (next < oldestLedger) {
      throw new WatchError(`The endpoint keeps events from ledger ${oldestLedger} on, so payments since ledger ${next} could be missing`);
    }
    if (next > latestLedger && !saved) throw new WatchError(`Ledger ${next} does not exist yet`);

    const unchanged = saved && JSON.stringify(saved.list) === JSON.stringify(list);
    const state: WatchState = unchanged
      ? saved
      : {
          list,
          cursor: saved?.cursor ?? cursorAt(next),
          owed: list.customers.flatMap((id) => list.tokens.map((token) => ({ id, token, ledger: latestLedger }))),
        };
    store.save(state);
    return new Watcher(options, state);
  }

  /** Saves every payment up to the latest ledger. */
  async read(): Promise<void> {
    const { pool, store, signal, onPayment } = this.options;
    const filters = depositFilters(this.receiver, true);
    for await (const { events, cursor } of readEvents(pool, filters, { cursor: this.state.cursor }, signal)) {
      const payments: WatchedPayment[] = [];
      let owed = this.state.owed;
      for (const event of events) {
        const deposit = readDeposit(event, this.receiver);
        if (deposit) {
          if (!this.recorded.has(event.id)) payments.push(this.lineFor(event, deposit));
          this.recorded.add(event.id);
          continue;
        }
        const id = this.depositPaidBy(event);
        if (id === undefined) continue;
        const { contract: token, ledger } = event;
        owed = [...owed.filter((other) => !same(other, { id, token })), { id, token, ledger }];
      }
      if (payments.length > 0) store.append(payments);
      this.update({ cursor, owed });
      for (const payment of payments) onPayment?.(payment);
    }
  }

  /** Empties the deposit addresses that were paid. One that fails is tried again later, and does not hold up the others. */
  async sweep(): Promise<void> {
    const { sweeper, passphrase, contracts, list, retryMs, signal, onSweep, onProblem } = this.options;
    for (const owed of this.state.owed) {
      const { id, token } = owed;
      const key = `${id}/${token}`;
      if ((this.retryAt.get(key) ?? 0) > Date.now()) continue;
      signal?.throwIfAborted();
      try {
        const { amount, ledger } = await sweeper.balance(depositAddress(passphrase, contracts.factory, list.receiver, id), token);
        if (amount > 0n) {
          onSweep?.(owed, null);
          const tx = await sweeper.sweep(token, encodeMuxed(list.receiver, id));
          onSweep?.(owed, tx);
        } else if (ledger < owed.ledger) {
          continue;
        }
        this.update({ owed: this.state.owed.filter((other) => !same(other, owed)) });
        this.retryAt.delete(key);
      } catch (error) {
        signal?.throwIfAborted();
        this.retryAt.set(key, Date.now() + retryMs);
        onProblem?.(`The deposit address of ${id} is not emptied yet: ${errorMessage(error)}`);
      }
    }
  }

  private update(change: Partial<WatchState>): void {
    this.state = { ...this.state, ...change };
    this.options.store.save(this.state);
  }

  private lineFor({ id: event, ledger }: SeenEvent, { id, token, amount, via, tx }: Deposit): WatchedPayment {
    return { event, ledger, tx, id, token, amount: String(amount), via, listed: this.customers.has(id) };
  }

  /** The customer whose deposit address an accepted token was sent to. */
  private depositPaidBy({ contract, topics }: SeenEvent): string | undefined {
    if (!this.receiver.tokens.includes(contract) || !Array.isArray(topics)) return undefined;
    return this.deposits.get(String(field(topics[2], "address")));
  }
}

/** Reads and sweeps until `signal` is aborted. An endpoint that does not answer is asked again. */
export async function watch(watcher: Watcher, pause: (signal: AbortSignal) => Promise<void>, signal: AbortSignal, onProblem: (message: string) => void): Promise<void> {
  while (!signal.aborted) {
    try {
      await watcher.read();
      await watcher.sweep();
      await pause(signal);
    } catch (error) {
      if (signal.aborted) return;
      if ((error as Error).name !== "RpcUnreachableError") throw error;
      onProblem(errorMessage(error));
      await pause(signal).catch(() => undefined);
    }
  }
}

/** Signs nothing that could cost more than `maxFee` stroops. */
export function cappedSigner(signer: Signer, { inclusionFee, maxFee }: Pick<WatchConfig, "inclusionFee" | "maxFee">): Signer {
  return {
    ...signer,
    inclusionFee,
    sign(transaction) {
      if (Number(transaction.fee) > maxFee) throw new WatchError(`it could cost ${transaction.fee} stroops, above the limit of ${maxFee}`);
      return signer.sign(transaction);
    },
  };
}

export const factorySweeper = (client: TestnetClient, factory: string): Sweeper => ({
  async balance(deposit, token) {
    const { value, ledger } = await client.readAt(token, "balance", address(deposit));
    return { amount: BigInt(scValToNative(value)), ledger };
  },
  sweep: async (token, to) => (await client.call(factory, "sweep", address(token), address(to))).txHash,
});

const address = (value: string) => new Address(value).toScVal();
const same = (a: Pick<Owed, "id" | "token">, b: Pick<Owed, "id" | "token">) => a.id === b.id && a.token === b.token;
/** Just before the first event of a ledger. */
const cursorAt = (ledger: number) => `${String(BigInt(ledger) << 32n).padStart(19, "0")}-0000000000`;
