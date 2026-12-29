import type { Atlas, BuildSummary, Demand, DestinationTotals, Mentions, TokenRecord } from "@wira/core";
import counted from "../../../atlas/demand.json" with { type: "json" };
import searched from "../../../atlas/github-mentions.json" with { type: "json" };
import saved from "../../../atlas/mainnet.json" with { type: "json" };
import { t } from "./text";

export const atlas = saved as unknown as Atlas;

export const demand = counted as Demand;

export const mentions = searched as Mentions;

export interface Headline {
  title: string;
  split: string;
}

/** The main result. W and M get one sentence when their figures agree, and separate ones when they do not. */
export function headline({ totals, window }: Atlas): Headline {
  const { w, m } = totals;
  const total = totals.custom_tokens;
  const span = window.to_ledger - window.from_ledger;
  if (JSON.stringify(w) === JSON.stringify(m)) {
    return { title: t("headline.title", { refused: w.cannot_be_paid, total, span }), split: t("headline.split", counts(w)) };
  }
  return {
    title: t("headline.titleApart", { refusedW: w.cannot_be_paid, refusedM: m.cannot_be_paid, total, span }),
    split: `${t("headline.splitW", counts(w))} ${t("headline.splitM", counts(m))}`,
  };
}

function counts({ confirmed_by_simulation, confirmed_by_spec }: DestinationTotals) {
  return { simulated: confirmed_by_simulation, spec: confirmed_by_spec };
}

/** What the busiest builds have in common, without their names: the rows give those. */
export function buildsFinding({ totals }: Atlas, summary: BuildSummary): string {
  const { builds, busiest, busiest_share: share, busiest_refusing: refusing } = summary;
  const values = { total: totals.custom_tokens, builds: builds.length, busiest: busiest.length, share, refusing };
  return t(refusing === busiest.length ? "builds.finding" : "builds.findingSome", values);
}

/** The rows of one part of the atlas, in its order. */
export function rows({ tokens }: Atlas, contracts: string[]): TokenRecord[] {
  return contracts.map((contract) => {
    const record = tokens.find((token) => token.contract === contract);
    if (!record) throw new Error(`${contract} is in the sample but not in the atlas`);
    return record;
  });
}

/** Tokens to try in the check box: the first of each verdict, so that the examples differ. */
export function examples({ sample, tokens }: Atlas, count: number): { contract: string; symbol: string }[] {
  const seen = new Set<string>();
  const picked = rows({ tokens } as Atlas, sample.custom).filter(({ verdict, basis }) => {
    if (basis.w !== "simulation" || seen.has(verdict.w)) return false;
    seen.add(verdict.w);
    return true;
  });
  return picked.slice(0, count).map(({ contract, symbol }) => ({ contract, symbol: symbol ?? contract }));
}

/** "2026-12-28 20:26 UTC" */
export function utc(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}
