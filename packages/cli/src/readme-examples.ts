/** `npm run readme:examples`: writes the worked examples of the README again from `atlas/evidence`. */
import { readFileSync, writeFileSync } from "node:fs";
import { loadExampleEvidence } from "./atlas-files.js";
import { repoPath } from "./files.js";
import { placeExamples, workedExamples } from "./worked-examples.js";

const readme = repoPath("README.md");
writeFileSync(readme, placeExamples(readFileSync(readme, "utf8"), workedExamples(loadExampleEvidence())));
