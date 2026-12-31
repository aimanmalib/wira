import type { TokenRecord } from "@wira/core";

export interface CheckLimits {
  cacheMs: number;
  cacheEntries: number;
  checksPerMinute: number;
  concurrentChecks: number;
  timeoutMs: number;
}

/** A result with the time when it was measured, and whether it is a recent one from memory. */
export type Checked<Result> = Result & { checked_at: string; cache: "hit" | "miss" };

export type CheckAnswer = Checked<TokenRecord>;

export class RateLimitedError extends Error {
  override readonly name = "RateLimitedError";
  constructor(readonly retryAfterSeconds: number) {
    super("Too many checks");
  }
}

export class CheckTimeoutError extends Error {
  override readonly name = "CheckTimeoutError";
}

type Measured<Result> = { result: Result; at: number };

const MINUTE_MS = 60_000;
/** How soon to come back when all places are taken: about the length of one check. */
const BUSY_RETRY_SECONDS = 5;

/**
 * Live checks for many visitors over a few public RPC endpoints.
 *
 * A recent answer is repeated from memory, and two visitors asking for the same token share one measurement.
 * Only a new measurement counts against a visitor's limit. `scope` is what a result depends on besides the token: the
 * network of a check, or the customer number of a try.
 */
export class CheckService<Result extends object = TokenRecord> {
  private readonly cache = new Map<string, Measured<Result>>();
  private readonly running = new Map<string, Promise<Measured<Result>>>();
  private readonly used = new Map<string, number>();
  private minute = 0;

  constructor(
    private readonly measure: (scope: string, token: string) => Promise<Result>,
    private readonly limits: CheckLimits,
    private readonly now: () => number = Date.now,
  ) {}

  async check(scope: string, token: string, client: string): Promise<Checked<Result>> {
    const key = `${scope}:${token}`;
    const saved = this.cache.get(key);
    if (saved && this.now() - saved.at < this.limits.cacheMs) return answer(saved, "hit");

    let job = this.running.get(key);
    if (!job) {
      this.admit(client);
      job = this.start(key, scope, token);
    }
    return answer(await this.inTime(job), "miss");
  }

  private admit(client: string): void {
    const now = this.now();
    const minute = Math.floor(now / MINUTE_MS);
    if (minute !== this.minute) {
      this.minute = minute;
      this.used.clear();
    }
    const used = this.used.get(client) ?? 0;
    if (used >= this.limits.checksPerMinute) {
      throw new RateLimitedError(Math.ceil(((minute + 1) * MINUTE_MS - now) / 1000));
    }
    if (this.running.size >= this.limits.concurrentChecks) throw new RateLimitedError(BUSY_RETRY_SECONDS);
    this.used.set(client, used + 1);
  }

  /** The place is held until the measurement ends, also when the visitor has stopped waiting. */
  private start(key: string, scope: string, token: string): Promise<Measured<Result>> {
    const job = this.measure(scope, token)
      .then((result) => {
        const measured = { result, at: this.now() };
        this.cache.delete(key);
        this.cache.set(key, measured);
        if (this.cache.size > this.limits.cacheEntries) this.cache.delete(this.cache.keys().next().value!);
        return measured;
      })
      .finally(() => this.running.delete(key));
    this.running.set(key, job);
    return job;
  }

  private async inTime(job: Promise<Measured<Result>>): Promise<Measured<Result>> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new CheckTimeoutError("The check took too long")), this.limits.timeoutMs);
    });
    try {
      return await Promise.race([job, late]);
    } finally {
      clearTimeout(timer);
    }
  }
}

function answer<Result>({ result, at }: Measured<Result>, cache: "hit" | "miss"): Checked<Result> {
  return { ...result, checked_at: new Date(at).toISOString(), cache };
}
