import { muxedIdOf, type SimulationPair } from "./simulate.js";
import type { StaticEvidence } from "./spec.js";

export type TokenKind = "custom" | "sac";

export type Verdict =
  | "tags_id"
  | "drops_id"
  | "rejects"
  | "rejects_static"
  | "accepts_static"
  | "not_sep41"
  | "unknown";

/** Which evidence decided the verdict. */
export type Basis = "simulation" | "spec" | "sac";

export const VERDICT_LABELS: Record<Verdict, string> = {
  tags_id: "Accepts and tags the id",
  drops_id: "Accepts but drops the id",
  rejects: "Rejects",
  rejects_static: "Rejects (spec only)",
  accepts_static: "Accepts by spec, id not confirmed",
  not_sep41: "Not a standard token",
  unknown: "Needs review",
};

/** What a Stellar Asset Contract answers when one of the two accounts does not hold the asset. */
const NO_TRUSTLINE = "Error(Contract, #13)";
const NO_TRUSTLINE_NOTE =
  "No simulation: an account in the payment has no trustline for this asset. The host implements every asset contract the same way.";

/** Shown instead of the verdict label when the basis is `sac`. */
export const SAC_LABEL = "Stellar Asset Contract (host behaviour)";

/** A Stellar Asset Contract has no spec to read: the host implements it. */
export type TokenInterface = { kind: "sac" } | { kind: "custom"; static: StaticEvidence };

export interface Classification {
  verdict: Verdict;
  basis: Basis;
  /** The two kinds of evidence contradict each other, or the event carries an id that was not sent. */
  conflict: boolean;
  note: string | null;
}

/**
 * Verdict for one kind of muxed destination (W or M).
 *
 * A simulation counts only when its control succeeded; it then outranks the spec. Without a working
 * control the spec decides alone and the verdict says so.
 *
 * @param pair null when nothing was simulated.
 * @param probeId the id placed in the muxed destination.
 */
export function classify(token: TokenInterface, pair: SimulationPair | null, probeId: bigint): Classification {
  const spec = token.kind === "custom" ? token.static : null;
  if (spec && !spec.sep41_shape) return result("not_sep41", "spec");
  if (spec?.to_type === "address" && pair?.muxed.ok) {
    return conflict("The spec declares a plain address, yet the muxed destination was accepted.");
  }
  if (pair?.control.ok) return fromSimulation(pair, probeId);

  const note = pair ? `No working control transfer: ${pair.control.error ?? "unknown error"}` : null;
  if (!spec) return result("tags_id", "sac", pair?.control.error === NO_TRUSTLINE ? NO_TRUSTLINE_NOTE : note);
  return result(spec.to_type === "address" ? "rejects_static" : "accepts_static", "spec", note);
}

function fromSimulation({ muxed }: SimulationPair, probeId: bigint): Classification {
  if (!muxed.ok) return result("rejects", "simulation");
  const id = muxedIdOf(muxed.event_data);
  if (id === probeId.toString()) return result("tags_id", "simulation");
  if (id !== null) return conflict(`The transfer event carries a different id: ${id}`);
  const note = muxed.event_data === null ? "The token emitted no transfer event of its own." : null;
  return result("drops_id", "simulation", note);
}

function result(verdict: Verdict, basis: Basis, note: string | null = null): Classification {
  return { verdict, basis, conflict: false, note };
}

function conflict(note: string): Classification {
  return { verdict: "unknown", basis: "simulation", conflict: true, note };
}
