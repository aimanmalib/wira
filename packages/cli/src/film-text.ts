/** What the demo film says, made from the saved figures. Its words are recorded, so a wrong one is found here. */
import { totalPaid, type Atlas, type ExchangePayments, type Routes } from "@wira/core";
import { reached } from "./routes-text.js";

/** The files that hold the words of the film. */
export const FILM_TEXTS = ["video/narration.md", "video/captions.srt"];

export function filmSentences({ totals: { custom_tokens, w } }: Atlas, routes: Routes, { addresses }: Pick<ExchangePayments, "addresses">): string[] {
  const { received, memo } = totalPaid(addresses);
  return [
    `the latest payments into ${addresses.length} exchange addresses.`,
    `${Math.floor((memo * 100) / received)} in 100 had a memo.`,
    `the ${custom_tokens} custom tokens that moved on mainnet`,
    `${w.verdicts.tags_id} keep the number.`,
    `${w.verdicts.drops_id} lose it.`,
    `${w.cannot_be_paid} refuse the payment.`,
    "My contracts are not on mainnet yet.",
    `One command simulates a payment in each of the ${custom_tokens} tokens.`,
    `${w.verdicts.tags_id} name the customer. With Wira, ${reached(routes)} do. Nothing is sent.`,
  ];
}

/** The sentences that `text` does not hold. Captions break them up with numbers and times, which are left out first. */
export function missingFromFilm(text: string, sentences: string[]): string[] {
  const said = ` ${text.replace(/^\d+\r?\n[\d:,]+ --> [\d:,]+$/gm, "").replace(/\s+/g, " ")}`;
  return sentences.filter((sentence) => !said.includes(` ${sentence}`));
}
