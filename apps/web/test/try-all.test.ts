import type { RouteOutcome } from "@wira/core";
import { describe, expect, it, vi } from "vitest";
import { readJsonLines, writeJsonLines } from "../lib/json-lines";
import { TryAllService, type TryLine } from "../lib/try-all";
import { NoHolderError, type TryAnswer } from "../lib/try-answer";

const LIMITS = { keepMs: 1000, atOnce: 2 };
const names: RouteOutcome = { arrived: true, named: true, error: null };
const fails: RouteOutcome = { arrived: false, named: false, error: '{"contract":3}' };
const answer = (ledger: number, muxed: RouteOutcome, deposit: RouteOutcome, twin: RouteOutcome) => ({ ledger, today: { plain: names, muxed }, with_wira: { deposit, twin } }) as TryAnswer;

/** Each token waits for its answer, so a test says in which order they come. */
function setup(tokens = ["keeps", "deposit", "twin"]) {
  const open = new Map<string, { resolve: (found: TryAnswer) => void; reject: (error: unknown) => void }>();
  const tryOne = vi.fn((token: string) => new Promise<TryAnswer>((resolve, reject) => open.set(token, { resolve, reject })));
  const clock = { now: Date.parse("2026-12-31T18:00:00Z") };
  const onError = vi.fn();
  const service = new TryAllService(tryOne, tokens, LIMITS, () => clock.now, onError);
  const settle = async (token: string, found: TryAnswer | Error) => {
    await vi.waitFor(() => expect(open.has(token)).toBe(true));
    const { resolve, reject } = open.get(token)!;
    open.delete(token);
    if (found instanceof Error) reject(found);
    else resolve(found);
  };
  return { service, tryOne, clock, onError, settle, open };
}

async function all(lines: AsyncIterable<TryLine>): Promise<TryLine[]> {
  const found: TryLine[] = [];
  for await (const line of lines) found.push(line);
  return found;
}

describe("a run over every token", () => {
  it("gives everybody the same lines, in the order of the answers, and is kept for a while", async () => {
    const { service, tryOne, clock, settle, open } = setup();
    const first = all(service.watch());
    await vi.waitFor(() => expect([...open.keys()]).toEqual(["keeps", "deposit"]));
    await settle("deposit", answer(8, fails, names, fails));
    // Somebody who comes later sees the lines from the start.
    const second = all(service.watch());
    await settle("keeps", answer(7, names, names, names));
    clock.now += 440;
    await settle("twin", answer(9, fails, fails, names));
    const lines = await first;
    expect(lines).toEqual([
      { token: "deposit", today: false, with_wira: true },
      { token: "keeps", today: true, with_wira: true },
      { token: "twin", today: false, with_wira: true },
      { ended: "done", ledger: 9, seconds: 0.4, checked_at: "2026-12-31T18:00:00.440Z" },
    ]);
    expect(await second).toEqual(lines);
    expect(await all(service.watch())).toEqual(lines);
    expect(tryOne).toHaveBeenCalledTimes(3);
    clock.now += LIMITS.keepMs;
    void all(service.watch());
    expect(tryOne).toHaveBeenCalledTimes(5);
  });

  it("counts a token that nobody holds, and one that neither way helps, as not named", async () => {
    const { service, settle } = setup(["nobody", "none"]);
    const lines = all(service.watch());
    await settle("nobody", new NoHolderError("nobody"));
    await settle("none", answer(7, fails, fails, fails));
    expect((await lines).slice(0, 2)).toEqual([{ token: "nobody", today: false, with_wira: false }, { token: "none", today: false, with_wira: false }]);
  });

  it("ends at the first answer that does not come, starts no other token, and is not kept", async () => {
    const { service, tryOne, onError, settle } = setup();
    const lines = all(service.watch());
    const late = new Error("https://endpoint.example failed");
    await settle("keeps", late);
    expect(await lines).toEqual([{ ended: "failed" }]);
    expect(onError).toHaveBeenCalledExactlyOnceWith(late);
    await settle("deposit", answer(8, fails, names, fails));
    // Time enough for the other worker to take the next token.
    await new Promise((resolve) => setTimeout(resolve));
    expect(tryOne).toHaveBeenCalledTimes(2);
    void all(service.watch());
    expect(tryOne).toHaveBeenCalledTimes(4);
  });

  it("is written and read as one JSON object a line, and ends for the others when one reader leaves", async () => {
    const { service, settle } = setup(["keeps"]);
    const body = writeJsonLines(service.watch());
    const gone = writeJsonLines(service.watch());
    await gone.cancel();
    await settle("keeps", answer(7, names, names, names));
    expect(await all(readJsonLines<TryLine>(body))).toMatchObject([{ token: "keeps" }, { ended: "done", ledger: 7 }]);
  });
});
