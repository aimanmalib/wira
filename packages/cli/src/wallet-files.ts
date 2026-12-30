import { readFileSync } from "node:fs";
import { compareWallet, readWalletConfig, type Atlas, type CustomTags } from "@wira/core";
import { loadAtlas, loadAtlasEvidence } from "./atlas-files.js";
import { repoPath } from "./files.js";
import { loadWalletRun } from "./wallet-run.js";
import { walletReport } from "./wallet-text.js";

export const CUSTOM_TAGS = "atlas/custom-tags.json";

export const loadCustomTags = () => JSON.parse(readFileSync(repoPath(CUSTOM_TAGS), "utf8")) as CustomTags;

/** Everything the texts about the wallet are made of. Reads files of this repository only. */
export function loadWallet(atlas: Atlas = loadAtlas(), measurements = loadAtlasEvidence()) {
  const wallet = readWalletConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")));
  const compared = compareWallet(atlas, measurements, wallet.parameter);
  const tags = loadCustomTags();
  const run = loadWalletRun();
  return { wallet, compared, tags, run, report: walletReport(atlas, compared, wallet, tags, run) };
}
