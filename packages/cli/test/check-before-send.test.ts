import { encodeMuxed } from "@wira/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { warningBeforeSend } from "../../../examples/check-before-send.js";
import settings from "../../../wira.config.json" with { type: "json" };

const { contract, account } = settings.networks.mainnet.probe;
const W = encodeMuxed(contract, "7");
const M = encodeMuxed(account, "7");

function answer(status: number, body: object) {
  const fetch = vi.fn(async (_url: string) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("the example for wallets", () => {
  it("does not ask about a plain address", async () => {
    const fetch = answer(500, {});
    expect(await warningBeforeSend(contract, account)).toBeNull();
    expect(await warningBeforeSend(contract, contract)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the verdict for the kind of address that is paid", async () => {
    const fetch = answer(200, { schema: 1, verdict: { w: "rejects", m: "tags_id" } });
    expect(await warningBeforeSend(contract, W)).toMatch(/cannot be paid/);
    expect(await warningBeforeSend(contract, M)).toBeNull();
    expect(new URL(fetch.mock.calls[0]![0]).searchParams.get("token")).toBe(contract);
  });

  it.each([
    ["drops_id", /without its id/],
    ["rejects_static", /cannot be paid/],
    ["accepts_static", /not confirmed/],
    ["unknown", /not confirmed/],
  ])("warns for %s", async (verdict, warning) => {
    answer(200, { schema: 1, verdict: { w: verdict, m: verdict } });
    expect(await warningBeforeSend(contract, W)).toMatch(warning);
  });

  it("says that nothing was checked after an error, another version or no connection", async () => {
    answer(429, { schema: 1, error: "rate_limited" });
    expect(await warningBeforeSend(contract, W)).toMatch(/could not be checked/);
    answer(200, { schema: 2, verdict: { w: "tags_id", m: "tags_id" } });
    expect(await warningBeforeSend(contract, W)).toMatch(/could not be checked/);
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    expect(await warningBeforeSend(contract, W)).toMatch(/could not be checked/);
  });
});
