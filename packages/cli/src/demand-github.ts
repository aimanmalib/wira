/** `npm run demand:github`: counts the public repositories whose README names a muxed address, and saves the result. */
import { readFileSync, writeFileSync } from "node:fs";
import { measureMentions, readMentionsConfig } from "@wira/core";
import { MENTIONS, savedDemandReport } from "./demand.js";
import { mentionsHeadline } from "./demand-text.js";
import { repoPath } from "./files.js";

const mentions = await measureMentions(readMentionsConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8"))));
writeFileSync(repoPath(MENTIONS), `${JSON.stringify(mentions, null, 1)}\n`);
writeFileSync(repoPath("docs/demand.md"), `${savedDemandReport()}\n`);
console.log(mentionsHeadline(mentions));
for (const { url } of mentions.searches) console.log(url);
