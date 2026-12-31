import { RpcUnreachableError } from "@wira/core";
import type { DemoStep } from "@wira/core/router-demo";
import { describe, expect, it, vi } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { readJsonLines } from "../lib/json-lines";
import { demoRunHandler } from "../lib/demo-run-handler";
import { DemoRunService, type Demo, type RunLimits, type RunLine } from "../lib/demo-run-service";
import { recordedDeposit, recordedRun } from "../lib/recorded-run";

const LIMITS: RunLimits = { concurrentRuns: 1, queue: 2, runsPerClientPerHour: 2, runsPerHour: 4, timeoutMs: 5_000 };
const HOUR_MS = 3_600_000;
const STEPS = recordedRun().steps;

/** A promise that is settled from outside. */
function gateOf() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => ([resolve, reject] = [yes, no]));
  return { promise, resolve, reject };
}

/** A demo whose steps the test releases one by one. */
function setup(limits: Partial<RunLimits> = {}, enabled = true) {
  const clock = { now: HOUR_MS };
  const runs: { release: () => void; fail: (error: unknown) => void; signal: AbortSignal; ended: boolean }[] = [];
  const counts = { active: 0, most: 0 };
  async function* demo(signal: AbortSignal): AsyncGenerator<DemoStep, void, undefined> {
    let gate = gateOf();
    const run = { release: () => gate.resolve(), fail: (error: unknown) => gate.reject(error), signal, ended: false };
    runs.push(run);
    counts.most = Math.max(counts.most, ++counts.active);
    try {
      for (const step of STEPS) {
        await gate.promise;
        gate = gateOf();
        signal.throwIfAborted();
        yield step;
      }
    } finally {
      counts.active--;
      run.ended = true;
    }
  }
  const log = vi.fn();
  const service = new DemoRunService({ ...LIMITS, ...limits }, log, () => clock.now);
  let client = "a";
  const handlerOf = <Step>(run: Demo<Step>) => demoRunHandler({ demo: run, service, enabled, findClient: () => client });
  const handle = handlerOf(demo);
  const post = (as = "a", init: RequestInit = {}, query = "") => {
    client = as;
    return handle(new Request(`http://site/api/demo/router${query}`, { method: "POST", ...init }));
  };
  const open = async (as?: string) => {
    const response = await post(as);
    expect(response.status).toBe(200);
    const lines = readJsonLines<RunLine<DemoStep>>(response.body!);
    return { response, lines, next: async () => (await lines.next()).value as RunLine<DemoStep> | undefined, close: () => lines.return() };
  };
  const finish = async (run: number) => {
    for (const _ of STEPS) {
      runs[run]!.release();
      await new Promise((resolve) => setTimeout(resolve));
    }
  };
  return { clock, runs, counts, log, post, open, finish, handlerOf };
}

const refusal = async (response: Response) => ({
  status: response.status,
  error: ((await response.json()) as { error: string }).error,
  wait: Number(response.headers.get("Retry-After")),
});

describe("the customer number in POST /api/demo/deposit?id=", () => {
  const ask = async (query: string) => {
    const ids: (bigint | undefined)[] = [];
    async function* demo(_: AbortSignal, id?: bigint): AsyncGenerator<DemoStep, void, undefined> {
      ids.push(id);
      yield STEPS[0]!;
    }
    const service = new DemoRunService(LIMITS, vi.fn());
    const handle = demoRunHandler({ demo, takesId: true, service, enabled: true, findClient: () => "a" });
    const response = await handle(new Request(`http://site/api/demo/deposit${query}`, { method: "POST" }));
    return { ids, status: response.status, body: await response.text() };
  };

  it.each([["", undefined], ["?id=0", 0n], ["?id=1042", 1042n], ["?id=18446744073709551615", 2n ** 64n - 1n]])("%j runs for that number", async (query, id) => {
    expect(await ask(query)).toMatchObject({ status: 200, ids: [id] });
  });

  it.each([
    ["?id=18446744073709551616", "invalid_id"], ["?id=-1", "invalid_id"], ["?id=", "invalid_id"], ["?id=abc", "invalid_id"],
    ["?id=7&id=8", "unexpected_input"], ["?id=7&token=C", "unexpected_input"], ["?token=C", "unexpected_input"],
  ])("%j is refused and starts nothing", async (query, error) => {
    expect(await ask(query)).toEqual({ status: 400, ids: [], body: JSON.stringify({ error }) });
  });
});

