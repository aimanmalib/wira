import { buildTokenRecord, type DynamicEvidence, type PaidPair, type TokenRecord } from "./atlas.js";
import type { ProbeAddresses } from "./config.js";
import type { RecipientKind } from "./holders.js";
import type { Json } from "./json.js";
import { readSimulation } from "./simulate.js";
import { readTransferSpec } from "./spec.js";
import { encodeMuxed, parseAddress } from "./strkey.js";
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
    contract_dest: readPair(e, e.contract_dest, "C"),
    account_dest: readPair(e, e.account_dest, "G"),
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
    probe: e.probe,
    token:
      e.kind === "sac"
        ? { kind: "sac" }
        : { kind: "custom", static: readTransferSpec(e.transfer_spec === null ? [] : [e.transfer_spec]) },
  });
}

/** Refuses a pair whose two destinations differ in anything but the id: it would prove nothing. */
function readPair(e: TokenEvidence, pair: RecordedPair | null, kind: RecipientKind): PaidPair | null {
  if (pair === null) return null;
  const { to } = pair.control;
  if (parseAddress(to).kind !== kind || to === e.holder || pair.muxed.to !== encodeMuxed(to, e.probe.id)) {
    throw new Error(`${e.contract}: the two simulated destinations are not one address without and with the probe id`);
  }
  return {
    to,
    control: readSimulation(e.contract, pair.control.response),
    muxed: readSimulation(e.contract, pair.muxed.response),
  };
}

/** Addresses that the factories gave. The tests compute them again. */
const ADDRESS_FILES = ["deposit-addresses.json", "twin-addresses.json"];

/** `fixtures/` holds saved measurements, and the two files above. */
export function isMeasurementFile(name: string): boolean {
  return name.endsWith(".json") && !ADDRESS_FILES.includes(name);
}
