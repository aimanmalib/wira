/**
 * Compares the figures in public texts with the atlas. The film states the figures of an earlier one, kept as a snapshot.
 *
 *   npm run check:numbers              the files listed in wira.config.json
 *   npm run check:numbers -- <file>    those and the named files
 */
import { readFileSync } from "node:fs";
import type { Atlas } from "@wira/core";
import { loadAtlas, loadSnapshot } from "./atlas-files.js";
import { repoPath } from "./files.js";
import { findings } from "./stats.js";
import { coverageGaps, unsupportedClaims } from "./claims.js";

const { claims } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as {
  claims: { measuredSince: string; files: string[]; snapshots: { atlas: string; files: string[] }[] };
};
const atlas = loadAtlas();
const problems: string[] = [];

if (Date.parse(atlas.generated_at) < Date.parse(claims.measuredSince)) {
  problems.push(`atlas: measured at ${atlas.generated_at}, before ${claims.measuredSince}`);
}
problems.push(...coverageGaps(atlas).map((gap) => `atlas: ${gap}, so it does not cover the tokens that moved`));
if (readFileSync(repoPath("docs/findings.md"), "utf8").trimEnd() !== findings(atlas).trimEnd()) {
  problems.push("docs/findings.md is not what the atlas gives. Run npm run findings");
}
// A listed file that does not exist is an error: a check that skips silently checks nothing.
const inRepo = (source: Atlas) => (file: string) => ({ name: file, path: repoPath(file), source });
const texts = [
  ...claims.files.map(inRepo(atlas)),
  ...claims.snapshots.flatMap((snapshot) => snapshot.files.map(inRepo(loadSnapshot(repoPath(snapshot.atlas))))),
  ...process.argv.slice(2).map((file) => ({ name: file, path: file, source: atlas })),
];
for (const { name, path, source } of texts) {
  problems.push(...unsupportedClaims(readFileSync(path, "utf8"), source).map((problem) => `${name}: ${problem}`));
}

for (const problem of problems) console.error(problem);
console.log(problems.length === 0 ? `${texts.length} texts agree with the atlas` : `${problems.length} problems`);
process.exitCode = problems.length === 0 ? 0 : 1;
