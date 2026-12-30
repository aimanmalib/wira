import { Account, Keypair, nativeToScVal, Networks } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { expect, it } from "vitest";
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
