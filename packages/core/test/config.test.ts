import { readFileSync } from "node:fs";
import { Asset, Keypair, hash } from "@stellar/stellar-sdk/base";
import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "../src/config.js";

const load = () => JSON.parse(readFileSync(new URL("../../../wira.config.json", import.meta.url), "utf8"));

describe("wira.config.json", () => {
  it("is valid", () => {
    expect(Object.keys(readConfig(load()).networks)).toContain("mainnet");
  });

  it("probes two addresses that belong to the network itself: the native asset contract and the root account", () => {
    for (const { passphrase, probe } of Object.values(readConfig(load()).networks)) {
      expect(probe.contract).toBe(Asset.native().contractId(passphrase));
      expect(probe.account).toBe(Keypair.fromRawEd25519Seed(hash(Buffer.from(passphrase))).publicKey());
    }
  });

  it("names the value that is wrong", () => {
    const zero = load();
    zero.rpc.concurrency = 0;
    expect(() => readConfig(zero)).toThrow("rpc.concurrency");
    const swapped = load();
    swapped.networks.mainnet.probe.account = swapped.networks.mainnet.probe.contract;
    expect(() => readConfig(swapped)).toThrow(ConfigError);
    const switched = load();
    switched.routerDemo.enabled = "yes";
    expect(() => readConfig(switched)).toThrow("routerDemo.enabled");
    const unlimited = load();
    delete unlimited.routerDemo.runsPerHour;
    expect(() => readConfig(unlimited)).toThrow("routerDemo.runsPerHour");
    const unnamed = load();
    unnamed.supply.functions = [];
    expect(() => readConfig(unnamed)).toThrow("supply.functions");
    const unknown = load();
    unknown.supply.quoted = [unknown.networks.mainnet.probe.account];
    expect(() => readConfig(unknown)).toThrow("supply.quoted");
    const empty = load();
    empty.networks.testnet.rpc = [];
    expect(() => readConfig(empty)).toThrow("networks.testnet.rpc");
  });
});
