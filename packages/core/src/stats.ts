import type { TokenRecord } from "./atlas.js";
import type { Verdict } from "./classify.js";
import type { ProbeAddresses } from "./config.js";

export const ATLAS_SCHEMA = 1;

/** The file `atlas/mainnet.json`. */
export interface Atlas {
  schema: typeof ATLAS_SCHEMA;
  network: string;
  /** ISO time at which the scan finished. */
  generated_at: string;
  /** Latest ledger at which a token was measured. */
  ledger: number;
  /** Endpoints the scan was allowed to use. */
  rpc_hosts: string[];
  window: AtlasWindow;
  probe: ProbeAddresses & { id: string };
  /** How the tokens were chosen. */
  sample: AtlasSample;
  totals: AtlasTotals;
  tokens: TokenRecord[];
}

/** The ledgers in which transfers were counted. */
export interface AtlasWindow {
  from_ledger: number;
  /** Not included. */
  to_ledger: number;
  windows_ok: number;
  windows_failed: number;
  /** Contracts that emitted a transfer in the form custom tokens use. */
  custom_contracts: number;
  custom_transfers: number;
}

export interface AtlasSample {
  /** The most active custom tokens, most active first. The totals describe these. */
  custom: string[];
  /** The most active Stellar Asset Contracts. */
  sac: string[];
  /** Added by hand in `atlas/seeds.json`. Not in the totals. */
  added: string[];
  /** Active contracts that were passed over, because their `transfer` is not that of a fungible token. */
  not_tokens: string[];
  /**
   * Active assets whose contract nobody deployed. Classic payments emit transfer events under the reserved
   * address, but there is nothing to call.
   */
  not_deployed: string[];
}

export interface DestinationTotals {
  verdicts: Record<Verdict, number>;
  /** `rejects` and `rejects_static` together. */
  cannot_be_paid: number;
  confirmed_by_simulation: number;
  confirmed_by_spec: number;
}

/** Counts over `sample.custom`. */
export interface AtlasTotals {
  custom_tokens: number;
  sac_checked: number;
  w: DestinationTotals;
  m: DestinationTotals;
  /** Percent of `window.custom_transfers` emitted by sampled tokens that refuse both W and M. One decimal. */
  share_of_transfers_rejecting: number;
}

export function computeTotals(tokens: TokenRecord[], sample: AtlasSample, window: AtlasWindow): AtlasTotals {
  const custom = tokens.filter(({ contract }) => sample.custom.includes(contract));
  const refused = custom.filter(({ verdict }) => isRefusal(verdict.w) && isRefusal(verdict.m));
  const moved = refused.reduce((sum, { activity }) => sum + (activity?.transfers ?? 0), 0);
  return {
    custom_tokens: custom.length,
    sac_checked: tokens.filter(({ contract }) => sample.sac.includes(contract)).length,
    w: countVerdicts(custom.map(({ verdict }) => verdict.w)),
    m: countVerdicts(custom.map(({ verdict }) => verdict.m)),
    share_of_transfers_rejecting:
      window.custom_transfers === 0 ? 0 : Math.round((moved / window.custom_transfers) * 1000) / 10,
  };
}

export function isRefusal(verdict: Verdict): boolean {
  return verdict === "rejects" || verdict === "rejects_static";
}

function countVerdicts(list: Verdict[]): DestinationTotals {
  const verdicts: Record<Verdict, number> = {
    tags_id: 0,
    drops_id: 0,
    rejects: 0,
    rejects_static: 0,
    accepts_static: 0,
    not_sep41: 0,
    unknown: 0,
  };
  for (const verdict of list) verdicts[verdict]++;
  return {
    verdicts,
    cannot_be_paid: verdicts.rejects + verdicts.rejects_static,
    confirmed_by_simulation: verdicts.rejects,
    confirmed_by_spec: verdicts.rejects_static,
  };
}

export type Agreement = "same" | "consistent" | "different";

/**
 * Compares a saved verdict with a new one for the same destination.
 *
 * A payer can spend its balance between two measurements, and then only the spec is left. `consistent` means
 * that one of the two rests on the spec alone and nothing contradicts the other.
 */
export function compareVerdicts(saved: Verdict, now: Verdict): Agreement {
  if (saved === now) return "same";
  if (isRefusal(saved) && isRefusal(now)) return "consistent";
  const accepted: Verdict[] = ["tags_id", "drops_id"];
  if ((saved === "accepts_static" && accepted.includes(now)) || (now === "accepts_static" && accepted.includes(saved))) {
    return "consistent";
  }
  return "different";
}
