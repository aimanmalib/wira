/** The claims of `deployments/claims.json`, checked against answers that are saved here. Nothing here asks the network. */
import { readdirSync, readFileSync } from "node:fs";
import type { Api, Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it, vi } from "vitest";
import claimsFile from "../../../deployments/claims.json" with { type: "json" };
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { inTurns, networkSources } from "../src/claim-sources.js";
import {
  checkContract, checkTransaction, claimLine, claimTotals, NoAnswerError, transactionProblem, type Claims, type Sources, type Verdict,
} from "../src/onchain-claims.js";
import type { WalletRun } from "../src/wallet-run.js";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const claims = claimsFile as Claims;
const walletRun = JSON.parse(read("fixtures/wallet/varial-5.55.0.json")) as WalletRun;
const saved = (hash: string) => JSON.parse(read(`deployments/testnet-evidence/${hash}.json`)) as Api.RawGetTransactionResponse;
const hashes = readdirSync(new URL("../../../deployments/testnet-evidence/", import.meta.url)).map((file) => file.replace(".json", ""));
const all = [...claims.contracts, ...claims.transactions];
const isContract = (claim: (typeof all)[number]) => "wasm" in claim;
const check = (claim: (typeof all)[number], from: Sources) =>
  "wasm" in claim ? checkContract(claim, from) : checkTransaction(claim, from);

const silent = () => Promise.reject(new NoAnswerError("no answer"));
/** Both endpoints as they answer today. */
const live: Sources = {
  transaction: async (hash) => (hashes.includes(hash) ? saved(hash) : null),
  codeHash: async (contract) => claims.contracts.find((entry) => entry.contract === contract)?.wasm_hash ?? null,
  horizonTransaction: async (hash) => {
    if (!hashes.includes(hash)) return null;
    const { ledger, resultXdr } = saved(hash);
    return { successful: true, ledger: ledger!, result_xdr: resultXdr! };
  },
  horizonRange: async () => ({ first: 1, last: 7_000_000 }),
  saved: (hash) => (hashes.includes(hash) ? saved(hash) : null),
  listedHash: (wasm) => read("fixtures/own-wasm/SHA256SUMS").split("\n").find((line) => line.endsWith(`  ${wasm}`))?.slice(0, 64),
};
/** Stellar RPC after a week: it forgot the transactions, and the unused contracts are archived. */
const later: Sources = { ...live, transaction: async () => null, codeHash: async () => null };
const nobody: Sources = { ...live, transaction: silent, codeHash: silent, horizonTransaction: silent, horizonRange: silent };

const payment = claims.transactions.find(({ tx }) => tx === deployment.demo.router_pay_tx)!;
const router = claims.contracts.find(({ contract }) => contract === deployment.router.contract)!;
const stranger = claims.transactions.find(({ not_from }) => not_from)!;

