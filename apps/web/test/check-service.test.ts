import type { TokenRecord } from "@wira/core";
import { describe, expect, it, vi } from "vitest";
import { CheckService, CheckTimeoutError, RateLimitedError, type CheckLimits } from "../lib/check-service";

const LIMITS: CheckLimits = { cacheMs: 1000, cacheEntries: 2, checksPerMinute: 2, concurrentChecks: 2, timeoutMs: 50 };

function setup(limits: Partial<CheckLimits> = {}) {
  const clock = { now: 60_000 };
  const pending = new Map<string, { resolve: () => void; reject: (error: Error) => void }>();
  const measure = vi.fn(
    (_network: string, contract: string) =>
      new Promise<TokenRecord>((resolve, reject) => {
        pending.set(contract, { resolve: () => resolve({ contract } as TokenRecord), reject });
      }),
  );
  const service = new CheckService(measure, { ...LIMITS, ...limits }, () => clock.now);
  const finish = async (contract: string, client = "a") => {
    const answer = service.check("mainnet", contract, client);
    pending.get(contract)?.resolve();
    return answer;
  };
  return { clock, pending, measure, service, finish };
}

describe("CheckService", () => {
  it("repeats a recent answer and measures again once it is old", async () => {
    const { clock, finish, measure } = setup();
    expect(await finish("A")).toMatchObject({ contract: "A", cache: "miss", checked_at: "1970-01-01T00:01:00.000Z" });
    clock.now += 999;
    expect(await finish("A")).toMatchObject({ cache: "hit", checked_at: "1970-01-01T00:01:00.000Z" });
    clock.now += 1;
    expect(await finish("A")).toMatchObject({ cache: "miss" });
    expect(measure).toHaveBeenCalledTimes(2);
  });

  it("keeps the networks apart", async () => {
    const { finish, measure, service, pending } = setup();
    await finish("A");
    const other = service.check("testnet", "A", "a");
    pending.get("A")!.resolve();
    expect(await other).toMatchObject({ cache: "miss" });
    expect(measure).toHaveBeenLastCalledWith("testnet", "A");
  });

  it("measures once for two visitors who ask at the same time", async () => {
    const { measure, pending, service } = setup();
    const both = [service.check("mainnet", "A", "a"), service.check("mainnet", "A", "b")];
    pending.get("A")!.resolve();
    await Promise.all(both);
    expect(measure).toHaveBeenCalledTimes(1);
  });

  it("refuses a visitor over the limit until the minute ends, and nobody else", async () => {
    const { clock, finish } = setup({ cacheMs: 0 });
    await finish("A");
    await finish("A");
    clock.now += 15_000;
    await expect(finish("A")).rejects.toMatchObject({ name: "RateLimitedError", retryAfterSeconds: 45 });
    expect(await finish("A", "b")).toMatchObject({ contract: "A" });
    clock.now += 45_000;
    expect(await finish("A")).toMatchObject({ contract: "A" });
  });

  it("does not count an answer from memory", async () => {
    const { finish } = setup();
    for (let i = 0; i < 5; i++) await finish("A");
    expect(await finish("B")).toMatchObject({ cache: "miss" });
  });

  it("refuses a new check while all places are taken", async () => {
    const { pending, service } = setup();
    const first = [service.check("mainnet", "A", "a"), service.check("mainnet", "B", "b")];
    await expect(service.check("mainnet", "C", "c")).rejects.toBeInstanceOf(RateLimitedError);
    for (const contract of ["A", "B"]) pending.get(contract)!.resolve();
    await Promise.all(first);
    expect(pending.has("C")).toBe(false);
  });

  it("stops waiting after the time limit, holds the place, and keeps the late answer", async () => {
    const { measure, pending, service } = setup({ concurrentChecks: 1 });
    await expect(service.check("mainnet", "A", "a")).rejects.toBeInstanceOf(CheckTimeoutError);
    await expect(service.check("mainnet", "B", "b")).rejects.toBeInstanceOf(RateLimitedError);
    pending.get("A")!.resolve();
    await vi.waitFor(async () => expect(await service.check("mainnet", "A", "a")).toMatchObject({ cache: "hit" }));
    expect(measure).toHaveBeenCalledTimes(1);
  });

  it("does not keep a failure", async () => {
    const { finish, pending, service } = setup();
    const failing = service.check("mainnet", "A", "a");
    pending.get("A")!.reject(new Error("down"));
    await expect(failing).rejects.toThrow("down");
    expect(await finish("A")).toMatchObject({ cache: "miss" });
  });

  it("forgets the oldest answer when the memory is full", async () => {
    const { finish, measure } = setup({ checksPerMinute: 10 });
    for (const contract of ["A", "B", "C"]) await finish(contract);
    expect(await finish("C")).toMatchObject({ cache: "hit" });
    expect(await finish("A")).toMatchObject({ cache: "miss" });
    expect(measure).toHaveBeenCalledTimes(4);
  });
});
