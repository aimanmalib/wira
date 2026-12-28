import { writeFileSync } from "node:fs";
import { AddressError, RpcPool, measureToken, parseAddress } from "@wira/core";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig } from "./files.js";
import type { Flags } from "./flags.js";
import { describe } from "./describe.js";

export async function runCheck(args: string[], flags: Flags): Promise<number> {
  const [contract] = args;
  if (contract === undefined || args.length !== 1) throw new UsageError("Expected one token contract");
  if (parseAddress(contract).kind !== "C") throw new AddressError(`A token contract starts with C, got "${contract}"`);
  if (flags.holder !== undefined && !["G", "C"].includes(parseAddress(flags.holder).kind)) {
    throw new AddressError(`A holder is a G or C address, got "${flags.holder}"`);
  }

  const config = loadConfig();
  const network = flags.network ?? "mainnet";
  const net = Object.hasOwn(config.networks, network) ? config.networks[network] : undefined;
  if (!net) throw new UsageError(`Unknown network "${network}". Known: ${Object.keys(config.networks).join(", ")}`);
  if (flags.rpc !== undefined && !/^https:\/\//.test(flags.rpc)) throw new UsageError("--rpc needs an https URL");
  if (flags.rpc !== undefined && !URL.canParse(flags.rpc)) throw new UsageError("--rpc is not a valid URL");

  // Progress goes to stderr, so that --json leaves one JSON object on stdout.
  const pool = new RpcPool(flags.rpc ? [flags.rpc] : net.rpc, config.rpc, {
    onFailure: ({ host, method, message }) => console.error(`rpc: ${host} ${method}: ${message}`),
  });
  const measurement = await measureToken(pool, config, contract, {
    network,
    ...(flags.holder === undefined ? {} : { holder: flags.holder }),
  });
  if (flags.save !== undefined) writeFileSync(flags.save, `${JSON.stringify(measurement, null, 1)}\n`);
  console.log(flags.json ? JSON.stringify(measurement.record, null, 2) : describe(measurement.record));
  return ExitCode.ok;
}