describe("deployments/claims.json", () => {
  it("claims each transaction with a saved answer, and no other", () => {
    expect([...new Set(claims.transactions.map(({ tx }) => tx))].sort()).toEqual(hashes.sort());
    expect(new Set(all.map(({ claim }) => claim)).size).toBe(all.length);
  });

  it("claims each contract of deployments/testnet.json, with its code", () => {
    const { router, sample_token, receiver, sample_muxed_token, deposit_factory, twin_factory, sample_twin, deposit_demo } = deployment;
    const deployed = [router, sample_token, receiver, sample_muxed_token, deposit_factory, twin_factory].map((part) => [part.contract, part.wasm_hash]);
    const opened = [
      [sample_twin.contract, twin_factory.twin_wasm_hash],
      [deposit_demo.deposit, deposit_factory.deposit_wasm_hash],
    ];
    expect(claims.contracts.map(({ contract, wasm_hash }) => [contract, wasm_hash]).sort()).toEqual([...deployed, ...opened].sort());
  });

  it.each(["README.md", "docs/onchain.md"])("has every testnet contract and transaction that %s names", (file) => {
    const known = JSON.stringify(claims);
    // The other contracts in these texts are tokens and holders on mainnet, which the atlas or a fixture lists.
    const mainnet = read("atlas/mainnet.json") + readdirSync(new URL("../../../fixtures/", import.meta.url)).filter((name) => name.endsWith(".json")).map((name) => read(`fixtures/${name}`)).join();
    const names = [...new Set(read(file).match(/\b(?:[0-9a-f]{64}|C[A-Z2-7]{55})\b/g))];
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((name) => !known.includes(name) && !(name.startsWith("C") && mainnet.includes(name)))).toEqual([]);
  });

  it("names the id of each recorded payment, in the event and in the sentence", () => {
    const { demo, comparison, deposit_demo, twin_demo } = deployment;
    const paid: [string, string][] = [
      [demo.router_pay_tx, demo.id], [demo.sac_pay_tx, demo.id], [comparison.pay_tx, comparison.id], [twin_demo.pay_tx, twin_demo.id],
      ...deposit_demo.payments.map(({ sweep_tx }): [string, string] => [sweep_tx, deposit_demo.id]),
      [walletRun.deposit.sweep_tx, walletRun.deposit.id], [walletRun.page.tx!, walletRun.page.id], [walletRun.fixed.tx!, walletRun.fixed.id],
    ];
    const named = claims.transactions.filter(({ events, not_from }) => !not_from && events.some(({ id }) => id !== null));
    expect(named.map(({ tx, events }) => [tx, events.find(({ id }) => id !== null)!.id]).sort()).toEqual(paid.sort());
    for (const { claim, events } of named) expect(claim).toContain(events.find(({ id }) => id !== null)!.id);
  });

  it("says that a stranger called sweep, and that the money went to the recipient", () => {
    const { payer, sweeper, deposit, payments } = deployment.deposit_demo;
    const recipient = deployment.receiver.contract;
    expect(stranger).toMatchObject({ tx: payments[0]!.sweep_tx, source: sweeper, not_from: [payer, recipient] });
    expect(stranger.events[0]).toMatchObject({ name: "transfer", addresses: [deposit, recipient], amount: payments[0]!.amount });
  });
});

