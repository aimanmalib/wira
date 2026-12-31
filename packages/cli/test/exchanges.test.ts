import type { ExchangePayments, FanIn } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { unsupportedClaims } from "../src/claims.js";
import { loadExchanges, savedDemandReport } from "../src/demand.js";
import { customContrast, exchangesFacts, exchangesHeadline, exchangesReport, exchangesTable, sendersHeadline, sharedHeadline } from "../src/exchanges-text.js";

const times = { oldest: "2026-12-30T00:00:00Z", newest: "2026-12-30T10:00:00Z" };
const exchanges: ExchangePayments = {
  schema: 1, generated_at: "2026-12-31T06:00:00.000Z", ledger: 70000100, ledger_closed_at: "2026-12-31T05:59:00Z",
  directory: "https://directory.test", tags: ["exchange", "memo-required"], listed: 9, active_days: 7,
  addresses: [
    { address: "A", name: "Beta", received: 1500, memo: 1400, muxed: 60, neither: 40, shared_sender: 700, ...times },
    { address: "B", name: "Alpha", received: 300, memo: 290, muxed: 0, neither: 10, shared_sender: 0, ...times },
    { address: "C", name: "Beta", received: 200, memo: 200, muxed: 0, neither: 0, shared_sender: 100, ...times },
  ],
  shared: { address: "A", name: "Beta", received: 1100, memo: 1000, muxed: 89, neither: 11, shared_sender: 300, ...times, source: "https://beta.test/memo" },
};
const atlas = loadAtlas();
const { pairs, shares, ledgers } = exchangesFacts(exchanges);
const check = (text: string) => unsupportedClaims(text, atlas, undefined, undefined, ledgers, pairs, shares);
const tags = { transfers: 36650, tagged: 0 };
const fanIn = { from_ledger: 69900100, to_ledger: 70000100, tokens: 35, exchanges: { ledger: 70000100, addresses: 3, received: 0 } } as FanIn;

describe("texts about payments into exchange addresses", () => {
  it("give the day, the ledger and the counts, and call the tag a memo or a muxed id", () => {
    expect(exchangesHeadline(exchanges)).toBe(
      "On 2026-12-31, before ledger 70000100, 3 exchange addresses that ask for a memo had been paid in the last 7 days. " +
      "1,950 of the 2,000 latest payments into them (97.5%) carried a memo or a muxed id.",
    );
    expect(sharedHeadline(exchanges)).toContain("1,089 of the 1,100 latest payments into that address (99%) carried");
    expect(sharedHeadline(exchanges)).toContain("[says](https://beta.test/memo)");
  });

  it("say why the sender is not enough", () => {
    expect(sendersHeadline(exchanges)).toBe(
      "800 of the 2,000 came from an address that paid for two or more memos or ids at the same exchange address, so the sender does not say who the customer is.",
    );
  });

  it("add up the addresses under one name", () => {
    expect(exchangesTable(exchanges).split("\n").slice(2)).toEqual([
      "| Alpha | 1 | 300 | 290 | 0 | 10 |", "| Beta | 2 | 1,700 | 1,600 | 60 | 40 |", "| **All** | 3 | 2,000 | 1,890 | 60 | 50 |"]);
  });

  it("say what the custom tokens carried", () => {
    expect(customContrast(tags, 35)).toBe("Of the 36,650 transfers of the 35 custom tokens in the atlas, none carried one.");
    expect(customContrast({ transfers: 36650, tagged: 2 }, 35)).toContain("2 carried one");
  });

  it("say next to the share that none of these addresses received a custom token", () => {
    const sentence = "In 100,000 ledgers none of the exchange addresses I read received one of the 35 tokens.";
    expect(exchangesReport(exchanges, { ...tags } as never, fanIn)).toContain(`${sharedHeadline(exchanges)}\n\n${sentence}`);
  });

  it("agree with the count they are made from", () => {
    expect(check(exchangesReport(exchanges, { ...tags } as never, fanIn))).toEqual([]);
  });

  it.each(["1,951 of the 2,000 latest payments", "97.4% of the payments", "before ledger 70000101", "1,089 of the 1,101"])(
    "are refused when a figure is wrong: %s", (text) => expect(check(text)).toHaveLength(1));
});

describe("the saved count", () => {
  it("is of addresses paid in the days it names, and fits docs/demand.md", () => {
    const saved = loadExchanges();
    expect(saved.addresses.length).toBeGreaterThan(0);
    expect(saved.addresses.length).toBeLessThanOrEqual(saved.listed);
    for (const { received, memo, muxed, neither, shared_sender, newest } of [...saved.addresses, saved.shared]) {
      expect(memo + muxed + neither).toBe(received);
      expect(shared_sender).toBeLessThanOrEqual(received);
      expect(Date.parse(saved.ledger_closed_at) - Date.parse(newest)).toBeLessThan(saved.active_days * 86_400_000);
    }
    expect(savedDemandReport()).toContain(exchangesHeadline(saved));
  });
});
