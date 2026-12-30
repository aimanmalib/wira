import {
  Account,
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { toPlain } from "./json.js";
import type { SimulationResponse } from "./simulate.js";

type ScVal = ReturnType<typeof nativeToScVal>;

/** Smallest unit of the token. The size of a payment does not matter to its destination type. */
const AMOUNT = 1n;

/** A simulated call as it was asked and answered. */
export interface RecordedTransfer {
  to: string;
  response: SimulationResponse;
}

/** Simulates `transfer(from, to, 1)`. Nothing is signed or submitted. */
export async function simulateTransfer(
  server: Server,
  passphrase: string,
  token: string,
  from: string,
  to: string,
): Promise<{ transfer: RecordedTransfer; ledger: number }> {
  const args = [new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(AMOUNT, { type: "i128" })];
  const result = await simulateCall(server, passphrase, token, "transfer", args);
  const response: SimulationResponse =
    "error" in result ? { error: result.error } : { events: toPlain(result.events) };
  return { transfer: { to, response }, ledger: result.latestLedger };
}

/** Return value of a read-only call without arguments, or null when the contract refuses it. */
export async function readValue(server: Server, passphrase: string, token: string, method: string): Promise<unknown> {
  return (await readAt(server, passphrase, token, method)).value;
}

/** The same with the ledger that the answer belongs to. */
export async function readAt(server: Server, passphrase: string, token: string, method: string): Promise<{ value: unknown; ledger: number }> {
  const result = await simulateCall(server, passphrase, token, method, []);
  const value = "result" in result && result.result ? scValToNative(result.result.retval) : null;
  return { value, ledger: result.latestLedger };
}

/** The source account is a fresh random key: a simulation needs neither funds nor a signature. */
function simulateCall(server: Server, networkPassphrase: string, contract: string, method: string, args: ScVal[]) {
  const source = new Account(Keypair.random().publicKey(), "0");
  const transaction = new TransactionBuilder(source, { fee: "100", networkPassphrase })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(0)
    .build();
  return server.simulateTransaction(transaction);
}
