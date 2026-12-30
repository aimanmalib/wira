/**
 * The two sample tokens on testnet, measured with the code of `wira check`: before and after `transfer` learned to take
 * a muxed address. Then a payment with an id goes straight to the second one, without the router.
 *
 * Every run makes a new payer key. The key stays in memory and is never printed. `--record` saves both measurements in
 * `fixtures/testnet/` and the payment in `deployments/`.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { encodeMuxed, measureToken, RpcPool, type Verdict } from "@wira/core";
import { DEMO_AMOUNT, TestnetClient } from "@wira/core/router-demo";
import { Address, Keypair, nativeToScVal } from "@stellar/stellar-sdk/base";
import { findDeposits } from "../../examples/receiver-indexer.js";
import { loadConfig, loadDeployment, saveDeployment, saveEvidence, saveMeasurement, type Part } from "./files.js";
import { run } from "./run.js";

const EXPECTED: [Part, Verdict][] = [["sample_token", "rejects"], ["sample_muxed_token", "tags_id"]];

const show = (label: string, value: string) => console.log(`  ${label.padEnd(12)} ${value}`);

await run(async () => {
  const { values } = parseArgs({ options: { record: { type: "boolean" } } });
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const deployment = loadDeployment();
  const payer = Keypair.random();
  const holder = payer.publicKey();
  const client = new TestnetClient(pool, passphrase, payer);
  const amount = nativeToScVal(DEMO_AMOUNT, { type: "i128" });
  // The payment below may not empty the payer: the recorded command names it as the holder and has to keep working.
  const minted = nativeToScVal(DEMO_AMOUNT * 2n, { type: "i128" });
  await client.fund();
  console.log(`Payer ${holder}`);

  for (const [part, expected] of EXPECTED) {
    const { contract } = deployment[part];
    await client.call(contract, "mint", new Address(holder).toScVal(), minted);
    const measurement = await measureToken(pool, config, contract, { network: "testnet", holder });
    const { symbol, verdict, basis, ledger } = measurement.record;
    console.log(`\n${symbol} ${contract}, ledger ${ledger}`);
    show("W address", `${verdict.w} (${basis.w})`);
    show("M address", `${verdict.m} (${basis.m})`);
    if ([verdict.w, verdict.m].some((found) => found !== expected) || basis.w !== "simulation" || basis.m !== "simulation") {
      throw new Error(`expected ${expected} by simulation for both`);
    }
    if (values.record) saveMeasurement(part, measurement);
  }

  const token = deployment.sample_muxed_token.contract;
  const receiver = deployment.receiver.contract;
  const id = randomBytes(8).readBigUInt64BE();
  const to = encodeMuxed(receiver, id);
  const paid = await client.call(token, "transfer", new Address(holder).toScVal(), new Address(to).toScVal(), amount);
  const found = await findDeposits(pool, { address: receiver, tokens: [token], router: deployment.router.contract }, paid.ledger);
  const deposit = found.find(({ tx }) => tx === paid.txHash);
  if (deposit?.id !== String(id) || deposit.amount !== DEMO_AMOUNT || deposit.via !== "transfer") {
    throw new Error("the transfer event should name the id and the amount");
  }
  const again = await measureToken(pool, config, token, { network: "testnet", holder });
  if (again.record.verdict.w !== "tags_id") throw new Error("the payer should still have a balance to measure with");
  console.log("\nA payment with an id, straight to the token");
  show("to", to);
  show("tx", paid.txHash);
  show("credited", `id ${deposit.id}`);

  if (!values.record) return;
  const answer = await pool.call("getTransaction", (server) => server._getTransaction(paid.txHash));
  saveEvidence(paid.txHash, answer);
  saveDeployment({
    ...deployment,
    comparison: {
      recorded_at: new Date(Number(answer.createdAt) * 1000).toISOString(),
      payer: holder,
      to,
      id: String(id),
      amount: String(DEMO_AMOUNT),
      pay_tx: paid.txHash,
    },
  });
  console.log("Recorded in fixtures/testnet and deployments/.");
});