describe("POST /api/demo/router", () => {
  it("sends each step as soon as it is done", async () => {
    const { open, runs } = setup();
    const { response, next } = await open();
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");
    expect(response.headers.get("Cache-Control")).toBe("no-store, no-transform");
    expect(await next()).toEqual({ step: "started" });
    for (const step of STEPS) {
      const line = next();
      expect(await Promise.race([line, new Promise((resolve) => setTimeout(resolve, 5, "nothing yet"))])).toBe("nothing yet");
      runs[0]!.release();
      expect(await line).toEqual(step);
    }
    expect(await next()).toBeUndefined();
  });

  it.each([
    ["a body", { body: JSON.stringify({ amount: "1" }) }, ""],
    ["a query", {}, "?token=C"],
    ["a customer number", {}, "?id=7"],
  ])("answers 400 to %s and starts nothing", async (_, init, query) => {
    const { post, runs, open } = setup({ runsPerClientPerHour: 1 });
    expect(await refusal(await post("a", init, query))).toMatchObject({ status: 400, error: "unexpected_input" });
    expect(runs).toHaveLength(0);
    // It did not count as a run either.
    await open();
  });

  it("answers 404 when it is switched off", async () => {
    const { post, runs } = setup({}, false);
    expect(await refusal(await post())).toMatchObject({ status: 404, error: "disabled" });
    expect(runs).toHaveLength(0);
  });

  it("lets others wait their turn, and refuses once the queue is full", async () => {
    const { open, post, finish, runs, counts } = setup();
    const [first, second, third] = [await open("a"), await open("b"), await open("c")];
    expect(await first.next()).toEqual({ step: "started" });
    expect(await second.next()).toEqual({ step: "waiting", ahead: 1 });
    expect(await third.next()).toEqual({ step: "waiting", ahead: 2 });
    expect(await refusal(await post("d"))).toMatchObject({ status: 429, error: "busy", wait: 30 });
    await finish(0);
    expect(await second.next()).toEqual({ step: "started" });
    expect(await third.next()).toEqual({ step: "waiting", ahead: 1 });
    await finish(1);
    expect(await third.next()).toEqual({ step: "started" });
    await finish(2);
    expect(runs).toHaveLength(3);
    expect(counts).toEqual({ active: 0, most: 1 });
  });

  it("limits the runs of one visitor and of the whole site to an hour", async () => {
    const { open, post, finish, clock } = setup();
    for (const [i, client] of ["a", "a", "b"].entries()) {
      await open(client);
      await finish(i);
      clock.now += 60_000;
    }
    expect(await refusal(await post("a"))).toEqual({ status: 429, error: "visitor_limit", wait: 3600 - 180 });
    await open("c");
    await finish(3);
    expect(await refusal(await post("d"))).toEqual({ status: 429, error: "site_limit", wait: 3600 - 180 });
    clock.now += HOUR_MS - 180_000;
    await open("a");
  });

  it("counts the runs of every demo together, and lets only one of them run", async () => {
    const { open, handlerOf, counts } = setup();
    const first = await open("a");
    await first.next();
    let begun = 0;
    const other = handlerOf(async function* () {
      begun++;
      yield { step: "address" };
    });
    const post = () => other(new Request("http://site/api/demo/deposit", { method: "POST" }));
    const second = await post();
    const lines = readJsonLines<object>(second.body!);
    expect((await lines.next()).value).toEqual({ step: "waiting", ahead: 1 });
    expect([begun, counts.active]).toEqual([0, 1]);
    // Two runs an hour for one visitor: one of each demo.
    expect(await refusal(await post())).toMatchObject({ status: 429, error: "visitor_limit" });
  });

  it("stops the run of a visitor who leaves, and holds the place until its last request has ended", async () => {
    const { open, runs, counts } = setup();
    const first = await open("a");
    await first.next();
    const second = await open("b");
    expect(await second.next()).toEqual({ step: "waiting", ahead: 1 });
    await first.close();
    expect(runs[0]!.signal.aborted).toBe(true);
    const turn = second.next();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(runs).toHaveLength(1);
    runs[0]!.release();
    expect(await turn).toEqual({ step: "started" });
    expect(counts.most).toBe(1);
  });

  it("gives a run back to a visitor who leaves the queue", async () => {
    const { open, finish, post } = setup({ runsPerClientPerHour: 1, queue: 1 });
    await open("a");
    const waiting = await open("b");
    await waiting.next();
    await waiting.close();
    const again = await open("b");
    expect(await again.next()).toEqual({ step: "waiting", ahead: 1 });
    await finish(0);
    expect(await again.next()).toEqual({ step: "started" });
    expect((await post("b")).status).toBe(429);
  });

  it("ends a slow run after the time limit", async () => {
    const { open, runs, log } = setup({ timeoutMs: 20 });
    const { next } = await open();
    await next();
    expect(await next()).toEqual({ step: "stopped", reason: "timeout" });
    expect(await next()).toBeUndefined();
    expect(runs[0]!.signal.aborted).toBe(true);
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ["unreachable", new RpcUnreachableError("friendbot failed on every attempt. https://endpoint.example")],
    ["failed", new TypeError("internal detail")],
  ])("says %s without the cause, and frees the place", async (reason, error) => {
    const { open, runs, log } = setup();
    const first = await open("a");
    await first.next();
    runs[0]!.release();
    expect(await first.next()).toEqual(STEPS[0]);
    runs[0]!.fail(error);
    expect(await first.next()).toEqual({ step: "stopped", reason });
    expect(await first.next()).toBeUndefined();
    expect(log.mock.calls).toEqual(reason === "failed" ? [["testnet demo: internal detail"]] : []);
    expect(await (await open("b")).next()).toEqual({ step: "started" });
  });
});

