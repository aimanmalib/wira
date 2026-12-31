import { readFileSync } from "node:fs";
import type { Atlas } from "@wira/core";
import { describe, expect, it } from "vitest";
import { outcome, summary, type Outcome, type Step } from "../src/judge-report.js";

const offline: Step = { name: "replay", run: [] };
const live: Step = { name: "mainnet", run: [], live: true };
const result = (step: Step, outcome: Outcome) => ({ step, outcome, seconds: 1 });

describe("outcome", () => {
  it.each([
    [live, 0, "passed"],
    [live, 1, "failed"],
    [live, 2, "failed"],
    [live, 3, "skipped"],
    [live, null, "skipped"],
    [offline, 0, "passed"],
    [offline, 1, "failed"],
    [offline, 3, "failed"],
    [offline, null, "failed"],
  ] as const)("%j with exit code %s: %s", (step, status, expected) => {
    expect(outcome(step, status)).toBe(expected);
  });
});

describe("summary", () => {
  it("passes when every step passed", () => {
    const { text, ok } = summary([result(offline, "passed"), result(live, "passed")]);
    expect(ok).toBe(true);
    expect(text.split("\n").at(-1)).toBe("PASS 2/2");
    expect(text).not.toContain("SKIPPED");
  });

  it("does not count a skipped live step as passed, and says so", () => {
    const { text, ok } = summary([result(offline, "passed"), result(live, "skipped")]);
    expect(ok).toBe(true);
    expect(text).toContain("LIVE SKIPPED (no Stellar endpoint answered in time; every offline step passed)");
    expect(text.split("\n").at(-1)).toBe("PASS 1/1");
  });

  it("fails when any step failed or none ran", () => {
    const failed = summary([result(offline, "failed"), result(live, "skipped")]);
    expect(failed.ok).toBe(false);
    expect(failed.text).not.toContain("every offline step passed");
    expect(failed.text.split("\n").at(-1)).toBe("FAIL 0/1");
    expect(summary([result(offline, "passed"), result(live, "failed")]).ok).toBe(false);
    expect(summary([result(live, "skipped")]).ok).toBe(false);
  });
});

it("the live step measures tokens that are in the atlas", () => {
  const read = (file: string) => JSON.parse(readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8"));
  const { judge } = read("wira.config.json") as { judge: { tokens: string[] } };
  const contracts = (read("atlas/mainnet.json") as Atlas).tokens.map(({ contract }) => contract);
  expect(judge.tokens.length).toBeGreaterThan(0);
  expect(contracts).toEqual(expect.arrayContaining(judge.tokens));
});
