import type { DemandConfig, WiraConfig } from "./config.js";
import { transfersIn } from "./discover.js";
import { field, toPlain } from "./json.js";
import type { RpcPool } from "./rpc.js";
import { tagOf } from "./simulate.js";

/**
 * Types of a deposit tag in a transfer event. The network writes a muxed id or a memo into the same field:
 * `string` is a text memo, `bytes` a hash memo, and `u64` either a muxed id or a numeric memo.
 */
export const TAG_KINDS = ["string", "u64", "bytes"] as const;
export type TagKind = (typeof TAG_KINDS)[number];

export interface AssetDemand {
  code: string;
  contract: string;
  /** Ledger of the oldest transfer counted. */
  from_ledger: number;
  transfers: number;
  /** Transfers whose event names a deposit tag. */
  tagged: number;
  kinds: Record<TagKind, number>;
}

/** The file `atlas/demand.json`. */
export interface Demand {
  schema: 1;
  network: string;
  generated_at: string;
  /** Transfers were read backwards from here. Not included. */
  to_ledger: number;
  rpc_hosts: string[];
  assets: AssetDemand[];
}

/** Counts how many of the latest transfers of each asset carry a deposit tag. The same `ledger` gives the same count. */
export async function measureDemand(pool: RpcPool, config: WiraConfig, network: string, ledger?: number): Promise<Demand> {
  const to = ledger ?? (await pool.call("getLatestLedger", (server) => server.getLatestLedger())).sequence;
  const assets = await Promise.all(config.demand.assets.map((asset) => countTags(pool, config.demand, asset, to)));
  return { schema: 1, network, generated_at: new Date().toISOString(), to_ledger: to, rpc_hosts: pool.hosts, assets };
}

async function countTags(pool: RpcPool, config: DemandConfig, asset: DemandConfig["assets"][number], to: number): Promise<AssetDemand> {
  const { code, contract } = asset;
  const { events: wanted, windowLedgers, maxWindows, pageEvents } = config;
  let events: Awaited<ReturnType<typeof transfersIn>> = [];
  for (let i = 0; events.length < wanted; i++) {
    if (i === maxWindows) throw new Error(`${code}: only ${events.length} transfers in ${maxWindows * windowLedgers} ledgers`);
    const end = to - i * windowLedgers;
    events = [...(await transfersIn(pool, pageEvents, 4, { from: end - windowLedgers, to: end }, contract)), ...events];
  }
  const latest = events.slice(-wanted);
  const kinds: Record<TagKind, number> = { string: 0, u64: 0, bytes: 0 };
  let tagged = 0;
  for (const { value, id } of latest) {
    const tag = tagOf(toPlain(value));
    if (tag === null) continue;
    const kind = TAG_KINDS.find((name) => field(tag, name) !== undefined);
    if (!kind) throw new Error(`${code}: event ${id} has a deposit tag of an unknown type`);
    kinds[kind]++;
    tagged++;
  }
  return { code, contract, from_ledger: latest[0]!.ledger, transfers: latest.length, tagged, kinds };
}

/** Percent of the transfers that carry a tag. One decimal. */
export function taggedShare({ tagged, transfers }: AssetDemand): number {
  return Math.round((tagged / transfers) * 1000) / 10;
}
