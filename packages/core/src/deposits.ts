/**
 * What a recipient runs: credits deposits on one address to the ids behind it.
 *
 * An id arrives in one of four events, and this reads them all:
 *   - `transfer` of a token that accepts a muxed destination, with `to_muxed_id` in its data;
 *   - `transfer` of the twin of a token, with the same data, when the customer paid in a wallet that added the twin;
 *   - `routed` of the router, for a payer that calls contracts itself;
 *   - `credited` of the deposit factory, when the customer paid a deposit address.
 *
 * In the last three the token also emits a `transfer`, but without an id, so nothing is counted twice.
 *
 * Any contract can emit an event that looks like one of these. Only tokens listed in `tokens`, only the router named in
 * `router`, only the factory named in `factory` and only the twins that the factory in `twins` opens for those tokens are
 * believed.
 */
import { Address, nativeToScVal } from "@stellar/stellar-sdk/base";
import { field, toPlain, type Json } from "./json.js";
import type { RpcPool } from "./rpc.js";
import { muxedIdOf } from "./simulate.js";
import { parseAddress } from "./strkey.js";
import { twinAddress } from "./twin-address.js";

export interface Receiver {
  /** The G or C address that every deposit goes to. */
  address: string;
  /** Token contracts whose balances the recipient trusts. */
  tokens: string[];
  router: string;
  /** Leave it out when you give out no deposit addresses. */
  factory?: string;
  /** The factory that opens the twins, and the passphrase of its network. Leave it out when you accept no twins. */
  twins?: { factory: string; passphrase: string };
}

/** A contract event as plain JSON: values in XDR-JSON form, such as `{ "i128": "5" }`. */
export interface ContractEvent {
  contract: string;
  topics: Json;
  data: Json;
  tx: string;
}

export interface Deposit {
  /** Decimal string: an unsigned 64-bit id does not fit in a JavaScript number. */
  id: string;
  /** The token that moved, also when its twin was paid. */
  token: string;
  /** Smallest unit of the token. */
  amount: bigint;
  via: "transfer" | "twin" | "routed" | "credited";
  tx: string;
}

/** Reads one event, or returns null when it does not credit an id of this recipient. */
export function readDeposit(event: ContractEvent, receiver: Receiver): Deposit | null {
  const topics = Array.isArray(event.topics) ? event.topics : [];
  const name = field(topics[0], "symbol");
  const second = field(topics[1], "address");
  const third = field(topics[2], "address");

  let token: string;
  let via: Deposit["via"];
  let amount: Json | undefined;
  if (name === "transfer" && third === receiver.address) {
    const original = twinsOf(receiver).get(event.contract);
    token = original ?? event.contract;
    via = original === undefined ? "transfer" : "twin";
  } else if (
    ((name === "routed" && event.contract === receiver.router) || (name === "credited" && event.contract === receiver.factory)) &&
    second === receiver.address
  ) {
    token = String(third);
    via = name;
  } else {
    return null;
  }
  if (!receiver.tokens.includes(token)) return null;

  const entries = field(event.data, "map");
  if (Array.isArray(entries)) {
    const entry = entries.find((e) => field(field(e, "key"), "symbol") === "amount");
    amount = field(field(entry, "val"), "i128");
  }
  const id = muxedIdOf(event.data);
  if (typeof amount !== "string" || !/^[1-9][0-9]*$/.test(amount)) return null;
  // A `to_muxed_id` can also be text or bytes. Those are not ids.
  if (id === null || !/^[0-9]+$/.test(id)) return null;
  return { id, token, amount: BigInt(amount), via, tx: event.tx };
}

/** The twin of each accepted token, computed from the factory, with the token it stands for. */
function twinsOf({ tokens, twins }: Receiver): Map<string, string> {
  if (!twins) return new Map();
  return new Map(tokens.map((token) => [twinAddress(twins.passphrase, twins.factory, token), token]));
}

