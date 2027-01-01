import { ConfigError } from "./config.js";

/** The part `exchanges` of `wira.config.json`. */
export interface ExchangesConfig {
  /** The public directory of Stellar accounts, and a public Horizon. Neither needs a key. */
  directory: string;
  horizon: string;
  /** An address is read when the directory gives it each of `tags` and none of `without`. */
  tags: string[];
  without: string[];
  /** Latest payments read for each address, in and out. Horizon gives 200 at most in one answer. */
  payments: number;
  /** An address is active when somebody paid it in the last days before the ledger. */
  activeDays: number;
  /** One address whose owner says in public that its customers share it, read over more pages. */
  shared: { address: string; name: string; pages: number; source: string };
  concurrency: number;
  /** Requests for one page before giving up. */
  attempts: number;
  backoffMs: number;
  timeoutMs: number;
}

/** The latest payments into one address, by what they say about the customer. */
export interface PaidAddress {
  address: string;
  name: string;
  /** Classic payments that arrived among those read. */
  received: number;
  memo: number;
  muxed: number;
  /** Neither a memo nor an id: the address alone does not say whose money it is. */
  neither: number;
  /** Sent by an address that paid for two or more memos or ids here, so the sender does not say who the customer is. */
  shared_sender: number;
  oldest: string;
  newest: string;
}

/** The file `atlas/exchanges.json`. */
export interface ExchangePayments {
  schema: 1;
  generated_at: string;
  /** Payments up to and including this ledger. */
  ledger: number;
  ledger_closed_at: string;
  directory: string;
  tags: string[];
  /** Addresses in the directory with these tags. */
  listed: number;
  active_days: number;
  /** Those that were paid in the last `active_days` before the ledger. */
  addresses: PaidAddress[];
  shared: PaidAddress & { source: string };
}

export interface ExchangeOptions {
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
  now?: () => Date;
}

interface DirectoryRecord { address: string; name: string; tags: string[] }

interface HorizonPayment {
  type: string;
  created_at: string;
  from?: string;
  to?: string;
  to_muxed?: string;
  transaction?: { memo_type?: string; memo?: string };
}

const INCOMING = new Set(["payment", "path_payment_strict_receive", "path_payment_strict_send"]);
const DAY_MS = 86_400_000;

export function readExchangesConfig(json: unknown): ExchangesConfig {
  const config = (json as { exchanges?: ExchangesConfig }).exchanges;
  if (!config) throw new ConfigError("exchanges is missing");
  for (const key of ["payments", "activeDays", "concurrency", "attempts", "backoffMs", "timeoutMs"] as const) {
    if (!Number.isInteger(config[key]) || config[key] < 1) throw new ConfigError(`exchanges.${key} must be an integer of at least 1`);
  }
  if (config.payments > 200) throw new ConfigError("exchanges.payments must be 200 or less");
  if (!Array.isArray(config.tags) || config.tags.length === 0) throw new ConfigError("exchanges.tags is empty");
  if (!Array.isArray(config.without)) throw new ConfigError("exchanges.without must be a list");
  if (!/^G[A-Z2-7]{55}$/.test(config.shared?.address ?? "")) throw new ConfigError("exchanges.shared.address must be a G address");
  if (!Number.isInteger(config.shared.pages) || config.shared.pages < 1) throw new ConfigError("exchanges.shared.pages must be an integer of at least 1");
  return config;
}

/** The share of payments that said whose money it is, in percent with one decimal. */
export const namedShare = ({ received, memo, muxed }: Pick<PaidAddress, "received" | "memo" | "muxed">) =>
  received === 0 ? 0 : Math.round(((memo + muxed) / received) * 1000) / 10;

/** The payments into all these addresses together. */
export function totalPaid(addresses: Pick<PaidAddress, "received" | "memo" | "muxed" | "neither" | "shared_sender">[]) {
  const sum = (key: "received" | "memo" | "muxed" | "neither" | "shared_sender") => addresses.reduce((total, address) => total + address[key], 0);
  return { received: sum("received"), memo: sum("memo"), muxed: sum("muxed"), neither: sum("neither"), shared_sender: sum("shared_sender") };
}

/**
 * Reads the latest payments into the exchange addresses of the public directory. With `saved` it reads the same
 * addresses at the same ledger again, so the answer has to be the same.
 */
export async function measureExchanges(config: ExchangesConfig, options: ExchangeOptions = {}, saved?: ExchangePayments): Promise<ExchangePayments> {
  const { now = () => new Date() } = options;
  const get = reader(config, options);
  const ledger = saved?.ledger ?? (await get<{ history_latest_ledger: number }>(`${config.horizon}/`)).history_latest_ledger;
  const closed = (await get<{ closed_at: string }>(`${config.horizon}/ledgers/${ledger}`)).closed_at;
  const listed: { address: string; name: string }[] = saved ? saved.addresses : await readDirectory(config, get);

  const read = async ({ address, name }: { address: string; name: string }, pages: number): Promise<PaidAddress> =>
    countReceived(address, name, await latestPayments(config, get, address, ledger, pages));
  const found = await inTurn(listed, config.concurrency, (record) => read(record, 1));
  const since = Date.parse(closed) - config.activeDays * DAY_MS;
  const shared = await read(config.shared, config.shared.pages);
  return {
    schema: 1, generated_at: now().toISOString(), ledger, ledger_closed_at: closed, directory: config.directory, tags: config.tags,
    listed: saved?.listed ?? listed.length, active_days: config.activeDays,
    addresses: found.filter(({ received, newest }) => received > 0 && Date.parse(newest) > since),
    shared: { ...shared, source: config.shared.source },
  };
}

