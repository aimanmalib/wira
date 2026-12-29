import type { Atlas, Demand } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { demandHeadline, demandReport } from "../src/demand-text.js";
import { wira } from "./wira.js";

const demand: Demand = {
  schema: 1, network: "mainnet", generated_at: "2026-12-29T09:00:00.000Z", to_ledger: 70000500, rpc_hosts: ["a"],
  assets: [
    { code: "XLM", contract: "A", from_ledger: 70000100, transfers: 5000, tagged: 613, kinds: { string: 600, u64: 10, bytes: 3 } },
    { code: "USDC", contract: "B", from_ledger: 70000200, transfers: 5000, tagged: 429, kinds: { string: 400, u64: 29, bytes: 0 } },
  ],
};
const atlas: Atlas = loadAtlas();
const check = (text: string) => unsupportedClaims(text, atlas, demand);

describe("texts about deposit tags", () => {
  it("name the tag as a memo or a muxed id, with the figures of each asset", () => {
    expect(demandHeadline(demand)).toBe(
      "Before ledger 70000500, 613 of the last 5,000 XLM transfers (12.3%) and 429 of the last 5,000 USDC transfers (8.6%) " +
      "carried a deposit tag (memo or muxed id).",
    );
    expect(demandReport(demand)).toContain("| XLM | 5,000 | 613 | 12.3% | 600 | 10 | 3 | 70000100 |");
  });

  it("agree with the count they are made from", () => {
    expect(check(demandReport(demand))).toEqual([]);
    expect(check("400 of the 429 are text")).toEqual([]);
  });

  it.each(["614 of the last 5,000 XLM transfers", "613 of the last 4,000 transfers", "12.4% of transfers", "before ledger 70000501"])(
    "are refused when a figure is wrong: %s", (text) => expect(check(text)).toHaveLength(1));

  it("are not supported by the atlas alone", () => {
    expect(unsupportedClaims(demandHeadline(demand), atlas)).toHaveLength(5);
  });
});

describe("wira demand", () => {
  it("refuses a ledger that is not a number, and options that --markdown would ignore", () => {
    for (const args of [["--ledger", "latest"], ["--markdown", "--ledger", "5"], ["extra"]]) {
      expect(wira("demand", ...args).status).toBe(2);
    }
  });
});
