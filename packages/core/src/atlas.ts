import { classify, type Basis, type TokenInterface, type TokenKind, type Verdict } from "./classify.js";
import type { SimulationPair } from "./simulate.js";
import type { StaticEvidence } from "./spec.js";

export interface TokenLabel {
  project: string;
  url: string;
  source: string;
}

export interface DynamicEvidence {
  /** The address whose balance the simulations tried to move; null when none was found. */
  holder: string | null;
  holders_tried: number;
  /** C against W. */
  contract_dest: SimulationPair | null;
  /** G against M. */
  account_dest: SimulationPair | null;
}

/** One measured token. The CLI, the atlas file and the web API all return this shape. */
export interface TokenRecord {
  contract: string;
  /** Latest ledger when the simulations ran. */
  ledger: number;
  kind: TokenKind;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  wasm_hash: string | null;
  label: TokenLabel | null;
  activity: { transfers: number; window_ledgers: number } | null;
  /** Null for a Stellar Asset Contract. */
  static: StaticEvidence | null;
  dynamic: DynamicEvidence;
  verdict: { w: Verdict; m: Verdict };
  basis: { w: Basis; m: Basis };
  conflict: boolean;
  /** Command that repeats this measurement. */
  reproduce: string;
  notes: string[];
}

export interface TokenMeasurement
  extends Pick<TokenRecord, "contract" | "ledger" | "symbol" | "name" | "decimals" | "wasm_hash" | "dynamic"> {
  network: string;
  token: TokenInterface;
  probeId: bigint;
  label?: TokenLabel;
  activity?: { transfers: number; window_ledgers: number };
}

/** The network the CLI uses when none is named. */
const DEFAULT_NETWORK = "mainnet";

export function buildTokenRecord(m: TokenMeasurement): TokenRecord {
  const w = classify(m.token, m.dynamic.contract_dest, m.probeId);
  const account = classify(m.token, m.dynamic.account_dest, m.probeId);
  return {
    contract: m.contract,
    ledger: m.ledger,
    kind: m.token.kind,
    symbol: m.symbol,
    name: m.name,
    decimals: m.decimals,
    wasm_hash: m.wasm_hash,
    label: m.label ?? null,
    activity: m.activity ?? null,
    static: m.token.kind === "custom" ? m.token.static : null,
    dynamic: m.dynamic,
    verdict: { w: w.verdict, m: account.verdict },
    basis: { w: w.basis, m: account.basis },
    conflict: w.conflict || account.conflict,
    reproduce: reproduceCommand(m.contract, m.network, m.dynamic.holder),
    notes: [w.note && `W: ${w.note}`, account.note && `M: ${account.note}`].filter((n) => n !== null),
  };
}

function reproduceCommand(contract: string, network: string, holder: string | null): string {
  const parts = ["./wira check", contract];
  if (network !== DEFAULT_NETWORK) parts.push("--network", network);
  if (holder !== null) parts.push("--holder", holder);
  return parts.join(" ");
}
