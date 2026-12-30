import type { TokenRecord } from "@wira/core";
import type { CheckFailure } from "./check-handler";
import type { CheckAnswer } from "./check-service";
import { t } from "./text";

export interface Failure {
  failure: CheckFailure | "offline";
  seconds: number;
}

/** Asks this site to measure a token on mainnet. */
export async function askCheck(token: string): Promise<{ answer: CheckAnswer } | Failure> {
  try {
    const response = await fetch(`/api/check?${new URLSearchParams({ token: token.trim() })}`);
    const body = (await response.json()) as CheckAnswer | { error: CheckFailure };
    if ("error" in body) {
      return { failure: body.error, seconds: Number(response.headers.get("Retry-After") ?? 0) };
    }
    return { answer: body };
  } catch {
    return { failure: "offline", seconds: 0 };
  }
}

/** When and where the result on show was simulated. */
export function measuredAt(record: TokenRecord | CheckAnswer, minutes: number): string {
  const ledger = String(record.ledger);
  if (!("cache" in record)) return t("check.saved", { ledger });
  if (record.cache === "miss") return t("check.fresh", { ledger });
  return t("check.cached", { ledger, time: record.checked_at.slice(11, 16) + " UTC", minutes });
}
