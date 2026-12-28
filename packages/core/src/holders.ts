import { nativeToScVal } from "@stellar/stellar-sdk/base";
import type { HoldersConfig } from "./config.js";
import { field, toPlain } from "./json.js";
import { MethodUnavailableError, RpcUnreachableError, type RpcPool } from "./rpc.js";

/** Events that leave a balance with the last address they name. */
const CREDITING_EVENTS = ["transfer", "mint"].map((name) => nativeToScVal(name, { type: "symbol" }));

/** Accounts and contracts. A claimable balance (B) or liquidity pool (L) can be paid but cannot call `transfer`. */
const CAN_PAY = /^[GC]/;

/**
 * Addresses that were paid most recently, newest first: likely to have a balance to simulate with.
 *
 * An empty list is a normal answer for a quiet token. Failing endpoints are not an error here either,
 * because the contract spec still gives a verdict.
 *
 * @param exclude addresses that cannot be the payer, such as the probe destination.
 */
export async function findHolders(
  pool: RpcPool,
  contract: string,
  config: HoldersConfig,
  exclude: string[],
): Promise<string[]> {
  const skip = new Set([contract, ...exclude]);
  const found = new Set<string>();
  const collect = (events: { topic: unknown }[]) => {
    for (const { topic } of events) {
      const address = recipientOf(topic);
      if (address !== null && CAN_PAY.test(address) && !skip.has(address)) found.add(address);
    }
    return found.size > 0;
  };
  try {
    await searchNewestFirst(pool, contract, config, collect);
  } catch (error) {
    if (!isUnavailable(error)) throw error;
    try {
      await searchLatestWindow(pool, contract, config, collect);
    } catch (fallbackError) {
      if (!isUnavailable(fallbackError)) throw fallbackError;
    }
  }
  return [...found].slice(0, config.candidates);
}

/** The last address among the event topics: `(transfer, from, to)`, `(mint, to)` or `(mint, admin, to)`. */
export function recipientOf(topics: unknown): string | null {
  const list = toPlain(topics);
  if (!Array.isArray(list)) return null;
  const address = list.map((topic) => field(topic, "address")).findLast((a) => typeof a === "string");
  return typeof address === "string" ? address : null;
}

type Collect = (events: { topic: unknown }[]) => boolean;

/**
 * Reads back from the latest ledger with `queryEvents`, which some endpoints offer.
 *
 * One answer covers a limited number of ledgers and can be empty, so the cursor is followed until a
 * recipient turns up, the history ends or the time is spent.
 */
async function searchNewestFirst(pool: RpcPool, contract: string, config: HoldersConfig, collect: Collect) {
  const deadline = Date.now() + config.budgetMs;
  const limit = config.pageSize;
  const filters = CREDITING_EVENTS.map((topic0) => ({ type: "contract" as const, contractId: contract, topic0 }));
  let page = await pool.call("queryEvents", (server) => server.queryEvents({ order: "desc", limit, filters }));
  while (!collect(page.events) && page.scanStatus === "HAS_MORE" && page.cursor && Date.now() < deadline) {
    const { cursor } = page;
    page = await pool.call("queryEvents", (server) => server.queryEvents({ cursor, limit }));
  }
}

/** The same search with `getEvents`, over one window: it reads oldest first and scans few ledgers per call. */
async function searchLatestWindow(pool: RpcPool, contract: string, config: HoldersConfig, collect: Collect) {
  const topics = CREDITING_EVENTS.map((symbol) => [symbol.toXDR("base64"), "**"]);
  const { events } = await pool.call("getEvents", async (server) => {
    const { sequence } = await server.getLatestLedger();
    return server.getEvents({
      startLedger: Math.max(1, sequence - config.windowLedgers),
      filters: [{ type: "contract", contractIds: [contract], topics }],
      limit: config.windowEvents,
    });
  });
  collect(events.reverse());
}

function isUnavailable(error: unknown): boolean {
  return error instanceof MethodUnavailableError || error instanceof RpcUnreachableError;
}
