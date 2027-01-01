import { createHash } from "node:crypto";
import { inTurn, reader, type ExchangeOptions, type ExchangesConfig } from "./exchange-payments.js";

/** Who opened the account with the most payers, and whether the same account opened the payers. */
export interface Opened {
  account: string;
  /** The account that paid for `create_account`. */
  by: string;
  /** The name that the directory gives to `by`, and to each listed address. `null` when it has none. */
  label: string | null;
  labels: { address: string; label: string | null }[];
  /** Payers picked with a fixed seed, and how many of them `by` opened too. */
  sample: { seed: string; of: number; payers: string[]; same: number };
}

export interface OpenedConfig extends Pick<ExchangesConfig, "horizon" | "directory" | "concurrency" | "attempts" | "backoffMs" | "timeoutMs"> {
  sample: number;
  seed: string;
}

/** The same payers for the same seed, in an order that says nothing about them. */
export function pickPayers(payers: Iterable<string>, count: number, seed: string): string[] {
  const order = (address: string) => createHash("sha256").update(`${seed}:${address}`).digest("hex");
  return [...payers].map((address) => [order(address), address] as const).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, count).map(([, address]) => address);
}

/** Asks Horizon who opened the account and a sample of its payers, and the directory for names. An endpoint that stays silent is an error. */
export async function readOpened(config: OpenedConfig, account: string, payers: Iterable<string>, addresses: string[], options: ExchangeOptions = {}): Promise<Opened> {
  const get = reader(config, options);
  // A sponsored account starts with begin_sponsoring_future_reserves, so create_account is not always the first operation.
  const openerOf = async (address: string) => {
    const url = `${config.horizon}/accounts/${address}/operations?order=asc&limit=3`;
    const { _embedded: { records } } = await get<{ _embedded: { records: { type: string; account?: string; funder?: string }[] } }>(url);
    return records.find((operation) => operation.type === "create_account" && operation.account === address)?.funder;
  };
  const labelOf = async (address: string) => (await get<{ name?: string }>(`${config.directory}/${address}`, {})).name ?? null;
  const by = await openerOf(account);
  if (!by) throw new Error(`${account}: none of its first operations opened it`);
  // A contract is not opened by an account, so only accounts can be compared.
  const accounts = [...payers].filter((address) => address.startsWith("G"));
  const sample = pickPayers(accounts, config.sample, config.seed);
  const openers = await inTurn(sample, config.concurrency, openerOf);
  const labels = await inTurn(addresses, config.concurrency, async (address) => ({ address, label: await labelOf(address) }));
  return {
    account, by, label: await labelOf(by), labels,
    sample: { seed: config.seed, of: accounts.length, payers: sample, same: openers.filter((opener) => opener === by).length },
  };
}
