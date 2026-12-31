import { Account, Keypair, nativeToScVal, Networks, SorobanDataBuilder, type Transaction } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { describe, expect, it } from "vitest";
import { RpcPool } from "../src/rpc.js";
import { CallRefusedError, TestnetClient } from "../src/testnet-client.js";

const CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

it("reads an answer without sending anything", async () => {
  const asked: string[] = [];
  const answer = nativeToScVal(7n, { type: "u64" });
  const server = {
    getAccount: async (address: string) => new Account(address, "1"),
    simulateTransaction: async () => ({ latestLedger: 1, id: "1", events: [], result: { auth: [], retval: answer }, _parsed: true }),
    sendTransaction: async () => void asked.push("send"),
  };
  const config = { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 };
  const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
  const client = new TestnetClient(pool, Networks.TESTNET, Keypair.random());
  expect(await client.read(CONTRACT, "answer")).toBe(answer);
  expect(asked).toEqual([]);
});

it("does not send a call that the simulation refused", async () => {
  const asked: string[] = [];
  const server = {
    getAccount: async (address: string) => new Account(address, "1"),
    simulateTransaction: async () => {
      asked.push("simulate");
      return { error: "HostError: Error(Contract, #2)\n\nEvent log", latestLedger: 1, id: "1", events: [] };
    },
    sendTransaction: async () => void asked.push("send"),
  };
  const config = { timeoutMs: 1, concurrency: 1, retries: 3, backoffMs: 0 };
  const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
  const client = new TestnetClient(pool, Networks.TESTNET, Keypair.random());
  await expect(client.call(CONTRACT, "pay")).rejects.toThrow(new CallRefusedError("Error(Contract, #2)"));
  expect(asked).toEqual(["simulate"]);
});

describe("an account that signs somewhere else", () => {
  const key = Keypair.random();
  const answer = { latestLedger: 1, id: "1", events: [], result: { auth: [], retval: nativeToScVal(1n, { type: "u64" }) }, minResourceFee: "1", transactionData: new SorobanDataBuilder(), _parsed: true };

  it("signs the transaction that is sent, and nothing is sent when it does not", async () => {
    const sent: string[] = [];
    const server = {
      getAccount: async (address: string) => new Account(address, "1"),
      simulateTransaction: async () => answer,
      sendTransaction: async (transaction: Transaction) => (sent.push(transaction.source), { status: "PENDING", hash: "h" }),
      pollTransaction: async () => ({ status: "SUCCESS", txHash: "h" }),
    };
    const config = { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 };
    const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
    const asked: number[] = [];
    const signer = { address: key.publicKey(), seconds: 300, sign: async (transaction: Transaction) => {
      asked.push(Number(transaction.timeBounds!.maxTime) - Math.round(Date.now() / 1000));
      transaction.sign(key);
      return transaction;
    } };
    await new TestnetClient(pool, Networks.TESTNET, signer).call(CONTRACT, "pay");
    expect(sent).toEqual([key.publicKey()]);
    expect(Math.abs(asked[0]! - 300)).toBeLessThan(5);
    const closed = { ...signer, sign: () => Promise.reject(new Error("closed")) };
    await expect(new TestnetClient(pool, Networks.TESTNET, closed).call(CONTRACT, "pay")).rejects.toThrow("closed");
    expect(sent).toHaveLength(1);
  });

  it("offers the fee that the signer names, on top of the fee for the resources", async () => {
    const fees: string[] = [];
    const server = {
      getAccount: async (address: string) => new Account(address, "1"),
      simulateTransaction: async () => ({ ...answer, transactionData: new SorobanDataBuilder().setResourceFee(7) }),
    };
    const config = { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 };
    const pool = new RpcPool(["https://rpc.example"], config, { connect: () => server as unknown as Server });
    const signer = { address: key.publicKey(), seconds: 300, inclusionFee: 100, sign: async (transaction: Transaction) => {
      fees.push(transaction.fee);
      throw new Error("not now");
    } };
    await expect(new TestnetClient(pool, Networks.TESTNET, signer).call(CONTRACT, "pay")).rejects.toThrow("not now");
    expect(fees).toEqual(["107"]);
  });

  it("knows whether the account is on the network", async () => {
    const pool = (entries: object[]) => new RpcPool(["https://rpc.example"], { timeoutMs: 1, concurrency: 1, retries: 0, backoffMs: 0 },
      { connect: () => ({ getLedgerEntries: async () => ({ entries }) }) as unknown as Server });
    expect(await new TestnetClient(pool([{}]), Networks.TESTNET, key).exists()).toBe(true);
    expect(await new TestnetClient(pool([]), Networks.TESTNET, key).exists()).toBe(false);
  });
});
