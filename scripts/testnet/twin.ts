/**
 * The twin of a token on testnet: the token refuses an M address, and a plain `transfer` of its twin names the id.
 *
 * Every run makes a new payer key and a new id. The key stays in memory and is never printed. `--record` also saves the
 * run in `deployments/`. The steps come from `@wira/core/twin-demo`.
 */
import { parseArgs } from "node:util";
import { RpcPool } from "@wira/core";
import { DEMO_AMOUNT } from "@wira/core/router-demo";
import { runTwinDemo, type TwinStep } from "@wira/core/twin-demo";
import { creditDeposits, findDeposits } from "../../examples/receiver-indexer.js";
import { loadConfig, loadDeployment, saveDeployment, saveEvidence } from "./files.js";
import { expectBuild, run, show, step, units } from "./run.js";

type Found<Name extends TwinStep["step"]> = Extract<TwinStep, { step: Name }>;

await run(async () => {
  const { values } = parseArgs({ options: { record: { type: "boolean" } } });
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const deployment = loadDeployment();
  const factory = deployment.twin_factory.contract;
  const token = deployment.sample_token.contract;
  // An account, because that is what a payer in a wallet pays: an M address, or a G address with a memo.
  const receiver = deployment.deployer;

  step("0. The contracts on testnet are the builds in fixtures/own-wasm");
  for (const part of ["twin_factory", "sample_token"] as const) {
    await expectBuild(pool, deployment[part]);
    show(part, deployment[part].contract);
  }

  const steps = runTwinDemo({ pool, passphrase, contracts: { factory, token, receiver } });
  async function next<Name extends TwinStep["step"]>(name: Name): Promise<Found<Name>> {
    const { value } = await steps.next();
    if (value?.step !== name) throw new Error(`expected the step "${name}"`);
    return value as Found<Name>;
  }

  step("1. A customer with 25 WMOCK (a mock token whose transfer takes a plain address)");
  const funded = await next("funded");
  const { to, id } = funded;
  show("customer", funded.payer);
  show("to", to);
  show("id", id);

  step("2. WMOCK straight to the M address: simulated, refused");
  const refused = await next("refused");
  show("to M", `refused, ${refused.error}`);

  step("3. The twin of WMOCK, computed without a node, then asked of its factory");
  const { twin } = await next("opened");
  show("twin", twin);
  show("factory", "gives the same address");
  await expectBuild(pool, { contract: twin, wasm_hash: deployment.twin_factory.twin_wasm_hash });

  step("4. The customer calls transfer of the twin, to the same M address");
  const paid = await next("paid");
  show("transfer", `${paid.tx}, fee ${units(BigInt(paid.fee))} XLM`);
  show("event", `${units(BigInt(paid.amount))} to id ${paid.id}`);
  const received = await next("received");
  show("received", `${units(BigInt(received.amount))} WMOCK, the token itself`);

  step("5. What the recipient sees (examples/receiver-indexer.ts)");
  const recipient = { address: receiver, tokens: [token], router: deployment.router.contract, twins: { factory, passphrase } };
  const deposits = (await findDeposits(pool, recipient, funded.ledger)).filter((found) => found.id === id);
  for (const { amount, via, tx } of deposits) show("WMOCK", `${units(amount)}  ${via.padEnd(8)}  ${tx}`);
  if (deposits.length !== 1 || deposits[0]!.via !== "twin" || creditDeposits(deposits).get(id)?.get(token) !== DEMO_AMOUNT) {
    throw new Error(`expected one payment under id ${id}, found ${deposits.length}`);
  }
  console.log(`\nThe payment is credited to id ${id}.`);

  if (!values.record) return;
  let recordedAt = 0;
  for (const hash of [funded.tx, paid.tx]) {
    const answer = await pool.call("getTransaction", (server) => server._getTransaction(hash));
    recordedAt = Number(answer.createdAt);
    saveEvidence(hash, answer);
  }
  saveDeployment({
    ...deployment,
    twin_demo: {
      recorded_at: new Date(recordedAt * 1000).toISOString(),
      payer: funded.payer,
      to,
      id,
      amount: paid.amount,
      mint_tx: funded.tx,
      pay_tx: paid.tx,
      pay_ledger: paid.ledger,
      pay_fee: paid.fee,
    },
  });
  console.log("Recorded in deployments/.");
});
