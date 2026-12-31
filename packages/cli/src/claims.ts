/** Finds figures in a text that the atlas does not support. */
import { notReached, type Atlas, type Demand, type Mentions } from "@wira/core";
import { demandFacts } from "./demand-text.js";
import { facts } from "./stats.js";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const NUMBER = `\\d[\\d,]*|${WORDS.join("|")}`;

/** "5 of the 10 custom tokens", "five of ten", "7 of the last 5,000", "3/10 tokens". */
const PAIR = new RegExp(`\\b(${NUMBER})(?: (?:out )?of (?:the |these |those )?(?:last |latest )?|/)(${NUMBER})\\b`, "gi");
const SHARE = /(\d+(?:\.\d+)?)\s?(?:%|percent\b|per cent\b)/gi;
const LEDGER = /\bledgers?\s+(\d[\d,]*)/gi;
/** "3 confirmed by simulation", "four by their contract spec". The words between may not cross punctuation. */
const SPLIT = new RegExp(
  `\\b(${NUMBER})(?: [a-z-]+){0,4}? (?:by|from|in|on|through|with)(?: [a-z-]+){0,2}? (simulation|spec)(?:s|ification)?\\b`,
  "gi",
);
/** "simulation confirmed 3", "by the contract spec: 4". */
const SPLIT_AFTER = new RegExp(`\\b(simulation|spec)(?:s|ification)?(?::| \\(| (?:confirms|confirmed|shows|showed|found|proves))? ?\\b(${NUMBER})\\b`, "gi");
/** "233 public repositories", from the GitHub searches. */
const REPOSITORIES = new RegExp(`\\b(${NUMBER})(?: (?:new|public|GitHub)){0,3} (?:repositories|repos)\\b`, "gi");
/** "21 builds", "the three busiest builds". */
const BUILDS = new RegExp(`\\b(${NUMBER})(?: (?:different|separate|busiest)){0,2} builds\\b`, "gi");
/** "5 keep the id", "13 drop it", "16 refuse the payment". In "10 of the 12 drop the id" the figures are a pair. */
const OUTCOME = new RegExp(`(?<!\\bof (?:the )?)\\b(${NUMBER}) (keep|drop|refuse) (?:the id|it|the payment)\\b`, "gi");
/** "every token", "all custom tokens on mainnet", "each of the active tokens". */
const COMPLETE = /\b(?:every|all)\b(?: [\w-]+){0,4} tokens?\b/gi;

/** Why the atlas may not be described as "the custom tokens that moved"; empty when it covers each of them. */
export function coverageGaps(atlas: Atlas): string[] {
  const gaps: string[] = [];
  const missed = notReached(atlas);
  if (missed !== 0) gaps.push(`${missed} contracts that moved were not measured`);
  if (atlas.window.windows_failed > 0) gaps.push(`${atlas.window.windows_failed} windows could not be read`);
  return gaps;
}

/**
 * One line for each statement that neither the atlas nor the count of deposit tags supports. `ledgers` are those of other
 * saved measurements that a text may name, `pairs` the counts of other comparisons, such as "12 of 35", and `shares` their
 * percentages.
 */
export function unsupportedClaims(
  text: string, atlas: Atlas, demand?: Demand, mentions?: Mentions, ledgers: number[] = [], pairs: string[] = [], shares: number[] = [],
): string[] {
  const known = facts(atlas);
  for (const share of shares) known.shares.add(share);
  for (const ledger of ledgers) known.ledgers.add(ledger);
  for (const pair of pairs) known.pairs.add(pair);
  let repositories = new Set<number>();
  if (demand) {
    const counted = demandFacts(demand, mentions);
    repositories = counted.repositories;
    for (const kind of ["pairs", "shares", "ledgers"] as const) for (const fact of counted[kind]) (known[kind] as Set<unknown>).add(fact);
  }
  // A claim may run over a line break or be partly bold.
  const flat = text.replace(/\*+/g, "").replace(/\s+/g, " ");
  const problems: string[] = [];
  for (const [claim, part, whole] of flat.matchAll(PAIR)) {
    if (!known.pairs.has(`${toNumber(part!)} of ${toNumber(whole!)}`)) problems.push(`"${claim}" is not a count in the atlas`);
  }
  const splits = [
    ...[...flat.matchAll(SPLIT)].map(([claim, count, basis]) => ({ claim, count, basis })),
    ...[...flat.matchAll(SPLIT_AFTER)].map(([claim, basis, count]) => ({ claim, count, basis })),
  ];
  for (const { claim, count, basis } of splits) {
    if (!known.splits.has(`${toNumber(count!)} by ${basis!.toLowerCase()}`)) {
      problems.push(`"${claim}" is not the split in the atlas`);
    }
  }
  const { verdicts, cannot_be_paid: refuse } = atlas.totals.w;
  const outcomes: Record<string, number> = { keep: verdicts.tags_id, drop: verdicts.drops_id, refuse };
  for (const [claim, count, verb] of flat.matchAll(OUTCOME)) {
    if (outcomes[verb!.toLowerCase()] !== toNumber(count!)) problems.push(`"${claim}" is not a count in the atlas`);
  }
  for (const [claim, share] of flat.matchAll(SHARE)) {
    if (!known.shares.has(Number(share))) problems.push(`"${claim}" is not a share in the atlas`);
  }
  for (const [claim, ledger] of flat.matchAll(LEDGER)) {
    if (!known.ledgers.has(toNumber(ledger!))) problems.push(`"${claim}" is not a ledger in the atlas`);
  }
  for (const [claim, found] of flat.matchAll(REPOSITORIES)) {
    if (!repositories.has(toNumber(found!))) problems.push(`"${claim}" is not a count of the GitHub searches`);
  }
  for (const [claim, builds] of flat.matchAll(BUILDS)) {
    if (!known.builds.has(toNumber(builds!))) problems.push(`"${claim}" is not a count of builds in the atlas`);
  }
  if (atlas.window.windows_failed > 0) {
    for (const [claim] of flat.matchAll(COMPLETE)) {
      problems.push(`"${claim}": ${atlas.window.windows_failed} windows could not be read, so the count is incomplete`);
    }
  }
  return problems;
}

function toNumber(text: string): number {
  const word = WORDS.indexOf(text.toLowerCase());
  return word === -1 ? Number(text.replaceAll(",", "")) : word;
}
