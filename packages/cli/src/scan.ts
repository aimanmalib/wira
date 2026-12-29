import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { AddressError, notReached, parseAddress, scanNetwork, type TokenLabel } from "@wira/core";
import { ATLAS_FILE, EVIDENCE_DIRECTORY, type Seeds } from "./atlas-files.js";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig, repoPath } from "./files.js";
import type { Flags } from "./flags.js";
import { openPool } from "./pool.js";

const NETWORK = "mainnet";

/** Measures the tokens that moved and replaces the atlas and its evidence. */
export async function runScan(args: string[], flags: Flags): Promise<number> {
  if (args.length > 0) throw new UsageError(`Unexpected argument "${args[0]}"`);
  const config = loadConfig();
  const seeds = JSON.parse(readFileSync(repoPath("atlas/seeds.json"), "utf8")) as Seeds;
  const labels = JSON.parse(readFileSync(repoPath("atlas/labels.json"), "utf8")) as Record<string, TokenLabel>;
  const added = seeds.add.map(({ contract }) => contract);
  for (const contract of added) {
    if (parseAddress(contract).kind !== "C") throw new AddressError(`atlas/seeds.json: "${contract}" is not a contract`);
  }
  const { atlas, measurements } = await scanNetwork(openPool(config, NETWORK, flags), config, {
    network: NETWORK,
    added,
    labels,
    onProgress: (line) => console.error(line),
  });

  // Nothing is written until every token was measured.
  const directory = flags.out ?? repoPath("atlas");
  const evidence = `${directory}/${EVIDENCE_DIRECTORY}`;
  mkdirSync(evidence, { recursive: true });
  const names = new Set(measurements.map(({ record }) => `${record.contract}.json`));
  for (const measurement of measurements) writeJson(`${evidence}/${measurement.record.contract}.json`, measurement);
  for (const file of readdirSync(evidence)) if (/^C[A-Z2-7]{55}\.json$/.test(file) && !names.has(file)) rmSync(`${evidence}/${file}`);
  writeJson(`${directory}/${ATLAS_FILE}`, atlas);
  console.log(`${atlas.tokens.length} tokens measured, latest ledger ${atlas.ledger}: ${directory}/${ATLAS_FILE}`);
  const missed = notReached(atlas);
  if (missed > 0) console.error(`${missed} contracts that moved were not measured. Raise discover.custom in wira.config.json`);
  return ExitCode.ok;
}

/** Writes beside the target first, so a reader never sees half a file. */
function writeJson(path: string, value: unknown): void {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(`${path}.tmp`, path);
}
