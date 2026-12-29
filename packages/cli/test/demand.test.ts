import type { Atlas, Demand, Mentions } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { demandHeadline, demandReport, mentionsHeadline } from "../src/demand-text.js";
import { wira } from "./wira.js";

const demand: Demand = {
  schema: 1, network: "mainnet", generated_at: "2026-12-29T09:00:00.000Z", to_ledger: 70000500, rpc_hosts: ["a"],
  assets: [
    { code: "XLM", contract: "A", from_ledger: 70000100, transfers: 5000, tagged: 613, kinds: { string: 600, u64: 10, bytes: 3 } },
    { code: "USDC", contract: "B", from_ledger: 70000200, transfers: 5000, tagged: 429, kinds: { string: 400, u64: 29, bytes: 0 } },
  ],
};
const mentions: Mentions = {
  schema: 1, generated_at: "2026-12-29T09:00:00.000Z", since: "2026-12-14", with: "stellar",
  searches: [
    { term: "muxed", query: '"muxed" stellar', url: "https://github.com/search?q=1", total_count: 1234 },
    { term: "W address", query: '"W address" stellar', url: "https://github.com/search?q=2", total_count: 87 },
  ],
};
const atlas: Atlas = loadAtlas();
const check = (text: string) => unsupportedClaims(text, atlas, demand, mentions);

describe("texts about deposit tags", () => {
  it("name the tag as a memo or a muxed id, with the figures of each asset", () => {
    expect(demandHeadline(demand)).toBe(
      "Before ledger 70000500, 613 of the last 5,000 XLM transfers (12.3%) and 429 of the last 5,000 USDC transfers (8.6%) " +
      "carried a deposit tag (memo or muxed id).",
    );
    expect(demandReport(demand, mentions)).toContain("| XLM | 5,000 | 613 | 12.3% | 600 | 10 | 3 | 70000100 |");
  });

  it("agree with the count they are made from", () => {
    expect(check(demandReport(demand, mentions))).toEqual([]);
    expect(check("400 of the 429 are text")).toEqual([]);
  });

  it.each(["614 of the last 5,000 XLM transfers", "613 of the last 4,000 transfers", "12.4% of transfers", "before ledger 70000501"])(
    "are refused when a figure is wrong: %s", (text) => expect(check(text)).toHaveLength(1));

  it("are not supported by the atlas alone", () => {
    expect(unsupportedClaims(demandHeadline(demand), atlas)).toHaveLength(5);
  });
});

describe("texts about the GitHub searches", () => {
  it("give the day, the words searched for and the counts", () => {
    expect(mentionsHeadline(mentions)).toBe(
      'On 2026-12-29, GitHub searches found 1,234 public repositories created since 2026-12-14 with "muxed" and "stellar" in ' +
      'the README, and 87 public repositories with "W address" and "stellar" in the README.',
    );
    expect(demandReport(demand, mentions)).toContain('| [`"W address" stellar`](https://github.com/search?q=2) | 87 |');
  });

  it("agree with the saved counts", () => expect(check(mentionsHeadline(mentions))).toEqual([]));

  it.each(["1,235 public repositories", "88 repositories", "twelve new public repos"])(
    "are refused when a count is wrong: %s", (text) => expect(check(text)).toHaveLength(1));

  it("are not supported without the saved counts", () => {
    expect(unsupportedClaims(mentionsHeadline(mentions), atlas, demand)).toHaveLength(2);
  });
});

describe("wira demand", () => {
  it("refuses a ledger that is not a number, and options that --markdown would ignore", () => {
    for (const args of [["--ledger", "latest"], ["--markdown", "--ledger", "5"], ["extra"]]) {
      expect(wira("demand", ...args).status).toBe(2);
    }
  });
});
