/**
 * Asks the custom tokens of the atlas for their supply. The atlas itself does not change.
 *
 *   npm run supply            reads mainnet, writes atlas/supply.json and docs/supply.md
 *   npm run supply -- --text  writes docs/supply.md again from the saved file
 */
import { writeFileSync } from "node:fs";
import { auditSupply, readSupply } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { loadConfig, repoPath } from "./files.js";
import { openPool } from "./pool.js";
import { loadSupply, SUPPLY_FILE } from "./supply-files.js";
import { SUPPLY_GUIDE } from "./supply-text.js";

const atlas = loadAtlas();
if (!process.argv.includes("--text")) {
  const config = loadConfig();
  const read = await readSupply(openPool(config, atlas.network, {}), config, atlas);
  const problems = auditSupply(read, atlas);
  // The saved file stays as it is when the new readings do not fit the atlas.
  if (problems.length > 0) throw new Error(problems.join("\n"));
  writeFileSync(repoPath(SUPPLY_FILE), `${JSON.stringify(read, null, 1)}\n`);
}
const { report, sentence } = loadSupply(atlas);
writeFileSync(repoPath(SUPPLY_GUIDE), `${report}\n`);
console.log(sentence);
