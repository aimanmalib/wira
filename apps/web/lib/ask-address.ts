import type { AddressAnswer, AddressFailure } from "@wira/core";

export interface Question {
  token: string;
  to: string;
  id: string;
}

export type AskFailure = AddressFailure | "offline";

/** Asks this site which address a customer should pay on mainnet. */
export async function askAddress(question: Question): Promise<{ answer: AddressAnswer } | { failure: AskFailure }> {
  try {
    const response = await fetch(`/api/address?${new URLSearchParams({ ...question })}`);
    const body = (await response.json()) as AddressAnswer | { error: AddressFailure };
    return "error" in body ? { failure: body.error } : { answer: body };
  } catch {
    return { failure: "offline" };
  }
}
