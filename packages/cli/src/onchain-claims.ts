import { createHash } from "node:crypto";
import { Networks, TransactionBuilder, xdr, type Transaction } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { field, muxedIdOf, toPlain, type Json } from "@wira/core";

export interface ContractClaim {
  claim: string;
  contract: string;
  /** Build in `fixtures/own-wasm`. */
  wasm: string;
  wasm_hash: string;
  /** The transaction that created it, and its ledger. */
  tx: string;
  ledger: number;
}

export interface ClaimedEvent {
  contract: string;
  name: string;
  /** The addresses in the topics, in order. */
  addresses: string[];
  /** Smallest unit of the token. */
  amount: string;
  /** The customer that the event names, or null when it names none. */
  id: string | null;
}

export interface TransactionClaim {
  claim: string;
  tx: string;
  ledger: number;
  source: string;
  /** Contract address or code hash that the call returned, where the claim is about one. */
  returns?: string;
  /** Accounts that did not send it, for a call that anybody may make. It also carried no authorization. */
  not_from?: string[];
  /** Every contract event of the transaction, in order. */
  events: ClaimedEvent[];
}

/** The file `deployments/claims.json`. */
export interface Claims {
  schema: 1;
  network: "testnet";
  contracts: ContractClaim[];
  transactions: TransactionClaim[];
}

export interface HorizonTransaction {
  successful: boolean;
  ledger: number;
  result_xdr: string;
}

/** Where the answers come from. A source that cannot be reached throws `NoAnswerError`; null means it answered "not there". */
export interface Sources {
  transaction(hash: string): Promise<Api.RawGetTransactionResponse | null>;
  codeHash(contract: string): Promise<string | null>;
  horizonTransaction(hash: string): Promise<HorizonTransaction | null>;
  /** The ledgers that Horizon keeps. */
  horizonRange(): Promise<{ first: number; last: number }>;
  /** `deployments/testnet-evidence/<hash>.json` */
  saved(hash: string): Api.RawGetTransactionResponse | null;
  /** The hash that `SHA256SUMS` lists for a build. */
  listedHash(wasm: string): string | undefined;
}

export class NoAnswerError extends Error {
  override readonly name = "NoAnswerError";
}

/** `by` says who answered. */
export type Verdict = { result: "ok"; by: string } | { result: "refuted" | "skipped"; reason: string };

const RPC = "Stellar RPC";
const HORIZON = "Horizon, with the saved answer";

const refuted = (reason: string): Verdict => ({ result: "refuted", reason });
const verdict = (problem: string | null, by: string): Verdict => (problem === null ? { result: "ok", by } : refuted(problem));

export async function checkContract(claim: ContractClaim, sources: Sources): Promise<Verdict> {
  if (sources.listedHash(claim.wasm) !== claim.wasm_hash) return refuted(`SHA256SUMS lists another hash for ${claim.wasm}`);
  const found = await answerOf(() => sources.codeHash(claim.contract));
  if (found) return verdict(found === claim.wasm_hash ? null : `the contract runs the code ${found}`, RPC);
  // An unused contract is archived after a while. The transaction that created it stays in Horizon.
  return fromHorizon(claim, sources, (saved) => {
    const code = createdCode(saved, claim.contract);
    if (code === null) return "its transaction did not create this contract";
    return code === claim.wasm_hash ? null : `it was created with the code ${code}`;
  });
}

export async function checkTransaction(claim: TransactionClaim, sources: Sources): Promise<Verdict> {
  const answer = await answerOf(() => sources.transaction(claim.tx));
  if (answer?.status === "SUCCESS") return verdict(transactionProblem(claim, answer), RPC);
  if (answer) return refuted(`the network says ${answer.status}`);
  // An RPC endpoint forgets a transaction after about a week.
  return fromHorizon(claim, sources, (saved) => transactionProblem(claim, saved));
}

/** Undefined when nobody answered. */
async function answerOf<T>(ask: () => Promise<T>): Promise<T | undefined> {
  try {
    return await ask();
  } catch (error) {
    if (error instanceof NoAnswerError) return undefined;
    throw error;
  }
}

/**
 * Horizon confirms the transaction, but gives no events. They come from the answer saved in the repository, which counts only
 * when its return value and events have the hash that Horizon reports as the result.
 */
async function fromHorizon(
  { tx, ledger }: { tx: string; ledger: number },
  sources: Sources,
  problemIn: (saved: Api.RawGetTransactionResponse) => string | null,
): Promise<Verdict> {
  const known = await answerOf(() => sources.horizonTransaction(tx));
  if (known === undefined) return { result: "skipped", reason: "neither Stellar RPC nor Horizon answered" };
  if (known === null) {
    const range = await answerOf(() => sources.horizonRange());
    if (range === undefined) return { result: "skipped", reason: "Horizon stopped answering" };
    // Testnet starts again from ledger 1 now and then.
    if (ledger > range.last || ledger < range.first) {
      return { result: "skipped", reason: `testnet no longer has ledger ${ledger}` };
    }
    return refuted("the network does not know this transaction");
  }
  if (!known.successful) return refuted("the transaction failed");
  if (known.ledger !== ledger) return refuted(`it is in ledger ${known.ledger}`);
  const saved = sources.saved(tx);
  if (saved === null) return refuted("no answer is saved for it");
  if (envelopeHash(saved) !== tx) return refuted("the saved answer is of another transaction");
  if (resultHash(known.result_xdr) !== savedResultHash(saved)) return refuted("the saved answer is not what Horizon reports");
  return verdict(problemIn(saved), HORIZON);
}

