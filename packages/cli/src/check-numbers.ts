/**
 * Compares the figures in public texts with the atlas. The film states the figures of an earlier one, kept as a snapshot.
 *
 *   npm run check:numbers              the files listed in wira.config.json
 *   npm run check:numbers -- <file>    those and the named files
 */
import { readFileSync } from "node:fs";
import type { Atlas, Demand } from "@wira/core";
import { loadAtlas, loadComparison, loadExampleEvidence, loadSnapshot } from "./atlas-files.js";
import { comparisonTable, placeComparison } from "./comparison.js";
import { FIX_GUIDE, placeFix } from "./fix-guide.js";
import { repoPath } from "./files.js";
import { loadDemand, loadExchanges, loadFanIn, loadMentions, savedDemandReport } from "./demand.js";
import { customContrast, exchangesFacts, exchangesHeadline, sendersHeadline } from "./exchanges-text.js";
import { FAN_IN_FILE, fanInHeadline, fanInProblems, noneReceived, openedLimits, openedSentence, wrongOpened, wrongPayers } from "./fan-in-text.js";
import { FILM_TEXTS, filmSentences, missingFromFilm } from "./film-text.js";
import { buildsHeadline } from "./builds-text.js";
import { findings } from "./stats.js";
import { EXAMPLES, placeExamples, workedExamples } from "./worked-examples.js";
import { loadWallet } from "./wallet-files.js";
import { customTagsSentence, WALLET_GUIDE, walletFacts } from "./wallet-text.js";
import { loadRoutes } from "./routes-files.js";
import { outcomeTable, ROUTES_GUIDE, routeFacts, untestedClaims, wrongGrowth } from "./routes-text.js";
import { loadSupply, SUPPLY_FILE } from "./supply-files.js";
import { SUPPLY_GUIDE, supplyFacts } from "./supply-text.js";
import { coverageGaps, unsupportedClaims } from "./claims.js";

const { claims } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as {
  claims: { measuredSince: string; files: string[]; snapshots: { atlas: string; files: string[] }[] };
};
const atlas = loadAtlas();
const demand = loadDemand();
const mentions = loadMentions();
const exchanges = loadExchanges();
const fanIn = loadFanIn();
const problems: string[] = [];

