import { readFileSync } from "node:fs";
import { Address, Keypair } from "@stellar/stellar-sdk/base";
import { expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { DEMO_AMOUNT } from "../src/router-demo.js";
import { RpcPool } from "../src/rpc.js";
import { TestnetClient } from "../src/testnet-client.js";
import { runTwinDemo, type TwinStep } from "../src/twin-demo.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const config = readConfig(read("wira.config.json"));
const { passphrase, rpc } = config.networks["testnet"]!;
const { twin_factory, sample_token, deployer } = read("deployments/testnet.json");

it("a transfer of the twin is credited to its id on testnet", { timeout: 180_000 }, async () => {
  const steps: TwinStep[] = [];
  const contracts = { factory: twin_factory.contract, token: sample_token.contract, receiver: deployer };
  for await (const step of runTwinDemo({ pool: new RpcPool(rpc, config.rpc), passphrase, contracts })) steps.push(step);
  const { id } = steps[0] as { id: string };
  expect(steps.find(({ step }) => step === "paid")).toMatchObject({ id, amount: String(DEMO_AMOUNT) });
});

it("the factory still gives the saved addresses", { timeout: 180_000 }, async () => {
  const { factory, addresses } = read("fixtures/twin-addresses.json") as { factory: string; addresses: { contract: string; twin: string }[] };
  const client = new TestnetClient(new RpcPool(rpc, config.rpc), passphrase, Keypair.random());
  await client.fund();
  for (const { contract, twin } of addresses) {
    expect(Address.fromScVal(await client.read(factory, "twin_of", new Address(contract).toScVal())).toString()).toBe(twin);
  }
});
