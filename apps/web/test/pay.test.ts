import { join } from "node:path";
import { encodeMuxed } from "@wira/core";
import { loadAddressSources } from "@wira/core/address-files";
import { PaymentError } from "@wira/core/payment";
import { CallRefusedError } from "@wira/core/testnet-client";
import { describe, expect, it } from "vitest";
import deployment from "../../../deployments/testnet.json" with { type: "json" };
import { routes } from "../lib/answers";
import { readPayLink } from "../lib/pay";
import { payPath } from "../lib/pay-path";
import { WalletError } from "../lib/varial";
import { payFailure } from "../lib/wallet-payment";

const sources = loadAddressSources(join(import.meta.dirname, "..", "..", ".."));
const customer = { to: deployment.deployer, id: "18446744073709551615" };
const sample = { token: deployment.sample_token.contract, ...customer };
const read = (query: Record<string, string | string[] | undefined>) => readPayLink(sources, query);

describe("a payment link", () => {
  it("gives the deposit address and the call of the twin for the test token", () => {
    const view = read({ ...sample, amount: "1.5" });
    if (view.state !== "ready") throw new Error(view.state);
    expect(view).toMatchObject({ testToken: true, name: "WMOCK", link: { network: "testnet", amount: "1.5" }, answer: { route: "deposit" } });
    expect(view.answer.address).toMatch(/^C/);
    expect(view.call).toEqual({ contract: deployment.sample_twin.contract, through: "twin", to: encodeMuxed(customer.to, BigInt(customer.id)) });
  });

  it("calls the token itself when it keeps the number", () => {
    const token = deployment.sample_muxed_token.contract;
    expect(read({ ...sample, token })).toMatchObject({ call: { contract: token, through: "token" }, link: { amount: "" } });
  });

  it("offers no payment on mainnet, and no address where a contract is missing", () => {
    for (const { contract: token, route } of routes.tokens) {
      const view = read({ ...customer, token });
      if (view.state !== "ready") throw new Error(view.state);
      expect(view).toMatchObject({ call: null, testToken: false, link: { network: "mainnet" } });
      expect(view.answer.address === null).toBe(route !== "direct");
    }
  });

  it("does not take the test token for one on mainnet", () => {
    expect(read({ ...sample, network: "mainnet" })).toMatchObject({ state: "ready", call: null, testToken: false, answer: { route: "not_measured", address: null } });
  });

  it.each([
    [{ token: "SolvBTC" }, "invalid_token"],
    [{ to: "GABC" }, "invalid_to"],
    [{ to: deployment.sample_token.contract }, "invalid_to"],
    [{ to: deployment.sample_twin.contract }, "invalid_to"],
    [{ id: "18446744073709551616" }, "invalid_id"],
    [{ id: "-1" }, "invalid_id"],
    [{ id: undefined }, "invalid_id"],
    [{ network: "futurenet" }, "unknown_network"],
    [{ amount: "0" }, "invalid_amount"],
    [{ amount: "0.000" }, "invalid_amount"],
    [{ amount: "-5" }, "invalid_amount"],
    [{ amount: "1e9" }, "invalid_amount"],
    [{ amount: "1,5" }, "invalid_amount"],
  ])("refuses %o", (change, failure) => {
    expect(read({ ...sample, ...change })).toMatchObject({ state: "wrong", failure });
  });

  it("reads the first of two values, and nothing at all as an empty form", () => {
    expect(read({ ...sample, id: ["7", "8"] })).toMatchObject({ link: { id: "7" } });
    expect(read({})).toEqual({ state: "empty" });
    expect(read({ network: "testnet" })).toEqual({ state: "empty" });
  });

  it("survives the way through the address of the page", () => {
    const query = Object.fromEntries(new URL(payPath({ ...sample, amount: "2", network: "testnet" }), "https://wira.example").searchParams);
    expect(query).toEqual({ ...sample, amount: "2", network: "testnet" });
    expect(payPath(sample)).not.toMatch(/amount|network/);
  });
});

describe("what the page says after an error", () => {
  it("never says that nothing was sent once something was signed", () => {
    for (const error of [new Error("timeout"), new CallRefusedError("Error(Contract, #1)"), new WalletError("wallet"), new PaymentError("balance", "")]) {
      expect(payFailure(error, true).code).toBe("unconfirmed");
    }
    expect(payFailure(new PaymentError("unnamed", ""), true).code).toBe("unnamed");
  });

  it("names the reason before that", () => {
    const code = (error: unknown) => payFailure(error, false).code;
    expect([new WalletError("declined"), new WalletError("stopped"), new WalletError("changed"), new PaymentError("unfunded", ""), new CallRefusedError("x"), new Error("x")].map(code))
      .toEqual(["declined", "stopped", "changed", "unfunded", "refused", "offline"]);
  });
});
