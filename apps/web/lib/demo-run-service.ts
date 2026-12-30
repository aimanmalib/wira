import { errorMessage, RpcUnreachableError, type RouterDemoConfig } from "@wira/core";

export type RunLimits = Omit<RouterDemoConfig, "enabled">;

/** Why a run could not start: all places are taken, or the runs of this hour are used up. */
export type RunRefusal = "busy" | "visitor_limit" | "site_limit";

/** Why a run ended before its last step. */
export type RunFailure = "unreachable" | "timeout" | "failed";

/** One line of the answer: perhaps some waiting, then the start, the steps, and the reason if they end early. */
export type RunLine<Step> =
  | { step: "waiting"; ahead: number }
  | { step: "started" }
  | Step
  | { step: "stopped"; reason: RunFailure };

export class RunRefusedError extends Error {
  override readonly name = "RunRefusedError";
  constructor(
    readonly reason: RunRefusal,
    readonly retryAfterSeconds: number,
  ) {
    super(`No run: ${reason}`);
  }
}

/** A demo of `@wira/core`: it yields each step as soon as it is done. */
export type Demo<Step> = (signal: AbortSignal) => AsyncGenerator<Step, void, undefined>;

const HOUR_MS = 3_600_000;
/** How soon to come back when the queue is full: about the length of one run. */
const BUSY_RETRY_SECONDS = 30;

/** A visitor's place: running, or waiting for the places before it. */
class Place {
  moved!: Promise<void>;
  move!: () => void;
  constructor(
    readonly client: string,
    readonly at: number,
  ) {
    this.renew();
  }
  /** Wakes whoever waits on `moved`. */
  advance(): void {
    this.move();
    this.renew();
  }
  private renew(): void {
    this.moved = new Promise((resolve) => (this.move = resolve));
  }
}

/**
 * Runs the testnet demos for many visitors over one endpoint and one friendbot. All demos share the limits.
 *
 * A place is held until the last request of its run has ended, also when the visitor has left, so there are never more
 * runs than the limit. A visitor who leaves the queue gets that run back.
 */
export class DemoRunService {
  /** In order of arrival. The first `concurrentRuns` are running, the others wait. */
  private readonly places: Place[] = [];
  /** Runs of the last hour. */
  private started: Place[] = [];

  constructor(
    private readonly limits: RunLimits,
    private readonly onError: (message: string) => void = console.error,
    private readonly now: () => number = Date.now,
  ) {}

  /** Takes a place or throws `RunRefusedError`. The caller has to read the lines, or abort `signal` and read on. */
  start<Step>(demo: Demo<Step>, client: string, signal: AbortSignal): AsyncGenerator<RunLine<Step>, void, undefined> {
    return this.lines(demo, this.admit(client), signal);
  }

  private admit(client: string): Place {
    const now = this.now();
    this.started = this.started.filter(({ at }) => now - at < HOUR_MS);
    const own = this.started.filter((place) => place.client === client);
    const { runsPerClientPerHour, runsPerHour, concurrentRuns, queue } = this.limits;
    const untilFree = ([oldest]: Place[]) => Math.ceil((oldest!.at + HOUR_MS - now) / 1000);
    if (own.length >= runsPerClientPerHour) throw new RunRefusedError("visitor_limit", untilFree(own));
    if (this.started.length >= runsPerHour) throw new RunRefusedError("site_limit", untilFree(this.started));
    if (this.places.length >= concurrentRuns + queue) throw new RunRefusedError("busy", BUSY_RETRY_SECONDS);
    const place = new Place(client, now);
    this.started.push(place);
    this.places.push(place);
    return place;
  }

  private leave(place: Place): void {
    this.places.splice(this.places.indexOf(place), 1);
    for (const other of this.places) other.advance();
  }

  private async *lines<Step>(demo: Demo<Step>, place: Place, signal: AbortSignal): AsyncGenerator<RunLine<Step>, void, undefined> {
    let steps: ReturnType<Demo<Step>> | undefined;
    const run = new AbortController();
    const abort = () => run.abort();
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    let timer: NodeJS.Timeout | undefined;
    try {
      for (;;) {
        const { moved } = place;
        const ahead = this.places.indexOf(place) - this.limits.concurrentRuns + 1;
        if (ahead <= 0 || run.signal.aborted) break;
        yield { step: "waiting", ahead };
        await untilAborted(moved, run.signal).catch(() => undefined);
      }
      if (run.signal.aborted) return;
      timer = setTimeout(abort, this.limits.timeoutMs);
      steps = demo(run.signal);
      yield { step: "started" };
      for (;;) {
        const { value, done } = await untilAborted(steps.next(), run.signal);
        if (done) return;
        yield value;
      }
    } catch (error) {
      if (signal.aborted) return;
      yield { step: "stopped", reason: this.explain(error, run.signal) };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (steps) {
        run.abort();
        // Settles once the request in progress has ended.
        void steps.return().catch(() => undefined).finally(() => this.leave(place));
      } else {
        this.started = this.started.filter((other) => other !== place);
        this.leave(place);
      }
    }
  }

  private explain(error: unknown, run: AbortSignal): RunFailure {
    if (run.aborted) return "timeout";
    if (error instanceof RpcUnreachableError) return "unreachable";
    // The message only: the error object may hold the transaction it was about.
    this.onError(`testnet demo: ${errorMessage(error)}`);
    return "failed";
  }
}

/** Rejects as soon as `signal` is aborted, without waiting for `work`. */
async function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  let stop: () => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([work, aborted]);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}