it("the recorded run is the one in deployments/", () => {
  const { date, steps } = recordedRun();
  const { demo } = deployment;
  expect(date).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(demo.recorded_at.startsWith(date)).toBe(true);
  expect(steps.map(({ step }) => step)).toEqual(["funded", "refused", "routed", "event"]);
  expect(steps[2]).toEqual({ step: "routed", tx: demo.router_pay_tx });
  expect(steps[3]).toMatchObject({ id: demo.id, amount: demo.routed_amount });
});

it("the recorded deposit has every step, each amount and transaction from deployments/", () => {
  const { date, refusedOn, steps } = recordedDeposit();
  const { demo, deposit_demo: saved } = deployment;
  expect([saved.recorded_at.slice(0, 10), demo.recorded_at.slice(0, 10)]).toEqual([date, refusedOn]);
  expect(steps.map(({ step }) => step)).toEqual(["funded", "refused", "address", "paid", "credited", "paid", "credited"]);
  expect(steps[0]).toMatchObject({ amount: "500000000", to: saved.to });
  expect(steps[2]).toEqual({ step: "address", deposit: saved.deposit });
  const transactions = steps.slice(3).map((step) => "tx" in step && step.tx);
  expect(transactions).toEqual(saved.payments.flatMap(({ pay_tx, sweep_tx }) => [pay_tx, sweep_tx]));
});

it("two copies of the module, as in two routes, share one service", async () => {
  const first = await import("../lib/demo-runs");
  vi.resetModules();
  const second = await import("../lib/demo-runs");
  expect(second).not.toBe(first);
  expect(second.demoRuns).toBe(first.demoRuns);
});

it("reads lines that arrive in pieces, also in the middle of a character", async () => {
  const bytes = new TextEncoder().encode('{"a":"é"}\n{"a":2}\n');
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const lines: unknown[] = [];
  for await (const line of readJsonLines(body)) lines.push(line);
  expect(lines).toEqual([{ a: "é" }, { a: 2 }]);
});
