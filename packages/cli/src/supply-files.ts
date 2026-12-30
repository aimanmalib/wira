import { readFileSync } from "node:fs";
import { auditSupply, type Atlas, type Supply } from "@wira/core";
import { loadAtlas } from "./atlas-files.js";
import { loadConfig, repoPath } from "./files.js";
import { supplyReport, supplySentence } from "./supply-text.js";

export const SUPPLY_FILE = "atlas/supply.json";

/** The saved supplies, what in them does not fit the atlas, and the texts that they give. */
export function loadSupply(atlas: Atlas = loadAtlas(), supply = JSON.parse(readFileSync(repoPath(SUPPLY_FILE), "utf8")) as Supply) {
  const { quoted } = loadConfig().supply;
  return { supply, problems: auditSupply(supply, atlas), report: supplyReport(supply, atlas), sentence: supplySentence(supply, quoted) };
}
