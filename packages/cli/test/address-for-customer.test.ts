import { afterEach, describe, expect, it, vi } from "vitest";
import { addressForCustomer } from "../../../examples/address-for-customer.js";
import settings from "../../../wira.config.json" with { type: "json" };

const { contract: token, account: treasury } = settings.networks.mainnet.probe;

function answer(status: number, body: object) {
  const fetch = vi.fn(async (_url: string) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("the example for a deposit page", () => {
  it.each(["direct", "deposit"])("shows the address of the way %s, and asks for the whole id", async (route) => {
    const fetch = answer(200, { schema: 1, route, address: "ADDRESS", network: "mainnet" });
    expect(await addressForCustomer(token, treasury, 2n ** 64n - 1n)).toBe("ADDRESS");
    const query = new URL(fetch.mock.calls[0]![0]).searchParams;
    expect(Object.fromEntries(query)).toEqual({ token, to: treasury, id: "18446744073709551615", network: "mainnet" });
  });

  it("shows none when there is none", async () => {
    answer(200, { schema: 1, route: "deposit", address: null, network: "mainnet" });
    expect(await addressForCustomer(token, treasury, 7n)).toBeNull();
    for (const route of ["router", "none", "not_measured", "new"]) {
      answer(200, { schema: 1, route, address: "ADDRESS", network: "mainnet" });
      expect(await addressForCustomer(token, treasury, 7n)).toBeNull();
    }
  });

  it("stops at an error, another version and another network", async () => {
    answer(400, { schema: 1, error: "invalid_token" });
    await expect(addressForCustomer(token, treasury, 7n)).rejects.toThrow("status 400");
    answer(200, { schema: 2, route: "direct", address: "ADDRESS", network: "mainnet" });
    await expect(addressForCustomer(token, treasury, 7n)).rejects.toThrow("not one this page knows");
    answer(200, { schema: 1, route: "direct", address: "ADDRESS", network: "testnet" });
    await expect(addressForCustomer(token, treasury, 7n)).rejects.toThrow("not one this page knows");
  });
});
