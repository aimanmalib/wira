import { mintTestToken, payCustomer, PaymentError, type CustomerPayment, type PaidCustomer, type PaymentFailure } from "@wira/core/payment";
import { RpcPool } from "@wira/core/rpc";
import { CallRefusedError, TestnetClient } from "@wira/core/testnet-client";
import type { RpcConfig } from "@wira/core";
import { walletSigner, WalletError, type WalletFailure, type WalletSigner } from "./varial";

export interface PayNetwork {
  passphrase: string;
  rpc: string[];
  config: RpcConfig;
  /** How long a person has to sign. */
  signSeconds: number;
}

export type PayStep = "connect" | "check" | "sign" | "send";
export type PayFailure = { code: WalletFailure | PaymentFailure | "refused" | "offline" | "unconfirmed"; message: string };

export interface Run {
  onStep: (step: PayStep) => void;
  /** Stops waiting for the wallet. It has no effect on what is already sent. */
  signal: AbortSignal;
}

/** Runs `work` with the account of the wallet. An error after the signature is never called "nothing was sent". */
async function withWallet<T>(network: PayNetwork, { onStep, signal }: Run, work: (client: TestnetClient) => Promise<T>) {
  let signer: WalletSigner | undefined;
  try {
    onStep("connect");
    signer = await walletSigner(network.passphrase, network.signSeconds, onStep, signal);
    onStep("check");
    return { done: await work(new TestnetClient(new RpcPool(network.rpc, network.config), network.passphrase, signer)) };
  } catch (error) {
    return { failure: payFailure(error, signer?.signed ?? false) };
  }
}

export function payFailure(error: unknown, signed: boolean): PayFailure {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof PaymentError && (error.code === "unnamed" || !signed)) return { code: error.code, message };
  if (signed) return { code: "unconfirmed", message };
  if (error instanceof WalletError) return { code: error.code, message };
  return { code: error instanceof CallRefusedError ? "refused" : "offline", message };
}

export const payFromWallet = (network: PayNetwork, payment: CustomerPayment, run: Run): Promise<{ done: PaidCustomer } | { failure: PayFailure }> =>
  withWallet(network, run, (client) => payCustomer(client, payment));

export const mintFromWallet = (network: PayNetwork, token: string, amount: string, run: Run): Promise<{ done: void } | { failure: PayFailure }> =>
  withWallet(network, run, (client) => mintTestToken(client, token, amount));
