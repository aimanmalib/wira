import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AddressQuestionError, answerAddress, type AddressNetwork, type AddressQuestion } from "../src/address-answer.js";
import { loadAddressSources } from "../src/address-files.js";
import { depositAddress } from "../src/deposit-address.js";
import type { Route } from "../src/routes.js";
import { encodeMuxed, parseAddress } from "../src/strkey.js";

const files = loadAddressSources(fileURLToPath(new URL("../../..", import.meta.url)));
const mainnet = files.get("mainnet")!;
const testnet = files.get("testnet")!;
const deployed = testnet.deployment!;
const C = parseAddress((deployed as unknown as { receiver: { contract: string } }).receiver.contract).address;
const G = mainnet.measured[0]!.record.dynamic.account_dest!.to;
const ID = "4815162342";

const ask = (question: Partial<AddressQuestion> & { token: string }, changed: Record<string, Partial<AddressNetwork>> = {}) => {
  const sources = new Map([...files].map(([name, known]) => [name, { ...known, ...changed[name] }]));
  return answerAddress(sources, { to: C, id: ID, network: "mainnet", ...question });
};
const tokens = (route: Route) => mainnet.routes!.tokens.filter((token) => token.route === route).map(({ contract }) => contract);
/** Every valid address in an answer, wherever it stands. */
const addressesIn = (answer: object) => JSON.stringify(answer).match(/\b(?:[CG][A-Z2-7]{55}|[MW][A-Z2-7]{68})\b/g) ?? [];

/** The mainnet of the day the contracts are there: the same record, in another file. */
const later = { mainnet: { deployment: { network: "mainnet", router: deployed.router!, deposit_factory: deployed.deposit_factory! } } };

describe("on mainnet, where the contracts are not", () => {
  it("gives the W or M address of a token that keeps the id", () => {
    expect(tokens("direct").length).toBeGreaterThan(0);
    for (const token of tokens("direct")) {
      const w = ask({ token });
      expect(w).toMatchObject({ route: "direct", address: encodeMuxed(C, ID), call: null, evidence: { kind: "test", ledger: mainnet.routes!.ledger } });
      const m = ask({ token, to: G });
      expect(m).toMatchObject({ route: "direct", address: encodeMuxed(G, ID), evidence: { kind: "simulation", file: "atlas/mainnet.json" } });
    }
  });

  it.each(["deposit", "router"] as const)("names the way %s without an address or a contract, for each such token", (route) => {
    expect(tokens(route).length).toBeGreaterThan(0);
    for (const token of tokens(route)) {
      for (const to of [C, G]) {
        const answer = ask({ token, to });
        expect(answer).toMatchObject({ route, address: null, call: null, evidence: { kind: "test" } });
        expect(answer.reason).toContain("the contract is not on mainnet");
        expect(addressesIn(answer)).toEqual([]);
      }
    }
  });

  it("says why nothing works", () => {
    for (const token of tokens("none")) {
      const answer = ask({ token });
      expect(answer).toMatchObject({ route: "none", address: null, call: null });
      expect(answer.reason).toContain(mainnet.routes!.tokens.find(({ contract }) => contract === token)!.plain.error);
    }
  });

  it("gives no address for a token that was not tested, only the command that measures it", () => {
    const untested = [mainnet.measured.find(({ record }) => record.kind === "sac")!.record.contract, deployed.sample_token!.contract];
    for (const token of untested) {
      const answer = ask({ token });
      expect(answer).toMatchObject({ route: "not_measured", address: null, evidence: null, call: null });
      expect(answer.reason).toContain(`./wira check ${token} --network mainnet`);
      expect(addressesIn(answer)).toEqual([token]);
    }
  });

  it("gives no M address when only the W address was shown to work", () => {
    const token = tokens("direct")[0]!;
    const measured = mainnet.measured.map(({ record, file }) => ({ file, record: { ...record, verdict: { w: "tags_id", m: "drops_id" } as const } }));
    expect(ask({ token, to: G }, { mainnet: { measured } })).toMatchObject({ route: "not_measured", address: null });
    expect(ask({ token, to: G }, { mainnet: { measured: [] } })).toMatchObject({ route: "not_measured", address: null });
    expect(ask({ token }, { mainnet: { measured } }).route).toBe("direct");
  });
});

