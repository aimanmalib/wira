import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { runDepositDemo, type DepositStep } from "../src/deposit-demo.js";
import { DEMO_AMOUNT } from "../src/router-demo.js";
import { RpcPool } from "../src/rpc.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));

it("two payments to one deposit address are credited to its id on testnet", { timeout: 180_000 }, async () => {
  const config = readConfig(read("wira.config.json"));
  const { deposit_factory, sample_token, receiver } = read("deployments/testnet.json");
  const { passphrase, rpc } = config.networks["testnet"]!;
  const steps: DepositStep[] = [];
  const contracts = { factory: deposit_factory.contract, token: sample_token.contract, receiver: receiver.contract };
  for await (const step of runDepositDemo({ pool: new RpcPool(rpc, config.rpc), passphrase, contracts })) steps.push(step);
  const { id } = steps[0] as { id: string };
  const credited = steps.filter(({ step }) => step === "credited");
  expect(credited).toMatchObject([1, 2].map((round) => ({ round, id, amount: String(DEMO_AMOUNT) })));
});
