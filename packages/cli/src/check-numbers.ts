/**
 * Compares the figures in public texts with the atlas.
 *
 *   npm run check:numbers              the files listed in wira.config.json
 *   npm run check:numbers -- <file>    those and the named files
 */
import { readFileSync } from "node:fs";
import { loadAtlas } from "./atlas-files.js";
import { repoPath } from "./files.js";
import { findings } from "./stats.js";
import { unsupportedClaims } from "./claims.js";

const { claims } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as {
  claims: { measuredSince: string; files: string[] };
};
const atlas = loadAtlas();
const problems: string[] = [];

if (Date.parse(atlas.generated_at) < Date.parse(claims.measuredSince)) {
  problems.push(`atlas: measured at ${atlas.generated_at}, before ${claims.measuredSince}`);
}
if (readFileSync(repoPath("docs/findings.md"), "utf8").trimEnd() !== findings(atlas).trimEnd()) {
  problems.push("docs/findings.md is not what the atlas gives. Run npm run findings");
}
// A listed file that does not exist is an error: a check that skips silently checks nothing.
const files = [...claims.files.map((file) => [file, repoPath(file)]), ...process.argv.slice(2).map((file) => [file, file])];
for (const [name, path] of files) {
  problems.push(...unsupportedClaims(readFileSync(path!, "utf8"), atlas).map((problem) => `${name}: ${problem}`));
}

for (const problem of problems) console.error(problem);
console.log(problems.length === 0 ? `${files.length} texts agree with the atlas` : `${problems.length} problems`);
process.exitCode = problems.length === 0 ? 0 : 1;
