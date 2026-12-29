import { describe, expect, it } from "vitest";
import { buildTokenRecord, type TokenMeasurement } from "../src/atlas.js";
import { readSimulation } from "../src/simulate.js";
import { recorded } from "./recorded.js";

const { solv } = recorded.tokens;
const HOLDER = "GCRSQGJODU4HERIEJXVAXESW3W3RR2BT7AA65IYMTXECW64FZIDVNZ3E";

const OTHER = "GD3YZRXK4IO2XA7G3PHXGRKR3KWDPVZLI6MSQK45WQUNGX72ENQK7PPZ";
const PROBE = {
  contract: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
  account: "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
};

const measurement: TokenMeasurement = {
  network: "mainnet",
  contract: solv.contract,
  ledger: recorded.ledger,
  symbol: solv.symbol,
  name: "Solv BTC",
  decimals: 8,
  wasm_hash: null,
  probe: { ...PROBE, id: recorded.probe_id },
  token: {
    kind: "custom",
    static: { transfer_params: ["address", "address", "i128"], to_type: "address", sep41_shape: true },
  },
  dynamic: {
    holder: HOLDER,
    holders_tried: 1,
    contract_dest: {
      to: PROBE.contract,
      control: readSimulation(solv.contract, solv.control),
      muxed: readSimulation(solv.contract, solv.muxed),
    },
    account_dest: {
      to: PROBE.account,
      control: { ok: false, error: "Error(Contract, #10)", event_data: null },
      muxed: { ok: false, error: "Error(WasmVm, InvalidAction)", event_data: null },
    },
  },
};

describe("buildTokenRecord", () => {
  it("judges W and M separately and keeps the basis of each", () => {
    expect(buildTokenRecord(measurement)).toMatchObject({
      kind: "custom",
      verdict: { w: "rejects", m: "rejects_static" },
      basis: { w: "simulation", m: "spec" },
      conflict: false,
      reproduce: `./wira check ${solv.contract} --holder ${HOLDER}`,
      notes: ["M: No working control transfer: Error(Contract, #10)"],
    });
  });

  it("names a recipient that was not the probe in the command that repeats it", () => {
    const { contract_dest, account_dest } = measurement.dynamic;
    const dynamic = { ...measurement.dynamic, contract_dest, account_dest: { ...account_dest!, to: OTHER } };
    expect(buildTokenRecord({ ...measurement, dynamic }).reproduce).toBe(
      `./wira check ${solv.contract} --holder ${HOLDER} --recipient ${OTHER}`,
    );
  });

  it("names the network when it is not mainnet and omits an unknown holder", () => {
    const record = buildTokenRecord({
      ...measurement,
      network: "testnet",
      token: { kind: "sac" },
      dynamic: { holder: null, holders_tried: 0, contract_dest: null, account_dest: null },
    });
    expect(record).toMatchObject({
      kind: "sac",
      static: null,
      basis: { w: "sac", m: "sac" },
      reproduce: `./wira check ${solv.contract} --network testnet`,
      notes: [],
    });
  });
});
