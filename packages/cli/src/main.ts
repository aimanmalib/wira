#!/usr/bin/env node
import { parseArgs } from "node:util";
import { AddressError, ConfigError, ContractNotFoundError, RpcUnreachableError, WasmError } from "@wira/core";
import { WatchError } from "@wira/core/watch";
import { runAddress } from "./address.js";
import { runCheck } from "./check.js";
import { runDemand } from "./demand.js";
import { ExitCode, UsageError } from "./exit.js";
import { OPTIONS, type Flags } from "./flags.js";
import { runScan } from "./scan.js";
import { runStats } from "./stats.js";
import { runTry } from "./try.js";
import { runVerify } from "./verify.js";
import { runWatch } from "./watch.js";

const USAGE = `Usage:
  wira check <token contract> [--network mainnet|testnet] [--holder <address>] [--recipient <address>]...
             [--fail-on <verdict>,...] [--rpc <url>] [--json] [--save <file>]
  wira check --wasm <contract build> [--json]
  wira try <token contract>... [--holder <address>] [--rpc <url>] [--json]
  wira try --all [--rpc <url>] [--json]
  wira verify --offline
  wira verify [<token contract>... | --sample <n>] [--rpc <url>]
  wira stats [--json | --markdown]
  wira scan [--out <directory>] [--rpc <url>]
  wira demand [--ledger <n>] [--save <file>] [--rpc <url>]
  wira demand --markdown
  wira address --token <token contract> --to <G or C address> --id <id> [--network mainnet|testnet] [--json]
  wira watch <list of customers> --out <directory> [--ledger <n>] [--rpc <url>]
  wira address encode <G or C address> <id>
  wira address decode <address>

Exit codes: 0 done, 1 a measurement differs, has a verdict named in --fail-on, or a --wasm build refuses the address, 2 wrong input, 3 no RPC endpoint answered.`;

/** Options each command accepts; an option it would ignore is refused. */
const COMMANDS: Record<string, { flags: (keyof Flags)[]; run: (args: string[], flags: Flags) => Promise<number> | number }> = {
  address: { flags: ["token", "to", "id", "network", "json"], run: runAddress },
  check: { flags: ["network", "holder", "recipient", "fail-on", "wasm", "rpc", "json", "save"], run: runCheck },
  demand: { flags: ["ledger", "save", "rpc", "markdown"], run: runDemand },
  scan: { flags: ["out", "rpc"], run: runScan },
  stats: { flags: ["json", "markdown"], run: runStats },
  try: { flags: ["all", "holder", "rpc", "json"], run: runTry },
  verify: { flags: ["offline", "sample", "rpc"], run: runVerify },
  watch: { flags: ["out", "ledger", "rpc"], run: runWatch },
};

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parse(argv);
  if (values.help) {
    console.log(USAGE);
    return ExitCode.ok;
  }
  const [name, ...args] = positionals;
  const command = name !== undefined && Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) throw new UsageError(name === undefined ? "No command given" : `Unknown command "${name}"`);
  const unused = (Object.keys(values) as (keyof Flags)[]).find((flag) => !command.flags.includes(flag));
  if (unused) throw new UsageError(`"${name}" does not take --${unused}`);
  return command.run(args, values);
}

function parse(argv: string[]) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exitCode = ExitCode.input;
  } else if (error instanceof AddressError || error instanceof ConfigError || error instanceof ContractNotFoundError || error instanceof WasmError || error instanceof WatchError) {
    console.error(error.message);
    process.exitCode = ExitCode.input;
  } else if (error instanceof RpcUnreachableError) {
    console.error(`${error.message}\nTry another endpoint with --rpc <url>.`);
    process.exitCode = ExitCode.unreachable;
  } else {
    throw error;
  }
}
