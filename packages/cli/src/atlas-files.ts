import { readFileSync, readdirSync } from "node:fs";
import {
  ATLAS_SCHEMA,
  computeTotals,
  recordFromEvidence,
  toPlain,
  type Atlas,
  type Json,
  type SavedMeasurement,
} from "@wira/core";
import { differences } from "./differences.js";
import { repoPath } from "./files.js";

export const ATLAS_FILE = "mainnet.json";
export const EVIDENCE_DIRECTORY = "evidence";

/** `atlas/seeds.json`: contracts to measure besides the ones found, each with the reason. */
export interface Seeds {
  add: { contract: string; reason: string }[];
}

export function loadAtlas(directory = repoPath("atlas")): Atlas {
  const atlas = JSON.parse(readFileSync(`${directory}/${ATLAS_FILE}`, "utf8")) as Atlas;
  if (atlas.schema !== ATLAS_SCHEMA) throw new Error(`Atlas schema ${String(atlas.schema)} is not supported`);
  return atlas;
}

/** An earlier atlas, kept because a published text states its figures. It may have an older schema. */
export function loadSnapshot(path: string): Atlas {
  return JSON.parse(readFileSync(path, "utf8")) as Atlas;
}

export function loadAtlasEvidence(directory = repoPath("atlas")): SavedMeasurement[] {
  const evidence = `${directory}/${EVIDENCE_DIRECTORY}`;
  return readdirSync(evidence).filter((file) => file.endsWith(".json")).sort()
    .map((file) => JSON.parse(readFileSync(`${evidence}/${file}`, "utf8")) as SavedMeasurement);
}

/** The saved evidence of the tokens that `npm run judge` measures, in that order. The README explains the same ones. */
export function loadExampleEvidence(): SavedMeasurement[] {
  const { judge } = JSON.parse(readFileSync(repoPath("wira.config.json"), "utf8")) as { judge: { tokens: string[] } };
  const path = (contract: string) => repoPath(`atlas/${EVIDENCE_DIRECTORY}/${contract}.json`);
  return judge.tokens.map((contract) => JSON.parse(readFileSync(path(contract), "utf8")) as SavedMeasurement);
}

/** The two sample tokens on testnet, before and after the change, as `npm run compare:testnet -- --record` saved them. */
export function loadComparison(): { before: SavedMeasurement; after: SavedMeasurement } {
  const load = (part: string) => JSON.parse(readFileSync(repoPath(`fixtures/testnet/${part}.json`), "utf8")) as SavedMeasurement;
  return { before: load("sample_token"), after: load("sample_muxed_token") };
}

/** What in the atlas does not follow from its evidence; empty when everything does. */
export function auditAtlas(atlas: Atlas, measurements: SavedMeasurement[]): string[] {
  const problems: string[] = [];
  const byContract = new Map(measurements.map((saved) => [saved.evidence.contract, saved.evidence]));
  if (measurements.length !== atlas.tokens.length) {
    problems.push(`${atlas.tokens.length} tokens, ${measurements.length} evidence files`);
  }
  for (const token of atlas.tokens) {
    const evidence = byContract.get(token.contract);
    if (!evidence) {
      problems.push(`${token.contract}: no evidence file`);
      continue;
    }
    // The label and the activity come from other sources than the simulations.
    const derived = { ...recordFromEvidence(evidence), label: token.label, activity: token.activity };
    problems.push(...differences(toPlain(token), toPlain(derived)).map((line) => `${token.contract}: ${line}`));
  }
  const totals: Json = toPlain(computeTotals(atlas.tokens, atlas.sample, atlas.window));
  problems.push(...differences(toPlain(atlas.totals), totals).map((line) => `totals: ${line}`));
  return problems;
}
