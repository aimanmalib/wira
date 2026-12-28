import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readConfig, type WiraConfig } from "@wira/core";

/** Absolute path of a file in the repository, wherever the command is run from. */
export function repoPath(relative: string): string {
  return fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
}

export function loadConfig(): WiraConfig {
  return readConfig(JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")));
}