describe("a claim", () => {
  it.each(all)("$claim: holds with either source, and is skipped without both", async (claim) => {
    expect(await check(claim, live)).toEqual({ result: "ok", by: "Stellar RPC" });
    expect(await check(claim, later)).toEqual({ result: "ok", by: "Horizon, with the saved answer" });
    expect(await check(claim, { ...later, transaction: silent, codeHash: silent })).toMatchObject({ result: "ok" });
    expect(await check(claim, nobody)).toMatchObject({ result: "skipped" });
  });

  it.each(all)("$claim: is refuted under another hash", async (claim) => {
    const other = isContract(claim) ? { ...claim, wasm_hash: "0".repeat(64) } : { ...claim, tx: claim.tx.replace(/^./, (c) => (c === "0" ? "1" : "0")) };
    for (const from of [live, later]) expect(await check(other as typeof claim, from)).toMatchObject({ result: "refuted" });
  });

  it("is skipped once testnet started again, and refuted when the ledger is there without it", async () => {
    const unknown = { ...later, horizonTransaction: async () => null };
    expect(await checkTransaction(payment, unknown)).toMatchObject({ result: "refuted" });
    const reset = { ...unknown, horizonRange: async () => ({ first: 1, last: payment.ledger - 1 }) };
    expect(await checkTransaction(payment, reset)).toMatchObject({ result: "skipped" });
    const earlier = { ...unknown, horizonRange: async () => ({ first: 1, last: router.ledger - 1 }) };
    expect(await checkContract(router, earlier)).toMatchObject({ result: "skipped" });
    expect(await checkContract(router, unknown)).toMatchObject({ result: "refuted" });
    const pruned = { ...unknown, horizonRange: async () => ({ first: payment.ledger + 1, last: payment.ledger + 9 }) };
    expect(await checkTransaction(payment, pruned)).toMatchObject({ result: "skipped" });
  });

  it("is refuted when the network reports a failure or another ledger", async () => {
    const failed = { ...live, transaction: async () => ({ ...saved(payment.tx), status: "FAILED" }) as Api.RawGetTransactionResponse };
    expect(await checkTransaction(payment, failed)).toMatchObject({ result: "refuted", reason: "the network says FAILED" });
    const horizon = (change: object) => ({ ...later, horizonTransaction: async (hash: string) => ({ ...(await live.horizonTransaction(hash))!, ...change }) });
    expect(await checkTransaction(payment, horizon({ successful: false }))).toMatchObject({ result: "refuted" });
    expect(await checkTransaction(payment, horizon({ ledger: 1 }))).toMatchObject({ result: "refuted" });
  });

  it("is refuted when the saved answer is missing, of another transaction, or not what Horizon reports", async () => {
    const from = (answer: Api.RawGetTransactionResponse | null) => checkTransaction(payment, { ...later, saved: () => answer });
    expect(await from(null)).toMatchObject({ result: "refuted" });
    expect(await from(saved(deployment.demo.sac_pay_tx))).toMatchObject({ reason: "the saved answer is of another transaction" });
    const events = saved(deployment.comparison.pay_tx).events!;
    expect(await from({ ...saved(payment.tx), events })).toMatchObject({ reason: "the saved answer is not what Horizon reports" });
  });

  it("is refuted when a contract runs other code, or the listed build changed", async () => {
    expect(await checkContract(router, { ...live, codeHash: async () => "0".repeat(64) })).toMatchObject({ result: "refuted" });
    expect(await checkContract(router, { ...live, listedHash: () => "0".repeat(64) })).toMatchObject({ result: "refuted" });
    const other = "0".repeat(64);
    const created = await checkContract({ ...router, wasm_hash: other }, { ...later, listedHash: () => other });
    expect(created).toMatchObject({ result: "refuted", reason: `it was created with the code ${router.wasm_hash}` });
    expect(await checkContract({ ...router, contract: deployment.sample_token.contract }, later)).toMatchObject({ result: "refuted" });
  });

  it("compares the ledger, the sender, the returned value and each part of the events", () => {
    const answer = saved(payment.tx);
    expect(transactionProblem(payment, answer)).toBeNull();
    expect(transactionProblem({ ...payment, tx: stranger.tx }, answer)).toBe("the answer is of another transaction");
    expect(transactionProblem({ ...payment, ledger: 1 }, answer)).toContain("ledger");
    expect(transactionProblem({ ...payment, source: deployment.deployer }, answer)).toContain("sent by");
    expect(transactionProblem({ ...payment, events: payment.events.slice(1) }, answer)).toContain("events");
    const last = payment.events.at(-1)!;
    for (const change of [{ id: "1" }, { amount: "1" }, { name: "transfer" }, { contract: router.contract.replace(/.$/, "A") }, { addresses: [] }]) {
      expect(transactionProblem({ ...payment, events: [...payment.events.slice(0, -1), { ...last, ...change }] }, answer)).toContain("events");
    }
    const upload = claims.transactions.find(({ returns }) => returns)!;
    expect(transactionProblem({ ...upload, returns: "0".repeat(64) }, saved(upload.tx))).toContain("returned");
  });

  it("does not accept a sweep by a party, or a call that carried an authorization", () => {
    expect(transactionProblem({ ...stranger, not_from: [stranger.source] }, saved(stranger.tx))).toContain("one of the parties");
    expect(transactionProblem({ ...payment, not_from: [] }, saved(payment.tx))).toContain("authorization");
  });
});

