/**
 * `npm run readme:examples`: writes the measured sections of the README again from `atlas/evidence` and `fixtures/testnet`,
 * and the blocks of `docs/fix.md` from those fixtures and the source of the two sample tokens.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadComparison, loadExampleEvidence } from "./atlas-files.js";
import { comparisonTable, placeComparison } from "./comparison.js";
import { FIX_GUIDE, placeFix } from "./fix-guide.js";
import { repoPath } from "./files.js";
import { placeExamples, workedExamples } from "./worked-examples.js";

const readme = repoPath("README.md");
const withExamples = placeExamples(readFileSync(readme, "utf8"), workedExamples(loadExampleEvidence()));
writeFileSync(readme, placeComparison(withExamples, comparisonTable(loadComparison())));

const guide = repoPath(FIX_GUIDE);
writeFileSync(guide, placeFix(readFileSync(guide, "utf8")));
