import { RpcPool, type NetworkConfig, type WiraConfig } from "@wira/core";
import { UsageError } from "./exit.js";
import type { Flags } from "./flags.js";

/** The endpoints of a network, or the one named with `--rpc`. */
export function openPool(config: WiraConfig, network: string, flags: Flags): RpcPool {
  const net: NetworkConfig | undefined = Object.hasOwn(config.networks, network) ? config.networks[network] : undefined;
  if (!net) throw new UsageError(`Unknown network "${network}". Known: ${Object.keys(config.networks).join(", ")}`);
  if (flags.rpc !== undefined && !/^https:\/\//.test(flags.rpc)) throw new UsageError("--rpc needs an https URL");
  if (flags.rpc !== undefined && !URL.canParse(flags.rpc)) throw new UsageError("--rpc is not a valid URL");
  // Progress goes to stderr, so that --json leaves one JSON object on stdout.
  return new RpcPool(flags.rpc ? [flags.rpc] : net.rpc, config.rpc, {
    onFailure: ({ host, method, message }) => console.error(`rpc: ${host} ${method}: ${message}`),
  });
}
