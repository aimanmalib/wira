/** The recorded run of `npm run demo:wallet`: what a wallet did with a customer number on testnet. */
import { existsSync, readFileSync } from "node:fs";
import { Networks, TransactionBuilder, xdr, type Transaction } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { depositAddress, encodeMuxed, type WalletConfig } from "@wira/core";
import { creditedEvent } from "@wira/core/deposit-demo";
import { idEvent } from "@wira/core/router-demo";
import { twinEvent } from "@wira/core/twin-demo";
import { repoPath } from "./files.js";

export const WALLET_RUN = "fixtures/wallet/varial-5.55.0.json";

/** A payment that the wallet signed, and whose event names the customer. */
interface Paid {
  recorded_at: string;
  payer: string;
  contract: string;
  to: string;
  id: string;
  amount: string;
  tx: string;
  ledger: number;
}

/** The twin as the token to send. The wallet took the destination, and its server did not prepare the payment. */
export interface TwinAttempt {
  /** What was typed: an M address, or an account next to `memo`. */
  to: string;
  memo?: string;
  id: string;
  /** The destination that the wallet asked its server about. */
  asked_to: string;
  /** What the screen says, and what the server answered. */
  shown: string;
  answer: string;
}

export interface WalletRun {
  recorded_at: string;
  network: "testnet";
  wallet: { name: string; version: string; build: string; sha256: string };
  payer: string;
  /** The sample token itself, to the M address of the customer. */
  refused: { contract: string; to: string; text: string };
  twin: string;
  muxed: TwinAttempt;
  memo: TwinAttempt;
  /** The sample token to the deposit address of the customer, and the `sweep` by another account. */
  deposit: {
    factory: string;
    customer: string;
    id: string;
    address: string;
    amount: string;
    tx: string;
    ledger: number;
    sweep_tx: string;
    sweep_ledger: number;
  };
  /** A payment link of the site, for the same customer. The page prepared the call of the twin, and the wallet signed it. */
  page: Paid;
  /** The second sample token, whose parameter has the name that the wallet looks for, to the M address of the customer. */
  fixed: Paid;
}

/** The contracts of `deployments/testnet.json` that the run used. */
export interface RunContracts {
  deployer: string;
  sample_token: { contract: string };
  sample_muxed_token: { contract: string };
  sample_twin: { contract: string };
  deposit_factory: { contract: string };
}

const readJson = <T>(file: string) => JSON.parse(readFileSync(repoPath(file), "utf8")) as T;

export const loadWalletRun = () => readJson<WalletRun>(WALLET_RUN);
export const loadRunContracts = () => readJson<RunContracts>("deployments/testnet.json");

export function loadRunAnswer(hash: string): Api.RawGetTransactionResponse | null {
  const file = `deployments/testnet-evidence/${hash}.json`;
  return existsSync(repoPath(file)) ? readJson(file) : null;
}

/** What in the run does not follow from the settings, the contracts on testnet and the saved answers. Needs no network. */
export function walletRunProblems(
  run: WalletRun,
  settings: WalletConfig,
  contracts: RunContracts,
  answerOf: (hash: string) => Api.RawGetTransactionResponse | null = loadRunAnswer,
): string[] {
  const problems: string[] = [];
  const expect = (holds: boolean, problem: string) => {
    if (!holds) problems.push(problem);
  };
  const { wallet, payer, refused, twin, muxed, memo, deposit, page, fixed } = run;
  const { id } = deposit;
  const customer = encodeMuxed(contracts.deployer, BigInt(id));
  const factory = contracts.deposit_factory.contract;

  expect(wallet.version === settings.version && wallet.sha256 === settings.build.sha256, "another build of the wallet");
  expect(refused.contract === contracts.sample_token.contract && refused.to === customer, "the refused payment is not the sample token to this customer");
  expect(twin === contracts.sample_twin.contract, "the twin is not the one of the sample token");
  expect(muxed.to === customer && memo.to === contracts.deployer && memo.memo === id, "the twin was sent to someone else");
  expect([muxed, memo].every((sent) => sent.asked_to === customer && sent.id === id), "the wallet asked about another destination");
  expect(deposit.factory === factory && deposit.customer === customer, "the deposit address is of another customer");
  expect(deposit.address === depositAddress(Networks.TESTNET, factory, contracts.deployer, BigInt(id)), "the deposit address is not the computed one");

  const paid = readAnswer(deposit.tx, answerOf);
  const swept = readAnswer(deposit.sweep_tx, answerOf);
  expect(paid?.source === payer && paid.ledger === deposit.ledger, "no saved payment of the wallet's account");
  expect(swept !== null && swept.source !== payer && swept.ledger === deposit.sweep_ledger, "no saved sweep by another account");
  const credited = swept && creditedEvent(swept, factory);
  expect(credited?.id === id && credited.amount === deposit.amount, "the event of the factory names another customer or amount");

  const fromPage = readAnswer(page.tx, answerOf);
  expect(page.contract === twin && page.to === customer && page.id === id, "the payment from the page is not to the twin for this customer");
  expect(fromPage?.source === page.payer && fromPage.ledger === page.ledger, "no saved payment from the page by the wallet's account");
  const named = fromPage && twinEvent(fromPage, contracts.sample_twin.contract);
  expect(named?.id === page.id && named.amount === page.amount, "the event of the twin names another customer or amount");

  const direct = readAnswer(fixed.tx, answerOf);
  const changed = contracts.sample_muxed_token.contract;
  expect(fixed.contract === changed && fixed.to === customer && fixed.id === id, "the payment of the changed token is not to this customer");
  expect(direct?.source === fixed.payer && direct.ledger === fixed.ledger, "no saved payment of the changed token by the wallet's account");
  const tagged = direct && idEvent(direct, changed, "transfer");
  expect(tagged?.id === fixed.id && tagged.amount === fixed.amount, "the event of the changed token names another customer or amount");
  return problems;
}

/** A saved answer whose envelope has the hash it is filed under, or null. */
function readAnswer(hash: string, answerOf: (hash: string) => Api.RawGetTransactionResponse | null) {
  const answer = answerOf(hash);
  if (answer?.status !== "SUCCESS") return null;
  const transaction = TransactionBuilder.fromXDR(answer.envelopeXdr!, Networks.TESTNET) as Transaction;
  if (Buffer.from(transaction.hash()).toString("hex") !== hash) return null;
  const contractEventsXdr = answer.events!.contractEventsXdr!.map((events) => events.map((event) => xdr.ContractEvent.fromXDR(event, "base64")));
  return { source: transaction.source, ledger: answer.ledger, events: { contractEventsXdr } } as unknown as
    { source: string; ledger: number } & Pick<Api.GetSuccessfulTransactionResponse, "events">;
}
