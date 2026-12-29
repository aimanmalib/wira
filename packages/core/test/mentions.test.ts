import { describe, expect, it, vi } from "vitest";
import { measureMentions, readMentionsConfig } from "../src/mentions.js";

const settings = {
  api: "https://api.test/search", web: "https://web.test/search", since: "2026-12-14", terms: ["muxed", "W address"], with: "stellar",
  attempts: 2, pauseMs: 7, resetMs: 5000, timeoutMs: 1000,
};
const count = (total_count: number, incomplete_results = false) => () => Response.json({ total_count, incomplete_results });
const refused = (headers = {}) => () => new Response("", { status: 403, headers });

function measure(...answers: (() => Response)[]) {
  const asked: URL[] = [];
  const waits: number[] = [];
  const result = measureMentions(settings, {
    fetch: async (url) => (asked.push(new URL(String(url))), answers[asked.length - 1]!()),
    wait: async (ms) => waits.push(ms),
  });
  return { asked, waits, result };
}

describe("measureMentions", () => {
  it("saves each search with its count and a link that repeats it", async () => {
    const { asked, waits, result } = measure(count(12), count(5));
    const { searches, since } = await result;
    expect(since).toBe("2026-12-14");
    expect(searches.map(({ term, total_count }) => [term, total_count])).toEqual([["muxed", 12], ["W address", 5]]);
    expect(asked.map((url) => url.searchParams.get("q"))).toEqual([
      '"muxed" stellar in:readme created:>=2026-12-14', '"W address" stellar in:readme created:>=2026-12-14']);
    for (const [i, { url }] of searches.entries()) expect(new URL(url).searchParams.get("q")).toBe(asked[i]!.searchParams.get("q"));
    expect(waits).toEqual([7]);
  });

  it("does not take a count that GitHub calls incomplete", async () => {
    const { result } = measure(count(3, true), count(12), count(5));
    expect((await result).searches[0]!.total_count).toBe(12);
    await expect(measure(count(3, true), count(4, true)).result).rejects.toThrow("incomplete");
  });

  it("stops after the attempts allowed, and names the refusal", async () => {
    const { asked, result } = measure(refused(), refused(), count(1));
    await expect(result).rejects.toThrow("HTTP 403");
    expect(asked).toHaveLength(2);
  });

  it("waits until GitHub allows more searches, up to a limit", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    try {
      for (const [reset, waited] of [[1002, 3000], [9000, 5000]] as const) {
        const { waits, result } = measure(refused({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) }), count(12), count(5));
        await result;
        expect(waits).toEqual([waited, 7]);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("readMentionsConfig", () => {
  it("names the setting that is wrong", () => {
    expect(readMentionsConfig({ mentions: settings })).toBe(settings);
    for (const [change, name] of [[{ attempts: 0 }, "attempts"], [{ since: "14 December" }, "since"], [{ terms: [] }, "terms"]] as const) {
      expect(() => readMentionsConfig({ mentions: { ...settings, ...change } })).toThrow(`mentions.${name}`);
    }
    expect(() => readMentionsConfig({})).toThrow("mentions is missing");
  });
});
