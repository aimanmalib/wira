import { NoHolderError, type TryAnswer } from "./try-answer";
import { readTryAnswer } from "./try-view";

/** One token, as soon as its answer is there. */
export interface TryRow {
  token: string;
  /** Whether a payment names the customer: with the token as it is, and with the contracts of this repository. */
  today: boolean;
  with_wira: boolean;
}

/** The last line. */
export type TryEnd = { ended: "done"; ledger: number; seconds: number; checked_at: string } | { ended: "failed" };
export type TryLine = TryRow | TryEnd;

interface Run {
  startedAt: number;
  lines: TryLine[];
  ended: TryEnd["ended"] | null;
  /** Everybody who waits for the next line. */
  waiting: (() => void)[];
}

interface Limits {
  /** How long a run answers for the next visitors. */
  keepMs: number;
  /** Tokens at a time, so that a check of another visitor does not wait for the whole run. */
  atOnce: number;
}

/** Tries every token in one run. There is one at a time, and everybody who asks watches the same one. */
export class TryAllService {
  private latest: Run | null = null;

  constructor(
    private readonly tryOne: (token: string) => Promise<TryAnswer>,
    private readonly tokens: string[],
    private readonly limits: Limits,
    private readonly now: () => number = Date.now,
    private readonly onError: (error: unknown) => void = console.error,
  ) {}

  /** The lines of the run from its start, and the others as they come. */
  async *watch(): AsyncGenerator<TryLine, void, undefined> {
    const run = this.recent() ?? this.start();
    for (let next = 0; ; next++) {
      while (next === run.lines.length) {
        if (run.ended) return;
        await new Promise<void>((resolve) => run.waiting.push(resolve));
      }
      yield run.lines[next]!;
    }
  }

  private recent(): Run | null {
    const run = this.latest;
    if (!run || run.ended === "failed") return null;
    return run.ended === null || this.now() - run.startedAt < this.limits.keepMs ? run : null;
  }

  private start(): Run {
    const run: Run = { startedAt: this.now(), lines: [], ended: null, waiting: [] };
    this.latest = run;
    const left = [...this.tokens];
    let ledger = 0;
    const add = (line: TryLine) => {
      if (run.ended) return;
      run.lines.push(line);
      if ("ended" in line) run.ended = line.ended;
      for (const wake of run.waiting.splice(0)) wake();
    };
    const work = async () => {
      for (let token = left.shift(); token !== undefined; token = left.shift()) {
        const answer = await this.answerOf(token);
        ledger = Math.max(ledger, answer?.ledger ?? 0);
        const read = answer && readTryAnswer(answer);
        add({ token, today: read?.today === "tags_id", with_wira: read?.withWira === "tags_id" });
      }
    };
    Promise.all(Array.from({ length: this.limits.atOnce }, work)).then(
      () => add({ ended: "done", ledger, seconds: Math.round((this.now() - run.startedAt) / 100) / 10, checked_at: new Date(this.now()).toISOString() }),
      (error: unknown) => {
        left.length = 0;
        this.onError(error);
        add({ ended: "failed" });
      },
    );
    return run;
  }

  /** Null for a token that nobody holds: no payment of it can name anybody. */
  private async answerOf(token: string): Promise<TryAnswer | null> {
    try {
      return await this.tryOne(token);
    } catch (error) {
      if (error instanceof NoHolderError) return null;
      throw error;
    }
  }
}
