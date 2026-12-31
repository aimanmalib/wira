import type { FanIn } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { loadExchanges, loadFanIn, savedDemandReport } from "../src/demand.js";
import { fanInHeadline, fanInProblems, fanInReport, noneReceived, wrongPayers } from "../src/fan-in-text.js";

const fanIn: FanIn = {
  schema: 1, network: "mainnet", generated_at: "2026-12-31T06:00:00.000Z", from_ledger: 69900100, to_ledger: 70000100,
  tokens: 2, transfers: 3000, tagged: 0, calls_read: 4, recipients: 40, min_payers: 10,
  addresses: [
    { address: "CPOOL", payers: 1700, transfers: 1800, tagged: 0, tokens: [{ contract: "T", transfers: 1800 }] },
    { address: "GSHOP", payers: 1200, transfers: 1300, tagged: 0, tokens: [{ contract: "T", transfers: 1300 }] },
  ],
  exchanges: { ledger: 70000100, addresses: 3, received: 0 },
};
const atlas = { tokens: [{ contract: "T", symbol: "TKN" }] } as Parameters<typeof fanInReport>[1];

describe("texts about payers that share an address", () => {
  it("name the account with the most payers, and not a contract with more", () => {
    expect(fanInHeadline(fanIn)).toBe(
      "In the 100,000 ledgers before ledger 70000100, 1,200 different payers sent custom tokens to one account, in 1,300 payments. " +
      "None of those payments carried a customer id.");
    expect(fanInHeadline({ ...fanIn, addresses: [fanIn.addresses[0]!] })).toContain("no account received the 2 tokens from 10 or more different payers");
  });

  it("say so when some payments did carry an id", () => {
    expect(fanInHeadline({ ...fanIn, addresses: [{ ...fanIn.addresses[1]!, tagged: 5 }] })).toContain("5 of those payments carried a customer id.");
  });

  it("say how many exchange addresses received one of the tokens", () => {
    expect(noneReceived(fanIn)).toBe("In 100,000 ledgers none of the exchange addresses I read received one of the 2 tokens.");
    expect(noneReceived({ ...fanIn, exchanges: { ...fanIn.exchanges, received: 4 } })).toContain("ledgers 4 of the exchange addresses I read received one of the 2");
  });

  it("list every address with its tokens by symbol", () => {
    const report = fanInReport(fanIn, atlas);
    expect(report).toContain("| `CPOOL` | 1,700 | 1,800 | 0 | TKN 1,800 |");
    expect(report).toContain("| `GSHOP` | 1,200 | 1,300 | 0 | TKN 1,300 |");
    expect(wrongPayers(report, fanIn)).toEqual([]);
  });

  it("are refused when the number of payers is wrong", () => {
    expect(wrongPayers("**1,201** different\npayers", fanIn)).toEqual(['"1,201 different payers" is not a count in atlas/fan-in.json']);
  });
});

describe("the saved count", () => {
  const saved = loadFanIn();

  it("belongs to the saved atlas and exchange addresses", () => {
    const [atlasNow, exchanges] = [loadAtlas(), loadExchanges()];
    expect(fanInProblems(saved, atlasNow, exchanges)).toEqual([]);
    expect(fanInProblems({ ...saved, tokens: saved.tokens - 1 }, atlasNow, exchanges)).toHaveLength(1);
    expect(fanInProblems({ ...saved, exchanges: { ...saved.exchanges, ledger: 1 } }, atlasNow, exchanges)).toHaveLength(1);
  });

  it("adds up, and is in docs/demand.md", () => {
    for (const { payers, transfers, tokens } of saved.addresses) {
      expect(payers).toBeGreaterThanOrEqual(saved.min_payers);
      expect(tokens.reduce((sum, token) => sum + token.transfers, 0)).toBe(transfers);
      expect(transfers).toBeGreaterThanOrEqual(payers);
    }
    expect(savedDemandReport()).toContain(fanInHeadline(saved));
  });
});
