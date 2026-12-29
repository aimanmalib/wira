import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TokenRecord } from "../src/atlas.js";
import { groupBuilds, summarizeBuilds } from "../src/builds.js";
import type { Verdict } from "../src/classify.js";
import type { Atlas } from "../src/stats.js";

const token = (contract: string, wasm_hash: string | null, verdict: Verdict, transfers: number, project?: string) => ({
  contract, wasm_hash, symbol: contract.toLowerCase(), verdict: { w: verdict, m: verdict },
  activity: { transfers, window_ledgers: 1 }, label: project ? { project, url: "", source: "" } : null,
}) as TokenRecord;

function source(tokens: TokenRecord[], custom_transfers = 1000) {
  const custom = tokens.filter(({ contract }) => contract !== "SAC").map(({ contract }) => contract);
  return { tokens, sample: { custom }, window: { custom_transfers } } as unknown as Atlas;
}

const atlas = source([
  token("A", "one", "rejects", 300),
  token("B", "two", "rejects", 400, "Maker"),
  token("C", "one", "rejects", 250, "Issuer"),
  token("D", "three", "drops_id", 20),
  token("E", "three", "drops_id", 25),
  token("F", "four", "drops_id", 5),
  token("SAC", "one", "tags_id", 9000),
]);

describe("groupBuilds", () => {
  it("puts tokens with one hash together, the busiest build and token first, without asset contracts", () => {
    expect(groupBuilds(atlas).map(({ wasm_hash, tokens, transfers, share_of_transfers }) =>
      [wasm_hash, tokens.map(({ contract }) => contract).join(""), transfers, share_of_transfers])).toEqual([
      ["one", "AC", 550, 55], ["two", "B", 400, 40], ["three", "ED", 45, 4.5], ["four", "F", 5, 0.5],
    ]);
  });

  it("names a project only from a label and counts the tokens without one", () => {
    expect(groupBuilds(atlas).map(({ projects, unlabelled }) => [projects, unlabelled])).toEqual([
      [["Issuer"], 1], [["Maker"], 0], [[], 2], [[], 1],
    ]);
  });

  it("does not group tokens whose hash is unknown", () => {
    expect(groupBuilds(source([token("A", null, "unknown", 1), token("B", null, "unknown", 1)]))).toHaveLength(2);
  });

  it("shows each result when the same code gave different ones", () => {
    const [mixed] = groupBuilds(source([token("A", "one", "rejects", 2), token("B", "one", "tags_id", 1)]));
    expect(mixed).toMatchObject({ conflict: true, verdicts: [{ w: "rejects", m: "rejects" }, { w: "tags_id", m: "tags_id" }] });
  });

  it("does not call a spec-only result beside a simulated one a conflict", () => {
    const [mixed] = groupBuilds(source([token("A", "one", "rejects", 2), token("B", "one", "rejects_static", 1)]));
    expect(mixed).toMatchObject({ conflict: false, verdicts: [{ w: "rejects" }, { w: "rejects_static" }] });
  });
});

describe("summarizeBuilds", () => {
  it("adds up the busiest builds and finds the most common build that drops the id", () => {
    expect(summarizeBuilds(atlas, 2)).toMatchObject({ busiest_share: 95, busiest_refusing: 2, drops: { tokens: 3, same_build: 2 } });
    expect(summarizeBuilds(atlas, 3)).toMatchObject({ busiest_share: 99.5, busiest_refusing: 2 });
  });

  it("counts a build as refusing only when each of its tokens refuses", () => {
    const mixed = source([token("A", "one", "rejects", 2), token("B", "one", "tags_id", 1)]);
    expect(summarizeBuilds(mixed, 1).busiest_refusing).toBe(0);
  });
});

describe("the published atlas", () => {
  const published = JSON.parse(readFileSync(new URL("../../../atlas/mainnet.json", import.meta.url), "utf8")) as Atlas;

  it("has each custom token in exactly one build", () => {
    const listed = groupBuilds(published).flatMap(({ tokens }) => tokens.map(({ contract }) => contract));
    expect(listed.sort()).toEqual([...published.sample.custom].sort());
  });

  // A failure is a finding, not a mistake in the scan: the texts and the site then show both verdicts.
  it("gives one verdict to tokens that run the same code", () => {
    expect(groupBuilds(published).filter(({ conflict }) => conflict)).toEqual([]);
  });
});
