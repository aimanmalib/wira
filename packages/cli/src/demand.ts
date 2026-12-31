import { readFileSync, writeFileSync } from "node:fs";
import { measureDemand, toPlain, type Demand, type ExchangePayments, type FanIn, type Mentions } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { demandHeadline, demandReport, demandTable } from "./demand-text.js";
import { differences } from "./differences.js";
import { EXCHANGES_FILE, exchangesReport } from "./exchanges-text.js";
import { ExitCode, UsageError } from "./exit.js";
import { FAN_IN_FILE, fanInReport } from "./fan-in-text.js";
import { loadConfig, repoPath } from "./files.js";
import type { Flags } from "./flags.js";
import { openPool } from "./pool.js";
import { loadCustomTags } from "./wallet-files.js";

const NETWORK = "mainnet";
const SAVED = "atlas/demand.json";
export const MENTIONS = "atlas/github-mentions.json";

export const loadDemand = () => JSON.parse(readFileSync(repoPath(SAVED), "utf8")) as Demand;
export const loadMentions = () => JSON.parse(readFileSync(repoPath(MENTIONS), "utf8")) as Mentions;
export const loadExchanges = () => JSON.parse(readFileSync(repoPath(EXCHANGES_FILE), "utf8")) as ExchangePayments;
export const loadFanIn = () => JSON.parse(readFileSync(repoPath(FAN_IN_FILE), "utf8")) as FanIn;

/** `docs/demand.md` from the saved counts. */
export function savedDemandReport(): string {
  const fanIn = loadFanIn();
  const parts = [exchangesReport(loadExchanges(), loadCustomTags(), fanIn), fanInReport(fanIn, loadAtlas())];
  return demandReport(loadDemand(), loadMentions(), parts.join("\n\n"));
}

/**
 * Counts deposit tags in the latest transfers. `--ledger` counts back from an earlier ledger, and the one of the
 * saved count repeats it. `--markdown` prints the content of `docs/demand.md` without asking the network.
 */
export async function runDemand(args: string[], flags: Flags): Promise<number> {
  if (args.length > 0) throw new UsageError(`Unexpected argument "${args[0]}"`);
  if (flags.markdown) {
    if (Object.keys(flags).length > 1) throw new UsageError("--markdown prints the saved count and takes no other option");
    console.log(savedDemandReport());
    return ExitCode.ok;
  }
  if (flags.ledger !== undefined && !/^[1-9]\d{0,9}$/.test(flags.ledger)) throw new UsageError("--ledger needs a ledger number");
  const config = loadConfig();
  const ledger = flags.ledger === undefined ? undefined : Number(flags.ledger);
  const demand = await measureDemand(openPool(config, NETWORK, flags), config, NETWORK, ledger);
  console.log(`${demandHeadline(demand)}\n\n${demandTable(demand)}`);
  if (flags.save !== undefined) writeFileSync(flags.save, `${JSON.stringify(demand, null, 1)}\n`);
  if (ledger === undefined || flags.save !== undefined) return ExitCode.ok;

  const saved = loadDemand();
  if (saved.to_ledger !== ledger) return ExitCode.ok;
  const changed = differences(toPlain(saved.assets), toPlain(demand.assets));
  console.log(changed.length === 0 ? `\nSame as ${SAVED}` : `\nDiffers from ${SAVED}\n${changed.join("\n")}`);
  return changed.length === 0 ? ExitCode.ok : ExitCode.differs;
}
