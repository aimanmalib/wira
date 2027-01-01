import { readdirSync, readFileSync } from "node:fs";
import { Networks, TransactionBuilder, xdr, type Transaction } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { depositAddress, field, parseAddress, toPlain } from "@wira/core";
import { describe, expect, it } from "vitest";
import { CUSTOMER, EXAMPLES, PREPARE } from "../src/contract-examples.js";
import { answerFile, loadCalls, loadContracts, loadReference, loadVariables } from "../src/contract-files.js";
import { CONTRACTS_GUIDE, contractReference, readSpec, signerOf } from "../src/contract-reference.js";
import { loadConfig, repoPath } from "../src/files.js";

const page = readFileSync(repoPath(CONTRACTS_GUIDE), "utf8");
const contracts = loadContracts();
const calls = loadCalls();
const answerOf = (tx: string) => JSON.parse(readFileSync(repoPath(answerFile(tx)), "utf8")) as Api.RawGetTransactionResponse;
const variable = (name: string) => new RegExp(`^(?:export )?${name}=(\\S+)`, "m").exec(loadVariables())![1]!;

/** The part of the page about one contract. */
function sectionOf(title: string): string {
  const start = page.indexOf(`\n## ${title}\n`);
  expect(start, title).toBeGreaterThan(0);
  const end = page.indexOf("\n## ", start + 1);
  return page.slice(start, end === -1 ? undefined : end);
}

