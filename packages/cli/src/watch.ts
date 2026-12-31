import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { Keypair } from "@stellar/stellar-sdk/base";
import { RpcPool, type NetworkDeployment } from "@wira/core";
import { keySigner, TestnetClient } from "@wira/core/testnet-client";
import { cappedSigner, factorySweeper, readWatchList, watch, WatchError, Watcher } from "@wira/core/watch";
import { ExitCode, UsageError } from "./exit.js";
import { loadConfig, repoPath } from "./files.js";
import type { Flags } from "./flags.js";
import { LEDGER, openWatchFolder } from "./watch-files.js";

/** The factories are on this network only. */
const NETWORK = "testnet";
/** The account that pays for `sweep`. It never holds the money of a customer. */
export const SECRET = "WIRA_SWEEPER_SECRET";

/** Runs until SIGINT or SIGTERM. */
export async function runWatch(args: string[], flags: Flags): Promise<number> {
  const [file] = args;
  if (file === undefined || args.length > 1 || flags.out === undefined) throw new UsageError('"watch" needs one file and --out <directory>');
  const startLedger = flags.ledger === undefined ? undefined : Number(flags.ledger);
  if (startLedger !== undefined && !(Number.isInteger(startLedger) && startLedger > 0)) throw new UsageError("--ledger must be a positive integer");
  const list = readWatchList(readJson(file));
  const key = sweeperKey();

  const config = loadConfig();
  const { passphrase, rpc } = config.networks[NETWORK]!;
  const deployment = JSON.parse(readFileSync(repoPath(`deployments/${NETWORK}.json`), "utf8")) as Required<NetworkDeployment>;
  const contracts = {
    router: deployment.router.contract,
    factory: deployment.deposit_factory.contract,
    twinFactory: deployment.twin_factory.contract,
  };

  const stop = new AbortController();
  for (const name of ["SIGINT", "SIGTERM"] as const) process.once(name, () => stop.abort());
  const { signal } = stop;
  const pool = new RpcPool(flags.rpc === undefined ? rpc : [flags.rpc], config.rpc);
  const client = new TestnetClient(pool, passphrase, cappedSigner(keySigner(key), config.watch), signal);
  const say = (label: string, text: string) => console.log(`${label.padEnd(9)} ${text}`);
  const onProblem = (message: string) => say("again", message);

  const folder = openWatchFolder(flags.out);
  try {
    if (!(await client.exists())) throw new WatchError(`${key.publicKey()} is not on ${NETWORK}. Fund it at https://friendbot.stellar.org`);
    const watcher = await Watcher.open(
      {
        pool, passphrase, list, contracts, store: folder, sweeper: factorySweeper(client, contracts.factory), retryMs: config.watch.retryMs, signal,
        onPayment: ({ id, amount, token, via, tx, listed }) => say("paid", `${id}${listed ? "" : " (not in the list)"}  ${amount} of ${token}  ${via}  ${tx}`),
        onSweep: ({ id, token }, tx) => say(tx === null ? "sweeping" : "swept", tx ?? `the deposit address of ${id}, ${token}`),
        onProblem,
      },
      startLedger,
    );
    say("watching", `${list.receiver} on ${NETWORK}: ${list.customers.length} customers, ${list.tokens.length} tokens`);
    await watch(watcher, (paused) => sleep(config.watch.pollMs, undefined, { signal: paused }), signal, onProblem);
    say("stopped", `${folder.payments().length} payments in ${flags.out}/${LEDGER}`);
    return ExitCode.ok;
  } catch (error) {
    if (signal.aborted) return ExitCode.ok;
    throw error;
  } finally {
    folder.close();
  }
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new WatchError(`${file}: ${(error as Error).message}`);
  }
}

/** The value of the variable is never printed, also when it is wrong. */
function sweeperKey(): Keypair {
  const secret = process.env[SECRET];
  if (!secret) throw new WatchError(`Set ${SECRET} to the secret key of a ${NETWORK} account that pays the fees`);
  try {
    return Keypair.fromSecret(secret);
  } catch {
    throw new WatchError(`${SECRET} is not a secret key`);
  }
}
