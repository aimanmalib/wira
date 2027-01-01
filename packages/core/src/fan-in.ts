import { ConfigError, type DiscoverConfig } from "./config.js";
import { customTransfers } from "./custom-tags.js";
import type { ExchangePayments } from "./exchange-payments.js";
import type { Opened } from "./opened.js";
import type { RpcPool } from "./rpc.js";
import type { Atlas } from "./stats.js";

/** The part `fanIn` of `wira.config.json`. */
export interface FanInConfig {
  /** An address is listed when at least this many different addresses paid it. */
  payers: number;
  /** How many payers of one account are looked up, and the seed that picks them. */
  sample: number;
  seed: string;
}

/** The transfers of the custom tokens that arrived at one address. */
export interface PaidByMany {
  address: string;
  /** Different addresses that paid it. */
  payers: number;
  transfers: number;
  /** Transfers that carried an id. */
  tagged: number;
  tokens: { contract: string; transfers: number }[];
}

/** The file `atlas/fan-in.json`: how many payers share one address when they pay in a custom token. */
export interface FanIn {
  schema: 1;
  network: string;
  generated_at: string;
  /** Included. */
  from_ledger: number;
  /** Not included. */
  to_ledger: number;
  tokens: number;
  transfers: number;
  tagged: number;
  /** Signed transactions read, for the tokens that take a payment and do not name its id. */
  calls_read: number;
  recipients: number;
  min_payers: number;
  /** Addresses that at least `min_payers` different addresses paid, most payers first. */
  addresses: PaidByMany[];
  /** The addresses of `atlas/exchanges.json`, and how many of them received a transfer. */
  exchanges: { ledger: number; addresses: number; received: number };
  /** Who opened the account with the most payers. `null` when an endpoint did not answer, and then no text says it. */
  opened: Opened | null;
}

/** A contract knows who paid when the payer calls it. An account sees a payer only when the payment says so, so it is the account that counts here. */
export const firstAccount = ({ addresses }: Pick<FanIn, "addresses">) => addresses.find(({ address }) => address.startsWith("G"));

export function readFanInConfig(json: unknown): FanInConfig {
  const config = (json as { fanIn?: FanInConfig }).fanIn;
  if (!Number.isInteger(config?.payers) || config!.payers < 2) throw new ConfigError("fanIn.payers must be an integer of at least 2");
  if (!Number.isInteger(config!.sample) || config!.sample < 1) throw new ConfigError("fanIn.sample must be an integer of at least 1");
  if (typeof config!.seed !== "string" || config!.seed === "") throw new ConfigError("fanIn.seed is missing");
  return config!;
}

/** Reads the transfers of the custom tokens in the `ledgers` before `to` and groups them by who was paid. */
export async function countFanIn(
  pool: RpcPool,
  { discover, payers: min }: Pick<FanInConfig, "payers"> & { discover: Pick<DiscoverConfig, "ledgers" | "pageEvents" | "windowLedgers"> },
  atlas: Pick<Atlas, "network" | "sample" | "tokens">,
  exchanges: Pick<ExchangePayments, "ledger" | "addresses">,
  to: number,
  opened: (account: string, payers: Iterable<string>, addresses: string[]) => Promise<Opened | null> = async () => null,
): Promise<FanIn> {
  const range = { from: to - discover.ledgers, to };
  const { transfers, callsRead } = await customTransfers(pool, discover, atlas, range);
  const paid = new Map<string, { payers: Set<string>; tagged: number; tokens: Map<string, number>; transfers: number }>();
  for (const { contract, from, to: address, tagged } of transfers) {
    const entry = paid.get(address) ?? { payers: new Set(), tagged: 0, tokens: new Map(), transfers: 0 };
    entry.payers.add(from);
    entry.transfers++;
    if (tagged) entry.tagged++;
    entry.tokens.set(contract, (entry.tokens.get(contract) ?? 0) + 1);
    paid.set(address, entry);
  }
  const addresses = [...paid]
    .filter(([, { payers }]) => payers.size >= min)
    .map(([address, entry]) => ({
      address, payers: entry.payers.size, transfers: entry.transfers, tagged: entry.tagged,
      tokens: [...entry.tokens].map(([contract, count]) => ({ contract, transfers: count }))
        .sort((a, b) => b.transfers - a.transfers || (a.contract < b.contract ? -1 : 1)),
    }))
    .sort((a, b) => b.payers - a.payers || (a.address < b.address ? -1 : 1));
  const account = firstAccount({ addresses })?.address;
  return {
    schema: 1, network: atlas.network, generated_at: new Date().toISOString(), from_ledger: range.from, to_ledger: range.to,
    tokens: atlas.sample.custom.length, transfers: transfers.length, tagged: transfers.filter(({ tagged }) => tagged).length,
    calls_read: callsRead, recipients: paid.size, min_payers: min,
    addresses,
    exchanges: {
      ledger: exchanges.ledger, addresses: exchanges.addresses.length,
      received: exchanges.addresses.filter(({ address }) => paid.has(address)).length,
    },
    opened: account === undefined ? null : await opened(account, paid.get(account)!.payers, addresses.map(({ address }) => address)),
  };
}
