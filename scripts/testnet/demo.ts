/**
 * The router on testnet, from a refused payment to two credited deposits.
 *
 * Every run makes a new payer key and a new id. The key stays in memory and is never printed. `--record` also saves
 * the run in `deployments/`. The first steps are the ones the site runs, from `@wira/core/router-demo`.
 */
import { parseArgs } from "node:util";
import { ContractNotFoundError, readContract, RpcPool } from "@wira/core";
import { DEMO_AMOUNT, DEMO_UNIT, runRouterDemo, TestnetClient, type DemoStep } from "@wira/core/router-demo";
import { Address, Asset, Keypair, nativeToScVal } from "@stellar/stellar-sdk/base";
import { creditDeposits, findDeposits } from "../../examples/receiver-indexer.js";
import { loadConfig, loadDeployment, saveDeployment, saveEvidence } from "./files.js";
import { run } from "./run.js";

const XLM_AMOUNT = 2n * DEMO_UNIT;

type Found<Name extends DemoStep["step"]> = Extract<DemoStep, { step: Name }>;

const step = (text: string) => console.log(`\n${text}`);
const show = (label: string, value: string) => console.log(`  ${label.padEnd(12)} ${value}`);
const units = (amount: bigint) => `${amount / DEMO_UNIT}.${String(amount % DEMO_UNIT).padStart(7, "0")}`;

await run(async () => {
  const { values } = parseArgs({ options: { record: { type: "boolean" } } });
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const deployment = loadDeployment();
  const token = deployment.sample_token.contract;
  const router = deployment.router.contract;
  const receiver = deployment.receiver.contract;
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
  const steps = runRouterDemo({ pool, passphrase, contracts: { router, token, receiver }, payer });
  async function next<Name extends DemoStep["step"]>(name: Name): Promise<Found<Name>> {
    const { value } = await steps.next();
    if (value?.step !== name) throw new Error(`expected the step "${name}"`);
    return value as Found<Name>;
  }

  step("1. A new payer with test XLM and 25 WMOCK (a mock token whose transfer takes a plain address)");
  const funded = await next("funded");
  const { to, id } = funded;
  show("payer", funded.payer);
  show("to", to);
  show("id", id);

  step("2. WMOCK straight to the W address: simulated, refused");
  const refused = await next("refused");
  show("to C", "accepted");
  show("to W", `refused, ${refused.error}`);

  step("3. The same payment through the router");
  const routed = await next("routed");
  show("tx", routed.tx);
  const event = await next("event");
  show("routed", `${units(BigInt(event.amount))} to id ${event.id}`);

  step("4. XLM straight to the same W address: its contract accepts one, no router needed");
  const client = new TestnetClient(pool, passphrase, payer);
  const accounts = [payer.publicKey(), to].map((value) => new Address(value).toScVal());
  const direct = await client.call(xlm, "transfer", ...accounts, nativeToScVal(XLM_AMOUNT, { type: "i128" }));
  show("tx", direct.txHash);

  step("5. What the recipient sees (examples/receiver-indexer.ts)");
  const recipient = { address: receiver, tokens: [token, xlm], router };
  const deposits = (await findDeposits(pool, recipient, funded.ledger)).filter((deposit) => deposit.id === id);
  for (const { token: paid, amount, via, tx } of deposits) {
    show(symbols.get(paid)!, `${units(amount)}  ${via.padEnd(8)}  ${tx}`);
  }
  const totals = creditDeposits(deposits).get(id);
  if (deposits.length !== 2 || totals?.get(token) !== DEMO_AMOUNT || totals.get(xlm) !== XLM_AMOUNT) {
    throw new Error(`expected both payments under id ${id}, found ${deposits.length}`);
  }
  console.log(`\nBoth deposits are credited to id ${id}.`);

  if (!values.record) return;
  let recordedAt = 0;
  for (const hash of [funded.tx, routed.tx, direct.txHash]) {
    const answer = await pool.call("getTransaction", (server) => server._getTransaction(hash));
    if (hash === routed.tx) recordedAt = Number(answer.createdAt);
    saveEvidence(hash, answer);
  }
  saveDeployment({
    ...deployment,
    demo: {
      recorded_at: new Date(recordedAt * 1000).toISOString(),
      payer: funded.payer,
      to,
      id,
      mint_tx: funded.tx,
      rejected_simulation: {
        ledger: refused.ledger,
        plain: { to: receiver, ...refused.plain },
        muxed: { to, ...refused.muxed },
      },
      routed_amount: event.amount,
      router_pay_tx: routed.tx,
      sac_pay_tx: direct.txHash,
    },
  });
  console.log("Recorded in deployments/.");
});