describe("once deployments/mainnet.json exists", () => {
  it("gives the deposit address of that network, and the call that empties it", () => {
    const [token] = tokens("deposit");
    const factory = deployed.deposit_factory!.contract;
    const answer = ask({ token: token! }, later);
    expect(answer.address).toBe(depositAddress(mainnet.passphrase, factory, C, ID));
    expect(answer.address).not.toBe(depositAddress(testnet.passphrase, factory, C, ID));
    expect(answer.call).toEqual({ contract: factory, function: "sweep", args: { token, to: encodeMuxed(C, ID) } });
  });

  it("gives the call of the router, and still no address to pay", () => {
    const [token] = tokens("router");
    const answer = ask({ token: token! }, later);
    expect(answer.address).toBeNull();
    expect(answer.call).toEqual({ contract: deployed.router!.contract, function: "pay", args: { token, to: encodeMuxed(C, ID) } });
  });

  it("still gives nothing for a token without a proof", () => {
    expect(ask({ token: deployed.sample_token!.contract }, later)).toMatchObject({ route: "not_measured", address: null, call: null });
  });

  it.each(["wasm_hash", "deposit_wasm_hash"] as const)("gives nothing when another build is there: %s", (field) => {
    const deposit_factory = { ...deployed.deposit_factory!, [field]: "0".repeat(64) };
    const answer = ask({ token: tokens("deposit")[0]! }, { mainnet: { deployment: { network: "mainnet", deposit_factory } } });
    expect(answer).toMatchObject({ route: "deposit", address: null, call: null });
    const router = { ...deployed.router!, wasm_hash: "0".repeat(64) };
    expect(ask({ token: tokens("router")[0]! }, { mainnet: { deployment: { network: "mainnet", router } } }).call).toBeNull();
  });
});

describe("on testnet", () => {
  const network = "testnet";
  const sample = deployed.sample_token!.contract;

  it("gives the deposit address that the recorded run paid", () => {
    const { to, deposit, payments } = deployed.deposit_demo as unknown as { to: string; deposit: string; payments: { pay_tx: string; sweep_tx: string }[] };
    const parsed = parseAddress(to);
    if (!("id" in parsed)) throw new Error("the recorded run paid a plain address");
    const answer = ask({ token: sample, to: parsed.base, id: String(parsed.id), network });
    expect(answer).toMatchObject({ route: "deposit", address: deposit, call: { function: "sweep", args: { to } } });
    expect(answer.evidence).toMatchObject({ kind: "payment", tx: [payments[0]!.pay_tx, payments[0]!.sweep_tx] });
  });

  it("gives the W or M address of the token after the change", () => {
    const token = deployed.sample_muxed_token!.contract;
    expect(ask({ token, network })).toMatchObject({ route: "direct", address: encodeMuxed(C, ID), evidence: { tx: [deployed.comparison!.pay_tx] } });
    expect(ask({ token, to: G, network })).toMatchObject({ route: "direct", address: encodeMuxed(G, ID), evidence: { kind: "simulation" } });
  });

  it("answers for no other token, and for none without the recorded run", () => {
    for (const token of [tokens("direct")[0]!, tokens("deposit")[0]!]) expect(ask({ token, network }).route).toBe("not_measured");
    const { deposit_demo: _, ...unproven } = deployed;
    expect(ask({ token: sample, network }, { testnet: { deployment: unproven } })).toMatchObject({ route: "not_measured", address: null });
    expect(ask({ token: sample, network }, { testnet: { deployment: null } })).toMatchObject({ route: "not_measured", address: null });
  });
});

describe("a question with a mistake", () => {
  const token = tokens("direct")[0]!;
  it.each([
    ["invalid_id", { id: "-1" }],
    ["invalid_id", { id: "" }],
    ["invalid_id", { id: "1.5" }],
    ["invalid_id", { id: "18446744073709551616" }],
    ["invalid_token", { token: "SolvBTC" }],
    ["invalid_token", { token: G }],
    ["invalid_to", { to: encodeMuxed(C, ID) }],
    ["invalid_to", { to: "" }],
    ["invalid_to", { to: token }],
    ["unknown_network", { network: "futurenet" }],
    ["invalid_to", { to: deployed.router!.contract, network: "testnet" }],
    ["invalid_to", { to: deployed.deposit_factory!.contract, network: "testnet" }],
  ])("is refused as %s: %o", (code, change) => {
    let caught: unknown;
    try {
      ask({ token, ...change });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AddressQuestionError);
    expect((caught as AddressQuestionError).code).toBe(code);
  });

  it("accepts the largest id", () => {
    expect(ask({ token, id: "18446744073709551615" }).address).toBe(encodeMuxed(C, 2n ** 64n - 1n));
  });
});
