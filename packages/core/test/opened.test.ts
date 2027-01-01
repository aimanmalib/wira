import { describe, expect, it } from "vitest";
import { pickPayers, readOpened, type OpenedConfig } from "../src/opened.js";

const config: OpenedConfig = {
  horizon: "https://horizon", directory: "https://names", sample: 3, seed: "s", concurrency: 2, attempts: 2, backoffMs: 1, timeoutMs: 100,
};
const NAMES: Record<string, string> = { GFUND: "Fund", CPOOL: "Fund - Pool" };
const sponsored = (account: string, funder: string) => [
  { type: "begin_sponsoring_future_reserves" }, { type: "create_account", account, funder }, { type: "end_sponsoring_future_reserves" },
];

function read({ openers = {} as Record<string, string>, payers = ["GA", "GB", "GC"], names = NAMES, down = "", operations = sponsored } = {}) {
  const state = { active: 0, most: 0 };
  const fake = async (input: unknown) => {
    const url = String(input);
    state.most = Math.max(state.most, ++state.active);
    await new Promise((done) => setTimeout(done, 1));
    state.active--;
    if (down && url.startsWith(down)) return new Response("", { status: 503 });
    const address = url.startsWith(config.directory) ? url.split("/").at(-1)! : /accounts\/(\w+)\//.exec(url)![1]!;
    if (url.startsWith(config.horizon)) return Response.json({ _embedded: { records: operations(address, openers[address] ?? "GFUND") } });
    return names[address] ? Response.json({ name: names[address] }) : new Response("{}", { status: 404 });
  };
  const opened = readOpened(config, "GSHOP", payers, ["CPOOL", "GSHOP"], { fetch: fake as typeof fetch, wait: async () => {} });
  return { opened, state };
}

describe("readOpened", () => {
  it("finds who opened a sponsored account, its name, and that each payer has the same opener", async () => {
    const { opened, state } = read();
    expect(await opened).toEqual({
      account: "GSHOP", by: "GFUND", label: "Fund",
      labels: [{ address: "CPOOL", label: "Fund - Pool" }, { address: "GSHOP", label: null }],
      sample: { seed: "s", of: 3, payers: pickPayers(["GA", "GB", "GC"], 3, "s"), same: 3 },
    });
    expect(state.most).toBe(2);
  });

  it("counts a payer that somebody else opened apart", async () => {
    expect((await read({ openers: { GB: "GOTHER" } }).opened).sample.same).toBe(2);
  });

  it("does not take an operation that opened another account", async () => {
    await expect(read({ operations: (_, funder) => [{ type: "create_account", account: "GELSE", funder }] }).opened).rejects.toThrow("none of its first operations");
  });

  it("does not take another operation of the same account", async () => {
    await expect(read({ operations: (account, funder) => [{ type: "payment", account, funder }] }).opened).rejects.toThrow("none of its first operations");
  });

  it("leaves contracts out of the sample", async () => {
    expect((await read({ payers: ["GA", "CPOOL"] }).opened).sample).toMatchObject({ of: 1, payers: ["GA"], same: 1 });
  });

  it("has no name for an opener that the directory does not list", async () => {
    expect((await read({ names: {} }).opened).label).toBeNull();
  });

  it.each([config.horizon, config.directory])("fails when %s does not answer", async (down) => {
    await expect(read({ down }).opened).rejects.toThrow("HTTP 503");
  });
});

describe("pickPayers", () => {
  const payers = Array.from({ length: 50 }, (_, index) => `G${index}`);

  it("picks the same payers whatever their order, and others for another seed", () => {
    const picked = pickPayers(payers, 5, "s");
    expect(new Set(picked).size).toBe(5);
    expect(pickPayers([...payers].reverse(), 5, "s")).toEqual(picked);
    expect(pickPayers(payers, 5, "t")).not.toEqual(picked);
  });
});
