import { Account, Keypair, Networks, Operation, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk/base";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { walletSigner } from "../lib/varial";

const wallet = vi.hoisted(() => ({ requestAccess: vi.fn(), getNetworkDetails: vi.fn(), signTransaction: vi.fn() }));
vi.mock("@stellar/varial-sdk", () => ({ default: wallet }));

const key = Keypair.random();
const address = key.publicKey();
const payment = (bumpTo: string) =>
  new TransactionBuilder(new Account(address, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.bumpSequence({ bumpTo }))
    .setTimeout(0)
    .build() as Transaction;
const signed = (transaction: Transaction) => {
  transaction.sign(key);
  return { signedTxXdr: transaction.toXDR(), signerAddress: address };
};
const connect = (signal = new AbortController().signal) => walletSigner(Networks.TESTNET, 300, () => {}, signal);

describe("the wallet that signs", () => {
  beforeEach(() => {
    wallet.requestAccess.mockResolvedValue({ address });
    wallet.getNetworkDetails.mockResolvedValue({ networkPassphrase: Networks.TESTNET });
  });

  it("gives back the transaction that it was asked to sign", async () => {
    wallet.signTransaction.mockResolvedValue(signed(payment("5")));
    const signer = await connect();
    expect((await signer.sign(payment("5"))).signatures).toHaveLength(1);
    expect(signer.signed).toBe(true);
  });

  it("is refused when it returns another transaction", async () => {
    wallet.signTransaction.mockResolvedValue(signed(payment("6")));
    const signer = await connect();
    await expect(signer.sign(payment("5"))).rejects.toMatchObject({ code: "changed" });
    expect(signer.signed).toBe(false);
  });

  it("is refused on another network", async () => {
    wallet.getNetworkDetails.mockResolvedValue({ networkPassphrase: Networks.PUBLIC });
    await expect(connect()).rejects.toMatchObject({ code: "network" });
  });

  it("is told apart from a person who closes the request", async () => {
    wallet.requestAccess.mockResolvedValue({ address: "", error: { code: -4, message: "The user rejected this request." } });
    await expect(connect()).rejects.toMatchObject({ code: "declined" });
  });

  it("can be left when it never answers", async () => {
    wallet.signTransaction.mockReturnValue(new Promise(() => {}));
    const stop = new AbortController();
    const signer = await connect(stop.signal);
    const asked = signer.sign(payment("5"));
    setTimeout(() => stop.abort(), 10);
    await expect(asked).rejects.toMatchObject({ code: "stopped" });
  }, 2_000);
});
