import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import {
  ContractNotFoundError,
  MethodUnavailableError,
  RpcPool,
  RpcUnreachableError,
  type EndpointFailure,
} from "../src/rpc.js";

const CONFIG = { timeoutMs: 1000, concurrency: 2, retries: 3, backoffMs: 500 };

/** A pool whose "servers" are just their host names. */
function pool(hosts: string[]) {
  const failures: EndpointFailure[] = [];
  const pauses: number[] = [];
  const rpc = new RpcPool(hosts.map((h) => `https://${h}`), CONFIG, {
    connect: (url) => new URL(url).host as unknown as Server,
    onFailure: (failure) => failures.push(failure),
    sleep: async (ms) => void pauses.push(ms),
  });
  return { rpc, failures, pauses };
}

describe("RpcPool", () => {
  it("moves to the next endpoint after a failure and stays there", async () => {
    const { rpc, failures } = pool(["a", "b"]);
    const request = async (server: Server) => {
      if (String(server) === "a") throw new Error("timeout");
      return String(server);
    };
    expect(await rpc.call("getHealth", request)).toBe("b");
    expect(await rpc.call("getHealth", request)).toBe("b");
    expect(failures).toEqual([{ host: "a", method: "getHealth", message: "timeout" }]);
  });

  it("doubles the pause and gives up after the configured retries", async () => {
    const { rpc, failures, pauses } = pool(["a", "b"]);
    const down = rpc.call("getHealth", async () => Promise.reject({ code: -32603, message: "busy" }));
    await expect(down).rejects.toThrow(RpcUnreachableError);
    expect(failures.map((f) => f.host)).toEqual(["a", "b", "a", "b"]);
    expect(pauses).toEqual([500, 1000, 2000]);
  });

  it("remembers which endpoints lack a method, without giving them up for others", async () => {
    const { rpc, pauses } = pool(["a", "b"]);
    const asked: string[] = [];
    const query = async (server: Server) => {
      asked.push(String(server));
      if (String(server) === "a") throw { code: -32601, message: "method not found" };
      return "page";
    };
    await rpc.call("queryEvents", query);
    await rpc.call("queryEvents", query);
    expect(asked).toEqual(["a", "b", "b"]);
    expect(await rpc.call("getHealth", async (server) => String(server))).toBe("a");
    expect(pauses).toEqual([]);
  });

  it("says so when no endpoint has the method", async () => {
    const { rpc } = pool(["a", "b"]);
    const query = rpc.call("queryEvents", async () => Promise.reject({ code: -32601, message: "no" }));
    await expect(query).rejects.toThrow(MethodUnavailableError);
  });

  it("does not retry when the contract does not exist", async () => {
    const { rpc, failures } = pool(["a", "b"]);
    const read = rpc.call("getLedgerEntries", async () => Promise.reject(new ContractNotFoundError("none")));
    await expect(read).rejects.toThrow(ContractNotFoundError);
    expect(failures).toEqual([]);
  });

  it("never runs more requests at once than configured", async () => {
    const { rpc } = pool(["a"]);
    let active = 0;
    let most = 0;
    const work = async () => {
      most = Math.max(most, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
    };
    await Promise.all(Array.from({ length: 7 }, () => rpc.call("getHealth", work)));
    expect(most).toBe(2);
  });
});
