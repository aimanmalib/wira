import type { Verdict } from "@wira/core/classify";

export type Outcome = "tags" | "refuses" | "drops";

/** The three results that the site counts, in the order it shows them. Any other verdict is under none of them. */
export const OUTCOMES: [Outcome, Verdict[]][] = [
  ["tags", ["tags_id"]],
  ["refuses", ["rejects", "rejects_static"]],
  ["drops", ["drops_id"]],
];

export function outcomeOf(verdict: Verdict): Outcome | "other" {
  return OUTCOMES.find(([, members]) => members.includes(verdict))?.[0] ?? "other";
}