if (Date.parse(atlas.generated_at) < Date.parse(claims.measuredSince)) {
  problems.push(`atlas: measured at ${atlas.generated_at}, before ${claims.measuredSince}`);
}
problems.push(...coverageGaps(atlas).map((gap) => `atlas: ${gap}, so it does not cover the tokens that moved`));
if (readFileSync(repoPath("docs/findings.md"), "utf8").trimEnd() !== findings(atlas).trimEnd()) {
  problems.push("docs/findings.md is not what the atlas gives. Run npm run findings");
}
if (readFileSync(repoPath("docs/demand.md"), "utf8").trimEnd() !== savedDemandReport().trimEnd()) {
  problems.push("docs/demand.md is not what the saved counts in atlas/ give. Run npm run demand");
}
// The figures alone would also fit the wrong asset, so the README has to hold the sentences themselves.
const written = readFileSync(repoPath("README.md"), "utf8");
const measured = readFileSync(repoPath(EXAMPLES), "utf8");
if (measured !== placeExamples(measured, workedExamples(loadExampleEvidence()))) {
  problems.push(`${EXAMPLES}: the worked examples are not what atlas/evidence gives. Run npm run readme:examples`);
}
if (measured !== placeComparison(measured, comparisonTable(loadComparison()))) {
  problems.push(`${EXAMPLES}: the table before and after the change is not what fixtures/testnet gives. Run npm run readme:examples`);
}
const guide = readFileSync(repoPath(FIX_GUIDE), "utf8");
if (guide !== placeFix(guide)) {
  problems.push(`${FIX_GUIDE}: the change or a report is not what contracts/ and fixtures/testnet give. Run npm run readme:examples`);
}
const { compared, tags, report } = loadWallet(atlas);
if (readFileSync(repoPath(WALLET_GUIDE), "utf8").trimEnd() !== report.trimEnd()) {
  problems.push(`${WALLET_GUIDE} is not what the atlas gives. Run npm run compare:wallet -- --save`);
}
const limits = readFileSync(repoPath("docs/limits.md"), "utf8").replace(/\s+/g, " ");
for (const [file, sentence] of [["atlas/custom-tags.json", customTagsSentence(tags)], [FAN_IN_FILE, noneReceived(fanIn)], [FAN_IN_FILE, openedLimits(fanIn)]] as const) {
  if (sentence !== undefined && !limits.includes(sentence)) problems.push(`docs/limits.md does not hold the sentence that ${file} gives: "${sentence}"`);
}
problems.push(...fanInProblems(fanIn, atlas, exchanges).map((problem) => `${FAN_IN_FILE}: ${problem}. Run npm run demand:fan-in`));
const { routes, problems: routeProblems, report: routesReport } = loadRoutes(atlas);
problems.push(...routeProblems.map((problem) => `atlas/routes.json: ${problem}. Run npm run fork`));
if (readFileSync(repoPath(ROUTES_GUIDE), "utf8").trimEnd() !== routesReport.trimEnd()) {
  problems.push(`${ROUTES_GUIDE} is not what atlas/routes.json gives. Run npm run routes`);
}
if (!written.includes(`\n${outcomeTable(atlas, routes)}\n`)) {
  problems.push(`README.md does not open with the table that the atlas and atlas/routes.json give:\n${outcomeTable(atlas, routes)}`);
}
const { supply, problems: supplyProblems, report: supplyReport, sentence: supplySentence } = loadSupply(atlas);
problems.push(...supplyProblems.map((problem) => `${SUPPLY_FILE}: ${problem}. Run npm run supply`));
if (readFileSync(repoPath(SUPPLY_GUIDE), "utf8").trimEnd() !== supplyReport.trimEnd()) {
  problems.push(`${SUPPLY_GUIDE} is not what ${SUPPLY_FILE} gives. Run npm run supply -- --text`);
}
const readme = written.replace(/\s+/g, " ");
for (const sentence of [exchangesHeadline(exchanges), sendersHeadline(exchanges), customContrast(tags, atlas.totals.custom_tokens), noneReceived(fanIn), fanInHeadline(fanIn), openedSentence(fanIn), buildsHeadline(atlas), supplySentence]) {
  if (sentence !== undefined && !readme.includes(sentence)) problems.push(`README.md does not hold the sentence that the saved figures give: "${sentence}"`);
}
for (const file of FILM_TEXTS) {
  const missing = missingFromFilm(readFileSync(repoPath(file), "utf8"), filmSentences(atlas, routes, exchanges));
  problems.push(...missing.map((sentence) => `${file} does not hold the words that the saved figures give: "${sentence}"`));
}
// A listed file that does not exist is an error: a check that skips silently checks nothing.
const { before, after } = loadComparison();
const paid = exchangesFacts(exchanges);
const otherLedgers = [before.record.ledger, after.record.ledger, routes.ledger, ...paid.ledgers, fanIn.from_ledger, fanIn.to_ledger, ...supply.tokens.map(({ ledger }) => ledger)];
const otherPairs = [...walletFacts(compared), ...routeFacts(routes), ...supplyFacts(supply, atlas), ...paid.pairs];
const inRepo = (source: Atlas, counted?: Demand) => (file: string) => ({ name: file, path: repoPath(file), source, counted });
const texts = [
  ...claims.files.map(inRepo(atlas, demand)),
  ...claims.snapshots.flatMap((snapshot) => snapshot.files.map(inRepo(loadSnapshot(repoPath(snapshot.atlas))))),
  ...process.argv.slice(2).map((file) => ({ name: file, path: file, source: atlas, counted: demand })),
];
for (const { name, path, source, counted } of texts) {
  const text = readFileSync(path, "utf8");
  // The wallet, the routes and the supplies were read for the tokens of the current atlas, so they fit a snapshot of that ledger too.
  const pairs = source.ledger === atlas.ledger ? otherPairs : undefined;
  const unsupported = unsupportedClaims(text, source, counted, counted && mentions, otherLedgers, pairs, counted && paid.shares);
  problems.push(...[...unsupported, ...untestedClaims(text, routes), ...wrongGrowth(text, routes), ...wrongPayers(text, fanIn), ...wrongOpened(text, fanIn)].map((problem) => `${name}: ${problem}`));
}

for (const problem of problems) console.error(problem);
console.log(problems.length === 0 ? `${texts.length} texts agree with the atlas` : `${problems.length} problems`);
process.exitCode = problems.length === 0 ? 0 : 1;
