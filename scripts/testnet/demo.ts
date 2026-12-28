/**
 * The router on testnet, from a refused payment to two credited deposits.
 *
 * Every run makes a new payer key and a new id. The key stays in memory and is never printed. `--record` also saves
 * the run in `deployments/`.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import {
  ContractNotFoundError,
  encodeMuxed,
  readContract,
  readSimulation,
  RpcPool,
  simulateTransfer,
} from "@wira/core";
import { Address, Asset, Keypair, nativeToScVal } from "@stellar/stellar-sdk/base";
import { creditDeposits, findDeposits } from "../../examples/receiver-indexer.js";
import { run, TestnetClient } from "./client.js";
import { loadConfig, loadDeployment, saveDeployment, saveEvidence } from "./files.js";

const UNIT = 10_000_000n; // Both tokens have 7 decimals.
const SAMPLE_AMOUNT = 25n * UNIT;
const XLM_AMOUNT = 2n * UNIT;

const step = (text: string) => console.log(`\n${text}`);
const show = (label: string, value: string) => console.log(`  ${label.padEnd(12)} ${value}`);
const units = (amount: bigint) => `${amount / UNIT}.${String(amount % UNIT).padStart(7, "0")}`;
const address = (value: string) => new Address(value).toScVal();
const i128 = (value: bigint) => nativeToScVal(value, { type: "i128" });

await run(async () => {
  const { values } = parseArgs({ options: { record: { type: "boolean" } } });
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const deployment = loadDeployment();
  const token = deployment.sample_token.contract;
  const router = deployment.router.contract;
  const xlm = Asset.native().contractId(passphrase);
  const symbols = new Map([[token, "WMOCK"], [xlm, "XLM"]]);

  step("0. The contracts on testnet are the builds in fixtures/own-wasm");
  for (const part of ["router", "sample_token", "receiver"] as const) {
    const { contract, wasm_hash } = deployment[part];
    let published;
    try {
      published = await readContract(pool, contract);
    } catch (error) {
      if (!(error instanceof ContractNotFoundError)) throw error;
      throw new Error("the contracts are gone, so testnet was reset. Run: npm run deploy:testnet");
    }
    if (published.wasm_hash !== wasm_hash) throw new Error(`${contract} runs other code than ${wasm_hash}`);
    show(part, contract);
  }

  const payer = Keypair.random();
  const from = payer.publicKey();
  const id = randomBytes(8).readBigUInt64BE();
  const to = encodeMuxed(deployment.receiver.contract, id);
  const client = new TestnetClient(pool, passphrase, payer);
  step("1. A new payer with test XLM and 25 WMOCK (a mock token whose transfer takes a plain address)");
  await client.fund();
  const mint = await client.call(token, "mint", address(from), i128(SAMPLE_AMOUNT));
  show("payer", from);
  show("to", to);
  show("id", String(id));

  step("2. WMOCK straight to the W address: simulated, refused");
  const { plain, muxed } = await pool.call("simulateTransaction", async (server) => ({
    plain: await simulateTransfer(server, passphrase, token, from, deployment.receiver.contract),
    muxed: await simulateTransfer(server, passphrase, token, from, to),
  }));
  const control = readSimulation(token, plain.transfer.response);
  const refused = readSimulation(token, muxed.transfer.response);
  show("to C", control.ok ? "accepted" : `refused, ${control.error}`);
  show("to W", refused.ok ? "accepted" : `refused, ${refused.error}`);
  if (!control.ok || refused.ok) throw new Error("expected the C address to be accepted and the W address refused");

  step("3. The same payment through the router");
  const routed = await client.call(router, "pay", address(token), address(from), address(to), i128(SAMPLE_AMOUNT));
  show("tx", routed.txHash);

  step("4. XLM straight to the same W address: its contract accepts one, no router needed");
  const direct = await client.call(xlm, "transfer", address(from), address(to), i128(XLM_AMOUNT));
  show("tx", direct.txHash);

  step("5. What the recipient sees (examples/receiver-indexer.ts)");
  const receiver = { address: deployment.receiver.contract, tokens: [token, xlm], router };
  const deposits = (await findDeposits(pool, receiver, mint.ledger)).filter((deposit) => deposit.id === String(id));
  for (const { token: paid, amount, via, tx } of deposits) {
    show(symbols.get(paid)!, `${units(amount)}  ${via.padEnd(8)}  ${tx}`);
  }
  const totals = creditDeposits(deposits).get(String(id));
  if (deposits.length !== 2 || totals?.get(token) !== SAMPLE_AMOUNT || totals.get(xlm) !== XLM_AMOUNT) {
    throw new Error(`expected both payments under id ${id}, found ${deposits.length}`);
  }
  console.log(`\nBoth deposits are credited to id ${id}.`);

  if (!values.record) return;
  for (const { txHash } of [mint, routed, direct]) {
    saveEvidence(txHash, await pool.call("getTransaction", (server) => server._getTransaction(txHash)));
  }
  saveDeployment({
    ...deployment,
    demo: {
      payer: from,
      to,
      id: String(id),
      mint_tx: mint.txHash,
      rejected_simulation: {
        ledger: muxed.ledger,
        plain: { to: plain.transfer.to, ...control },
        muxed: { to, ...refused },
      },
      router_pay_tx: routed.txHash,
      sac_pay_tx: direct.txHash,
    },
  });
  console.log("Recorded in deployments/.");
});
