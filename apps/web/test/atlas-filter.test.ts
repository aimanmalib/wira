import type { TokenRecord } from "@wira/core";
import { describe, expect, it } from "vitest";
import { atlas, rows } from "../lib/atlas";
import { choose, entryOf, EVERYTHING, firstRows, resultCounts, type Choice } from "../lib/atlas-filter";

const record = (contract: string, edit: Partial<TokenRecord>) =>
  ({ contract, symbol: contract, name: null, label: null, activity: null, verdict: { w: "rejects", m: "rejects" }, ...edit }) as TokenRecord;
const moved = (transfers: number) => ({ transfers, window_ledgers: 100 });

const entries = [
  record("CAAA", { symbol: "Beta", activity: moved(10), label: { project: "Solid Labs", url: "", source: "" } }),
  record("CBBB", { symbol: "alpha", activity: moved(500), verdict: { w: "tags_id", m: "tags_id" } }),
  record("CCCC", { symbol: "gamma", name: "Third Coin", activity: moved(9), verdict: { w: "drops_id", m: "rejects_static" } }),
  record("CDXYZDDD", { symbol: "delta", activity: moved(10), verdict: { w: "accepts_static", m: "accepts_static" } }),
].map(entryOf);
const shown = (choice: Partial<Choice>) => choose(entries, { ...EVERYTHING, ...choice }).map(({ contract }) => contract);

describe("the choice of tokens", () => {
  it("shows every token at first: those with a public label, then the others, each by transfers", () => {
    const all = rows(atlas, atlas.sample.custom).map(entryOf);
    const first = choose(all, EVERYTHING);
    expect(first).toEqual([...all.filter(({ labelled }) => labelled), ...all.filter(({ labelled }) => !labelled)]);
    expect(first.map(({ contract }) => contract).sort()).toEqual([...atlas.sample.custom].sort());
    expect(shown({})).toEqual(["CAAA", "CBBB", "CDXYZDDD", "CCCC"]);
  });

  it.each([
    ["the code, in any case", "ALPHA", ["CBBB"]],
    ["the name", "third", ["CCCC"]],
    ["the project", " solid ", ["CAAA"]],
    ["the start of the contract", "cdx", ["CDXYZDDD"]],
    ["the end of the contract", "ddd", ["CDXYZDDD"]],
    ["not the middle of the contract", "xyz", []],
    ["nothing it knows", "zzz", []],
  ])("searches %s", (_, query, found) => expect(shown({ query })).toEqual(found));

  it("filters by result, and by both results when W and M differ", () => {
    expect(shown({ result: "tags" })).toEqual(["CBBB"]);
    expect(shown({ result: "refuses" })).toEqual(["CAAA", "CCCC"]);
    expect(shown({ result: "drops" })).toEqual(["CCCC"]);
    expect(shown({ result: "other" })).toEqual(["CDXYZDDD"]);
  });

  it("orders by transfers or by name, and keeps equal ones in place", () => {
    expect(shown({ order: "most" })).toEqual(["CBBB", "CAAA", "CDXYZDDD", "CCCC"]);
    expect(shown({ order: "fewest" })).toEqual(["CCCC", "CAAA", "CDXYZDDD", "CBBB"]);
    expect(shown({ order: "name" })).toEqual(["CBBB", "CAAA", "CDXYZDDD", "CCCC"]);
  });

  it("leaves out tokens below the limit and keeps the ones on it", () => {
    expect(shown({ atLeast: 10 })).toEqual(["CAAA", "CBBB", "CDXYZDDD"]);
  });

  it("starts a phone with the labelled and the busiest tokens, and hides nothing that was asked for", () => {
    const first = (choice: Partial<Choice>, busiest: number) => {
      const now = { ...EVERYTHING, ...choice };
      return [...firstRows(choose(entries, now), now, busiest)];
    };
    expect(first({}, 0)).toEqual(["CAAA"]);
    expect(first({}, 1)).toEqual(["CAAA", "CBBB"]);
    expect(first({ order: "fewest" }, 1)).toEqual(["CCCC", "CAAA"]);
    expect(first({ query: "a" }, 0)).toEqual(shown({ query: "a" }));
    expect(first({ result: "other" }, 0)).toEqual(["CDXYZDDD"]);
    expect(first({ atLeast: 10 }, 0)).toEqual(["CAAA", "CBBB", "CDXYZDDD"]);
  });

  it("counts the results that exist", () => {
    expect(resultCounts(entries)).toEqual([
      { result: "tags", count: 1 },
      { result: "refuses", count: 2 },
      { result: "drops", count: 1 },
      { result: "other", count: 1 },
    ]);
    expect(resultCounts(entries.slice(0, 1))).toEqual([{ result: "refuses", count: 1 }]);
  });
});
