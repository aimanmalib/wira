import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ExitCode } from "../src/exit.js";
import { repoPath } from "../src/files.js";
import { runVerify } from "../src/verify.js";
import { loadWallet } from "../src/wallet-files.js";
import { loadRunAnswer, loadRunContracts, loadWalletRun, WALLET_RUN, walletRunProblems, type WalletRun } from "../src/wallet-run.js";

vi.mock("../src/wallet-run.js", { spy: true });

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
    ["not to the twin for this customer", (copy) => { copy.page.contract = copy.refused.contract; }],
    ["not to the twin for this customer", (copy) => { copy.page.to = copy.memo.to; }],
    ["no saved payment from the page", (copy) => { copy.page.tx = copy.deposit.tx; }],
    ["no saved payment from the page", (copy) => { copy.page.ledger += 1; }],
    ["the event of the twin names another customer or amount", (copy) => { copy.page.amount = "1"; }],
    ["changed token is not to this customer", (copy) => { copy.fixed.contract = copy.refused.contract; }],
    ["changed token is not to this customer", (copy) => { copy.fixed.to = copy.memo.to; }],
    ["no saved payment of the changed token", (copy) => { copy.fixed.tx = copy.page.tx; }],
    ["no saved payment of the changed token", (copy) => { copy.fixed.ledger += 1; }],
    ["no saved payment of the changed token", (copy) => { copy.fixed.payer = contracts.deployer; }],
    ["the event of the changed token names another customer or amount", (copy) => { copy.fixed.amount = "1"; }],
  ])("is refused when it is not so: %s", (problem, change) => {
    expect(after(change).join("\n")).toContain(problem);
  });

  it("does not take a transaction that failed, or one that is filed under another hash", () => {
    const { tx, sweep_tx } = run.deposit;
    const failed = (hash: string) => ({ ...loadRunAnswer(hash)!, ...(hash === tx && { status: "FAILED" }) }) as ReturnType<typeof loadRunAnswer>;
    expect(walletRunProblems(run, wallet, contracts, failed)).toEqual(["no saved payment of the wallet's account"]);
    const other = "0".repeat(64);
    const renamed = { ...run, deposit: { ...run.deposit, sweep_tx: other } };
    const filed = (hash: string) => loadRunAnswer(hash === other ? sweep_tx : hash);
    expect(walletRunProblems(renamed, wallet, contracts, filed)).toContain("no saved sweep by another account");
  });

  it("makes wira verify --offline fail when it does not hold", async () => {
    const lines: string[] = [];
    vi.spyOn(console, "log").mockImplementation((line) => void lines.push(String(line)));
    const verify = () => runVerify([], { offline: true });
    expect(await verify()).toBe(ExitCode.ok);
    vi.mocked(loadWalletRun).mockReturnValue({ ...run, twin: run.refused.contract });
    expect(await verify()).toBe(ExitCode.differs);
    expect(lines).toContain("DIFFERENT  wallet run: the twin is not the one of the sample token");
    vi.restoreAllMocks();
  });

  it("holds nothing that reads like a recovery phrase or a secret key", () => {
    const text = readFileSync(repoPath(WALLET_RUN), "utf8");
    expect(text).not.toMatch(/(?:\b[a-z]{3,8}\b[ ,"]+){11}\b[a-z]{3,8}\b/);
    expect(text).not.toMatch(/\bS[A-Z2-7]{55}\b/);
  });
});
