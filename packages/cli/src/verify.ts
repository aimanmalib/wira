import { readFileSync, readdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { recordFromEvidence, toPlain, type Json, type SavedMeasurement } from "@wira/core";
import { ExitCode, UsageError } from "./exit.js";
import { printable } from "./describe.js";
import { repoPath } from "./files.js";
import type { Flags } from "./flags.js";

const FIXTURES = "fixtures";

/** Derives every saved record again from its recorded RPC answers, without a network. */
export function runVerify(args: string[], flags: Flags): number {
  if (args.length > 0) throw new UsageError(`Unexpected argument "${args[0]}"`);
  if (!flags.offline) throw new UsageError("verify needs --offline");
  const directory = repoPath(FIXTURES);
  const files = readdirSync(directory).filter((file) => file.endsWith(".json")).sort();
  let different = 0;
  for (const file of files) {
    const saved = JSON.parse(readFileSync(`${directory}/${file}`, "utf8")) as SavedMeasurement;
    const { record } = saved;
    const changed = replay(saved);
    if (changed.length > 0) different++;
    const status = changed.length === 0 ? "same     " : "DIFFERENT";
    const { w, m } = record.verdict;
    console.log(`${status}  ${printable(record.symbol ?? "?").padEnd(8)}  W ${w}, M ${m}, ledger ${record.ledger}`);
    for (const line of changed) console.log(`           ${line}`);
  }
  console.log(`${files.length - different}/${files.length} recorded measurements replay to the same record`);
  return files.length > 0 && different === 0 ? ExitCode.ok : ExitCode.differs;
}

/** What changed in the record of one saved measurement; empty when it still follows from its evidence. */
export function replay({ evidence, record }: SavedMeasurement): string[] {
  return differences(toPlain(record), toPlain(recordFromEvidence(evidence)));
}

export function differences(saved: Json, replayed: Json): string[] {
  const before = saved as Record<string, Json>;
  const after = replayed as Record<string, Json>;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !isDeepStrictEqual(before[key], after[key]))
    .map((key) => `${key}: saved ${JSON.stringify(before[key])}, replayed ${JSON.stringify(after[key])}`);
}
