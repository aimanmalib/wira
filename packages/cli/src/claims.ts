/** Finds figures in a text that the atlas does not support. */
import type { Atlas } from "@wira/core";
import { facts } from "./stats.js";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const NUMBER = `\\d[\\d,]*|${WORDS.join("|")}`;

/** "5 of the 10 most active custom tokens", "five of ten", "3/10 tokens". */
const PAIR = new RegExp(`\\b(${NUMBER})(?: (?:out )?of (?:the |these |those )?|/)(${NUMBER})\\b`, "gi");
const SHARE = /(\d+(?:\.\d+)?)\s?(?:%|percent\b|per cent\b)/gi;
const LEDGER = /\bledgers?\s+(\d[\d,]*)/gi;
/** "every token", "all custom tokens on mainnet", "each of the active tokens". */
const COMPLETE = /\b(?:every|all)\b(?: [\w-]+){0,4} tokens?\b/gi;

/** One line for each statement the atlas does not support. */
export function unsupportedClaims(text: string, atlas: Atlas): string[] {
  const known = facts(atlas);
  // A claim may run over a line break.
  const flat = text.replace(/\s+/g, " ");
  const problems: string[] = [];
  for (const [claim, part, whole] of flat.matchAll(PAIR)) {
    if (!known.pairs.has(`${toNumber(part!)} of ${toNumber(whole!)}`)) problems.push(`"${claim}" is not a count in the atlas`);
  }
  for (const [claim, share] of flat.matchAll(SHARE)) {
    if (!known.shares.has(Number(share))) problems.push(`"${claim}" is not a share in the atlas`);
  }
  for (const [claim, ledger] of flat.matchAll(LEDGER)) {
    if (!known.ledgers.has(toNumber(ledger!))) problems.push(`"${claim}" is not a ledger in the atlas`);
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
