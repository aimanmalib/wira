import type { Atlas, BuildSummary, CustomTags, DestinationTotals, ExchangePayments, Mentions, TokenRecord, Verdict } from "@wira/core";
import tags from "../../../atlas/custom-tags.json" with { type: "json" };
import paid from "../../../atlas/exchanges.json" with { type: "json" };
import searched from "../../../atlas/github-mentions.json" with { type: "json" };
import saved from "../../../atlas/mainnet.json" with { type: "json" };
import { OUTCOMES, type Outcome } from "./outcome";
import { t } from "./text";

export const atlas = saved as unknown as Atlas;

/** Payments into exchange addresses, and the transfers of the custom tokens: how many say which customer they are for. */
export const exchanges = paid as ExchangePayments;
export const customTags = tags as CustomTags;

export const mentions = searched as Mentions;

export interface Headline {
  title: string;
  /** The other two results in one sentence, for the share card. */
  card: string;
  /** How the refusals are known. */
  split: string;
}

/** The main result. W and M get one sentence when their figures agree, and separate ones when they do not. */
export function headline({ totals }: Atlas): Headline {
  const { w, m, custom_tokens: total } = totals;
  const split = ({ cannot_be_paid, confirmed_by_simulation, confirmed_by_spec }: DestinationTotals) =>
    t("headline.split", { refused: cannot_be_paid, simulated: confirmed_by_simulation, spec: confirmed_by_spec });
  if (agree(totals)) {
    return {
      title: t("headline.title", { tags: w.verdicts.tags_id, total }),
      card: t("headline.card", { refused: w.cannot_be_paid, drops: w.verdicts.drops_id }),
      split: split(w),
    };
  }
  return {
    title: t("headline.titleApart", { tagsW: w.verdicts.tags_id, tagsM: m.verdicts.tags_id, total }),
    card: t("headline.cardApart", {
      refusedW: w.cannot_be_paid,
      dropsW: w.verdicts.drops_id,
      refusedM: m.cannot_be_paid,
      dropsM: m.verdicts.drops_id,
    }),
    split: `W: ${split(w)} M: ${split(m)}`,
  };
}

function agree({ w, m }: Atlas["totals"]): boolean {
  return JSON.stringify(w) === JSON.stringify(m);
}

/** Every custom token as one sign under its result, and in words what those signs leave out. */
export function tally(source: Atlas): { groups: { outcome: Outcome; signs: Verdict[] }[]; notes: string[] } {
  const { totals, sample } = source;
  const verdicts = rows(source, sample.custom).map(({ verdict }) => verdict.w);
  const groups = OUTCOMES.map(([outcome, members]) => ({
    outcome,
    signs: members.flatMap((member) => verdicts.filter((verdict) => verdict === member)),
  }));
  const counted = new Set(OUTCOMES.flatMap(([, members]) => members));
  const others = [...new Set(verdicts)].filter((verdict) => !counted.has(verdict));
  const notes = others.map((other) =>
    t("headline.others", { count: verdicts.filter((verdict) => verdict === other).length, verdict: t(`verdict.${other}`) }),
  );
  if (!agree(totals)) {
    notes.unshift(t("headline.apart", { refused: totals.m.cannot_be_paid, drops: totals.m.verdicts.drops_id }));
  }
  return { groups, notes };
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
