import { buildTokenRecord, type DynamicEvidence, type TokenRecord } from "./atlas.js";
import type { ProbeAddresses } from "./config.js";
import type { Json } from "./json.js";
import { readSimulation, type SimulationPair } from "./simulate.js";
import { readTransferSpec } from "./spec.js";
import { encodeMuxed } from "./strkey.js";
import type { RecordedTransfer } from "./transfer.js";

export interface RecordedPair {
  control: RecordedTransfer;
  muxed: RecordedTransfer;
}

/**
 * Everything read from the network about one token, already parsed, with no contract code in it.
 *
 * The record is always derived from this, so replaying a saved file runs the same code as a live check.
 */
export interface TokenEvidence {
  network: string;
  contract: string;
  ledger: number;
  probe: ProbeAddresses & { id: string };
  kind: "custom" | "sac";
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  wasm_hash: string | null;
  /** The `transfer` entry of the contract spec; null when there is none. */
  transfer_spec: Json;
  holder: string | null;
  holders_tried: number;
  contract_dest: RecordedPair | null;
  account_dest: RecordedPair | null;
}

/** A measurement as saved in `fixtures/`: the evidence and the record it led to. */
export interface SavedMeasurement {
  evidence: TokenEvidence;
  record: TokenRecord;
}

export function recordFromEvidence(e: TokenEvidence): TokenRecord {
  const dynamic: DynamicEvidence = {
    holder: e.holder,
    holders_tried: e.holders_tried,
    contract_dest: readPair(e, e.contract_dest, e.probe.contract),
    account_dest: readPair(e, e.account_dest, e.probe.account),
  };
  return buildTokenRecord({
    network: e.network,
    contract: e.contract,
    ledger: e.ledger,
    symbol: e.symbol,
    name: e.name,
    decimals: e.decimals,
    wasm_hash: e.wasm_hash,
    dynamic,
    probeId: BigInt(e.probe.id),
    token:
      e.kind === "sac"
        ? { kind: "sac" }
        : { kind: "custom", static: readTransferSpec(e.transfer_spec === null ? [] : [e.transfer_spec]) },
  });
}

/** Refuses a pair whose two destinations differ in anything but the id: it would prove nothing. */
function readPair(e: TokenEvidence, pair: RecordedPair | null, base: string): SimulationPair | null {
  if (pair === null) return null;
  if (pair.control.to !== base || pair.muxed.to !== encodeMuxed(base, e.probe.id)) {
    throw new Error(`${e.contract}: the simulated destinations do not match the probe address and id`);
  }
  return {
    control: readSimulation(e.contract, pair.control.response),
    muxed: readSimulation(e.contract, pair.muxed.response),
  };
}