describe("docs/contracts.md", () => {
  it("is what the builds, the source and the recorded calls give", () => {
    expect(page).toBe(loadReference());
  });

  it("lists each function, parameter, event and error of each build, and no other", () => {
    for (const { title, wasm } of contracts) {
      const text = sectionOf(title);
      const { functions, events, errors } = readSpec(wasm);
      const listed = [...text.matchAll(/^\| `(\w+)\((.*?)\)` \|/gm)].map(([, name, inputs]) => [name, inputs ? inputs.split(", ").map((i) => i.split(": ")[0]) : []]);
      expect(listed, title).toEqual(functions.map(({ name, inputs }) => [name, inputs.map((input) => input.name)]));
      for (const { name, prefix, topics, data } of events) {
        const row = text.split("\n").find((line) => line.startsWith(`| \`${name}\` | \`"${prefix[0]}"\``));
        expect([...row!.matchAll(/`(\w+): /g)].map(([, f]) => f), name).toEqual([...topics, ...data].map((f) => f.name));
      }
      expect([...text.matchAll(/^\| #(\d+) \| `(\w+)`/gm)].map(([, code, name]) => [Number(code), name]), title).toEqual(errors.map(({ code, name }) => [code, name]));
    }
  });

  it("shows no line break as text", () => {
    expect(page).not.toContain("\\n");
  });

  it("says who signs, as the source has it", () => {
    const signers = contracts.map(({ crate, rust, wasm }) => [crate, Object.fromEntries(readSpec(wasm).functions.map(({ name }) => [name, signerOf(rust, name)]))]);
    expect(Object.fromEntries(signers)).toEqual({
      "deposit-factory": { address_of: null, sweep: null, __constructor: null },
      deposit: { flush: "factory", __constructor: null },
      "twin-factory": { open: null, twin_of: null, __constructor: null },
      twin: { balance: null, decimals: null, name: null, symbol: null, token: null, transfer: "from", __constructor: null },
      router: { pay: "from" },
    });
  });

  it("changes when a signature leaves the source, and fails when a function does", () => {
    const edited = (from: string, to: string) => contracts.map((c) => (c.crate === "router" ? { ...c, rust: c.rust.replace(from, to) } : c));
    expect(contractReference(edited("from.require_auth();", ""), loadVariables(), calls)).toMatch(/^\| `pay\(.*\| nobody \|/m);
    expect(() => contractReference(edited("fn pay(", "fn paid("), loadVariables(), calls)).toThrow("no function pay");
  });
});

describe("the examples in docs/contracts.md", () => {
  it("are the recorded commands, and a changed one needs a new record", () => {
    expect(calls.calls.map(({ command }) => command)).toEqual(EXAMPLES.map(({ command }) => command));
    const [first, ...others] = calls.calls;
    expect(() => loadReference({ ...calls, calls: [{ ...first!, command: `${first!.command} ` }, ...others] })).toThrow("not the recorded command");
    const counts = (recorded: number) => `${EXAMPLES.length} examples, ${recorded} recorded`;
    expect(() => loadReference({ ...calls, calls: others })).toThrow(counts(others.length));
    expect(() => loadReference({ ...calls, calls: [...calls.calls, first!] })).toThrow(counts(EXAMPLES.length + 1));
  });

  it("call each public function that a reader can call", () => {
    const called = EXAMPLES.map(({ contract, command }) => `${contract} ${/ -- (\w+)/.exec(command)?.[1]}`);
    for (const { crate, wasm } of contracts.filter((contract) => contract.crate !== "deposit")) {
      for (const { name } of readSpec(wasm).functions.filter((f) => f.name !== "__constructor")) expect(called).toContain(`${crate} ${name}`);
    }
  });

  it("name the key and hold no secret", () => {
    const text = `${page}${JSON.stringify(calls)}`;
    expect(text).not.toMatch(/\bS[A-Z2-7]{55}\b/);
    expect(PREPARE).toContain("keys generate");
    expect(page, "a secret scanner takes the address after this name for a key").not.toMatch(/TOKEN=/);
  });

  it("use the addresses of one customer", () => {
    const { passphrase } = loadConfig().networks["testnet"]!;
    expect(parseAddress(variable("CUSTOMER"))).toMatchObject({ base: variable("RECIPIENT"), id: BigInt(CUSTOMER) });
    expect(variable("DEPOSIT")).toBe(depositAddress(passphrase, variable("FACTORY"), variable("RECIPIENT"), CUSTOMER));
    const outputOf = (call: string) => calls.calls.find(({ command }) => command.includes(` -- ${call}`))!.output;
    expect(outputOf("address_of")).toBe(`"${variable("DEPOSIT")}"`);
    expect(outputOf("twin_of")).toBe(`"${variable("TWIN")}"`);
    expect(outputOf("open")).toBe(`"${variable("TWIN")}"`);
  });

  it("have the RPC answer of each transaction, and no other", () => {
    const sent = [calls.mint_tx, ...calls.calls.flatMap(({ tx }) => tx ?? [])];
    expect(sent).toHaveLength(5);
    expect(readdirSync(repoPath("deployments/contract-calls")).sort()).toEqual([...sent.map((tx) => `${tx}.json`), "calls.json"].sort());
    for (const tx of sent) {
      const { status, txHash, envelopeXdr } = answerOf(tx);
      const envelope = TransactionBuilder.fromXDR(envelopeXdr!, Networks.TESTNET) as Transaction;
      expect({ status, txHash, source: envelope.source }).toEqual({ status: "SUCCESS", txHash: tx, source: calls.payer });
      expect(Buffer.from(envelope.hash()).toString("hex")).toBe(tx);
    }
  });

  it.each([
    ["sweep", "deposit-factory", "Credited"],
    ["transfer --from wira-reader --to_muxed", "twin", "TransferWithId"],
    ["pay", "router", "Routed"],
  ])("%s left the event that the page describes", (call, crate, name) => {
    const { tx } = calls.calls.find(({ command }) => command.includes(` -- ${call}`))!;
    const answer = answerOf(tx!);
    const event = readSpec(contracts.find((contract) => contract.crate === crate)!.wasm).events.find((e) => e.name === name)!;
    const own = { "deposit-factory": "FACTORY", twin: "TWIN", router: "ROUTER" }[crate]!;
    const found = answer.events!.contractEventsXdr!.flat()
      .map((text) => toPlain(xdr.ContractEvent.fromXDR(text, "base64")))
      .find((e) => field(e, "contract_id") === variable(own));
    const body = field(field(found, "body"), "v0");
    const topics = field(body, "topics") as unknown[];
    expect(topics[0]).toEqual({ symbol: event.prefix[0] });
    expect(topics).toHaveLength(1 + event.topics.length);
    const map = field(field(body, "data"), "map") as { key: { symbol: string }; val: unknown }[];
    expect(map.map(({ key }) => key.symbol).sort()).toEqual(event.data.map((f) => f.name).sort());
    expect(map.find(({ key }) => key.symbol === "to_muxed_id")!.val).toEqual({ u64: CUSTOMER });
  });
});
