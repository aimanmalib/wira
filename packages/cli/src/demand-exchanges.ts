/**
 * Counts how many payments into exchange addresses say which customer they are for.
 *
 *   npm run demand:exchanges             reads Horizon, writes atlas/exchanges.json and docs/demand.md
 *   npm run demand:exchanges -- --check  repeats the saved count at its own ledger and changes nothing
 */
import { readFileSync, writeFileSync } from "node:fs";
import { measureExchanges, readExchangesConfig, toPlain } from "@wira/core";
import { loadExchanges, savedDemandReport } from "./demand.js";
import { differences } from "./differences.js";
import { ExitCode } from "./exit.js";
import { EXCHANGES_FILE, exchangesHeadline, exchangesTable, sendersHeadline, sharedHeadline } from "./exchanges-text.js";
import { repoPath } from "./files.js";

const config = readExchangesConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")));
const check = process.argv.includes("--check");
const saved = check ? loadExchanges() : undefined;
const measured = await measureExchanges(config, {}, saved);
console.log(`${exchangesTable(measured)}\n\n${exchangesHeadline(measured)}\n${sendersHeadline(measured)}\n${sharedHeadline(measured)}`);
if (saved) {
  const same = { ...measured, generated_at: saved.generated_at };
  const changed = differences(toPlain(saved), toPlain(same));
  console.log(changed.length === 0 ? `\nSame as ${EXCHANGES_FILE}` : `\nDiffers from ${EXCHANGES_FILE}\n${changed.join("\n")}`);
  process.exitCode = changed.length === 0 ? ExitCode.ok : ExitCode.differs;
} else {
  writeFileSync(repoPath(EXCHANGES_FILE), `${JSON.stringify(measured, null, 1)}\n`);
  writeFileSync(repoPath("docs/demand.md"), `${savedDemandReport()}\n`);
}
