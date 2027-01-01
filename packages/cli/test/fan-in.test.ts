import type { FanIn } from "@wira/core";
import { describe, expect, it } from "vitest";
import { loadAtlas } from "../src/atlas-files.js";
import { loadExchanges, loadFanIn, savedDemandReport } from "../src/demand.js";
import { fanInHeadline, fanInProblems, fanInReport, noneReceived, openedLimits, openedSentence, wrongOpened, wrongPayers } from "../src/fan-in-text.js";

const fanIn: FanIn = {
  schema: 1, network: "mainnet", generated_at: "2026-12-31T06:00:00.000Z", from_ledger: 69900100, to_ledger: 70000100,
  tokens: 2, transfers: 3000, tagged: 0, calls_read: 4, recipients: 40, min_payers: 10,
  addresses: [
    { address: "CPOOL", payers: 1700, transfers: 1800, tagged: 0, tokens: [{ contract: "T", transfers: 1800 }] },
    { address: "GSHOP", payers: 1200, transfers: 1300, tagged: 0, tokens: [{ contract: "T", transfers: 1300 }] },
  ],
  exchanges: { ledger: 70000100, addresses: 3, received: 0 },
  opened: {
    account: "GSHOP", by: "GFUND", label: "Fund", labels: [{ address: "CPOOL", label: "Fund - Pool" }, { address: "GSHOP", label: null }],
    sample: { seed: "s", of: 1200, payers: ["GA", "GB", "GC"], same: 3 },
  },
};
const opened = fanIn.opened!;
const oneOther: FanIn = { ...fanIn, opened: { ...opened, sample: { ...opened.sample, same: 2 } } };
const silent: FanIn = { ...fanIn, opened: null };
const nameless: FanIn = { ...fanIn, opened: { ...opened, label: null } };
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

describe("texts about who opened the account", () => {
  it("name the owner from the directory when each payer has the same opener", () => {
    expect(openedSentence(fanIn)).toBe(
      "The account that opened it is labelled Fund on StellarExpert, and the same account opened each of the 3 payers I looked at. " +
      "So Fund can tell them apart by account. A business with one approved address sees only the sender.");
    expect(openedLimits(fanIn)).toBe(
      "StellarExpert labels the account that opened the account with the most payers Fund. I looked at 3 of its 1,200 payers, picked with a fixed seed, and the same account opened each of them.");
    expect(fanInReport(fanIn, atlas).replace(/\s+/g, " ")).toContain(
      "The account with 1,200 payers was opened by an account that StellarExpert labels Fund, and the first address in the table is labelled Fund - Pool. " +
      "The same account opened each of the 3 payers I looked at, so Fund can tell its payers apart by account.");
  });

  it("give the number, and conclude nothing, when one payer has another opener", () => {
    expect(openedSentence(oneOther)).toContain("the same account opened 2 of the 3 payers I looked at. A business");
    expect(openedLimits(oneOther)).toContain("the same account opened 2 of them.");
    expect(fanInReport(oneOther, atlas)).toContain("opened 2 of the 3 payers");
    for (const text of [openedSentence(oneOther), fanInReport(oneOther, atlas)]) expect(text).not.toContain("apart by account");
  });

  it.each([["no answer", silent], ["no name", nameless]])("say nothing about an owner with %s", (_, without) => {
    expect(openedSentence(without)).toBeUndefined();
    expect(openedLimits(without)).toBeUndefined();
    expect(fanInReport(without, atlas)).toContain("Who owns the account");
    expect(fanInReport(without, atlas)).not.toContain("Fund");
    expect(wrongOpened("It opened all 3 accounts I looked at.", without)).toHaveLength(1);
  });

  it("are refused when the sample says something else", () => {
    for (const right of ["opened each of the 3 payers I looked at", "opened **all 3**\naccounts I looked at"]) expect(wrongOpened(right, fanIn)).toEqual([]);
    expect(wrongOpened("2 of the 3 payers I looked at", oneOther)).toEqual([]);
    for (const wrong of ["each of the 4 payers I looked at", "all 4 accounts I looked at", "3 of the 4 payers I looked at", "2 of the 3 payers I looked at"]) expect(wrongOpened(wrong, fanIn)).toHaveLength(1);
    expect(wrongOpened("all 3 accounts I looked at", oneOther)).toHaveLength(1);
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

  it("looked at payers of the account in the headline, each once", () => {
    const account = saved.addresses.find(({ address }) => address.startsWith("G"))!;
    expect(saved.opened!.account).toBe(account.address);
    const { of, payers, same } = saved.opened!.sample;
    expect(of).toBeLessThanOrEqual(account.payers);
    expect(new Set(payers).size).toBe(payers.length);
    expect(same).toBeLessThanOrEqual(payers.length);
    expect(saved.opened!.labels.map(({ address }) => address)).toEqual(saved.addresses.map(({ address }) => address));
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
