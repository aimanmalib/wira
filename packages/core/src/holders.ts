import { nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import type { HoldersConfig } from "./config.js";
import { field, toPlain } from "./json.js";
import { MethodUnavailableError, RpcUnreachableError, type RpcPool } from "./rpc.js";

/** Events that leave a balance with the last address they name. */
const CREDITING_EVENTS = ["transfer", "mint"].map((name) => nativeToScVal(name, { type: "symbol" }));

/** Accounts and contracts. A claimable balance (B) or liquidity pool (L) can be paid but cannot call `transfer`. */
const CAN_PAY = /^[GC]/;

type Page = { topic: unknown }[];

/** Muxed addresses exist for these two kinds only: a W address for a contract, an M address for an account. */
export type RecipientKind = "C" | "G";

/**
 * The addresses in the recent events of a token, newest first.
 *
 * Events are read one page at a time and only as far as needed, within one time budget. Finding nobody is a normal
 * answer for a quiet token. Failing endpoints are not an error here either, because the contract spec still gives a verdict.
 */
export class Participants {
  private readonly pages: AsyncGenerator<Page>;
  private readonly skip: Set<string>;
  private readonly paid = new Set<string>();
  private readonly seen = new Set<string>();

  /** @param exclude addresses that are no use here, such as the probe destinations. */
  constructor(pool: RpcPool, contract: string, private readonly config: HoldersConfig, exclude: string[]) {
    this.pages = eventPages(pool, contract, config);
    this.skip = new Set([contract, ...exclude]);
  }

  /** Addresses that were paid most recently: likely to have a balance to simulate with. */
  async payers(): Promise<string[]> {
    await this.readUntil(() => this.paid.size > 0);
    return [...this.paid].slice(0, this.config.candidates);
  }

  /**
   * Addresses that sent or received the token, for a payment that one of `payers` makes to another.
   *
   * A token with an allow list refuses the probe address, but it let these take part before.
   */
  async recipients(payers: string[], kinds: RecipientKind[]): Promise<string[]> {
    const ofKind = (kind: RecipientKind) => [...this.seen].filter((address) => address.startsWith(kind));
    const payable = (address: string) => payers.some((payer) => payer !== address);
    await this.readUntil(() => kinds.every((kind) => ofKind(kind).some(payable)));
    return kinds.flatMap((kind) => ofKind(kind).filter(payable).slice(0, this.config.recipients));
  }

  private async readUntil(enough: () => boolean): Promise<void> {
    while (!enough()) {
      const page = await this.pages.next();
      if (page.done) return;
      for (const { topic } of page.value) this.add(topic);
    }
  }

  private add(topic: unknown): void {
    const parties = partiesOf(topic).filter((address) => CAN_PAY.test(address) && !this.skip.has(address));
    for (const address of parties) this.seen.add(address);
    const recipient = recipientOf(topic);
    if (recipient !== null && parties.includes(recipient)) this.paid.add(recipient);
  }
}

/** The last address among the event topics: `(transfer, from, to)`, `(mint, to)` or `(mint, admin, to)`. */
export function recipientOf(topics: unknown): string | null {
  return addressesIn(topics).at(-1) ?? null;
}

/** Both sides of a transfer. A mint has one: its administrator need not hold the token. */
function partiesOf(topics: unknown): string[] {
  const addresses = addressesIn(topics);
  const list = toPlain(topics);
  return Array.isArray(list) && field(list[0], "symbol") === "transfer" ? addresses : addresses.slice(-1);
}

function addressesIn(topics: unknown): string[] {
  const list = toPlain(topics);
  if (!Array.isArray(list)) return [];
  return list.map((topic) => field(topic, "address")).filter((address) => typeof address === "string");
}

/** Pages of crediting events, newest first, from whichever method an endpoint offers. */
async function* eventPages(pool: RpcPool, contract: string, config: HoldersConfig): AsyncGenerator<Page> {
  try {
    yield* newestFirst(pool, contract, config);
  } catch (error) {
    if (!isUnavailable(error)) throw error;
    try {
      yield await latestWindow(pool, contract, config);
    } catch (fallbackError) {
      if (!isUnavailable(fallbackError)) throw fallbackError;
    }
  }
}

/**
 * Reads back from the latest ledger with `queryEvents`, which some endpoints offer.
 *
 * One answer covers a limited number of ledgers and can be empty, so the cursor is followed until the
 * history ends or the time is spent. Only the queries count: simulations run between two pages.
 */
async function* newestFirst(pool: RpcPool, contract: string, config: HoldersConfig): AsyncGenerator<Page> {
  let spent = 0;
  const limit = config.pageSize;
  const filters = CREDITING_EVENTS.map((topic0) => ({ type: "contract" as const, contractId: contract, topic0 }));
  const query = async (request: Parameters<Server["queryEvents"]>[0]) => {
    const start = Date.now();
    const page = await pool.call("queryEvents", (server) => server.queryEvents(request));
    spent += Date.now() - start;
    return page;
  };
  let page = await query({ order: "desc", limit, filters });
  yield page.events;
  while (page.scanStatus === "HAS_MORE" && page.cursor && spent < config.budgetMs) {
    page = await query({ cursor: page.cursor, limit });
    yield page.events;
  }
}

/** The same search with `getEvents`, over one window: it reads oldest first and scans few ledgers per call. */
async function latestWindow(pool: RpcPool, contract: string, config: HoldersConfig): Promise<Page> {
  const topics = CREDITING_EVENTS.map((symbol) => [symbol.toXDR("base64"), "**"]);
  const { events } = await pool.call("getEvents", async (server) => {
    const { sequence } = await server.getLatestLedger();
    return server.getEvents({
      startLedger: Math.max(1, sequence - config.windowLedgers),
      filters: [{ type: "contract", contractIds: [contract], topics }],
      limit: config.windowEvents,
    });
  });
  return events.reverse();
}

function isUnavailable(error: unknown): boolean {
  return error instanceof MethodUnavailableError || error instanceof RpcUnreachableError;
}
