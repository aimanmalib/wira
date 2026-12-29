import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { DEMO_AMOUNT, runRouterDemo, type DemoStep } from "../src/router-demo.js";
import { RpcPool } from "../src/rpc.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));

it("a refused payment arrives through the router on testnet, with its id", { timeout: 120_000 }, async () => {
  const config = readConfig(read("wira.config.json"));
  const { router, sample_token, receiver } = read("deployments/testnet.json");
  const { passphrase, rpc } = config.networks["testnet"]!;
  const steps: DemoStep[] = [];
  const started = performance.now();
  const contracts = { router: router.contract, token: sample_token.contract, receiver: receiver.contract };
  for await (const step of runRouterDemo({ pool: new RpcPool(rpc, config.rpc), passphrase, contracts })) {
    steps.push(step);
    console.log(`${step.step}: ${Math.round(performance.now() - started)} ms${"tx" in step ? `, ${step.tx}` : ""}`);
  }
  const [funded, refused, routed, event] = steps;
  expect(funded).toMatchObject({ step: "funded" });
  expect(refused).toMatchObject({ step: "refused", error: "Error(WasmVm, InvalidAction)" });
  expect(routed).toMatchObject({ step: "routed", tx: expect.stringMatching(/^[0-9a-f]{64}$/) });
  expect(event).toMatchObject({ step: "event", id: (funded as { id: string }).id, amount: String(DEMO_AMOUNT) });
});
