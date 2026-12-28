import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import { consecutiveWindows, countTransfers, spacedWindows, type LedgerRange } from "../src/discover.js";
import { RpcPool, RpcUnreachableError } from "../src/rpc.js";

const A = "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN";
const B = "CC2RBGYNCFBCVENIDL5BFBWPH4OUZM2UA3OD2K2N54GLMWCC4KWPVAGO";

interface Request {
  startLedger: number;
  endLedger: number;
  limit: number;
  filters: { topics: string[][] }[];
}

/** The cursor of an endpoint that read everything before `ledger`. */
const cursor = (ledger: number) => `${(BigInt(ledger) << 32n) - 1n}-4294967295`;

/** A server that holds one event per entry, as [ledger, contract]. */
function serverWith(events: [number, string][], asked: Request[] = []) {
  return {
    getEvents: async (request: Request) => {
      asked.push(request);
      const found = events.filter(([ledger]) => ledger >= request.startLedger && ledger < request.endLedger);
      return {
        events: found.slice(0, request.limit).map(([, contractId]) => ({ contractId })),
        cursor: cursor(request.endLedger),
      };
    },
  };
}

function poolOf(...servers: Record<string, unknown>[]): RpcPool {
  const config = { timeoutMs: 1000, concurrency: 2, retries: servers.length - 1, backoffMs: 0 };
  return new RpcPool(servers.map((_, i) => `https://${i}`), config, {
    connect: (url) => servers[Number(new URL(url).host.split(".").at(-1))] as unknown as Server,
  });
}

const count = (pool: RpcPool, windows: LedgerRange[], pageEvents = 100) => countTransfers(pool, { pageEvents }, 3, windows);

describe("windows", () => {
  it("cover the range once, with a shorter last one", () => {
    expect(consecutiveWindows({ from: 10, to: 35 }, 10)).toEqual([{ from: 10, to: 20 }, { from: 20, to: 30 }, { from: 30, to: 35 }]);
  });

  it("are spread evenly and may not overlap", () => {
    expect(spacedWindows({ from: 100, to: 200 }, 2, 5)).toEqual([{ from: 100, to: 105 }, { from: 150, to: 155 }]);
    expect(() => spacedWindows({ from: 0, to: 10 }, 3, 5)).toThrow("overlap");
  });
});

describe("countTransfers", () => {
  it("ranks contracts by events over all windows, and breaks a tie by address", async () => {
    const result = await count(poolOf(serverWith([[1, B], [2, A], [11, B], [12, A]])), consecutiveWindows({ from: 0, to: 20 }, 10));
    expect(result).toEqual({
      contracts: [{ contract: A, transfers: 2 }, { contract: B, transfers: 2 }],
      transfers: 4,
      ledgers: 20,
      windows_ok: 2,
      windows_failed: 0,
    });
  });

  it("asks for exactly the number of topics that tells custom tokens from asset contracts", async () => {
    const asked: Request[] = [];
    const pool = poolOf(serverWith([], asked));
    await countTransfers(pool, { pageEvents: 5 }, 3, [{ from: 0, to: 1 }]);
    await countTransfers(pool, { pageEvents: 5 }, 4, [{ from: 0, to: 1 }]);
    expect(asked.map(({ filters }) => filters[0]!.topics[0]!.slice(1))).toEqual([["*", "*"], ["*", "*", "*"]]);
  });

  it("splits a window that fills a page, so that no event is missed", async () => {
    const events: [number, string][] = [[0, A], [1, A], [2, B], [3, A], [4, A]];
    expect(await count(poolOf(serverWith(events)), [{ from: 0, to: 8 }], 3)).toMatchObject({ transfers: 5, windows_ok: 1 });
  });

  it("does not trust an endpoint that stopped early", async () => {
    const early = { getEvents: async () => ({ events: [], cursor: cursor(4) }) };
    expect(await count(poolOf(early, serverWith([[7, A]])), [{ from: 0, to: 8 }])).toMatchObject({ transfers: 1, windows_failed: 0 });
  });

  it("counts a window nobody could read as failed and leaves its ledgers out", async () => {
    const server = serverWith([[1, A], [11, A]]);
    const flaky = {
      getEvents: async (request: Request) =>
        request.startLedger === 10 ? Promise.reject(new Error("limit exceeded")) : server.getEvents(request),
    };
    expect(await count(poolOf(flaky), consecutiveWindows({ from: 0, to: 20 }, 10))).toMatchObject({
      transfers: 1,
      ledgers: 10,
      windows_ok: 1,
      windows_failed: 1,
    });
  });

  it("fails when no window could be read", async () => {
    const down = { getEvents: async () => Promise.reject(new Error("down")) };
    await expect(count(poolOf(down), [{ from: 0, to: 8 }])).rejects.toThrow(RpcUnreachableError);
  });
});
