/** Checks the recorded testnet run against itself. Nothing here asks the network. */
import { readdirSync, readFileSync } from "node:fs";
import { Asset, Networks, TransactionBuilder, xdr, type Transaction } from "@stellar/stellar-sdk/base";
import type { Api } from "@stellar/stellar-sdk/rpc";
import { depositAddress, field, isMeasurementFile, parseAddress, toPlain, twinAddress } from "@wira/core";
import type { WalletRun } from "../src/wallet-run.js";
import { describe, expect, it } from "vitest";
import { readDeposit } from "../../../examples/receiver-indexer.js";
import deployment from "../../../deployments/testnet.json" with { type: "json" };

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const evidence = (hash: string) =>
  JSON.parse(read(`deployments/testnet-evidence/${hash}.json`)) as Api.RawGetTransactionResponse;

const walletRun = JSON.parse(read("fixtures/wallet/varial-5.55.0.json")) as WalletRun;
const { router, sample_token, receiver, sample_muxed_token, deposit_factory, twin_factory, sample_twin, demo, comparison, deposit_demo, twin_demo } = deployment;
const contracts = {
  "router.wasm": router,
  "sample_legacy_token.wasm": sample_token,
  "omnibus_demo.wasm": receiver,
  "sample_muxed_token.wasm": sample_muxed_token,
  "deposit_factory.wasm": deposit_factory,
  "twin_factory.wasm": twin_factory,
};
const transactions = [
  ...Object.values(contracts).flatMap(({ upload_tx, deploy_tx }) => [upload_tx, deploy_tx]),
  demo.mint_tx,
  demo.router_pay_tx,
  demo.sac_pay_tx,
  comparison.pay_tx,
  deposit_factory.deposit_upload_tx,
  deposit_demo.mint_tx,
  ...deposit_demo.payments.flatMap(({ pay_tx, sweep_tx }) => [pay_tx, sweep_tx]),
  twin_factory.twin_upload_tx,
  sample_twin.open_tx,
  twin_demo.mint_tx,
  twin_demo.pay_tx,
  walletRun.deposit.tx,
  walletRun.deposit.sweep_tx,
  walletRun.page.tx,
  walletRun.fixed.tx,
];

const envelopeOf = (hash: string) =>
  JSON.stringify(toPlain(xdr.TransactionEnvelope.fromXDR(evidence(hash).envelopeXdr!, "base64")));

const sourceOf = (hash: string) =>
  (TransactionBuilder.fromXDR(evidence(hash).envelopeXdr!, Networks.TESTNET) as Transaction).source;

/** Whether the ledger entry of `contract` itself was created in this transaction. */
function createsContract(hash: string, contract: string): boolean {
  const meta = toPlain(xdr.TransactionMeta.fromXDR(evidence(hash).resultMetaXdr!, "base64"));
  const operations = field(field(meta, "v4"), "operations");
  const changes = Array.isArray(operations) ? operations.flatMap((operation) => field(operation, "changes") ?? []) : [];
  return changes.some((change) => {
    const data = field(field(field(change, "created"), "data"), "contract_data");
    return field(data, "contract") === contract && field(data, "key") === "ledger_key_contract_instance";
  });
}

