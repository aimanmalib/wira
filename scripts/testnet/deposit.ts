/**
 * A deposit address on testnet: computed, paid twice with a plain `transfer`, and emptied twice by a third account.
 *
 * Every run makes new keys and a new id. The keys stay in memory and are never printed. `--record` also saves the run in
 * `deployments/`. The steps come from `@wira/core/deposit-demo`.
 */
import { parseArgs } from "node:util";
import { RpcPool } from "@wira/core";
import { DEPOSIT_ROUNDS, runDepositDemo, type DepositStep } from "@wira/core/deposit-demo";
import { DEMO_AMOUNT } from "@wira/core/router-demo";
import { creditDeposits, findDeposits } from "../../examples/receiver-indexer.js";
import { loadConfig, loadDeployment, saveDeployment, saveEvidence } from "./files.js";
import { expectBuild, run, show, step, units } from "./run.js";

type Found<Name extends DepositStep["step"]> = Extract<DepositStep, { step: Name }>;

await run(async () => {
  const { values } = parseArgs({ options: { record: { type: "boolean" } } });
  const config = loadConfig();
  const { passphrase, rpc } = config.networks["testnet"]!;
  const pool = new RpcPool(rpc, config.rpc);
  const deployment = loadDeployment();
  const factory = deployment.deposit_factory.contract;
  const token = deployment.sample_token.contract;
  const receiver = deployment.receiver.contract;

  step("0. The contracts on testnet are the builds in fixtures/own-wasm");
  for (const part of ["deposit_factory", "sample_token", "receiver"] as const) {
    await expectBuild(pool, deployment[part]);
    show(part, deployment[part].contract);
  }

  const steps = runDepositDemo({ pool, passphrase, contracts: { factory, token, receiver } });
  async function next<Name extends DepositStep["step"]>(name: Name): Promise<Found<Name>> {
    const { value } = await steps.next();
    if (value?.step !== name) throw new Error(`expected the step "${name}"`);
    return value as Found<Name>;
  }

  step("1. A customer with 50 WMOCK (a mock token whose transfer takes a plain address), and a third account");
  const funded = await next("funded");
  const { to, id } = funded;
  show("customer", funded.payer);
  show("third", funded.sweeper);
  show("to", to);
  show("id", id);

  step("2. WMOCK straight to the W address: simulated, refused");
  const refused = await next("refused");
  show("to W", `refused, ${refused.error}`);

  step("3. The deposit address of this id, computed without a node");
  const { deposit } = await next("address");
  show("address", deposit);
  show("factory", "gives the same address");
  show("on testnet", "nothing there yet");

  const payments: { paid: Found<"paid">; credited: Found<"credited"> }[] = [];
  for (let round = 1; round <= DEPOSIT_ROUNDS; round++) {
    step(`${round + 3}. ${round === 1 ? "The customer pays it, then the third account calls sweep" : "The same address again"}`);
    const paid = await next("paid");
    show("transfer", paid.tx);
    const credited = await next("credited");
    show("sweep", `${credited.tx}, fee ${units(BigInt(credited.fee))} XLM`);
    show("credited", `${units(BigInt(credited.amount))} to id ${credited.id}`);
    payments.push({ paid, credited });
  }
  await expectBuild(pool, { contract: deposit, wasm_hash: deployment.deposit_factory.deposit_wasm_hash });

  step(`${DEPOSIT_ROUNDS + 4}. What the recipient sees (examples/receiver-indexer.ts)`);
  const recipient = { address: receiver, tokens: [token], router: deployment.router.contract, factory };
  const deposits = (await findDeposits(pool, recipient, funded.ledger)).filter((found) => found.id === id);
  for (const { amount, via, tx } of deposits) show("WMOCK", `${units(amount)}  ${via.padEnd(8)}  ${tx}`);
  if (deposits.length !== DEPOSIT_ROUNDS || creditDeposits(deposits).get(id)?.get(token) !== DEMO_AMOUNT * BigInt(DEPOSIT_ROUNDS)) {
    throw new Error(`expected ${DEPOSIT_ROUNDS} payments under id ${id}, found ${deposits.length}`);
  }
  console.log(`\nBoth payments are credited to id ${id}.`);

  if (!values.record) return;
  let recordedAt = 0;
  for (const hash of [funded.tx, ...payments.flatMap(({ paid, credited }) => [paid.tx, credited.tx])]) {
    const answer = await pool.call("getTransaction", (server) => server._getTransaction(hash));
    if (hash === payments[0]!.credited.tx) recordedAt = Number(answer.createdAt);
    saveEvidence(hash, answer);
  }
  saveDeployment({
    ...deployment,
    deposit_demo: {
      recorded_at: new Date(recordedAt * 1000).toISOString(),
      payer: funded.payer,
      sweeper: funded.sweeper,
      to,
      id,
      deposit,
      mint_tx: funded.tx,
      payments: payments.map(({ paid, credited }) => ({
        amount: credited.amount,
        pay_tx: paid.tx,
        pay_ledger: paid.ledger,
        sweep_tx: credited.tx,
        sweep_ledger: credited.ledger,
        sweep_fee: credited.fee,
      })),
    },
  });
  console.log("Recorded in deployments/.");
});
