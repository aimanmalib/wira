import { StrKey, nativeToScVal } from "@stellar/stellar-sdk/base";
import type { Server } from "@stellar/stellar-sdk/rpc";
import { expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { RpcPool } from "../src/rpc.js";
import { scanNetwork } from "../src/scan.js";
import file from "../../../wira.config.json" with { type: "json" };

const contract = (n: number) => StrKey.encodeContract(Buffer.alloc(32, n));
const [BUSY, QUIET, IDLE, BARE, UNKNOWN] = [1, 2, 3, 4, 5].map(contract) as [string, string, string, string, string];
const ADDED = contract(6);
const LABEL = { project: "Example", url: "https://example.org", source: "test" };

const config = readConfig({
  ...file,
  rpc: { ...file.rpc, retries: 0 },
  discover: { ledgers: 20, windowLedgers: 10, sacWindows: 2, sacWindowLedgers: 5, pageEvents: 100, custom: 1, sac: 2, smallBelow: 10 },
});

/** Every contract here is an asset contract; `BARE` emits events without having been deployed. */
const server = {
  getLatestLedger: async () => ({ sequence: 1000 }),
  getEvents: async ({ startLedger, endLedger, filters }: { startLedger: number; endLedger: number; filters: { topics: string[][] }[] }) => {
    const emitted = filters[0]!.topics[0]!.length === 4 ? [BARE, BARE, BARE, BUSY, BUSY, QUIET, IDLE] : [IDLE, IDLE];
    return {
      events: startLedger === 980 ? emitted.map((contractId) => ({ contractId })) : [],
      cursor: `${(BigInt(endLedger) << 32n) - 1n}-0`,
    };
  },
  getContractInstance: async (address: string) =>
    address === BARE ? Promise.reject({ code: 404 }) : { executable: { type: "contractExecutableStellarAsset" } },
  queryEvents: async () => ({ events: [{ topic: [nativeToScVal("mint", { type: "symbol" })] }], scanStatus: "COMPLETE" }),
  simulateTransaction: async () => ({ error: "Error(Value, InvalidInput)", latestLedger: 1001 }),
};
const pool = new RpcPool(["https://a"], config.rpc, { connect: () => server as unknown as Server });

it("measures the contracts that moved, lists what it passes over and adds the seeds outside the sample", async () => {
  const { atlas, measurements } = await scanNetwork(pool, config, {
    network: "mainnet",
    added: [ADDED, BUSY],
    labels: { [QUIET]: LABEL, [UNKNOWN]: LABEL },
  });
  expect(atlas.sample).toEqual({ custom: [], sac: [BUSY, QUIET], added: [ADDED], not_tokens: [{ contract: IDLE, transfers: 2, transfer_params: null }], not_deployed: [BARE] });
  expect(atlas.tokens.map(({ contract: address, label }) => [address, label])).toEqual([[BUSY, null], [QUIET, LABEL], [ADDED, null]]);
  expect(atlas.tokens[0]!.activity).toEqual({ transfers: 2, window_ledgers: 10 });
  expect(atlas.window).toMatchObject({ from_ledger: 980, to_ledger: 1000, windows_ok: 2, windows_failed: 0, small_below: 10 });
  expect(atlas.totals).toMatchObject({ custom_tokens: 0, sac_checked: 2 });
  expect(measurements.map(({ record }) => record.contract)).toEqual(atlas.tokens.map(({ contract: address }) => address));
});
