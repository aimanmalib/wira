import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { depositAddress } from "../src/deposit-address.js";
import { AddressError, encodeMuxed } from "../src/strkey.js";

/** The contract test compares the same file with `address_of`. */
const saved = JSON.parse(readFileSync(new URL("../../../fixtures/deposit-addresses.json", import.meta.url), "utf8")) as {
  network_passphrase: string;
  factory: string;
  addresses: { base: string; id: string; deposit: string }[];
};
const { network_passphrase: passphrase, factory, addresses } = saved;
const { base, id } = addresses[0]!;

it("has saved addresses for G and C bases", () => {
  expect(new Set(addresses.map((entry) => entry.base[0]))).toEqual(new Set(["G", "C"]));
});

it.each(addresses)("id $id of $base", (entry) => {
  expect(depositAddress(passphrase, factory, entry.base, entry.id)).toBe(entry.deposit);
  expect(depositAddress(passphrase, factory, entry.base, BigInt(entry.id))).toBe(entry.deposit);
});

it("depends on the network, the factory, the base address and the id", () => {
  const other = addresses.find((entry) => entry.base !== base)!.base;
  const found = [
    depositAddress(passphrase, factory, base, id),
    depositAddress(`${passphrase} `, factory, base, id),
    depositAddress(passphrase, addresses[0]!.deposit, base, id),
    depositAddress(passphrase, factory, other, id),
    depositAddress(passphrase, factory, base, BigInt(id) + 1n),
  ];
  expect(new Set(found).size).toBe(found.length);
});

it.each(["-1", "1.5", "0x1", "", "18446744073709551616", -1n, 2n ** 64n])("refuses the id %s", (wrong) => {
  expect(() => depositAddress(passphrase, factory, base, wrong)).toThrow(AddressError);
});

it("refuses an address that is not a plain base, and a factory that is not a contract", () => {
  const account = addresses.find((entry) => entry.base.startsWith("G"))!.base;
  for (const wrong of [encodeMuxed(base, 1n), encodeMuxed(account, 1n), "nonsense", factory]) {
    expect(() => depositAddress(passphrase, factory, wrong, id)).toThrow(AddressError);
  }
  expect(() => depositAddress(passphrase, account, base, id)).toThrow(AddressError);
});
