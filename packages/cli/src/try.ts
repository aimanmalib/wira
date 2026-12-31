import { readFileSync } from "node:fs";
import {
  Participants, balancesOf, credited, parseAddress, printable, tryToken,
  type RouteOutcome, type RpcPool, type TokenRoute, type TryBuilds, type TryResult, type WiraConfig,
} from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig, repoPath } from "./files.js";
import type { Flags } from "./flags.js";
import { openPool } from "./pool.js";
import { ROUTES_FILE } from "./routes-files.js";

const NETWORK = "mainnet";
const WAYS = ["plain", "muxed", "deposit", "twin_w", "twin_m"] as const;

/** One token and what one unit of it did, or why it could not be tried. */
export interface Tried {
  contract: string;
  symbol: string | null;
  holder: string | null;
  result: TryResult | null;
  error: string | null;
}

/** Pays one unit of each token on mainnet as it is now, in a simulation, with the builds of this repository. */
export async function runTry(args: string[], flags: Flags): Promise<number> {
  const config = loadConfig();
  const custom = loadAtlas().tokens.filter((token) => token.kind === "custom");
  if (flags.all ? args.length > 0 || flags.holder !== undefined : args.length === 0) throw new UsageError('"try" needs a token contract, or --all alone');
  if (flags.holder !== undefined && args.length !== 1) throw new UsageError("--holder belongs to one token");
  const contracts = flags.all ? custom.map((token) => token.contract) : args;
  for (const contract of contracts) if (parseAddress(contract).kind !== "C") throw new UsageError(`A token contract starts with C, got "${contract}"`);

  const pool = openPool(config, NETWORK, flags);
  const builds = loadBuilds();
  const measured = await Promise.all(contracts.map((contract) => tryOne(pool, config, builds, contract, flags.holder)));
  if (flags.json) console.log(JSON.stringify(flags.all ? measured : measured[0], null, 2));
  else for (const row of measured) console.log(describe(row));
  return flags.all ? compare(measured) : measured.every((row) => row.result) ? ExitCode.ok : ExitCode.differs;
}

function loadBuilds(): TryBuilds {
  const build = (name: string) => readFileSync(repoPath(`fixtures/own-wasm/${name}.wasm`));
  return { deposit: build("deposit"), deposit_factory: build("deposit_factory"), twin: build("twin"), twin_factory: build("twin_factory") };
}

async function tryOne(pool: RpcPool, config: WiraConfig, builds: TryBuilds, contract: string, given?: string): Promise<Tried> {
  const network = config.networks[NETWORK]!;
  const saved = loadAtlas().tokens.find((token) => token.contract === contract);
  // A token with an allow list refuses the probe address, so the atlas noted recipients that it lets take part.
  const to = {
    contract: saved?.dynamic?.contract_dest?.to ?? network.probe.contract,
    account: saved?.dynamic?.account_dest?.to ?? network.probe.account,
  };
  const row = { contract, symbol: saved?.symbol ?? null };
  const recent = given ? [given] : await new Participants(pool, contract, config.holders, [to.contract, to.account]).payers();
  if (!given && saved?.dynamic?.holder) recent.push(saved.dynamic.holder);
  const [richest] = await balancesOf(pool, network, config.try, contract, [...new Set(recent)]);
  if (!richest) return { ...row, holder: null, result: null, error: "nobody was found who holds it; name a holder with --holder" };
  const result = await tryToken(pool, network, config.try, builds, { token: contract, holder: richest.holder, to, id: config.probe.id });
  return { ...row, holder: richest.holder, result, error: null };
}

const word = ({ arrived, named }: RouteOutcome) => (named ? "names the customer" : arrived ? "arrives without the number" : "fails");
const twinNames = ({ twin_w, twin_m }: TryResult) => credited(twin_w) && credited(twin_m);

export function describe({ contract, symbol, holder, result, error }: Tried): string {
  const head = `${printable(symbol ?? "?").padEnd(11)} ${contract}`;
  if (!result) return `${head}\n  not tried: ${error}`;
  const lines = [`${head}  ledger ${result.ledger}`, `  number in the address   ${word(result.muxed)}`];
  // A token that keeps the number needs nothing from this repository.
  if (!credited(result.muxed)) {
    lines.push(`  the customer's address  ${word(result.deposit)}`, `  the twin of the token   ${twinNames(result) ? "names the customer" : "fails"}`);
  }
  const payerOnly = result.signers.length === 1 && result.signers[0] === holder;
  if (result.signers.length > 0) lines.push(`  who has to sign         ${payerOnly ? "the payer only" : result.signers.join(", ")}`);
  return lines.join("\n");
}

/**
 * The saved test ran elsewhere, on a copy of the state of mainnet. The two have to agree about every token.
 * A token that nobody holds cannot be tried, which agrees with a test in which no payment of it worked.
 */
export function compare(rows: Tried[]): number {
  const saved = new Map((JSON.parse(readFileSync(repoPath(ROUTES_FILE), "utf8")) as { tokens: TokenRoute[] }).tokens.map((token) => [token.contract, token]));
  const same = ({ contract, holder, result }: Tried) => {
    const test = saved.get(contract);
    if (!result) return holder === null && test?.route === "none";
    return WAYS.every((way) => result[way].arrived === test?.[way].arrived && result[way].named === test?.[way].named);
  };
  const different = rows.filter((row) => !same(row));
  for (const { contract, error } of different) console.log(`DIFFERENT  ${contract} ${error ?? `does not answer as in ${ROUTES_FILE}`}`);
  const results = rows.flatMap(({ result }) => result ?? []);
  const alone = results.filter(({ muxed }) => credited(muxed)).length;
  const withWira = results.filter((result) => credited(result.muxed) || credited(result.deposit) || twinNames(result)).length;
  console.log(`\nOn mainnet now, in a simulation: ${alone} of ${rows.length} tokens name the customer by themselves, ${withWira} with Wira. Nothing was signed or sent.`);
  return different.length === 0 ? ExitCode.ok : ExitCode.differs;
}
