import { describe, expect, it } from "vitest";
import type { TokenRecord } from "../src/atlas.js";
import type { Verdict } from "../src/classify.js";
import { compareVerdicts, computeTotals, notReached, type AtlasWindow } from "../src/stats.js";

const token = (contract: string, w: Verdict, m: Verdict, transfers: number) =>
  ({ contract, verdict: { w, m }, activity: { transfers, window_ledgers: 1 } }) as TokenRecord;

const window = { custom_transfers: 300, custom_contracts: 7, small_below: 50 } as AtlasWindow;
const skipped = { contract: "NFT", transfers: 2, transfer_params: ["address", "address", "u32"] };

describe("computeTotals", () => {
  const tokens = [
    token("A", "rejects", "rejects_static", 100),
    token("B", "rejects_static", "rejects_static", 50),
    token("C", "tags_id", "rejects", 40),
    token("D", "rejects", "tags_id", 30),
    token("SAC", "tags_id", "tags_id", 1000),
    token("ADDED", "rejects", "rejects", 60),
  ];
  const totals = computeTotals(tokens, { custom: ["A", "B", "C", "D"], sac: ["SAC"], added: ["ADDED"], not_tokens: [], not_deployed: [] }, window);

  it("counts the listed custom tokens only, W and M apart", () => {
    expect(totals).toMatchObject({ custom_tokens: 4, sac_checked: 1 });
    expect(totals.w).toMatchObject({ cannot_be_paid: 3, confirmed_by_simulation: 2, confirmed_by_spec: 1 });
    expect(totals.m).toMatchObject({ cannot_be_paid: 3, confirmed_by_simulation: 1, confirmed_by_spec: 2 });
    expect(totals.w.verdicts).toMatchObject({ rejects: 2, rejects_static: 1, tags_id: 1, drops_id: 0 });
  });

  it("gives the share of all custom transfers, for tokens that refuse both", () => {
    expect(totals.share_of_transfers_rejecting).toBe(50);
  });

  it("counts a token as small below the limit, not at it", () => {
    expect(totals.small_tokens).toBe(2);
  });
});

describe("notReached", () => {
  it("is what moved and was neither measured nor passed over", () => {
    const sample = { custom: ["A", "B", "C", "D"], sac: ["SAC"], added: ["ADDED"], not_tokens: [skipped], not_deployed: [] };
    expect(notReached({ sample, window })).toBe(2);
    expect(notReached({ sample, window: { ...window, custom_contracts: 5 } })).toBe(0);
  });
});

describe("compareVerdicts", () => {
  it.each<[Verdict, Verdict, string]>([
    ["rejects", "rejects", "same"],
    ["rejects", "rejects_static", "consistent"],
    ["accepts_static", "tags_id", "consistent"],
    ["drops_id", "accepts_static", "consistent"],
    ["tags_id", "drops_id", "different"],
    ["rejects_static", "accepts_static", "different"],
    ["rejects", "tags_id", "different"],
    ["unknown", "accepts_static", "different"],
  ])("%s then %s is %s", (saved, now, expected) => {
    expect(compareVerdicts(saved, now)).toBe(expected);
  });
});