describe("the endpoints", () => {
  const settings = { horizon: "https://horizon.test", timeoutMs: 1000, concurrency: 2, retries: 1, backoffMs: 1 };
  const sleep = async () => undefined;
  const open = (server: object, fetch: () => Promise<Response>) =>
    networkSources(["https://rpc.test"], settings, { connect: () => server as Server, fetch, sleep });
  const noFetch = () => Promise.reject(new Error("not asked"));

  it("a transaction that RPC forgot is null, and Horizon is asked for it", async () => {
    const _getTransaction = vi.fn(async () => ({ status: "NOT_FOUND" }));
    const asked: string[] = [];
    const known = await live.horizonTransaction(payment.tx);
    const fetch = (async (url: string) => (asked.push(url), Response.json(known))) as unknown as () => Promise<Response>;
    const from = { ...live, ...open({ _getTransaction }, fetch) };
    expect(await from.transaction(payment.tx)).toBeNull();
    expect(await checkTransaction(payment, from)).toEqual({ result: "ok", by: "Horizon, with the saved answer" });
    expect(asked).toEqual([`https://horizon.test/transactions/${payment.tx}`]);
  });

  it("reads the code of a contract, and null when there is none", async () => {
    const executable = { type: "contractExecutableWasm", value: { value: Buffer.from(router.wasm_hash, "hex") } };
    expect(await open({ getContractInstance: async () => ({ executable }) }, noFetch).codeHash(router.contract)).toBe(router.wasm_hash);
    expect(await open({ getContractInstance: () => Promise.reject({ code: 404, message: "none" }) }, noFetch).codeHash(router.contract)).toBeNull();
  });

  it("Horizon says null for 404 only, and a source without an answer is asked once", async () => {
    expect(await open({}, async () => new Response("", { status: 404 })).horizonTransaction("a")).toBeNull();
    const fetch = vi.fn(async () => new Response("", { status: 503 }));
    const _getTransaction = vi.fn(() => Promise.reject(new Error("down")));
    const from = { ...live, ...open({ _getTransaction }, fetch) };
    for (const claim of claims.transactions.slice(0, 3)) expect(await checkTransaction(claim, from)).toMatchObject({ result: "skipped" });
    expect(_getTransaction).toHaveBeenCalledTimes(settings.retries + 1);
    expect(fetch).toHaveBeenCalledTimes(settings.retries + 1);
  });

  it("no more than the limit is asked at a time, and the order stays", async () => {
    let active = 0;
    let most = 0;
    const answers = inTurns([5, 1, 3, 2], 2, async (ms) => {
      most = Math.max(most, ++active);
      await new Promise((done) => setTimeout(done, ms));
      active--;
      if (ms === 1) throw new Error("one");
      return ms;
    });
    const settled = await Promise.allSettled(answers);
    expect(settled.map((answer) => (answer.status === "fulfilled" ? answer.value : "failed"))).toEqual([5, "failed", 3, 2]);
    expect(most).toBe(2);
  });
});

describe("the lines", () => {
  const ok: Verdict = { result: "ok", by: "Stellar RPC" };
  const no: Verdict = { result: "refuted", reason: "why" };
  const none: Verdict = { result: "skipped", reason: "nobody" };

  it("say who answered, or why it does not hold", () => {
    expect(claimLine("A", ok)).toBe("ok       A (Stellar RPC)");
    expect(claimLine("A", no)).toBe("FAILED   A (why)");
    expect(claimLine("A", none)).toBe("skipped  A (nobody)");
  });

  it("count what was skipped apart from what passed", () => {
    expect(claimTotals([ok, ok]).text).toBe("PASS 2/2");
    expect(claimTotals([ok, none])).toEqual({ text: "PASS 1/1, 1 skipped", refuted: 0, skipped: 1 });
    expect(claimTotals([ok, no, none])).toEqual({ text: "FAIL 1/2, 1 skipped", refuted: 1, skipped: 1 });
    expect(claimTotals([none]).text).toBe("SKIPPED 0/0, 1 skipped");
  });
});