function depositsOf(hash: string, address = receiver.contract) {
  const xlm = Asset.native().contractId(Networks.TESTNET);
  const twins = { factory: twin_factory.contract, passphrase: Networks.TESTNET };
  const accepted = { address, twins, tokens: [sample_token.contract, sample_muxed_token.contract, xlm], router: router.contract, factory: deposit_factory.contract };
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

  it("the factory deploys the listed build at each deposit address", () => {
    expect(read("fixtures/own-wasm/SHA256SUMS")).toContain(`${deposit_factory.deposit_wasm_hash}  deposit.wasm`);
    expect(envelopeOf(deposit_factory.deploy_tx)).toContain(deposit_factory.deposit_wasm_hash);
  });

  it("the deposit address is the one computed for this factory, recipient and id", () => {
    const { to, id, deposit } = deposit_demo;
    expect(parseAddress(to)).toMatchObject({ kind: "W", base: receiver.contract, id: BigInt(id) });
    expect(depositAddress(Networks.TESTNET, deposit_factory.contract, receiver.contract, id)).toBe(deposit);
  });

  it("the customer paid the plain deposit address, and the first time nothing had been deployed there", () => {
    const { payer, to, deposit, payments } = deposit_demo;
    expect(payments).toHaveLength(2);
    for (const { pay_tx } of payments) {
      expect(sourceOf(pay_tx)).toBe(payer);
      expect(envelopeOf(pay_tx)).toContain(deposit);
      expect(envelopeOf(pay_tx)).not.toContain(to);
      expect(depositsOf(pay_tx)).toEqual([]);
    }
    const deployed = payments.map(({ sweep_tx }) => createsContract(sweep_tx, deposit));
    expect(deployed).toEqual([true, false]);
    const order = payments.flatMap(({ pay_ledger, sweep_ledger }) => [pay_ledger, sweep_ledger]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  });

  it("a third account called sweep without any authorization, and the id was credited", () => {
    const { payer, sweeper, id, payments } = deposit_demo;
    expect([payer, receiver.contract, deployment.deployer]).not.toContain(sweeper);
    for (const { amount, pay_tx, pay_ledger, sweep_tx, sweep_ledger, sweep_fee } of payments) {
      expect(sourceOf(sweep_tx)).toBe(sweeper);
      expect(envelopeOf(sweep_tx)).toContain('"auth":[]');
      expect(depositsOf(sweep_tx)).toMatchObject([{ id, amount: BigInt(amount), token: sample_token.contract, via: "credited" }]);
      expect([evidence(pay_tx).ledger, evidence(sweep_tx).ledger]).toEqual([pay_ledger, sweep_ledger]);
      expect(String(xdr.TransactionResult.fromXDR(evidence(sweep_tx).resultXdr!, "base64").feeCharged)).toBe(sweep_fee);
    }
    expect(Date.parse(deposit_demo.recorded_at)).toBe(Number(evidence(payments[0]!.sweep_tx).createdAt) * 1000);
  });

  it("the twin was opened by its factory, with the listed build, at the computed address", () => {
    expect(read("fixtures/own-wasm/SHA256SUMS")).toContain(`${twin_factory.twin_wasm_hash}  twin.wasm`);
    expect(envelopeOf(twin_factory.deploy_tx)).toContain(twin_factory.twin_wasm_hash);
    expect(sample_twin.token).toBe(sample_token.contract);
    expect(twinAddress(Networks.TESTNET, twin_factory.contract, sample_token.contract)).toBe(sample_twin.contract);
    expect(envelopeOf(sample_twin.open_tx)).toContain(twin_factory.contract);
    expect(createsContract(sample_twin.open_tx, sample_twin.contract)).toBe(true);
  });

  it("the customer called transfer of the twin with an M address, and the token's own balance was credited to the id", () => {
    const { payer, to, id, amount, pay_tx, pay_ledger, pay_fee, recorded_at } = twin_demo;
    expect(parseAddress(to)).toMatchObject({ kind: "M", base: deployment.deployer, id: BigInt(id) });
    expect(sourceOf(pay_tx)).toBe(payer);
    expect(envelopeOf(pay_tx)).toContain(`"contract_address":"${sample_twin.contract}","function_name":"transfer"`);
    expect(envelopeOf(pay_tx)).toContain(to);
    expect(depositsOf(pay_tx, deployment.deployer)).toMatchObject([{ id, amount: BigInt(amount), token: sample_token.contract, via: "twin" }]);
    expect(evidence(pay_tx).ledger).toBe(pay_ledger);
    expect(String(xdr.TransactionResult.fromXDR(evidence(pay_tx).resultXdr!, "base64").feeCharged)).toBe(pay_fee);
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
  expect([...hashes].sort()).toEqual([...transactions, ...sums, deposit_factory.deposit_wasm_hash, twin_factory.twin_wasm_hash].sort());
  const ids = new Set(own.match(/\b[GCMW][A-Z2-7]{55,}\b/g));
  const listed = Object.values(contracts).map(({ contract }) => contract);
  const runs = [demo.payer, demo.to, comparison.payer, comparison.to];
  const deposits = [deposit_demo.payer, deposit_demo.sweeper, deposit_demo.to, deposit_demo.deposit];
  const twins = [sample_twin.contract, twin_demo.payer, twin_demo.to];
  const wallet = [walletRun.payer, walletRun.deposit.address, walletRun.page.payer, walletRun.fixed.payer, walletRun.fixed.to];
  expect([...ids].sort()).toEqual([...listed, deployment.deployer, ...runs, ...deposits, ...twins, ...wallet].sort());
  expect(own).toContain(`${Number(twin_demo.pay_fee) / 1e7} XLM`);
  for (const { sweep_fee } of deposit_demo.payments) expect(own).toContain(`${Number(sweep_fee) / 1e7} XLM`);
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
