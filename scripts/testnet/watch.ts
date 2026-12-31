/**
 * `wira watch` on testnet: three customers pay six times in two tokens, and the process is killed in the middle.
 *
 * The process is a real one, ended with SIGKILL just before it sends a `sweep`. Three of the payments arrive while nothing
 * runs. Every run makes a new receiver, new keys and new ids. The keys stay in memory and are never printed.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { Address, Keypair, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import { depositAddress, encodeMuxed, RpcPool, twinAddress } from "@wira/core";
import { newReceiver } from "@wira/core/deposit-demo";
import { DEMO_UNIT, TestnetClient } from "@wira/core/router-demo";
import type { WatchedPayment } from "@wira/core/watch";
import { loadConfig, loadDeployment } from "./files.js";
import { expectBuild, run, show, step, units } from "./run.js";

const MAIN = fileURLToPath(new URL("../../../packages/cli/dist/main.js", import.meta.url));
/** Longest wait for a line of the process. */
const PATIENCE_MS = 60_000;

const address = (value: string) => new Address(value).toScVal();
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });

/** The command as a process of its own, with the lines it prints. */
class Process {
  private readonly child: ChildProcess;
  private readonly lines: string[] = [];
  private wake: () => void = () => undefined;
  readonly ended: Promise<number | null>;

  constructor(args: string[], secret: string) {
    this.child = spawn(process.execPath, [MAIN, "watch", ...args], {
      env: { ...process.env, WIRA_SWEEPER_SECRET: secret },
      stdio: ["ignore", "pipe", "inherit"],
    });
    createInterface({ input: this.child.stdout! }).on("line", (line) => {
      console.log(`    | ${line}`);
      this.lines.push(line);
      this.wake();
    });
    this.ended = new Promise((resolve) => this.child.once("exit", (code) => (resolve(code), this.wake())));
  }

  /** Waits until `count` lines start with `label`. */
  async saw(label: string, count = 1): Promise<void> {
    const limit = Date.now() + PATIENCE_MS;
    while (this.lines.filter((line) => line.startsWith(label)).length < count) {
      if (this.child.exitCode !== null) throw new Error("wira watch ended too early");
      if (Date.now() > limit) throw new Error(`wira watch did not print "${label}" ${count} times`);
      await Promise.race([new Promise<void>((resolve) => (this.wake = resolve)), new Promise((resolve) => setTimeout(resolve, 1000))]);
    }
  }

  async end(signal: "SIGKILL" | "SIGTERM"): Promise<number | null> {
    this.child.kill(signal);
    return this.ended;
  }
}

await run(async () => {
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const { router, sample_token, sample_muxed_token, deposit_factory, twin_factory } = loadDeployment();
  const builds = Promise.all([router, sample_token, sample_muxed_token, deposit_factory, twin_factory].map((part) => expectBuild(pool, part)));
  const plain = sample_token.contract;
  const muxed = sample_muxed_token.contract;
  const receiver = newReceiver();

  step("1. Three customers with test tokens, and an account that only pays fees");
  const sweeper = Keypair.random();
  const customers = [1, 2, 3].map(() => {
    const key = Keypair.random();
    return { id: String(randomBytes(8).readBigUInt64BE()), from: key.publicKey(), client: new TestnetClient(pool, passphrase, key) };
  });
  const [ada, ben, cleo] = customers as [(typeof customers)[0], (typeof customers)[0], (typeof customers)[0]];
  type Customer = typeof ada;
  /** A new account, then its tokens. The accounts do not wait for each other. */
  const prepare = async ({ client, from }: Customer, ...tokens: [string, bigint][]) => {
    await client.fund();
    for (const [token, amount] of tokens) await client.call(token, "mint", address(from), i128(amount * DEMO_UNIT));
  };
  const prepared = Promise.all([prepare(ada, [plain, 11n]), prepare(ben, [plain, 20n], [muxed, 2n]), prepare(cleo, [muxed, 30n], [plain, 3n])]);
  await new TestnetClient(pool, passphrase, sweeper).fund();
  show("receiver", receiver);
  for (const { id } of customers) show("customer", id);

  const folder = mkdtempSync(join(tmpdir(), "wira-watch-"));
  try {
    const list = join(folder, "customers.json");
    writeFileSync(list, JSON.stringify({ receiver, tokens: [plain, muxed], customers: customers.map(({ id }) => id) }));
    const start = () => new Process([list, "--out", folder], sweeper.secret());

    const transfer = ({ client, from }: Customer, contract: string, to: string, amount: bigint) =>
      client.call(contract, "transfer", address(from), address(to), i128(amount * DEMO_UNIT));
    const deposit = ({ id }: Customer) => depositAddress(passphrase, deposit_factory.contract, receiver, id);
    const withId = ({ id }: Customer) => encodeMuxed(receiver, id);

    step("2. wira watch starts, and each customer pays in another way");
    const first = start();
    await Promise.all([first.saw("watching"), builds, prepared]);
    await Promise.all([
      transfer(ben, twinAddress(passphrase, twin_factory.contract, plain), withId(ben), 20n),
      transfer(cleo, muxed, withId(cleo), 30n),
      transfer(ada, plain, deposit(ada), 10n),
    ]);
    await first.saw("sweeping");
    await first.end("SIGKILL");
    show("killed", "with SIGKILL, while it empties a deposit address");

    step("3. Each customer pays again while nothing runs");
    await Promise.all([
      transfer(ada, plain, deposit(ada), 1n),
      transfer(ben, muxed, deposit(ben), 2n),
      cleo.client.call(router.contract, "pay", address(plain), address(cleo.from), address(withId(cleo)), i128(3n * DEMO_UNIT)),
    ]);
    show("paid", "3 times");

    step("4. wira watch starts again in the same folder");
    const second = start();
    const read = () => readFileSync(join(folder, "payments.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as WatchedPayment);
    const expected = 66n * DEMO_UNIT;
    const total = (lines: WatchedPayment[]) => lines.reduce((sum, { amount }) => sum + BigInt(amount), 0n);
    for (let paid = 1; total(read()) < expected; paid++) await second.saw("paid", paid);
    const code = await second.end("SIGTERM");
    if (code !== 0) throw new Error(`wira watch ended with code ${code}`);

    step("5. The ledger next to the balances on testnet");
    const lines = read();
    const sums = (id: string, token: string) => total(lines.filter((line) => line.id === id && line.token === token));
    const owed: [string, Customer, string, bigint][] = [
      ["1, WMOCK", ada, plain, 11n], ["2, WMOCK", ben, plain, 20n], ["2, WMOCKM", ben, muxed, 2n], ["3, WMOCK", cleo, plain, 3n], ["3, WMOCKM", cleo, muxed, 30n],
    ];
    for (const [name, { id }, token, amount] of owed) {
      show(name, `${units(sums(id, token))} in the ledger, ${units(amount * DEMO_UNIT)} paid`);
      if (sums(id, token) !== amount * DEMO_UNIT) throw new Error("the ledger and the payments differ");
    }
    if (new Set(lines.map(({ event }) => event)).size !== lines.length) throw new Error("a payment is in the ledger twice");
    for (const token of [plain, muxed]) {
      const held = BigInt(scValToNative(await ada.client.read(token, "balance", address(receiver))));
      if (held !== total(lines.filter((line) => line.token === token))) throw new Error("the receiver holds another amount");
    }
    console.log("\nNothing is missing and nothing is counted twice: the receiver holds what the ledger says.");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
