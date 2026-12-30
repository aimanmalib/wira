import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { AddressError, encodeMuxed } from "../src/strkey.js";
import { twinAddress } from "../src/twin-address.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
/** Answers of `twin_of`, saved by `npm run deploy:testnet`. The live test asks the factory again. */
const saved = read("fixtures/twin-addresses.json") as {
  network_passphrase: string;
  factory: string;
  addresses: { contract: string; twin: string }[];
};
const { network_passphrase: passphrase, factory, addresses } = saved;
const token = addresses[0]!.contract;

it("has the answers of the deployed factory for three contracts", () => {
  expect(factory).toBe(read("deployments/testnet.json").twin_factory.contract);
  expect(new Set(addresses.map((entry) => entry.contract)).size).toBe(3);
});

it.each(addresses)("the twin of $contract", (entry) => {
  expect(twinAddress(passphrase, factory, entry.contract)).toBe(entry.twin);
});

it("depends on the network, the factory and the token", () => {
  const found = [
    twinAddress(passphrase, factory, token),
    twinAddress(`${passphrase} `, factory, token),
    twinAddress(passphrase, addresses[0]!.twin, token),
    twinAddress(passphrase, factory, addresses[1]!.contract),
  ];
  expect(new Set(found).size).toBe(found.length);
});

it("refuses a factory or a token that is not a contract", () => {
  const { deployer } = read("deployments/testnet.json");
  for (const wrong of [deployer, encodeMuxed(token, 1n), "nonsense", ""]) {
    expect(() => twinAddress(passphrase, factory, wrong)).toThrow(AddressError);
    expect(() => twinAddress(passphrase, wrong, token)).toThrow(AddressError);
  }
});
