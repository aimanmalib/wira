import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countReceived, measureExchanges, namedShare, readExchangesConfig, totalPaid } from "../src/exchange-payments.js";

const A = `G${"A".repeat(55)}`;
const B = `G${"B".repeat(55)}`;
const C = `G${"C".repeat(55)}`;
const config = {
  directory: "https://directory.test/list", horizon: "https://horizon.test", tags: ["exchange", "memo-required"], without: ["unsafe"],
  payments: 2, activeDays: 7, shared: { address: A, name: "Alpha", pages: 3, source: "https://alpha.test/memo" },
  concurrency: 2, attempts: 2, backoffMs: 5, timeoutMs: 1000,
};
const CLOSED = "2026-12-31T00:00:00Z";
const pay = (to: string, rest: object = {}) => ({ type: "payment", created_at: "2026-12-30T00:00:00Z", to, paging_token: "9", transaction: { memo_type: "none" }, ...rest });
const memo = (to: string, kind = "text", rest: object = {}) => pay(to, { transaction: { memo_type: kind }, ...rest });

function network(payments: Record<string, object[][]>, records: object[], failures = 0, closed: string[] = []) {
  const asked: URL[] = [];
  const waits: number[] = [];
  let failed = 0;
  const request = async (input: string | URL | Request) => {
    const url = new URL(String(input));
    asked.push(url);
    if (failed < failures) return failed++, new Response("", { status: 503 });
    if (url.host === "directory.test") return Response.json({ _embedded: { records } });
    if (url.pathname === "/") return Response.json({ history_latest_ledger: 100 });
    if (url.pathname === "/ledgers/100") return Response.json({ closed_at: CLOSED });
    const address = url.pathname.split("/")[2]!;
    if (closed.includes(address)) return new Response("{}", { status: 404 });
    const page = asked.filter(({ pathname }) => pathname === url.pathname).length - 1;
    return Response.json({ _embedded: { records: payments[address]?.[page] ?? [] } });
  };
  return { asked, waits, options: { fetch: request, wait: async (ms: number) => waits.push(ms), now: () => new Date(CLOSED) } };
}
const entry = (address: string, name: string, tags: string[]) => ({ address, name, tags, paging_token: address });

describe("countReceived", () => {
  it("counts what arrived by memo, muxed id or neither, and leaves out what was sent", () => {
    const counted = countReceived(A, "Alpha", [
      memo(A), memo(A, "id"), pay(A, { to_muxed: "MA" }), pay(A), pay(B, { from: A }),
      { type: "create_account", created_at: CLOSED }, memo(A, "hash", { type: "path_payment_strict_send", created_at: CLOSED }),
    ]);
    expect(counted).toMatchObject({ received: 5, memo: 3, muxed: 1, neither: 1, oldest: "2026-12-30T00:00:00Z", newest: CLOSED });
    expect(namedShare(counted)).toBe(80);
  });

  it("counts a payment once when it has both", () => {
    expect(countReceived(A, "Alpha", [memo(A, "text", { to_muxed: "MA" })])).toMatchObject({ received: 1, memo: 0, muxed: 1, neither: 0 });
  });

  it("counts the payments of a sender that paid for several customers, with or without a number", () => {
    const from = (sender: string, number?: string, rest: object = {}) => pay(A, { from: sender, ...(number && { transaction: { memo_type: "text", memo: number } }), ...rest });
    const counted = countReceived(A, "Alpha", [
      from(B, "1"), from(B, "2"), from(B),
      from(C, "7"), from(C, "7"),
      from("D"), from("E", undefined, { to_muxed: "M1" }), from("E", undefined, { to_muxed: "M2" }),
    ]);
    // Three from B and two from E. C paid twice for one customer, and D named nobody.
    expect(counted.shared_sender).toBe(5);
  });

  it("gives no share for an address that received nothing", () => expect(namedShare(countReceived(A, "Alpha", []))).toBe(0));
});

