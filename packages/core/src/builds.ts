import type { TokenRecord } from "./atlas.js";
import type { Verdict } from "./classify.js";
import { compareVerdicts, isRefusal, type Atlas } from "./stats.js";

/** Custom tokens that run the same contract code. */
export interface Build {
  /** SHA-256 of the code, as the network stores it. */
  wasm_hash: string | null;
  /** Most active first. */
  tokens: { contract: string; symbol: string | null; transfers: number }[];
  /** Projects named by the labels of these tokens. Empty when none of them has a label. */
  projects: string[];
  /** Tokens without a label. The code alone does not say who published them. */
  unlabelled: number;
  transfers: number;
  /** Percent of `window.custom_transfers`. One decimal. */
  share_of_transfers: number;
  /** Each different result among the tokens. One entry when they all agree. */
  verdicts: { w: Verdict; m: Verdict }[];
  /** True when two tokens contradict each other. A spec-only result beside a simulated one does not. */
  conflict: boolean;
}

type Source = Pick<Atlas, "sample" | "window" | "tokens">;

/** Groups `sample.custom` by code, the build with the most transfers first. */
export function groupBuilds({ sample, window, tokens }: Source): Build[] {
  const groups = new Map<string, TokenRecord[]>();
  for (const contract of sample.custom) {
    const record = tokens.find((token) => token.contract === contract);
    if (!record) continue;
    const key = record.wasm_hash ?? contract;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.values()].map((group) => describeBuild(group, window.custom_transfers)).sort((a, b) => b.transfers - a.transfers);
}

function describeBuild(group: TokenRecord[], allTransfers: number): Build {
  const members = group
    .map(({ contract, symbol, activity }) => ({ contract, symbol, transfers: activity?.transfers ?? 0 }))
    .sort((a, b) => b.transfers - a.transfers);
  const transfers = members.reduce((sum, member) => sum + member.transfers, 0);
  const verdicts = group.map(({ verdict }) => verdict)
    .filter(({ w, m }, i, all) => all.findIndex((other) => other.w === w && other.m === m) === i)
    .map(({ w, m }) => ({ w, m }));
  return {
    wasm_hash: group[0]!.wasm_hash,
    tokens: members,
    projects: [...new Set(group.flatMap(({ label }) => (label ? [label.project] : [])))],
    unlabelled: group.filter(({ label }) => !label).length,
    transfers,
    share_of_transfers: percent(transfers, allTransfers),
    verdicts,
    conflict: verdicts.some((a) => verdicts.some((b) =>
      compareVerdicts(a.w, b.w) === "different" || compareVerdicts(a.m, b.m) === "different")),
  };
}

export interface BuildSummary {
  builds: Build[];
  /** The builds with the most transfers, at most as many as asked for. */
  busiest: Build[];
  /** Percent of `window.custom_transfers` that the busiest builds emitted together. */
  busiest_share: number;
  /** How many of the busiest refuse both W and M, for each of their tokens. */
  busiest_refusing: number;
  /** Tokens that take a payment and drop its id: how many there are, and how many run the most common such build. */
  drops: { tokens: number; same_build: number };
}

export function summarizeBuilds(atlas: Source, count: number): BuildSummary {
  const builds = groupBuilds(atlas);
  const busiest = builds.slice(0, count);
  const dropping = (build: Build) => build.tokens.filter(({ contract }) => {
    const { w, m } = atlas.tokens.find((token) => token.contract === contract)!.verdict;
    return w === "drops_id" || m === "drops_id";
  }).length;
  const drops = builds.map(dropping);
  return {
    builds,
    busiest,
    busiest_share: percent(busiest.reduce((sum, { transfers }) => sum + transfers, 0), atlas.window.custom_transfers),
    busiest_refusing: busiest.filter(({ verdicts }) => verdicts.every(({ w, m }) => isRefusal(w) && isRefusal(m))).length,
    drops: { tokens: drops.reduce((sum, n) => sum + n, 0), same_build: Math.max(0, ...drops) },
  };
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;
}