export function countReceived(address: string, name: string, payments: HorizonPayment[]): PaidAddress {
  const received = payments.filter(({ type, to }) => INCOMING.has(type) && to === address);
  const muxed = received.filter(({ to_muxed }) => to_muxed !== undefined).length;
  // A payment to an M address cannot have a memo as well as an id for the receiver, so an id is counted first.
  const memo = received.filter(({ to_muxed, transaction }) => to_muxed === undefined && (transaction?.memo_type ?? "none") !== "none").length;
  const times = received.map(({ created_at }) => created_at).sort();
  return {
    address, name, received: received.length, memo, muxed, neither: received.length - memo - muxed, shared_sender: fromSharedSenders(received),
    oldest: times[0] ?? "", newest: times.at(-1) ?? "",
  };
}

/** Payments whose sender paid for more than one customer among these. An exchange or a wallet service pays for many. */
function fromSharedSenders(received: HorizonPayment[]): number {
  const customers = new Map<string, Set<string>>();
  for (const { from = "", to_muxed, transaction } of received) {
    const customer = to_muxed ?? ((transaction?.memo_type ?? "none") === "none" ? undefined : `${transaction!.memo_type} ${transaction!.memo}`);
    if (customer !== undefined) customers.set(from, (customers.get(from) ?? new Set()).add(customer));
  }
  return received.filter(({ from = "" }) => (customers.get(from)?.size ?? 0) > 1).length;
}

/** `missing` is the answer when the server has nothing at this address. Without it that is an error. */
export type Get = <T>(url: string, missing?: T) => Promise<T>;

interface PaymentPage { _embedded: { records: (HorizonPayment & { paging_token: string })[] } }

export function reader({ attempts, backoffMs, timeoutMs }: Pick<ExchangesConfig, "attempts" | "backoffMs" | "timeoutMs">, options: ExchangeOptions): Get {
  const { fetch: request = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = options;
  return async <T>(url: string, missing?: T) => {
    let reason = "";
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await wait(backoffMs * 2 ** (attempt - 1));
      try {
        const response = await request(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
        if (response.ok) return (await response.json()) as T;
        if (response.status === 404 && missing !== undefined) return missing;
        reason = `HTTP ${response.status}`;
      } catch (error) {
        reason = error instanceof Error ? error.message : String(error);
      }
    }
    // A page that is missing would make the count too low without saying so.
    throw new Error(`${url}: ${reason}`);
  };
}

async function readDirectory({ directory, tags, without }: ExchangesConfig, get: Get): Promise<DirectoryRecord[]> {
  const records: DirectoryRecord[] = [];
  const limit = 200;
  for (let cursor = ""; ;) {
    const query = new URLSearchParams({ "tag[]": tags.at(-1)!, limit: String(limit), ...(cursor && { cursor }) });
    const page = await get<{ _embedded: { records: (DirectoryRecord & { paging_token: string })[] } }>(`${directory}?${query}`);
    records.push(...page._embedded.records);
    if (page._embedded.records.length < limit) break;
    cursor = page._embedded.records.at(-1)!.paging_token;
  }
  return records
    .filter((record) => tags.every((tag) => record.tags.includes(tag)) && !without.some((tag) => record.tags.includes(tag)))
    .map(({ address, name, tags: own }) => ({ address, name, tags: own }))
    .sort((a, b) => (a.address < b.address ? -1 : 1));
}

async function latestPayments({ horizon, payments }: ExchangesConfig, get: Get, address: string, ledger: number, pages: number): Promise<HorizonPayment[]> {
  // Horizon orders operations by one number with the ledger in the upper 32 bits.
  let cursor = String(BigInt(ledger + 1) << 32n);
  const found: HorizonPayment[] = [];
  for (let page = 0; page < pages; page++) {
    const query = new URLSearchParams({ order: "desc", limit: String(payments), join: "transactions", cursor });
    // The directory also lists accounts that were closed since. Horizon has no payments of those.
    const { _embedded: { records } } = await get<PaymentPage>(`${horizon}/accounts/${address}/payments?${query}`, { _embedded: { records: [] } });
    found.push(...records);
    if (records.length < payments) break;
    cursor = records.at(-1)!.paging_token;
  }
  return found;
}

/** Runs `work` on each item, `limit` at a time, and keeps the order. */
export async function inTurn<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]!);
    }
  }));
  return results;
}