/** Totals per id, then per token. */
export function creditDeposits(deposits: Deposit[]): Map<string, Map<string, bigint>> {
  const ledger = new Map<string, Map<string, bigint>>();
  for (const { id, token, amount } of deposits) {
    const totals = ledger.get(id) ?? new Map<string, bigint>();
    totals.set(token, (totals.get(token) ?? 0n) + amount);
    ledger.set(id, totals);
  }
  return ledger;
}

/** A contract event with its place in the history. */
export interface SeenEvent extends ContractEvent {
  /** Unique, and the same each time the event is read. */
  id: string;
  ledger: number;
}

export interface EventPage {
  events: SeenEvent[];
  /** Reading on from here gives what comes after this page, also in another process. */
  cursor: string;
}

/** What to ask an RPC endpoint for. */
export type EventFilter = { type: "contract"; contractIds: string[]; topics: string[][] };

const symbol = (name: string) => nativeToScVal(name, { type: "symbol" }).toXDR("base64");

/**
 * The events that can credit an id of `receiver`.
 *
 * With `anyone`, it also covers the transfers of the accepted tokens to other addresses, such as deposit addresses.
 */
export function depositFilters(receiver: Receiver, anyone = false): EventFilter[] {
  if ("id" in parseAddress(receiver.address)) throw new Error("The receiver must be a G or C address, without an id");
  const to = new Address(receiver.address).toScVal().toXDR("base64");
  const filters: EventFilter[] = [
    { type: "contract", contractIds: receiver.tokens, topics: [[symbol("transfer"), "*", anyone ? "*" : to, "**"]] },
    { type: "contract", contractIds: [receiver.router], topics: [[symbol("routed"), to, "*"]] },
  ];
  if (receiver.factory !== undefined) {
    filters.push({ type: "contract", contractIds: [receiver.factory], topics: [[symbol("credited"), to, "*"]] });
  }
  const twins = [...twinsOf(receiver).keys()];
  if (twins.length > 0) filters.push({ type: "contract", contractIds: twins, topics: [[symbol("transfer"), "*", to]] });
  return filters;
}

/** Pages of events up to the latest ledger, oldest first, from a ledger or from the cursor of an earlier page. */
export async function* readEvents(
  pool: RpcPool,
  filters: EventFilter[],
  from: { startLedger: number } | { cursor: string },
  signal?: AbortSignal,
): AsyncGenerator<EventPage, void, undefined> {
  let start = from;
  for (;;) {
    const page = await pool.call("getEvents", (server) => server.getEvents({ ...start, filters, limit: PAGE_SIZE }), signal);
    const { cursor } = page;
    const events = page.events.map((event) => ({
      id: event.id,
      ledger: event.ledger,
      contract: event.contractId?.contractId() ?? "",
      topics: toPlain(event.topic),
      data: toPlain(event.value),
      tx: event.txHash,
    }));
    yield { events, cursor };
    // One answer covers a limited range of ledgers and can be empty, so only the cursor says when the end is reached.
    if (events.length < PAGE_SIZE && ledgerOf(cursor) >= page.latestLedger) return;
    if ("cursor" in start && start.cursor === cursor) return;
    start = { cursor };
  }
}

/** Every deposit from `startLedger` up to the latest ledger, oldest first. */
export async function findDeposits(pool: RpcPool, receiver: Receiver, startLedger: number): Promise<Deposit[]> {
  const deposits: Deposit[] = [];
  for await (const { events } of readEvents(pool, depositFilters(receiver), { startLedger })) {
    deposits.push(...events.map((event) => readDeposit(event, receiver)).filter((deposit) => deposit !== null));
  }
  return deposits;
}

const PAGE_SIZE = 100;

/** The upper half of a cursor is the ledger it points at. */
export function ledgerOf(cursor: string): number {
  return Number(BigInt(cursor.split("-", 1)[0] ?? "0") >> 32n);
}
