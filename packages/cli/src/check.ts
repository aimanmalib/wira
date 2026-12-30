import { writeFileSync } from "node:fs";
import { AddressError, VERDICT_LABELS, measureToken, parseAddress, type TokenRecord, type Verdict } from "@wira/core";
import { runCheckWasm } from "./check-wasm.js";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig } from "./files.js";
import type { Flags } from "./flags.js";
import { describe } from "./describe.js";
import { openPool } from "./pool.js";

export async function runCheck(args: string[], flags: Flags): Promise<number> {
  if (flags.wasm !== undefined) return runCheckWasm(flags.wasm, args, flags);
  const [contract] = args;
  if (contract === undefined || args.length !== 1) throw new UsageError("Expected one token contract");
  if (parseAddress(contract).kind !== "C") throw new AddressError(`A token contract starts with C, got "${contract}"`);
  if (flags.holder !== undefined && !["G", "C"].includes(parseAddress(flags.holder).kind)) {
    throw new AddressError(`A holder is a G or C address, got "${flags.holder}"`);
  }
  for (const recipient of flags.recipient ?? []) {
    if (!["G", "C"].includes(parseAddress(recipient).kind)) throw new AddressError(`A recipient is a G or C address, got "${recipient}"`);
  }
  const failOn = readVerdicts(flags["fail-on"]);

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
  const named = namedResults(measurement.record, failOn);
  for (const result of named) console.error(`--fail-on names this result: ${result}`);
  return named.length > 0 ? ExitCode.named : ExitCode.ok;
}

/** "rejects, drops_id" as verdicts. A misspelled one is refused, because it would never stop anything. */
export function readVerdicts(list: string | undefined): Verdict[] {
  if (list === undefined) return [];
  return list.split(",").map((part) => {
    const name = part.trim();
    if (Object.hasOwn(VERDICT_LABELS, name)) return name as Verdict;
    throw new UsageError(`Unknown verdict "${name}" in --fail-on. Known: ${Object.keys(VERDICT_LABELS).join(", ")}`);
  });
}

/** The results of a record that are among the verdicts, as "W rejects". */
export function namedResults({ verdict }: Pick<TokenRecord, "verdict">, verdicts: Verdict[]): string[] {
  const results = [["W", verdict.w], ["M", verdict.m]] as const;
  return results.filter(([, result]) => verdicts.includes(result)).map(([address, result]) => `${address} ${result}`);
}
