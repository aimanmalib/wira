import { Keypair, nativeToScVal, scValToNative } from "@stellar/stellar-sdk/base";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { customerCall, fromUnits, isAmount, mintTestToken, payCustomer, toUnits, type CustomerPayment, type PaymentFailure } from "../src/payment.js";
import { encodeMuxed, parseAddress } from "../src/strkey.js";
import type { TestnetClient } from "../src/testnet-client.js";
import type { AddressAnswer } from "../src/address-answer.js";

const { sample_token: { contract: TOKEN }, sample_twin: { contract: TWIN } } = deployment;
const PAYER = Keypair.random().publicKey();
const RECIPIENT = Keypair.random().publicKey();
const PAYMENT: CustomerPayment = { token: TOKEN, contract: TWIN, through: "twin", to: encodeMuxed(RECIPIENT, 1042n), id: "1042", amount: "1.5" };

/** The event of a `transfer`, as the network returns it. */
const event = (contract: string, id: string, amount: string) => ({
  contract_id: contract,
  body: { v0: { topics: [{ symbol: "transfer" }], data: { map: [
    { key: { symbol: "amount" }, val: { i128: amount } },
    { key: { symbol: "to_muxed_id" }, val: { u64: id } },
  ] } } },
});

interface Chain { exists?: boolean; balance?: bigint; events?: object[] }

function clientOf({ exists = true, balance = 15_000_000n, events = [event(TWIN, "1042", "15000000")] }: Chain = {}) {
  const calls: { contract: string; method: string; args: unknown[] }[] = [];
  const client = {
    signer: { address: PAYER },
    exists: async () => exists,
    fund: async () => void calls.push({ contract: "friendbot", method: "fund", args: [] }),
    read: async (_: string, method: string) => (method === "decimals" ? nativeToScVal(7, { type: "u32" }) : nativeToScVal(balance, { type: "i128" })),
    call: async (contract: string, method: string, ...args: Parameters<typeof scValToNative>[0][]) => {
      calls.push({ contract, method, args: args.map((arg) => scValToNative(arg)) });
      return { txHash: "hash", events: { contractEventsXdr: [events] } };
    },
  };
  return { client: client as unknown as TestnetClient, calls };
}

describe("a payment from the page", () => {
  it("calls transfer of the twin with the number in the address, and returns what the event says", async () => {
    const { client, calls } = clientOf();
    expect(await payCustomer(client, PAYMENT)).toEqual({ id: "1042", amount: "1.5", tx: "hash" });
    expect(calls).toEqual([{ contract: TWIN, method: "transfer", args: [PAYER, PAYMENT.to, 15_000_000n] }]);
    expect(parseAddress(PAYMENT.to)).toMatchObject({ base: RECIPIENT, id: 1042n });
  });

  it.each<[PaymentFailure, Chain, string]>([
    ["unfunded", { exists: false }, "1.5"],
    ["balance", { balance: 14_999_999n }, "1.5"],
    ["decimals", {}, "0.00000001"],
  ])("stops before the signature: %s", async (code, chain, amount) => {
    const { client, calls } = clientOf(chain);
    await expect(payCustomer(client, { ...PAYMENT, amount })).rejects.toMatchObject({ code });
    expect(calls).toEqual([]);
  });

  it.each([
    ["another number", event(TWIN, "1043", "15000000")],
    ["another amount", event(TWIN, "1042", "15000001")],
    ["another contract", event(TOKEN, "1042", "15000000")],
  ])("does not call it paid when the event has %s", async (_, wrong) => {
    await expect(payCustomer(clientOf({ events: [wrong] }).client, PAYMENT)).rejects.toMatchObject({ code: "unnamed", message: expect.stringContaining("hash") });
  });

  it("gives test tokens to a new account", async () => {
    const { client, calls } = clientOf({ exists: false });
    await mintTestToken(client, TOKEN, "100");
    expect(calls.map(({ method }) => method)).toEqual(["fund", "mint"]);
    expect(calls[1]).toMatchObject({ contract: TOKEN, args: [PAYER, 1_000_000_000n] });
  });
});

describe("the call for an answer", () => {
  const answer = (parts: object) => ({ route: "deposit", address: null, twin: null, ...parts }) as unknown as AddressAnswer;

  it("is the token when it keeps the number, else the twin, else nothing", () => {
    expect(customerCall(answer({ route: "direct", address: PAYMENT.to }), TOKEN)).toEqual({ contract: TOKEN, through: "token", to: PAYMENT.to });
    expect(customerCall(answer({ address: TOKEN, twin: { contract: TWIN, address: PAYMENT.to } }), TOKEN)).toEqual({ contract: TWIN, through: "twin", to: PAYMENT.to });
    expect(customerCall(answer({ twin: { contract: null, address: null } }), TOKEN)).toBeNull();
    expect(customerCall(answer({ address: TWIN }), TOKEN)).toBeNull();
  });
});

describe("amounts", () => {
  it.each([["1.5", 7, 15_000_000n], ["100", 0, 100n], ["0.10", 1, 1n], ["1.50", 1, 15n], ["9007199254740993", 2, 900719925474099300n]])("%s with %i decimals", (text, decimals, units) => {
    expect(toUnits(text, decimals)).toBe(units);
  });

  it("refuses more decimals than the token has, and writes units back", () => {
    expect(toUnits("1.05", 1)).toBeNull();
    expect(toUnits("abc", 7)).toBeNull();
    expect([fromUnits("15000000", 7), fromUnits("1", 7), fromUnits("100", 0), fromUnits("20000000", 7)]).toEqual(["1.5", "0.0000001", "100", "2"]);
  });

  it("takes plain numbers above zero only", () => {
    expect(["1", "0.5", "007"].every(isAmount)).toBe(true);
    expect(["", "0", "0.0", ".5", "5.", "-1", "1e3", "1,5", " 1", "1".repeat(31)].some(isAmount)).toBe(false);
  });
});
