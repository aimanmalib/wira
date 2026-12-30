import { readFileSync, readdirSync } from "node:fs";
import { isMeasurementFile, type SavedMeasurement } from "@wira/core";
import { describe, expect, it } from "vitest";
import { differences } from "../src/differences.js";
import { replay } from "../src/verify.js";
import { wira } from "./wira.js";

const directory = new URL("../../../fixtures/", import.meta.url);
const jsonIn = (folder: string) => readdirSync(new URL(folder, directory)).filter(isMeasurementFile);
const testnet = jsonIn("testnet/").map((file) => `testnet/${file}`);
const files = [...jsonIn("."), ...testnet];
const load = (file: string) => JSON.parse(readFileSync(new URL(file, directory), "utf8")) as SavedMeasurement;

describe("wira verify --offline", () => {
  it("replays every recorded measurement", () => {
    const { status, stdout } = wira("verify", "--offline");
    expect(status).toBe(0);
    expect(stdout).toContain(`${files.length}/${files.length} recorded measurements replay to the same record`);
    for (const file of testnet) expect(stdout).toMatch(new RegExp(`^same +${load(file).record.symbol} `, "m"));
  });

  it("covers a token that rejects, one that tags the id and one that drops it, all by simulation", () => {
    const verdicts = files.map((file) => load(file).record).filter((r) => r.kind === "custom" && r.basis.w === "simulation");
    expect(new Set(verdicts.map((r) => r.verdict.w))).toEqual(new Set(["rejects", "tags_id", "drops_id"]));
  });

  it("reports a record that no longer follows from its evidence", () => {
    const saved = load(files[0]!);
    expect(replay(saved)).toEqual([]);
    saved.record.ledger += 1;
    expect(replay(saved)).toEqual([expect.stringMatching(/^ledger: saved \d+, replayed \d+$/)]);
  });

  it("notices a field that is only on one side", () => {
    expect(differences({ a: 1 }, { b: 2 })).toHaveLength(2);
  });
});
