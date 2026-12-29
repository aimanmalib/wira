import { Server } from "@stellar/stellar-sdk/rpc";
import type { RpcConfig } from "./config.js";

/** The network answered: the contract is not there. Asking another endpoint would not help. */
export class ContractNotFoundError extends Error {
  override readonly name = "ContractNotFoundError";
}

/** No endpoint gave a usable answer. */
export class RpcUnreachableError extends Error {
  override readonly name = "RpcUnreachableError";
}

/** The endpoints work, but none of them offers this method. */
export class MethodUnavailableError extends Error {
  override readonly name = "MethodUnavailableError";
}

export interface EndpointFailure {
  host: string;
  method: string;
  message: string;
}

export interface PoolOptions {
  /** Called for every failed attempt. */
  onFailure?: (failure: EndpointFailure) => void;
  /** Replaced in tests. */
  connect?: (url: string) => Server;
  sleep?: (ms: number) => Promise<void>;
}

const METHOD_NOT_FOUND = -32601;

/**
 * Several public RPC endpoints behind one `call`.
 *
 * Requests stay on one endpoint while it answers, so the readings of one token come from the same place.
 * A failure moves on to the next endpoint after a pause that doubles each time.
 */
export class RpcPool {
  readonly hosts: string[];
  private readonly servers: Server[];
  private readonly missing = new Map<string, Set<number>>();
  private readonly waiting: (() => void)[] = [];
  private current = 0;
  private active = 0;

  constructor(
    urls: string[],
    private readonly config: RpcConfig,
    private readonly options: PoolOptions = {},
  ) {
    if (urls.length === 0) throw new RpcUnreachableError("No RPC endpoint was given");
    const connect = options.connect ?? ((url: string) => new Server(url, { timeout: config.timeoutMs }));
    this.hosts = urls.map((url) => new URL(url).host);
    this.servers = urls.map(connect);
  }

  /**
   * Runs `request` on an endpoint that works. `method` names the RPC method it depends on.
   * Once `signal` is aborted, nothing more is asked and the call rejects with its reason.
   */
  async call<T>(method: string, request: (server: Server) => Promise<T>, signal?: AbortSignal): Promise<T> {
    await this.acquire();
    try {
      return await this.attempt(method, request, signal);
    } finally {
      this.release();
    }
  }

  private async attempt<T>(method: string, request: (server: Server) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const failures: string[] = [];
    while (failures.length <= this.config.retries) {
      signal?.throwIfAborted();
      const index = this.pick(method);
      if (index === undefined) throw new MethodUnavailableError(`No endpoint offers ${method}`);
      try {
        return await request(this.servers[index]!);
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof ContractNotFoundError) throw error;
        const host = this.hosts[index]!;
        const message = errorMessage(error);
        this.options.onFailure?.({ host, method, message });
        if (errorCode(error) === METHOD_NOT_FOUND) {
          this.missingFor(method).add(index);
          continue;
        }
        failures.push(`${host}: ${message}`);
        // Another request may have moved on already.
        if (this.current === index) this.current = (index + 1) % this.servers.length;
        if (failures.length <= this.config.retries) {
          await (this.options.sleep ?? sleep)(this.config.backoffMs * 2 ** (failures.length - 1));
        }
      }
    }
    throw new RpcUnreachableError(`${method} failed on every attempt. ${failures.join("; ")}`);
  }

  /** The current endpoint, or the next one that has the method. */
  private pick(method: string): number | undefined {
    const missing = this.missingFor(method);
    for (let step = 0; step < this.servers.length; step++) {
      const index = (this.current + step) % this.servers.length;
      if (!missing.has(index)) return index;
    }
    return undefined;
  }

  private missingFor(method: string): Set<number> {
    let set = this.missing.get(method);
    if (!set) this.missing.set(method, (set = new Set()));
    return set;
  }

  private async acquire(): Promise<void> {
    if (this.active < this.config.concurrency) {
      this.active++;
      return;
    }
    // The finishing request hands its slot over, so `active` does not change here.
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private release(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.active--;
  }
}

/** The SDK rejects with plain `{ code, message }` objects as well as with `Error`. */
export function errorCode(error: unknown): number | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "number" ? code : undefined;
}

export function errorMessage(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" && message !== "" ? message : String(error);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
