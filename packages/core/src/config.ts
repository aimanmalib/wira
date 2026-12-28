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
  /** No new event query starts after this long. */
  budgetMs: number;
  pageSize: number;
  /** Ledgers per `getEvents` call, the fallback for endpoints without `queryEvents`. */
  windowLedgers: number;
  /** Most events read from that window. */
  windowEvents: number;
}

export interface WiraConfig {
  networks: Record<string, NetworkConfig>;
  rpc: RpcConfig;
  holders: HoldersConfig;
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
    ["holders", ["candidates", "budgetMs", "pageSize", "windowLedgers", "windowEvents"]],
  ] as const) {
    const values = config?.[group] as unknown as Record<string, unknown> | undefined;
    for (const key of keys) {
      const value = values?.[key];
      const min = key === "retries" || key === "backoffMs" ? 0 : 1;
      if (!Number.isInteger(value) || (value as number) < min) {
        throw new ConfigError(`${group}.${key} must be an integer of at least ${min}`);
      }
    }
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
