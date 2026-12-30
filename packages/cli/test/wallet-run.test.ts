import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { repoPath } from "../src/files.js";
import { loadWallet } from "../src/wallet-files.js";
import { loadRunAnswer, loadRunContracts, WALLET_RUN, walletRunProblems, type WalletRun } from "../src/wallet-run.js";

const { wallet, run } = loadWallet();
const contracts = loadRunContracts();
const after = (change: (copy: WalletRun) => void) => {
  const copy = structuredClone(run);
  change(copy);
  return walletRunProblems(copy, wallet, contracts);
};

describe("the recorded run of the wallet", () => {
  it("follows from the settings, the contracts on testnet and the saved transactions", () => {
    expect(walletRunProblems(run, wallet, contracts)).toEqual([]);
  });

  it.each<[string, (copy: WalletRun) => void]>([
    ["another build of the wallet", (copy) => { copy.wallet.sha256 = "0".repeat(64); }],
    ["the refused payment", (copy) => { copy.refused.contract = copy.twin; }],
    ["the twin is not the one", (copy) => { copy.twin = copy.refused.contract; }],
    ["the twin was sent to someone else", (copy) => { copy.memo.memo = "7"; }],
    ["the wallet asked about another destination", (copy) => { copy.memo.asked_to = copy.memo.to; }],
    ["the deposit address is of another customer", (copy) => { copy.deposit.customer = copy.memo.to; }],
    ["the deposit address is not the computed one", (copy) => { copy.deposit.address = copy.twin; }],
    ["no saved payment of the wallet's account", (copy) => { copy.deposit.tx = copy.deposit.sweep_tx; }],
    ["no saved payment of the wallet's account", (copy) => { copy.payer = contracts.deployer; }],
    ["no saved sweep by another account", (copy) => { copy.deposit.sweep_tx = copy.deposit.tx; }],
    ["names another customer or amount", (copy) => { copy.deposit.amount = "1"; }],
  ])("is refused when it is not so: %s", (problem, change) => {
    expect(after(change).join("\n")).toContain(problem);
  });

  it("does not take an answer that is filed under another hash", () => {
    const swapped = (hash: string) => loadRunAnswer(hash === run.deposit.tx ? run.deposit.sweep_tx : hash);
    expect(walletRunProblems({ ...run, payer: "" }, wallet, contracts, swapped).join("\n")).toContain("no saved payment");
    const answer = { ...loadRunAnswer(run.deposit.sweep_tx)!, status: "FAILED" };
    expect(walletRunProblems(run, wallet, contracts, () => answer as ReturnType<typeof loadRunAnswer>)).not.toEqual([]);
  });

  it("holds nothing that reads like a recovery phrase or a secret key", () => {
    const text = readFileSync(repoPath(WALLET_RUN), "utf8");
    expect(text).not.toMatch(/(?:\b[a-z]{3,8}\b[ ,"]+){11}\b[a-z]{3,8}\b/);
    expect(text).not.toMatch(/\bS[A-Z2-7]{55}\b/);
  });
});
