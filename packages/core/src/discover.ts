import { nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import type { DiscoverConfig } from "./config.js";
import { RpcUnreachableError, type RpcPool } from "./rpc.js";

/** A custom token names itself, the payer and the recipient. An asset contract adds the asset as a fourth topic. */
export type TransferTopics = 3 | 4;

/** `from` is included, `to` is not. */
export interface LedgerRange {
  from: number;
  to: number;
}

export interface TransferCount {
  /** Contracts by number of transfer events, most active first. */
  contracts: { contract: string; transfers: number }[];
  /** All transfer events counted. */
  transfers: number;
  /** Ledgers in the windows that were read completely. */
  ledgers: number;
  windows_ok: number;
  windows_failed: number;
}

/** Back to back windows that cover the range. */
export function consecutiveWindows(range: LedgerRange, size: number): LedgerRange[] {
  const windows: LedgerRange[] = [];
  for (let from = range.from; from < range.to; from += size) windows.push({ from, to: Math.min(from + size, range.to) });
  return windows;
}

/** `count` windows of `size` ledgers at even distances over the range. */
export function spacedWindows(range: LedgerRange, count: number, size: number): LedgerRange[] {
  const step = (range.to - range.from) / count;
  if (step < size) throw new Error("The windows would overlap");
  return Array.from({ length: count }, (_, i) => {
    const from = range.from + Math.floor(i * step);
    return { from, to: from + size };
  });
}

/**
 * Counts `transfer` events per contract over the given windows.
 *
 * A window that no endpoint could read is counted in `windows_failed`, so a figure built on this can say
 * how complete it is. When no window could be read, the last error is thrown.
 */
export async function countTransfers(
  pool: RpcPool,
  config: Pick<DiscoverConfig, "pageEvents">,
  topics: TransferTopics,
  windows: LedgerRange[],
): Promise<TransferCount> {
  const counts = new Map<string, number>();
  let ledgers = 0;
  let failure: RpcUnreachableError | null = null;
  let failed = 0;
  await Promise.all(
    windows.map(async (window) => {
      try {
        for (const { contractId } of await transfersIn(pool, config.pageEvents, topics, window)) {
          const contract = String(contractId);
          counts.set(contract, (counts.get(contract) ?? 0) + 1);
        }
        ledgers += window.to - window.from;
      } catch (error) {
        if (!(error instanceof RpcUnreachableError)) throw error;
        failure = error;
        failed++;
      }
    }),
  );
  if (failure && failed === windows.length) throw failure;
  const contracts = [...counts]
    .map(([contract, transfers]) => ({ contract, transfers }))
    // The address decides a tie, so that the order does not depend on which window answered first.
    .sort((a, b) => b.transfers - a.transfers || (a.contract < b.contract ? -1 : 1));
  return {
    contracts,
    transfers: contracts.reduce((sum, { transfers }) => sum + transfers, 0),
    ledgers,
    windows_ok: windows.length - failed,
    windows_failed: failed,
  };
}

type TransferEvent = Awaited<ReturnType<Server["getEvents"]>>["events"][number];

/** Every transfer event in the window, oldest first: of one contract, or of all. */
export async function transfersIn(
  pool: RpcPool,
  limit: number,
  topics: TransferTopics,
  window: LedgerRange,
  contract?: string,
): Promise<TransferEvent[]> {
  const filter = [TRANSFER, ...Array<string>(topics - 1).fill("*")];
  const page = await pool.call("getEvents", async (server) => {
    const answer = await server.getEvents({
      startLedger: window.from,
      endLedger: window.to,
      filters: [{ type: "contract", ...(contract !== undefined && { contractIds: [contract] }), topics: [filter] }],
      limit,
    });
    // An endpoint may stop early without an error. Its cursor tells how far it read.
    if (answer.events.length < limit && ledgerOf(answer.cursor) < window.to - 1) {
      throw new Error(`stopped at ledger ${ledgerOf(answer.cursor)} of ${window.to - 1}`);
    }
    return answer.events;
  });
  if (page.length < limit) return page;
  if (window.to - window.from === 1) throw new RpcUnreachableError(`Ledger ${window.from} has more than ${limit} transfers`);
  const middle = Math.floor((window.from + window.to) / 2);
  const halves = [{ from: window.from, to: middle }, { from: middle, to: window.to }];
  return (await Promise.all(halves.map((half) => transfersIn(pool, limit, topics, half, contract)))).flat();
}

const TRANSFER = nativeToScVal("transfer", { type: "symbol" }).toXDR("base64");

/** An event cursor starts with a 64-bit id whose upper half is the ledger number. */
function ledgerOf(cursor: string): number {
  return Number(BigInt(cursor.split("-", 1)[0]!) >> 32n);
}
