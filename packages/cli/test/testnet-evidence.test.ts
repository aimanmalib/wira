/** Checks the recorded testnet run against itself. Nothing here asks the network. */
import { readdirSync, readFileSync } from "node:fs";
import { Asset, Networks, TransactionBuilder, xdr } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { field, isMeasurementFile, parseAddress, toPlain } from "@wira/core";
import { describe, expect, it } from "vitest";
import { readDeposit } from "../../../examples/receiver-indexer.js";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const evidence = (hash: string) =>
  JSON.parse(read(`deployments/testnet-evidence/${hash}.json`)) as Api.RawGetTransactionResponse;

const { router, sample_token, receiver, sample_muxed_token, demo, comparison } = deployment;
const contracts = {
  "router.wasm": router,
  "sample_legacy_token.wasm": sample_token,
  "omnibus_demo.wasm": receiver,
  "sample_muxed_token.wasm": sample_muxed_token,
};
const transactions = [
  ...Object.values(contracts).flatMap(({ upload_tx, deploy_tx }) => [upload_tx, deploy_tx]),
  demo.mint_tx,
  demo.router_pay_tx,
  demo.sac_pay_tx,
  comparison.pay_tx,
];

const envelopeOf = (hash: string) =>
  JSON.stringify(toPlain(xdr.TransactionEnvelope.fromXDR(evidence(hash).envelopeXdr!, "base64")));

function depositsOf(hash: string) {
  const xlm = Asset.native().contractId(Networks.TESTNET);
  const accepted = { address: receiver.contract, tokens: [sample_token.contract, sample_muxed_token.contract, xlm], router: router.contract };
  return evidence(hash).events!.contractEventsXdr!.flat().flatMap((text) => {
    const event = toPlain(xdr.ContractEvent.fromXDR(text, "base64"));
    const body = field(field(event, "body"), "v0");
    const contract = String(field(event, "contract_id"));
    const topics = field(body, "topics") ?? null;
    return readDeposit({ contract, topics, data: field(body, "data") ?? null, tx: hash }, accepted) ?? [];
  });
}

describe("deployments/testnet.json", () => {
  it("has the RPC answer of every transaction, and no other", () => {
    const files = readdirSync(new URL("deployments/testnet-evidence/", root));
    expect(files.sort()).toEqual(transactions.map((hash) => `${hash}.json`).sort());
  });

  it.each(transactions)("%s succeeded, and the recorded envelope has this hash", (hash) => {
    expect(evidence(hash)).toMatchObject({ status: "SUCCESS", txHash: hash });
    expect(Buffer.from(TransactionBuilder.fromXDR(evidence(hash).envelopeXdr!, Networks.TESTNET).hash()).toString("hex")).toBe(hash);
  });

  it.each(Object.entries(contracts))("%s was deployed at the listed address", (file, { contract, wasm_hash, deploy_tx }) => {
    expect(read("fixtures/own-wasm/SHA256SUMS")).toContain(`${wasm_hash}  ${file}`);
    expect(envelopeOf(deploy_tx)).toContain(wasm_hash);
    const meta = toPlain(xdr.TransactionMeta.fromXDR(evidence(deploy_tx).resultMetaXdr!, "base64"));
    const returned = field(field(field(meta, "v4"), "soroban_meta"), "return_value");
    expect(returned).toEqual({ address: contract });
  });

  it("the recorded payments credit one id, once through each path", () => {
    expect(parseAddress(demo.to)).toMatchObject({ kind: "W", base: receiver.contract, id: BigInt(demo.id) });
    expect(depositsOf(demo.router_pay_tx)).toMatchObject([{ id: demo.id, token: sample_token.contract, via: "routed" }]);
    expect(depositsOf(demo.sac_pay_tx)).toMatchObject([{ id: demo.id, via: "transfer" }]);
    expect(depositsOf(demo.mint_tx)).toEqual([]);
    for (const hash of [demo.router_pay_tx, demo.sac_pay_tx]) expect(envelopeOf(hash)).toContain(demo.to);
  });

  it("the token after the change took a payment to a W address and named its id, without the router", () => {
    const { to, id, amount, pay_tx, recorded_at } = comparison;
    expect(parseAddress(to)).toMatchObject({ kind: "W", base: receiver.contract, id: BigInt(id) });
    expect(depositsOf(pay_tx)).toMatchObject([{ id, token: sample_muxed_token.contract, amount: BigInt(amount), via: "transfer" }]);
    expect(envelopeOf(pay_tx)).toContain(to);
    expect(envelopeOf(pay_tx)).not.toContain(router.contract);
    expect(Date.parse(recorded_at)).toBe(Number(evidence(pay_tx).createdAt) * 1000);
  });

  it("the time and the amount are those of the router payment", () => {
    expect(depositsOf(demo.router_pay_tx)).toMatchObject([{ amount: BigInt(demo.routed_amount) }]);
    expect(Date.parse(demo.recorded_at)).toBe(Number(evidence(demo.router_pay_tx).createdAt) * 1000);
  });

  it("the refused simulation differs from the accepted one only in the id", () => {
    const { plain, muxed } = demo.rejected_simulation;
    expect(plain).toMatchObject({ to: receiver.contract, ok: true });
    expect(muxed).toMatchObject({ to: demo.to, ok: false });
  });
});

it("every id and hash in docs/onchain.md is one of the recorded ones", () => {
  const page = read("docs/onchain.md");
  const own = page.slice(0, page.indexOf("## Observed on mainnet"));
  const hashes = new Set(own.match(/\b[0-9a-f]{64}\b/g));
  const sums = Object.values(contracts).map(({ wasm_hash }) => wasm_hash);
  expect([...hashes].sort()).toEqual([...transactions, ...sums].sort());
  const ids = new Set(own.match(/\b[GCW][A-Z2-7]{55,}\b/g));
  const listed = Object.values(contracts).map(({ contract }) => contract);
  expect([...ids].sort()).toEqual([...listed, deployment.deployer, demo.payer, demo.to, comparison.payer, comparison.to].sort());
});

it("the mainnet table in docs/onchain.md repeats the fixtures", () => {
  const page = read("docs/onchain.md");
  const rows = page.slice(page.indexOf("## Observed on mainnet")).match(/^\| .*`C[A-Z2-7]{55}`.*$/gm);
  const files = readdirSync(new URL("fixtures/", root)).filter(isMeasurementFile);
  const expected = files.map((file) => {
    const { evidence: seen, record } = JSON.parse(read(`fixtures/${file}`));
    return `| ${seen.symbol} | \`${seen.contract}\` | ${record.verdict.w} | ${record.verdict.m} | ${seen.ledger} |`;
  });
  expect(rows?.sort()).toEqual(expected.sort());
});
