import { readFileSync, readdirSync } from "node:fs";
import {
  compareVerdicts,
  isMeasurementFile,
  measureToken,
  printable,
  recordFromEvidence,
  toPlain,
  type Agreement,
  type ProbeAddresses,
  type SavedMeasurement,
  type TokenRecord,
} from "@wira/core";
import { auditAtlas, loadAtlas, loadAtlasEvidence } from "./atlas-files.js";
import { differences } from "./differences.js";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig, repoPath } from "./files.js";
import type { Flags } from "./flags.js";
import { openPool } from "./pool.js";
import { loadWallet } from "./wallet-files.js";
import { loadRunContracts, loadWalletRun, walletRunProblems } from "./wallet-run.js";

/** Tokens on mainnet, and the two sample tokens on testnet. */
const FIXTURES = ["fixtures", "fixtures/testnet"];

export async function runVerify(args: string[], flags: Flags): Promise<number> {
  if (!flags.offline) return verifyLive(args, flags);
  if (args.length > 0) throw new UsageError("--offline replays every recorded token and takes no contract");
  const online = (["sample", "rpc"] as const).find((flag) => flags[flag] !== undefined);
  if (online) throw new UsageError(`--${online} has no use with --offline`);
  return verifyOffline();
}

/** Derives every saved record again from its recorded RPC answers, without a network. */
function verifyOffline(): number {
  const files = FIXTURES.flatMap((folder) =>
    readdirSync(repoPath(folder)).filter(isMeasurementFile).sort().map((file) => `${folder}/${file}`),
  );
  let different = 0;
  for (const file of files) {
    const saved = JSON.parse(readFileSync(repoPath(file), "utf8")) as SavedMeasurement;
    const changed = replay(saved);
    if (changed.length > 0) different++;
    printRow(changed.length === 0 ? "same" : "DIFFERENT", saved.record, saved.record.ledger);
    for (const line of changed) console.log(`           ${line}`);
  }
  console.log(`${files.length - different}/${files.length} recorded measurements replay to the same record`);

  const atlas = loadAtlas();
  const problems = auditAtlas(atlas, loadAtlasEvidence());
  for (const problem of problems) console.log(`DIFFERENT  atlas ${problem}`);
  if (problems.length === 0) console.log(`atlas: ${atlas.tokens.length} tokens and the totals follow from atlas/evidence`);

  const { wallet } = loadWallet(atlas);
  const run = loadWalletRun();
  const unproven = walletRunProblems(run, wallet, loadRunContracts());
  for (const problem of unproven) console.log(`DIFFERENT  wallet run: ${problem}`);
  if (unproven.length === 0) console.log(`wallet: the run of ${wallet.name} ${wallet.version} follows from its saved transactions`);
  return files.length > 0 && different === 0 && problems.length === 0 && unproven.length === 0 ? ExitCode.ok : ExitCode.differs;
}

/** What changed in the record of one saved measurement; empty when it still follows from its evidence. */
export function replay({ evidence, record }: SavedMeasurement): string[] {
  return differences(toPlain(record), toPlain(recordFromEvidence(evidence)));
}

/** Measures rows of the atlas again on the network: the named ones, a random sample, or all of them. */
async function verifyLive(contracts: string[], flags: Flags): Promise<number> {
  if (contracts.length > 0 && flags.sample !== undefined) throw new UsageError("Name the contracts or use --sample, not both");
  const atlas = loadAtlas();
  const rows = contracts.length > 0 ? pickRows(atlas.tokens, contracts) : pickSample(atlas.tokens, flags.sample);
  const config = loadConfig();
  const pool = openPool(config, atlas.network, flags);
  const { network } = atlas;
  let different = 0;
  for (const saved of rows) {
    const { holder } = saved.dynamic;
    const recipients = paidParticipants(saved, atlas.probe);
    let now = (await measureToken(pool, config, saved.contract, {
      network,
      ...(holder && { holder }),
      ...(recipients.length > 0 && { recipients }),
    })).record;
    // The payer may have spent its balance since. Then look for another one.
    if (holder && weaker(now, saved)) now = (await measureToken(pool, config, saved.contract, { network })).record;
    const agreement = compareRecords(saved, now);
    if (agreement === "different") different++;
    printRow(agreement === "different" ? "DIFFERENT" : agreement, now, now.ledger);
    if (agreement !== "same") console.log(`            atlas: W ${saved.verdict.w}, M ${saved.verdict.m}, ledger ${saved.ledger}`);
  }
  console.log(`${rows.length - different}/${rows.length} atlas rows agree with the network now`);
  return different === 0 ? ExitCode.ok : ExitCode.differs;
}

/** The recipients of a saved row that were not the probe addresses. */
export function paidParticipants({ dynamic }: Pick<TokenRecord, "dynamic">, probe: ProbeAddresses): string[] {
  return [dynamic.contract_dest?.to, dynamic.account_dest?.to].filter(
    (to) => to !== undefined && to !== probe.contract && to !== probe.account,
  ) as string[];
}

/** The worse of the two destinations. */
export function compareRecords(saved: Pick<TokenRecord, "verdict">, now: Pick<TokenRecord, "verdict">): Agreement {
  const both = [compareVerdicts(saved.verdict.w, now.verdict.w), compareVerdicts(saved.verdict.m, now.verdict.m)];
  return (["different", "consistent"] as const).find((agreement) => both.includes(agreement)) ?? "same";
}

function weaker(now: TokenRecord, saved: TokenRecord): boolean {
  return (["w", "m"] as const).some((kind) => saved.basis[kind] === "simulation" && now.basis[kind] !== "simulation");
}

export function pickRows<T extends { contract: string }>(rows: T[], contracts: string[]): T[] {
  return [...new Set(contracts)].map((contract) => {
    const row = rows.find((candidate) => candidate.contract === contract);
    if (!row) throw new UsageError(`"${contract}" is not in the atlas. To measure it, use wira check`);
    return row;
  });
}

export function pickSample<T>(rows: T[], size: string | undefined): T[] {
  if (size === undefined) return rows;
  if (!/^[1-9]\d{0,3}$/.test(size)) throw new UsageError(`--sample needs a number of at least 1, got "${size}"`);
  const left = [...rows];
  const picked: T[] = [];
  while (picked.length < Number(size) && left.length > 0) {
    picked.push(...left.splice(Math.floor(Math.random() * left.length), 1));
  }
  return picked;
}

function printRow(status: string, { symbol, verdict }: TokenRecord, ledger: number): void {
  console.log(`${status.padEnd(10)}  ${printable(symbol ?? "?").padEnd(8)}  W ${verdict.w}, M ${verdict.m}, ledger ${ledger}`);
}
