import type { TokenRecord } from "@wira/core";
import type { CheckAnswer, Checked } from "./check-service";
import { t } from "./text";
import type { TryAnswer } from "./try-answer";
import type { TryFailure } from "./try-handler";

export interface Failure {
  failure: TryFailure | "offline";
  seconds: number;
}

async function ask<Answer extends object>(path: string, question: Record<string, string>): Promise<{ answer: Answer } | Failure> {
  try {
    const response = await fetch(`${path}?${new URLSearchParams(question)}`);
    const body = (await response.json()) as Answer | { error: TryFailure };
    if ("error" in body) {
      return { failure: body.error, seconds: Number(response.headers.get("Retry-After") ?? 0) };
    }
    return { answer: body };
  } catch {
    return { failure: "offline", seconds: 0 };
  }
}

/** Asks this site to measure a token on mainnet. */
export const askCheck = (token: string) => ask<CheckAnswer>("/api/check", { token: token.trim() });

/** Asks this site to pay one unit of a token on mainnet in a simulation, with the contracts of this repository. */
export const askTry = (token: string, id: string) => ask<Checked<TryAnswer>>("/api/try", { token, id });

/** When and where the result on show was simulated. */
export function measuredAt(record: TokenRecord | CheckAnswer, minutes: number): string {
  const ledger = String(record.ledger);
  if (!("cache" in record)) return t("check.saved", { ledger });
  if (record.cache === "miss") return t("check.fresh", { ledger });
  return t("check.cached", { ledger, time: record.checked_at.slice(11, 16) + " UTC", minutes });
}
