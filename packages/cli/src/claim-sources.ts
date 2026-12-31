import { Server } from "@stellar/stellar-sdk/rpc";
import { ContractNotFoundError, errorCode, RpcPool, RpcUnreachableError, type RpcConfig } from "@wira/core";
import { NoAnswerError, type HorizonTransaction, type Sources } from "./onchain-claims.js";

/** `judge.claims` in `wira.config.json`. */
export interface ClaimSettings extends RpcConfig {
  /** Horizon of testnet. It keeps a transaction for longer than an RPC endpoint does. */
  horizon: string;
}

export interface SourceOptions {
  connect?: (url: string) => Server;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

type NetworkSources = Pick<Sources, "transaction" | "codeHash" | "horizonTransaction" | "horizonRange">;

/** Asks the RPC endpoints and Horizon. One that gave no answer is not asked again, so an outage ends the run early. */
export function networkSources(rpc: string[], settings: ClaimSettings, options: SourceOptions = {}): NetworkSources {
  const { sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = options;
  const pool = new RpcPool(rpc, settings, { sleep, ...(options.connect && { connect: options.connect }) });
  const request = options.fetch ?? fetch;

  const askRpc = untilSilent(async <T>(method: string, ask: (server: Server) => Promise<T>) => {
    try {
      return await pool.call(method, ask);
    } catch (error) {
      if (error instanceof RpcUnreachableError) throw new NoAnswerError(error.message);
      throw error;
    }
  });
  const askHorizon = untilSilent(async <T>(path: string): Promise<T | null> => {
    let reason = "";
    for (let attempt = 0; attempt <= settings.retries; attempt++) {
      if (attempt > 0) await sleep(settings.backoffMs * 2 ** (attempt - 1));
      try {
        const response = await request(`${settings.horizon}${path}`, { signal: AbortSignal.timeout(settings.timeoutMs) });
        if (response.ok) return (await response.json()) as T;
        if (response.status === 404) return null;
        reason = `HTTP ${response.status}`;
      } catch (error) {
        reason = String(error);
      }
    }
    throw new NoAnswerError(`Horizon: ${reason}`);
  });

  return {
    transaction: (hash) =>
      askRpc("getTransaction", async (server) => {
        const answer = await server._getTransaction(hash);
        return answer.status === "NOT_FOUND" ? null : answer;
      }),
    async codeHash(contract) {
      try {
        const { executable } = await askRpc("getLedgerEntries", async (server) => {
          try {
            return await server.getContractInstance(contract);
          } catch (error) {
            if (errorCode(error) === 404) throw new ContractNotFoundError(contract);
            throw error;
          }
        });
        return executable.type === "contractExecutableWasm" ? Buffer.from(executable.value.value).toString("hex") : "of the network";
      } catch (error) {
        if (error instanceof ContractNotFoundError) return null;
        throw error;
      }
    },
    horizonTransaction: (hash) => askHorizon<HorizonTransaction>(`/transactions/${hash}`),
    async horizonRange() {
      const root = await askHorizon<{ history_elder_ledger: number; history_latest_ledger: number }>("/");
      if (root === null) throw new NoAnswerError("Horizon has no root page");
      return { first: root.history_elder_ledger, last: root.history_latest_ledger };
    },
  };
}

/** Repeats the first `NoAnswerError` for every later question. */
function untilSilent<F extends (...args: never[]) => Promise<unknown>>(ask: F): F {
  let silent: NoAnswerError | undefined;
  return (async (...args: Parameters<F>) => {
    if (silent) throw silent;
    try {
      return await ask(...args);
    } catch (error) {
      if (error instanceof NoAnswerError) silent = error;
      throw error;
    }
  }) as F;
}

/** Starts `work` on the items in order, at most `limit` at a time, and gives one promise for each. */
export function inTurns<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R>[] {
  const running: Promise<unknown>[] = Array.from({ length: limit }, () => Promise.resolve());
  const results = items.map((item, index) => {
    const lane = index % limit;
    const result = running[lane]!.then(() => work(item));
    running[lane] = result.catch(() => undefined);
    return result;
  });
  // The caller awaits them one by one. A later one may fail before its turn.
  for (const result of results) result.catch(() => undefined);
  return results;
}
