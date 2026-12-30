/**
 * What a recipient runs: credits deposits on one address to the ids behind it.
 *
 * An id arrives in one of three events, and this reads them all:
 *   - `transfer` of a token that accepts a muxed destination, with `to_muxed_id` in its data;
 *   - `routed` of the router, for a token that does not;
 *   - `credited` of the deposit factory, when the customer paid a deposit address.
 *
 * In the last two the token also emits a `transfer`, but without an id, so nothing is counted twice.
 *
 * Any contract can emit an event that looks like one of these. Only tokens listed in `tokens`, only the router named in
 * `router` and only the factory named in `factory` are believed.
 */
import { field, muxedIdOf, parseAddress, toPlain, type Json, type RpcPool } from "@wira/core";
import { Address, nativeToScVal } from "@stellar/stellar-sdk/base";

export interface Receiver {
  /** The G or C address that every deposit goes to. */
  address: string;
  /** Token contracts whose balances the recipient trusts. */
  tokens: string[];
  router: string;
  /** Leave it out when you give out no deposit addresses. */
  factory?: string;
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
  token: string;
  /** Smallest unit of the token. */
  amount: bigint;
  via: "transfer" | "routed" | "credited";
  tx: string;
}

/** Reads one event, or returns null when it does not credit an id of this recipient. */
export function readDeposit(event: ContractEvent, receiver: Receiver): Deposit | null {
  const topics = Array.isArray(event.topics) ? event.topics : [];
  const via = field(topics[0], "symbol");
  const second = field(topics[1], "address");
  const third = field(topics[2], "address");

  let token: string;
  let amount: Json | undefined;
  if (via === "transfer" && third === receiver.address) {
    token = event.contract;
  } else if (
    ((via === "routed" && event.contract === receiver.router) || (via === "credited" && event.contract === receiver.factory)) &&
    second === receiver.address
  ) {
    token = String(third);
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

/** Every deposit from `startLedger` up to the latest ledger, oldest first. */
export async function findDeposits(pool: RpcPool, receiver: Receiver, startLedger: number): Promise<Deposit[]> {
  if ("id" in parseAddress(receiver.address)) throw new Error("The receiver must be a G or C address, without an id");
  const symbol = (name: string) => nativeToScVal(name, { type: "symbol" }).toXDR("base64");
  const to = new Address(receiver.address).toScVal().toXDR("base64");
  const filters = [
    { type: "contract" as const, contractIds: receiver.tokens, topics: [[symbol("transfer"), "*", to, "**"]] },
    { type: "contract" as const, contractIds: [receiver.router], topics: [[symbol("routed"), to, "*"]] },
    ...(receiver.factory === undefined
      ? []
      : [{ type: "contract" as const, contractIds: [receiver.factory], topics: [[symbol("credited"), to, "*"]] }]),
  ];
  const deposits: Deposit[] = [];
  let page = await pool.call("getEvents", (server) => server.getEvents({ startLedger, filters, limit: PAGE_SIZE }));
  for (;;) {
    for (const event of page.events) {
      const deposit = readDeposit(
        {
          contract: event.contractId?.contractId() ?? "",
          topics: toPlain(event.topic),
          data: toPlain(event.value),
          tx: event.txHash,
        },
        receiver,
      );
      if (deposit) deposits.push(deposit);
    }
    // One answer covers a limited range of ledgers and can be empty, so only the cursor says when the end is reached.
    const { cursor } = page;
    if (page.events.length < PAGE_SIZE && ledgerOf(cursor) >= page.latestLedger) return deposits;
    page = await pool.call("getEvents", (server) => server.getEvents({ cursor, filters, limit: PAGE_SIZE }));
    if (page.cursor === cursor) return deposits;
  }
}

const PAGE_SIZE = 100;

/** The upper half of a cursor is the ledger it points at. */
export function ledgerOf(cursor: string): number {
  return Number(BigInt(cursor.split("-", 1)[0] ?? "0") >> 32n);
}
