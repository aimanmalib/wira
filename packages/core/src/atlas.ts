import { classify, type Basis, type TokenInterface, type TokenKind, type Verdict } from "./classify.js";
import type { ProbeAddresses } from "./config.js";
import type { SimulationPair } from "./simulate.js";
import type { StaticEvidence } from "./spec.js";

export interface TokenLabel {
  project: string;
  url: string;
  source: string;
}

/** A pair of simulations and the plain address that both paid. */
export interface PaidPair extends SimulationPair {
  /** The probe address, or another participant of the token when the token refuses the probe. */
  to: string;
}

export interface DynamicEvidence {
  /** The address whose balance the simulations tried to move; null when none was found. */
  holder: string | null;
  holders_tried: number;
  /** C against W. */
  contract_dest: PaidPair | null;
  /** G against M. */
  account_dest: PaidPair | null;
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
  probe: ProbeAddresses & { id: string };
  label?: TokenLabel;
  activity?: { transfers: number; window_ledgers: number };
}

/** The network the CLI uses when none is named. */
const DEFAULT_NETWORK = "mainnet";

export function buildTokenRecord(m: TokenMeasurement): TokenRecord {
  const { contract_dest, account_dest, holder } = m.dynamic;
  const probeId = BigInt(m.probe.id);
  const w = classify(m.token, contract_dest, probeId);
  const account = classify(m.token, account_dest, probeId);
  const recipients = [
    contract_dest?.to !== m.probe.contract && contract_dest?.to,
    account_dest?.to !== m.probe.account && account_dest?.to,
  ].filter((to) => typeof to === "string");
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
    reproduce: reproduceCommand(m.contract, m.network, holder, recipients),
    notes: [w.note && `W: ${w.note}`, account.note && `M: ${account.note}`].filter((n) => n !== null),
  };
}

function reproduceCommand(contract: string, network: string, holder: string | null, recipients: string[]): string {
  const parts = ["./wira check", contract];
  if (network !== DEFAULT_NETWORK) parts.push("--network", network);
  if (holder !== null) parts.push("--holder", holder);
  for (const recipient of recipients) parts.push("--recipient", recipient);
  return parts.join(" ");
}
