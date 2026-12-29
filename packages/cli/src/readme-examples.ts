/** `npm run readme:examples`: writes the measured sections of the README again from `atlas/evidence` and `fixtures/testnet`. */
import { readFileSync, writeFileSync } from "node:fs";
import { loadComparison, loadExampleEvidence } from "./atlas-files.js";
import { comparisonTable, placeComparison } from "./comparison.js";
import { repoPath } from "./files.js";
import { placeExamples, workedExamples } from "./worked-examples.js";

const readme = repoPath("README.md");
const withExamples = placeExamples(readFileSync(readme, "utf8"), workedExamples(loadExampleEvidence()));
writeFileSync(readme, placeComparison(withExamples, comparisonTable(loadComparison())));
