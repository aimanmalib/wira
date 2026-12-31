/** The wallet in the browser. Its library is loaded when the pay page needs it, and it never sees more than one request. */
import { TransactionBuilder, type Transaction } from "@stellar/stellar-sdk/base";
import type { Signer } from "@wira/core/testnet-client";

/**
 * The person closed the request or stopped waiting for it, the wallet is on another network, it changed the transaction, or
 * it answered something else.
 */
export type WalletFailure = "declined" | "stopped" | "network" | "changed" | "wallet";

export class WalletError extends Error {
  override readonly name = "WalletError";
  constructor(readonly code: WalletFailure, message = "") {
    super(message);
  }
}

const load = async () => (await import("@stellar/varial-sdk")).default;

/** The code that the wallet gives when a person closes a request. */
const DECLINED = -4;

function check(error: { code: number; message: string } | undefined): void {
  if (error) throw new WalletError(error.code === DECLINED ? "declined" : "wallet", error.message);
}

/** Without the wallet, its library waits two seconds for an answer. */
export async function hasWallet(): Promise<boolean> {
  return Boolean((await (await load()).isConnected()).isConnected);
}

/** The wallet does not answer when its window is closed in some ways, so the person can stop waiting. */
function orStopped<T>(request: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new WalletError("stopped"));
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    request.then(resolve, reject);
  });
}

/** Asks for the address, and stops when the wallet is on another network. */
async function connect(passphrase: string, signal: AbortSignal): Promise<string> {
  const wallet = await load();
  const { address, error } = await orStopped(wallet.requestAccess(), signal);
  check(error);
  if (!address) throw new WalletError("declined");
  const { networkPassphrase, error: failed } = await wallet.getNetworkDetails();
  check(failed);
  if (networkPassphrase !== passphrase) throw new WalletError("network");
  return address;
}

export interface WalletSigner extends Signer {
  /** Something was signed, so it can reach the network even when no answer comes back. */
  signed: boolean;
}

/**
 * An account of the wallet that signs. `onStep` tells the page what the person has to do. What is signed after `signal` is
 * aborted is not sent.
 */
export async function walletSigner(passphrase: string, seconds: number, onStep: (step: "sign" | "send") => void, signal: AbortSignal): Promise<WalletSigner> {
  const address = await connect(passphrase, signal);
  const signer: WalletSigner = {
    address,
    seconds,
    signed: false,
    async sign(transaction) {
      onStep("sign");
      const { signedTxXdr, error } = await orStopped((await load()).signTransaction(transaction.toXDR(), { networkPassphrase: passphrase, address }), signal);
      check(error);
      const returned = TransactionBuilder.fromXDR(signedTxXdr, passphrase) as Transaction;
      if (String(returned.hash()) !== String(transaction.hash())) throw new WalletError("changed");
      signer.signed = true;
      onStep("send");
      return returned;
    },
  };
  return signer;
}

export async function addToWallet(contractId: string, passphrase: string, signal: AbortSignal): Promise<void> {
  await connect(passphrase, signal);
  check((await orStopped((await load()).addToken({ contractId, networkPassphrase: passphrase }), signal)).error);
}
