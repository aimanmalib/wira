import type { TokenRecord } from "@wira/core";

export interface CheckLimits {
  cacheMs: number;
  cacheEntries: number;
  checksPerMinute: number;
  concurrentChecks: number;
  timeoutMs: number;
}

export interface CheckAnswer extends TokenRecord {
  checked_at: string;
  cache: "hit" | "miss";
}

export class RateLimitedError extends Error {
  override readonly name = "RateLimitedError";
  constructor(readonly retryAfterSeconds: number) {
    super("Too many checks");
  }
}

export class CheckTimeoutError extends Error {
  override readonly name = "CheckTimeoutError";
}

type Measured = { record: TokenRecord; at: number };
type Measure = (network: string, token: string) => Promise<TokenRecord>;

const MINUTE_MS = 60_000;
/** How soon to come back when all places are taken: about the length of one check. */
const BUSY_RETRY_SECONDS = 5;

/**
 * Live checks for many visitors over a few public RPC endpoints.
 *
 * A recent answer is repeated from memory, and two visitors asking for the same token share one measurement.
 * Only a new measurement counts against a visitor's limit.
 */
export class CheckService {
  private readonly cache = new Map<string, Measured>();
  private readonly running = new Map<string, Promise<Measured>>();
  private readonly used = new Map<string, number>();
  private minute = 0;

  constructor(
    private readonly measure: Measure,
    private readonly limits: CheckLimits,
    private readonly now: () => number = Date.now,
  ) {}

  async check(network: string, token: string, client: string): Promise<CheckAnswer> {
    const key = `${network}:${token}`;
    const saved = this.cache.get(key);
    if (saved && this.now() - saved.at < this.limits.cacheMs) return answer(saved, "hit");

    let job = this.running.get(key);
    if (!job) {
      this.admit(client);
      job = this.start(key, network, token);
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
  private start(key: string, network: string, token: string): Promise<Measured> {
    const job = this.measure(network, token)
      .then((record) => {
        const measured = { record, at: this.now() };
        this.cache.delete(key);
        this.cache.set(key, measured);
        if (this.cache.size > this.limits.cacheEntries) this.cache.delete(this.cache.keys().next().value!);
        return measured;
      })
      .finally(() => this.running.delete(key));
    this.running.set(key, job);
    return job;
  }

  private async inTime(job: Promise<Measured>): Promise<Measured> {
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

function answer({ record, at }: Measured, cache: "hit" | "miss"): CheckAnswer {
  return { ...record, checked_at: new Date(at).toISOString(), cache };
}
