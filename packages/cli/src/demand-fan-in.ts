/**
 * Counts how many different payers share one address when they pay in one of the custom tokens.
 *
 *   npm run demand:fan-in                  reads mainnet up to now, writes atlas/fan-in.json and docs/demand.md
 *   npm run demand:fan-in -- --ledger <n>  the same, for the ledgers before <n>
 *   npm run demand:fan-in -- --check       repeats the saved count at its own ledgers and changes nothing
 *
 * It also asks Horizon who opened the account with the most payers and a sample of those payers.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { countFanIn, readExchangesConfig, readFanInConfig, readOpened, toPlain } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { loadExchanges, loadFanIn, savedDemandReport } from "./demand.js";
import { differences } from "./differences.js";
import { ExitCode } from "./exit.js";
import { FAN_IN_FILE, fanInHeadline, fanInTable, noneReceived, openedSentence } from "./fan-in-text.js";
import { loadConfig, repoPath } from "./files.js";
import { openPool } from "./pool.js";

const { check, ledger } = parseArgs({ options: { check: { type: "boolean" }, ledger: { type: "string" } } }).values;
if (ledger !== undefined && (check || !/^[1-9]\d{0,9}$/.test(ledger))) {
  console.error("--ledger needs a ledger number, and does not go with --check");
  process.exit(ExitCode.input);
}
const config = loadConfig();
const atlas = loadAtlas();
const pool = openPool(config, atlas.network, {});
const saved = check ? loadFanIn() : undefined;
const to = saved?.to_ledger ?? (ledger === undefined ? await latestLedger() : Number(ledger));
const json: unknown = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8"));
const { payers, sample, seed } = readFanInConfig(json);
const found = await countFanIn(pool, { ...config, payers }, atlas, loadExchanges(), to, async (account, paidBy, addresses) => {
  try {
    return await readOpened({ ...readExchangesConfig(json), sample, seed }, account, paidBy, addresses);
  } catch (error) {
    console.error(`Who opened ${account} is not known: ${error instanceof Error ? error.message : String(error)}`);
    if (check) process.exit(ExitCode.unreachable);
    return null;
  }
});
console.log(`${fanInTable(found, atlas)}\n\n${fanInHeadline(found)}\n${openedSentence(found) ?? ""}\n${noneReceived(found)}`);
if (saved) {
  const changed = differences(toPlain(saved), toPlain({ ...found, generated_at: saved.generated_at }));
  console.log(changed.length === 0 ? `\nSame as ${FAN_IN_FILE}` : `\nDiffers from ${FAN_IN_FILE}\n${changed.join("\n")}`);
  process.exitCode = changed.length === 0 ? ExitCode.ok : ExitCode.differs;
} else {
  writeFileSync(repoPath(FAN_IN_FILE), `${JSON.stringify(found, null, 1)}\n`);
  writeFileSync(repoPath("docs/demand.md"), `${savedDemandReport()}\n`);
}

async function latestLedger(): Promise<number> {
  return pool.call("getLatestLedger", async (server) => (await server.getLatestLedger()).sequence);
}
