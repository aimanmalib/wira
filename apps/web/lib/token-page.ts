import { labelledFirst, type Atlas, type TokenRecord } from "@wira/core";
import { badgeLabel } from "./badge";
import { site } from "./site";
import { t } from "./text";
import { displaySymbol, tokenPath } from "./token-name";

/** The result of one token as a sentence. */
export function tokenTitle({ symbol, verdict: { w, m } }: TokenRecord): string {
  return t(`token.title.${w === m ? w : "apart"}`, { symbol: displaySymbol(symbol) });
}

/** What the result means for someone who pays, or who takes deposits. */
export function tokenLead({ kind, verdict: { w, m } }: TokenRecord): string {
  if (w !== m) return t("token.lead.apart");
  return t(`token.lead.${kind === "sac" && w === "tags_id" ? "sac" : w}`);
}

/** The other tokens of the atlas that run the same contract code. */
export function sameBuild({ tokens }: Pick<Atlas, "tokens">, { contract, wasm_hash }: TokenRecord): TokenRecord[] {
  if (wasm_hash === null) return [];
  return labelledFirst(tokens.filter((token) => token.wasm_hash === wasm_hash && token.contract !== contract));
}

/** Markdown for the README of the token: its badge, with a link to its page. */
export function badgeMarkdown(record: TokenRecord): string {
  const { contract } = record;
  return `[![${t("badge.label")}: ${badgeLabel(record)}](${site.url}/badge/${contract}.svg)](${site.url}${tokenPath(contract)})`;
}