describe("measureExchanges", () => {
  const records = [
    entry(B, "Beta", ["exchange", "memo-required"]), entry(A, "Alpha", ["exchange", "memo-required"]),
    entry(C, "Gamma", ["exchange", "memo-required", "unsafe"]), entry(`G${"D".repeat(55)}`, "Delta", ["wallet", "memo-required"]),
  ];

  it("reads the addresses with every tag, up to one ledger, and keeps those paid in the last days", async () => {
    const { asked, options } = network({ [A]: [[memo(A), pay(A)]], [B]: [[memo(B, "text", { created_at: "2026-12-23T00:00:00Z" })]] }, records);
    const result = await measureExchanges(config, options);
    expect(result).toMatchObject({ ledger: 100, ledger_closed_at: CLOSED, listed: 2 });
    expect(result.addresses.map(({ name }) => name)).toEqual(["Alpha"]);
    expect(totalPaid(result.addresses)).toEqual({ received: 2, memo: 1, muxed: 0, neither: 1, shared_sender: 0 });
    expect(asked.some(({ pathname }) => pathname.includes(C))).toBe(false);
    for (const url of asked.filter(({ pathname }) => pathname.endsWith("/payments")).slice(0, 2)) {
      expect(url.searchParams.get("cursor")).toBe(String(101n << 32n));
      expect(url.searchParams.get("join")).toBe("transactions");
    }
  });

  it("reads more pages of the shared address, and stops when a page is not full", async () => {
    const one = { ...config, tags: ["exchange"], without: ["exchange"] };
    const { asked, options } = network({ [A]: [[memo(A), memo(A, "text", { paging_token: "8" })], [pay(A, { to_muxed: "MA" })]] }, [entry(A, "Alpha", ["exchange"])]);
    const { shared, addresses } = await measureExchanges(one, options);
    expect(addresses).toEqual([]);
    expect(shared).toMatchObject({ received: 3, memo: 2, muxed: 1, neither: 0, source: "https://alpha.test/memo" });
    expect(asked.filter(({ pathname }) => pathname.endsWith("/payments")).map((url) => url.searchParams.get("cursor"))).toEqual([String(101n << 32n), "8"]);
  });

  it("repeats a saved count for the same addresses at the same ledger, without the directory", async () => {
    const pages = { [A]: [[memo(A)], [memo(A)]] };
    const first = await measureExchanges(config, network(pages, records).options);
    const { asked, options } = network(pages, []);
    expect(await measureExchanges(config, options, first)).toEqual(first);
    expect(asked.some(({ host }) => host === "directory.test")).toBe(false);
  });

  it("takes an address that was closed as one that nobody paid", async () => {
    const { waits, options } = network({ [A]: [[memo(A)], [memo(A)]] }, records, 0, [B]);
    const { listed, addresses } = await measureExchanges(config, options);
    expect([listed, addresses.map(({ name }) => name), waits]).toEqual([2, ["Alpha"], []]);
  });

  it("asks again after a refusal, and gives up instead of counting too few", async () => {
    const { waits, options } = network({ [A]: [[memo(A)], [memo(A)]] }, records, 1);
    expect((await measureExchanges(config, options)).addresses).toHaveLength(1);
    expect(waits).toEqual([5]);
    await expect(measureExchanges(config, network({}, records, 2).options)).rejects.toThrow("HTTP 503");
  });
});

describe("readExchangesConfig", () => {
  it("takes the file of the repository", () => {
    expect(readExchangesConfig(JSON.parse(readFileSync(new URL("../../../wira.config.json", import.meta.url), "utf8"))).tags).toContain("memo-required");
  });

  it.each([
    [{ ...config, payments: 201 }, "payments"], [{ ...config, tags: [] }, "tags"], [{ ...config, activeDays: 0 }, "activeDays"],
    [{ ...config, shared: { ...config.shared, address: "X" } }, "shared.address"], [{ ...config, shared: { ...config.shared, pages: 0 } }, "shared.pages"],
  ])("names the setting that is wrong", (exchanges, name) => expect(() => readExchangesConfig({ exchanges })).toThrow(name));

  it("needs the part to exist", () => expect(() => readExchangesConfig({})).toThrow("missing"));
});
