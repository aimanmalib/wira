import { parseAddress, parseMuxedId } from "./strkey.js";

/** Destinations every simulation pays. Nothing is submitted, so they receive nothing. */
export interface ProbeAddresses {
  /** C address. */
  contract: string;
  /** G address. It has to exist, because a classic asset cannot be paid to a missing account. */
  account: string;
}

export interface NetworkConfig {
  passphrase: string;
  rpc: string[];
  probe: ProbeAddresses;
}

export interface RpcConfig {
  timeoutMs: number;
  concurrency: number;
  retries: number;
  backoffMs: number;
}

export interface HoldersConfig {
  /** How many recent recipients to try. */
  candidates: number;
  /** How many recent participants of each kind to try as the recipient, when the probe address cannot be paid. */
  recipients: number;
  /** No new event query starts once the queries for one token took this long. */
  budgetMs: number;
  pageSize: number;
  /** Ledgers per `getEvents` call, the fallback for endpoints without `queryEvents`. */
  windowLedgers: number;
  /** Most events read from that window. */
  windowEvents: number;
}

export interface DiscoverConfig {
  /** How far back to count, in ledgers. Has to fit the retention window of the endpoints (about seven days). */
  ledgers: number;
  /** Ledgers per `getEvents` call when counting custom tokens. */
  windowLedgers: number;
  /** Asset contracts emit far more transfers, so they are counted in this many short windows... */
  sacWindows: number;
  /** ...of this many ledgers each. */
  sacWindowLedgers: number;
  /** Most events per call. A window that fills a page is split in two. */
  pageEvents: number;
  /** Most custom tokens to measure. Above the number that moved, the atlas covers each of them. */
  custom: number;
  /** How many of the most active Stellar Asset Contracts to measure. */
  sac: number;
  /** A custom token with fewer transfers than this is counted as small. */
  smallBelow: number;
}

export interface DemandConfig {
  /** How many of the latest transfers of each asset to read. */
  events: number;
  /** Ledgers per `getEvents` call, reading backwards. */
  windowLedgers: number;
  /** Most calls of that size for one asset. An asset that moves too rarely is an error, not a smaller count. */
  maxWindows: number;
  /** Most events per call. A window that fills a page is split in two. */
  pageEvents: number;
  /** Stellar Asset Contracts on mainnet. */
  assets: { code: string; contract: string }[];
}

export interface BuildsConfig {
  /** How many builds the texts name, those with the most transfers first. */
  busiest: number;
}

export interface SupplyConfig {
  /** Names that tokens give to the function that returns their supply, in the order to try them. */
  functions: string[];
  /** Custom tokens whose supply the README states. */
  quoted: string[];
}

/** The button on the site that runs the router on testnet. */
export interface RouterDemoConfig {
  enabled: boolean;
  /** Runs at the same time, for all visitors together. */
  concurrentRuns: number;
  /** Visitors that may wait for a run. */
  queue: number;
  runsPerClientPerHour: number;
  runsPerHour: number;
  /** One run, without the wait before it. */
  timeoutMs: number;
}

/** `wira watch`, on testnet. */
export interface WatchConfig {
  /** Pause between two looks at the network. */
  pollMs: number;
  /** How long to leave a deposit address alone after a `sweep` that did not work. */
  retryMs: number;
  /** Stroops offered for a place in a ledger, next to the fee for the resources of the call. */
  inclusionFee: number;
  /** Most stroops that one `sweep` may cost in all. A call that could cost more is not signed. */
  maxFee: number;
}

/** `wira try`: the contracts on mainnet that carry our builds into one simulation. */
export interface TryConfig {
  /** `exec` of the Stellar Router v1 of Creit Tech: several calls in one. */
  multicall: string;
  /** The open part of the Stellar Registry, where anyone may publish a build. */
  registry: string;
  /** Account in whose name the call is simulated. It signs nothing and does not have to exist. */
  caller: string;
}

export interface WiraConfig {
  networks: Record<string, NetworkConfig>;
  rpc: RpcConfig;
  holders: HoldersConfig;
  discover: DiscoverConfig;
  demand: DemandConfig;
  builds: BuildsConfig;
  supply: SupplyConfig;
  routerDemo: RouterDemoConfig;
  watch: WatchConfig;
  try: TryConfig;
  probe: { id: string };
}

export class ConfigError extends Error {
  override readonly name = "ConfigError";
}

/** Checks the parsed content of `wira.config.json`, so a typing mistake is reported by name. */
export function readConfig(json: unknown): WiraConfig {
  const config = json as WiraConfig;
  for (const [group, keys] of [
    ["rpc", ["timeoutMs", "concurrency", "retries", "backoffMs"]],
    ["holders", ["candidates", "recipients", "budgetMs", "pageSize", "windowLedgers", "windowEvents"]],
    ["discover", ["ledgers", "windowLedgers", "sacWindows", "sacWindowLedgers", "pageEvents", "custom", "sac", "smallBelow"]],
    ["demand", ["events", "windowLedgers", "maxWindows", "pageEvents"]],
    ["builds", ["busiest"]],
    ["routerDemo", ["concurrentRuns", "queue", "runsPerClientPerHour", "runsPerHour", "timeoutMs"]],
    ["watch", ["pollMs", "retryMs", "inclusionFee", "maxFee"]],
  ] as const) {
    const values = config?.[group] as unknown as Record<string, unknown> | undefined;
    for (const key of keys) {
      const value = values?.[key];
      const min = key === "retries" || key === "backoffMs" || key === "queue" ? 0 : 1;
      if (!Number.isInteger(value) || (value as number) < min) {
        throw new ConfigError(`${group}.${key} must be an integer of at least ${min}`);
      }
    }
  }
  if (typeof config.routerDemo.enabled !== "boolean") throw new ConfigError("routerDemo.enabled must be true or false");
  if (!Array.isArray(config.demand.assets) || config.demand.assets.length === 0) throw new ConfigError("demand.assets is empty");
  for (const { code, contract } of config.demand.assets) {
    if (!code || parseAddress(contract).kind !== "C") throw new ConfigError("demand.assets needs a code and a C address for each asset");
  }
  const { functions, quoted } = config.supply ?? {};
  if (!Array.isArray(functions) || functions.length === 0) throw new ConfigError("supply.functions is empty");
  if (!Array.isArray(quoted) || quoted.some((contract) => parseAddress(contract).kind !== "C")) {
    throw new ConfigError("supply.quoted has to be a list of C addresses");
  }
  for (const [key, kind] of [["multicall", "C"], ["registry", "C"], ["caller", "G"]] as const) {
    if (parseAddress(String(config.try?.[key])).kind !== kind) throw new ConfigError(`try.${key} must be a ${kind} address`);
  }
  parseMuxedId(String(config.probe?.id));
  if (Object.keys(config.networks ?? {}).length === 0) throw new ConfigError("networks is empty");
  for (const [name, network] of Object.entries(config.networks)) {
    if (!network.passphrase) throw new ConfigError(`networks.${name}.passphrase is missing`);
    if (!Array.isArray(network.rpc) || network.rpc.length === 0) {
      throw new ConfigError(`networks.${name}.rpc needs at least one URL`);
    }
    if (parseAddress(network.probe?.contract).kind !== "C") {
      throw new ConfigError(`networks.${name}.probe.contract must be a C address`);
    }
    if (parseAddress(network.probe.account).kind !== "G") {
      throw new ConfigError(`networks.${name}.probe.account must be a G address`);
    }
  }
  return config;
}
