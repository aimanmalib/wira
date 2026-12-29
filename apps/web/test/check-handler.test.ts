import { ContractNotFoundError, RpcUnreachableError, encodeMuxed } from "@wira/core";
import { describe, expect, it, vi } from "vitest";
import settings from "../../../wira.config.json" with { type: "json" };
import { checkHandler } from "../lib/check-handler";
import { CheckTimeoutError, RateLimitedError, type CheckAnswer } from "../lib/check-service";

const { contract, account } = settings.networks.mainnet.probe;

function setup(check: () => Promise<CheckAnswer> = async () => ({ contract, cache: "miss" }) as CheckAnswer) {
  const service = { check: vi.fn(check) };
  const onError = vi.fn();
  const handle = checkHandler({ service, networks: ["mainnet", "testnet"], findClient: () => "visitor", onError });
  const get = async (query: Record<string, string>) => {
    const response = await handle(new Request(`http://site/api/check?${new URLSearchParams(query)}`));
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  return { get, onError, service };
}

describe("GET /api/check", () => {
  it("measures on mainnet unless another network is named", async () => {
    const { get, service } = setup();
    expect(await get({ token: ` ${contract} ` })).toMatchObject({ status: 200, body: { contract, cache: "miss" } });
    expect(service.check).toHaveBeenLastCalledWith("mainnet", contract, "visitor");
    await get({ token: contract, network: "testnet" });
    expect(service.check).toHaveBeenLastCalledWith("testnet", contract, "visitor");
  });

  it.each([
    ["nothing", {}, "missing_token"],
    ["text that is not an address", { token: "SolvBTC" }, "invalid_address"],
    ["an address with one wrong character", { token: `${contract.slice(0, -1)}B` }, "invalid_address"],
    ["an account", { token: account }, "account_address"],
    ["an M address", { token: encodeMuxed(account, "7") }, "muxed_address"],
    ["a W address", { token: encodeMuxed(contract, "7") }, "muxed_address"],
    ["an unknown network", { token: contract, network: "constructor" }, "unknown_network"],
  ])("answers 400 to %s without measuring", async (_, query, error) => {
    const { get, service } = setup();
    expect(await get(query as Record<string, string>)).toMatchObject({ status: 400, body: { error } });
    expect(service.check).not.toHaveBeenCalled();
  });

  it.each([
    [404, "not_found", new ContractNotFoundError("none")],
    [429, "rate_limited", new RateLimitedError(12)],
    [502, "timeout", new CheckTimeoutError("late")],
    [502, "unreachable", new RpcUnreachableError("https://endpoint.example failed")],
    [500, "failed", new TypeError("internal detail")],
  ])("answers %i %s, and nothing about the cause", async (status, error, thrown) => {
    const { get, onError } = setup(() => Promise.reject(thrown));
    const answer = await get({ token: contract });
    expect(answer).toMatchObject({ status, body: { error } });
    expect(Object.keys(answer.body)).toEqual(["schema", "error"]);
    expect(answer.headers.get("Retry-After")).toBe(status === 429 ? "12" : null);
    expect(onError).toHaveBeenCalledTimes(status === 500 ? 1 : 0);
  });
});