/** What in the answer differs from the claim, or null. */
export function transactionProblem(claim: TransactionClaim, answer: Api.RawGetTransactionResponse): string | null {
  if (envelopeHash(answer) !== claim.tx) return "the answer is of another transaction";
  if (answer.ledger !== claim.ledger) return `it is in ledger ${answer.ledger}`;
  const { source } = parse(answer);
  if (source !== claim.source) return `it was sent by ${source}`;
  if (claim.not_from) {
    if (claim.not_from.includes(source)) return "it was sent by one of the parties";
    if (!JSON.stringify(toPlain(envelopeOf(answer))).includes('"auth":[]')) return "it carried an authorization";
  }
  if (claim.returns !== undefined) {
    const value = toPlain(returnValue(answer));
    const returned = field(value, "address") ?? field(value, "bytes");
    if (returned !== claim.returns) return `it returned ${JSON.stringify(value)}`;
  }
  const events = eventsOf(answer).map(readEvent);
  return JSON.stringify(events) === JSON.stringify(claim.events.map(inOrder)) ? null : `its events are ${JSON.stringify(events)}`;
}

const inOrder = ({ contract, name, addresses, amount, id }: ClaimedEvent): ClaimedEvent => ({ contract, name, addresses, amount, id });

function readEvent(event: xdr.ContractEvent): ClaimedEvent {
  const plain = toPlain(event);
  const body = field(field(plain, "body"), "v0");
  const topics = field(body, "topics");
  const [name, ...rest] = Array.isArray(topics) ? topics : [];
  const data = field(body, "data") ?? null;
  const entries = field(data, "map");
  const entry = Array.isArray(entries) ? entries.find((e) => field(field(e, "key"), "symbol") === "amount") : undefined;
  return {
    contract: String(field(plain, "contract_id")),
    name: String(field(name, "symbol")),
    addresses: rest.flatMap((topic) => field(topic, "address") ?? []).map(String),
    amount: String(field(entry === undefined ? data : field(entry, "val"), "i128")),
    id: muxedIdOf(data),
  };
}

/** The code of `contract` when this transaction created it, or null. */
function createdCode(answer: Api.RawGetTransactionResponse, contract: string): string | null {
  const operations = field(field(metaOf(answer), "v4"), "operations");
  const changes = (Array.isArray(operations) ? operations : []).flatMap((operation) => field(operation, "changes") ?? []);
  for (const change of changes) {
    const data = field(field(field(change, "created"), "data"), "contract_data");
    if (field(data, "contract") !== contract || field(data, "key") !== "ledger_key_contract_instance") continue;
    const code = field(field(field(field(data, "val"), "contract_instance"), "executable"), "wasm");
    return typeof code === "string" ? code : null;
  }
  return null;
}

const parse = (answer: Api.RawGetTransactionResponse) =>
  TransactionBuilder.fromXDR(answer.envelopeXdr!, Networks.TESTNET) as Transaction;
const envelopeHash = (answer: Api.RawGetTransactionResponse) => Buffer.from(parse(answer).hash()).toString("hex");
const envelopeOf = (answer: Api.RawGetTransactionResponse) => xdr.TransactionEnvelope.fromXDR(answer.envelopeXdr!, "base64");
const metaOf = (answer: Api.RawGetTransactionResponse): Json => toPlain(xdr.TransactionMeta.fromXDR(answer.resultMetaXdr!, "base64"));
const eventsOf = (answer: Api.RawGetTransactionResponse) =>
  (answer.events?.contractEventsXdr ?? []).flat().map((event) => xdr.ContractEvent.fromXDR(event, "base64"));

function returnValue(answer: Api.RawGetTransactionResponse): xdr.ScVal {
  const meta = xdr.TransactionMeta.fromXDR(answer.resultMetaXdr!, "base64");
  const value = (meta as unknown as { value: { sorobanMeta: { returnValue: xdr.ScVal | null } | null } }).value.sorobanMeta?.returnValue;
  if (!value) throw new Error(`${answer.txHash}: the answer has no return value`);
  return value;
}

/** A contract call leaves one hash in its result: that of the return value and the events together. */
function resultHash(result: string): string | null {
  const operations = field(field(toPlain(xdr.TransactionResult.fromXDR(result, "base64")), "result"), "tx_success");
  const call = field(field(Array.isArray(operations) ? operations[0] : undefined, "op_inner"), "invoke_host_function");
  const hash = field(call, "success");
  return typeof hash === "string" ? hash : null;
}

function savedResultHash(answer: Api.RawGetTransactionResponse): string {
  const image = new xdr.InvokeHostFunctionSuccessPreImage({ returnValue: returnValue(answer), events: eventsOf(answer) });
  return createHash("sha256").update(image.toXDR()).digest("hex");
}

/** One line for each claim, and the count. A claim that nobody answered for is not counted as passed. */
export function claimLine(claim: string, verdict: Verdict): string {
  const label = { ok: "ok", refuted: "FAILED", skipped: "skipped" }[verdict.result].padEnd(8);
  return `${label} ${claim} (${verdict.result === "ok" ? verdict.by : verdict.reason})`;
}

export function claimTotals(verdicts: Verdict[]): { text: string; refuted: number; skipped: number } {
  const count = (result: Verdict["result"]) => verdicts.filter((verdict) => verdict.result === result).length;
  const [ok, refutedCount, skipped] = [count("ok"), count("refuted"), count("skipped")];
  const asked = ok + refutedCount;
  const word = refutedCount > 0 ? "FAIL" : asked === 0 ? "SKIPPED" : "PASS";
  const text = `${word} ${ok}/${asked}${skipped > 0 ? `, ${skipped} skipped` : ""}`;
  return { text, refuted: refutedCount, skipped };
}
