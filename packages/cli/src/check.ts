import { writeFileSync } from "node:fs";
import { AddressError, measureToken, parseAddress } from "@wira/core";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig } from "./files.js";
import type { Flags } from "./flags.js";
import { describe } from "./describe.js";
import { openPool } from "./pool.js";

export async function runCheck(args: string[], flags: Flags): Promise<number> {
  const [contract] = args;
  if (contract === undefined || args.length !== 1) throw new UsageError("Expected one token contract");
  if (parseAddress(contract).kind !== "C") throw new AddressError(`A token contract starts with C, got "${contract}"`);
  if (flags.holder !== undefined && !["G", "C"].includes(parseAddress(flags.holder).kind)) {
    throw new AddressError(`A holder is a G or C address, got "${flags.holder}"`);
  }
  for (const recipient of flags.recipient ?? []) {
    if (!["G", "C"].includes(parseAddress(recipient).kind)) throw new AddressError(`A recipient is a G or C address, got "${recipient}"`);
  }

  const config = loadConfig();
  const network = flags.network ?? "mainnet";
  const pool = openPool(config, network, flags);
  const measurement = await measureToken(pool, config, contract, {
    network,
    ...(flags.holder === undefined ? {} : { holder: flags.holder }),
    ...(flags.recipient === undefined ? {} : { recipients: flags.recipient }),
  });
  if (flags.save !== undefined) writeFileSync(flags.save, `${JSON.stringify(measurement, null, 1)}\n`);
  console.log(flags.json ? JSON.stringify(measurement.record, null, 2) : describe(measurement.record));
  return ExitCode.ok;
}
