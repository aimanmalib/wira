/** `npm run demand:custom`: counts the ids in the real transfers of the custom tokens, over the ledgers of the atlas. */
import { writeFileSync } from "node:fs";
import { countCustomTags } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { loadConfig, repoPath } from "./files.js";
import { openPool } from "./pool.js";
import { CUSTOM_TAGS } from "./wallet-files.js";
import { customTagsSentence } from "./wallet-text.js";

const config = loadConfig();
const atlas = loadAtlas();
const tags = await countCustomTags(openPool(config, atlas.network, {}), config.discover, atlas);
writeFileSync(repoPath(CUSTOM_TAGS), `${JSON.stringify(tags, null, 1)}\n`);
console.log(customTagsSentence(tags));
